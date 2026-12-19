"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import * as store from "@/lib/store";
import { friendlyError } from "@/lib/progress";
import type { CompletionInput, CompletionResult, Level, PlacementResult, UserData } from "@/lib/types";

export { computeStreak } from "@/lib/progress";

interface Ctx {
  ready: boolean;
  userId: string | null;
  data: UserData | null;
  error: string | null;
  /** Finished lessons still waiting for the server (kept on this device). */
  pending: number;
  /** Short success message shown once on the home screen. */
  flash: string | null;
  clearFlash: () => void;
  reload: () => Promise<void>;
  retryPending: () => Promise<void>;
  startLocal: () => void;
  signOut: () => Promise<void>;
  setName: (name: string, goal: number) => Promise<void>;
  finishPlacement: (r: PlacementResult) => Promise<void>;
  completeLesson: (input: CompletionInput) => Promise<CompletionResult>;
}

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside provider");
  return c;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [data, setData] = useState<UserData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const [flash, setFlash] = useState<string | null>(null);
  const loadedFor = useRef<string | null | undefined>(undefined);

  /** Sends any lessons that were finished but not saved yet. Stops at the first failure. */
  const flushPending = useCallback(async (id: string) => {
    let saved = 0;
    for (const input of store.pendingFor(id)) {
      try {
        await store.completeLesson(input);
        store.removePending(input.id);
        saved++;
      } catch {
        break;
      }
    }
    setPending(store.pendingFor(id).length);
    return saved;
  }, []);

  const load = useCallback(
    async (id: string | null, force = false) => {
      // Token refreshes fire auth events too; only reload when the signed-in user changes.
      if (!force && loadedFor.current === id) return;
      loadedFor.current = id;
      setUserId(id);
      if (!id) {
        setData(null);
        setPending(0);
        setReady(true);
        return;
      }
      try {
        if (!store.isLocalMode && store.pendingFor(id).length) {
          const saved = await flushPending(id);
          if (saved) setFlash(saved === 1 ? "A finished lesson was saved." : `${saved} finished lessons were saved.`);
        }
        setData(await store.loadUserData(id));
        setError(null);
      } catch (e) {
        setError(friendlyError(e));
      }
      setReady(true);
    },
    [flushPending],
  );

  useEffect(() => {
    store.captureAuthLinkError();
    if (store.isLocalMode) {
      store.getUserId().then((id) => load(id));
      return;
    }
    // Fires once at start (INITIAL_SESSION) and on every sign-in / sign-out.
    const { data: sub } = store.supabase().auth.onAuthStateChange((_ev, session) => {
      // Defer: Supabase recommends not awaiting other Supabase calls inside this callback.
      setTimeout(() => load(session?.user.id ?? null), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  const reload = useCallback(async () => {
    setError(null);
    setReady(false);
    await load(userId ?? (await store.getUserId()), true);
  }, [load, userId]);

  const retryPending = useCallback(async () => {
    if (!userId) return;
    const saved = await flushPending(userId);
    if (saved) {
      setData(await store.loadUserData(userId));
      setFlash(saved === 1 ? "Your lesson was saved." : `${saved} lessons were saved.`);
    }
    if (store.pendingFor(userId).length) throw new Error("Still couldn't save. Check your internet connection and try again.");
  }, [userId, flushPending]);

  const startLocal = () => {
    const d = store.startLocal();
    loadedFor.current = d.profile.id;
    setUserId(d.profile.id);
    setData(d);
  };

  const signOut = async () => {
    await store.signOut();
    loadedFor.current = null;
    setUserId(null);
    setData(null);
  };

  const setName = async (name: string, goal: number) => {
    if (!data) return;
    const profile = { ...data.profile, name, daily_goal_min: goal };
    await store.saveProfile(profile);
    setData({ ...data, profile });
  };

  const finishPlacement = async (r: PlacementResult) => {
    if (!data || !userId) return;
    await store.savePlacement(userId, r);
    const profile = { ...data.profile, level: r.level as Level };
    await store.saveProfile(profile);
    setData({ ...data, placement: r, profile });
  };

  /** Keeps the lesson on the device first, then saves it; if saving fails it stays queued for a retry. */
  const completeLesson = async (input: CompletionInput) => {
    if (!data || !userId) throw new Error("Please sign in again.");
    if (!store.isLocalMode) store.addPending(userId, input);
    let res: CompletionResult;
    try {
      res = await store.completeLesson(input);
    } catch (e) {
      setPending(store.pendingFor(userId).length);
      throw e;
    }
    store.removePending(input.id);
    setPending(store.pendingFor(userId).length);
    setData((d) =>
      d && {
        ...d,
        profile: { ...d.profile, xp: res.xp, streak: res.streak },
        progress: [...d.progress.filter((p) => p.lesson_id !== input.lessonId), res.progress],
        activity: [...d.activity.filter((a) => a.date !== res.day.date), res.day],
      },
    );
    setFlash(res.duplicate ? "Already saved ✓" : `Saved ✓ +${res.xpGained} XP`);
    return res;
  };

  return (
    <AppCtx.Provider
      value={{
        ready, userId, data, error, pending, flash,
        clearFlash: () => setFlash(null),
        reload, retryPending, startLocal, signOut, setName, finishPlacement, completeLesson,
      }}
    >
      {children}
    </AppCtx.Provider>
  );
}

"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import * as store from "@/lib/store";
import { friendlyError, today } from "@/lib/progress";
import { lessonWords, WORDS } from "@/lib/content";
import { newWordState, type WordState } from "@/lib/srs";
import { newMistake, type MistakeState } from "@/lib/mistakes";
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
  /** The learner's review list (null until loaded). */
  words: WordState[] | null;
  wordsError: string | null;
  loadWords: () => Promise<void>;
  saveWord: (w: WordState) => Promise<void>;
  /** Adds practice minutes (no XP) to today. */
  logStudy: (seconds: number) => Promise<void>;
  /** Questions answered wrong (null until loaded). */
  mistakes: MistakeState[] | null;
  mistakesError: string | null;
  loadMistakes: () => Promise<void>;
  /** Notes a wrong answer. Never throws: if saving fails, the lesson goes on. */
  recordMistake: (key: string) => void;
  saveMistake: (m: MistakeState) => Promise<void>;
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
    setWords(null);
    setMistakes(null);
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
    // New words go into the review list. If this fails they are added the next time the list loads.
    const fresh = lessonWords(input.lessonId).map((w) => newWordState(w.key, w.ar, w.level, w.lessonId, today()));
    store.addWords(userId, fresh).then(
      () => setWords((list) => (list ? [...list, ...fresh.filter((f) => !list.some((x) => x.word === f.word))] : list)),
      (e) => console.warn("Words will be added on next load:", e),
    );
    return res;
  };

  const [words, setWords] = useState<WordState[] | null>(null);
  const [wordsError, setWordsError] = useState<string | null>(null);

  /** Loads the review list and adds any words from finished lessons that are missing. */
  const loadWords = useCallback(async () => {
    if (!userId || !data) return;
    setWordsError(null);
    try {
      const list = await store.loadWords(userId);
      const have = new Set(list.map((w) => w.word));
      const done = new Set(data.progress.map((p) => p.lesson_id));
      const missing = WORDS.filter((w) => done.has(w.lessonId) && !have.has(w.key)).map((w) =>
        newWordState(w.key, w.ar, w.level, w.lessonId, today()),
      );
      if (missing.length) await store.addWords(userId, missing);
      setWords([...list, ...missing]);
    } catch (e) {
      setWordsError(friendlyError(e));
    }
  }, [userId, data]);

  const saveWord = async (w: WordState) => {
    if (!userId) return;
    await store.saveWord(userId, w);
    setWords((list) => list && list.map((x) => (x.word === w.word ? w : x)));
  };

  const [mistakes, setMistakes] = useState<MistakeState[] | null>(null);
  const [mistakesError, setMistakesError] = useState<string | null>(null);

  const loadMistakes = useCallback(async () => {
    if (!userId) return;
    setMistakesError(null);
    try {
      setMistakes(await store.loadMistakes(userId));
    } catch (e) {
      setMistakesError(friendlyError(e));
    }
  }, [userId]);

  const recordMistake = (key: string) => {
    if (!userId) return;
    const m = newMistake(key, today());
    store.saveMistakes(userId, [m]).then(
      () => setMistakes((list) => (list ? [...list.filter((x) => x.key !== key), m] : list)),
      (e) => console.warn("Couldn't save a mistake:", e),
    );
  };

  const saveMistake = async (m: MistakeState) => {
    if (!userId) return;
    await store.saveMistakes(userId, [m]);
    setMistakes((list) => list && list.map((x) => (x.key === m.key ? m : x)));
  };

  const logStudy = async (seconds: number) => {
    const r = await store.logStudy(seconds);
    if (r.day)
      setData((d) =>
        d && {
          ...d,
          profile: { ...d.profile, streak: r.streak ?? d.profile.streak },
          activity: [...d.activity.filter((a) => a.date !== r.day!.date), r.day!],
        },
      );
  };

  return (
    <AppCtx.Provider
      value={{
        ready, userId, data, error, pending, flash,
        clearFlash: () => setFlash(null),
        reload, retryPending, startLocal, signOut, setName, finishPlacement, completeLesson,
        words, wordsError, loadWords, saveWord, logStudy,
        mistakes, mistakesError, loadMistakes, recordMistake, saveMistake,
      }}
    >
      {children}
    </AppCtx.Provider>
  );
}

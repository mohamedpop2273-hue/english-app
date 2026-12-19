"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import * as store from "@/lib/store";
import type { Level, PlacementResult, UserData } from "@/lib/types";

interface Ctx {
  ready: boolean;
  userId: string | null;
  data: UserData | null;
  error: string | null;
  startLocal: () => void;
  signOut: () => Promise<void>;
  setName: (name: string, goal: number) => Promise<void>;
  finishPlacement: (r: PlacementResult) => Promise<void>;
  completeLesson: (lessonId: string, score: number, minutes: number, xp: number) => Promise<void>;
  saveSpeaking: (lessonId: string, target: string, transcript: string, score: number) => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside provider");
  return c;
}

/** Consecutive days with activity, ending today or yesterday. */
export function computeStreak(dates: string[]): number {
  const set = new Set(dates);
  const t = store.today();
  let cursor = set.has(t) ? t : null;
  if (!cursor) {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const ys = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
    if (!set.has(ys)) return 0;
    cursor = ys;
  }
  let n = 0;
  const d = new Date(cursor + "T00:00:00");
  while (true) {
    const s = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (!set.has(s)) break;
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [data, setData] = useState<UserData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (id: string | null) => {
    setUserId(id);
    if (!id) {
      setData(null);
      setReady(true);
      return;
    }
    try {
      setData(await store.loadUserData(id));
      setError(null);
    } catch (e) {
      // Supabase errors are plain objects with a "message" field, not Error instances
      const msg = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e);
      setError(msg);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    store.getUserId().then(load);
    if (store.isLocalMode) return;
    const { data: sub } = store.supabase().auth.onAuthStateChange((_ev, session) => {
      load(session?.user.id ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  const startLocal = () => {
    const d = store.startLocal();
    setUserId(d.profile.id);
    setData(d);
  };

  const signOut = async () => {
    await store.signOut();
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

  const completeLesson = async (lessonId: string, score: number, minutes: number, xp: number) => {
    if (!data || !userId) return;
    const prev = data.progress.find((p) => p.lesson_id === lessonId);
    const best = Math.max(prev?.score ?? 0, score);
    const lp = { lesson_id: lessonId, status: "completed" as const, score: best, completed_at: new Date().toISOString() };
    const t = store.today();
    const old = data.activity.find((a) => a.date === t);
    const day = { date: t, minutes: (old?.minutes ?? 0) + minutes, xp: (old?.xp ?? 0) + xp };
    const activity = [...data.activity.filter((a) => a.date !== t), day];
    const profile = {
      ...data.profile,
      xp: data.profile.xp + xp,
      streak: computeStreak(activity.map((a) => a.date)),
    };
    await store.saveLessonProgress(userId, lp);
    await store.saveActivity(userId, day);
    await store.saveProfile(profile);
    setData({
      ...data,
      profile,
      activity,
      progress: [...data.progress.filter((p) => p.lesson_id !== lessonId), lp],
    });
  };

  /** Fire-and-forget: a failed save should never block the learner. */
  const saveSpeaking = (lessonId: string, target: string, transcript: string, score: number) => {
    if (!userId) return;
    store
      .saveSpeakingAttempt(userId, { lesson_id: lessonId, target_text: target, transcript, score, created_at: new Date().toISOString() })
      .catch((e) => console.warn("Could not save speaking attempt", e));
  };

  return (
    <AppCtx.Provider value={{ ready, userId, data, error, startLocal, signOut, setName, finishPlacement, completeLesson, saveSpeaking }}>
      {children}
    </AppCtx.Provider>
  );
}

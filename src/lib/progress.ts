/**
 * Score, XP and streak rules. The database function complete_lesson() uses the SAME rules
 * (see supabase/fix-02-phase2.sql); this copy is for showing results before saving and for local test mode.
 */
import type { AttemptResult } from "./types";

export const REVIEW_PASS = 70;

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function today(): string {
  return dateKey(new Date());
}

/** Score (0-100) from graded answers; speaking items are not graded right/wrong. */
export function scoreOf(results: AttemptResult[]): number {
  const graded = results.filter((r) => r.activity !== "speaking");
  if (!graded.length) return 0;
  return Math.round((graded.filter((r) => r.correct).length / graded.length) * 100);
}

export function xpFor(lessonId: string, results: AttemptResult[]): number {
  const score = scoreOf(results);
  if (lessonId.endsWith("-review")) return score >= REVIEW_PASS ? 20 : 5;
  const spoken = results.filter((r) => r.activity === "speaking").length;
  // +2 XP for every sentence practised out loud (max 3)
  return 10 + Math.round(score / 10) + 2 * Math.min(spoken, 3);
}

/** Consecutive days with activity, ending today or yesterday. */
export function computeStreak(dates: string[]): number {
  const set = new Set(dates);
  const d = new Date();
  if (!set.has(dateKey(d))) {
    d.setDate(d.getDate() - 1);
    if (!set.has(dateKey(d))) return 0;
  }
  let n = 0;
  while (set.has(dateKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Random id for a completion (works even where crypto.randomUUID is missing). */
export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  const b = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Turns any error (Supabase errors are plain objects) into a short message a learner can act on. */
export function friendlyError(e: unknown): string {
  const obj = e && typeof e === "object" ? (e as { message?: unknown; code?: unknown }) : null;
  const msg = obj && obj.message ? String(obj.message) : String(e ?? "");
  const code = obj && obj.code ? String(obj.code) : "";
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    return "You're offline. Check your internet connection and try again.";
  if (/failed to fetch|networkerror|network request failed|load failed|timed? ?out/i.test(msg))
    return "Couldn't reach the server. Check your internet connection and try again.";
  if (code === "28000" || /jwt|not signed in|session/i.test(msg)) return "Your session has ended. Please sign in again.";
  if (code === "42501" || /permission denied|owner access only/i.test(msg)) return "You don't have permission to do that.";
  if (code === "PGRST202" || /could not find the function/i.test(msg))
    return "The app is being updated. Please try again in a few minutes.";
  return msg || "Something went wrong. Please try again.";
}

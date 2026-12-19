/**
 * Spaced repetition (a simplified SM-2, the algorithm behind Anki/SuperMemo).
 * After each review the learner rates how well they remembered the word;
 * the next review is scheduled further away the better they know it.
 */
import { dateKey } from "./progress";

export type Grade = "again" | "hard" | "good" | "easy";
export type WordStatus = "new" | "learning" | "difficult" | "mastered";

export interface WordState {
  word: string; // English word, lower-case key
  meaning_ar: string | null;
  ease: number;
  interval_days: number;
  due_date: string; // YYYY-MM-DD
  reps: number;
  lapses: number;
  status: WordStatus;
  favorite: boolean;
  last_reviewed: string | null;
  level: string | null;
  lesson_id: string | null;
}

export const MASTERED_DAYS = 21;

export function addDays(date: string, days: number): string {
  const d = new Date(date + "T00:00:00");
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

export function statusOf(s: Pick<WordState, "reps" | "lapses" | "interval_days" | "last_reviewed">): WordStatus {
  if (!s.last_reviewed) return "new";
  if (s.interval_days >= MASTERED_DAYS) return "mastered";
  if (s.lapses >= 2 && s.interval_days < 7) return "difficult";
  return "learning";
}

/** Returns the word's new state after a review on `today`. */
export function review(s: WordState, grade: Grade, today: string): WordState {
  let { ease, interval_days: interval, reps, lapses } = s;
  if (grade === "again") {
    reps = 0;
    lapses += 1;
    interval = 0; // see it again today
    ease = Math.max(1.3, ease - 0.2);
  } else if (grade === "hard") {
    interval = Math.max(1, Math.round(interval * 1.2));
    ease = Math.max(1.3, ease - 0.15);
    reps += 1;
  } else if (grade === "good") {
    interval = reps === 0 ? 1 : reps === 1 ? 3 : Math.round(Math.max(interval, 1) * ease);
    reps += 1;
  } else {
    interval = reps === 0 ? 4 : Math.round(Math.max(interval, 1) * ease * 1.3);
    ease = Math.min(3.0, ease + 0.15);
    reps += 1;
  }
  const next = {
    ...s,
    ease: Math.round(ease * 100) / 100,
    interval_days: interval,
    reps,
    lapses,
    due_date: addDays(today, interval),
    last_reviewed: new Date().toISOString(),
  };
  return { ...next, status: statusOf(next) };
}

/** Preview of the next interval for each button ("1d", "3d"...). */
export function previewInterval(s: WordState, grade: Grade, today: string): string {
  const n = review(s, grade, today).interval_days;
  if (n === 0) return "now";
  if (n < 30) return `${n}d`;
  if (n < 365) return `${Math.round(n / 30)}mo`;
  return `${Math.round(n / 365)}y`;
}

export function newWordState(word: string, meaning_ar: string, level: string, lesson_id: string, today: string): WordState {
  return {
    word,
    meaning_ar,
    ease: 2.5,
    interval_days: 0,
    due_date: today,
    reps: 0,
    lapses: 0,
    status: "new",
    favorite: false,
    last_reviewed: null,
    level,
    lesson_id,
  };
}

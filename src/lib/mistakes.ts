/**
 * "My mistakes": every question a learner gets wrong comes back later until they get it right 3 times in a row.
 * A mistake is stored only as a key ("a1-u1-l2:quiz:3"); the question itself is rebuilt from the course content.
 */
import { findLesson, findListening } from "./content";
import { addDays } from "./srs";
import type { ChoiceQuestion, GrammarExercise, Lesson, Listening, Unit } from "./types";

export type MistakeKind = "read" | "listen" | "dict" | "ex" | "quiz";

export interface MistakeState {
  key: string;
  lesson_id: string;
  due_date: string;
  interval_days: number;
  streak: number; // right answers in a row
  lapses: number;
  mastered: boolean;
  last_reviewed: string | null;
}

/** Right answers in a row needed before a mistake counts as fixed, and the wait after each one. */
export const FIX_AFTER = 3;
const STEPS = [1, 3, 7];

export function mistakeKey(lessonId: string, kind: MistakeKind, i: number) {
  return `${lessonId}:${kind}:${i}`;
}

export function newMistake(key: string, today: string): MistakeState {
  return { key, lesson_id: key.split(":")[0], due_date: today, interval_days: 0, streak: 0, lapses: 0, mastered: false, last_reviewed: null };
}

/** Result of answering a mistake again. */
export function reviewMistake(m: MistakeState, ok: boolean, today: string): MistakeState {
  const now = new Date().toISOString();
  if (!ok) return { ...m, streak: 0, interval_days: 1, due_date: addDays(today, 1), lapses: m.lapses + 1, mastered: false, last_reviewed: now };
  const streak = m.streak + 1;
  if (streak >= FIX_AFTER) return { ...m, streak, mastered: true, interval_days: 0, last_reviewed: now };
  const days = STEPS[Math.min(streak - 1, STEPS.length - 1)];
  return { ...m, streak, interval_days: days, due_date: addDays(today, days), last_reviewed: now };
}

export type ResolvedMistake =
  | { kind: "read"; q: ChoiceQuestion; lesson: Lesson; unit: Unit }
  | { kind: "listen"; q: ChoiceQuestion; lesson: Lesson; unit: Unit; listening: Listening }
  | { kind: "dict"; sentence: string; lesson: Lesson; unit: Unit }
  | { kind: "ex"; ex: GrammarExercise; lesson: Lesson; unit: Unit }
  | { kind: "quiz"; q: ChoiceQuestion; lesson: Lesson; unit: Unit };

/** Rebuilds the original question from the course content (null if the content has changed). */
export function resolveMistake(key: string): ResolvedMistake | null {
  const [lessonId, kind, n] = key.split(":");
  const i = Number(n);
  const f = findLesson(lessonId);
  if (!f || !Number.isInteger(i)) return null;
  const { lesson, unit } = f;
  if (kind === "read" && lesson.reading.questions[i]) return { kind, q: lesson.reading.questions[i], lesson, unit };
  if (kind === "quiz" && lesson.quiz[i]) return { kind, q: lesson.quiz[i], lesson, unit };
  if (kind === "ex" && lesson.grammar.exercises[i]) return { kind, ex: lesson.grammar.exercises[i], lesson, unit };
  const listening = findListening(lessonId);
  if (kind === "listen" && listening?.questions[i]) return { kind, q: listening.questions[i], lesson, unit, listening };
  if (kind === "dict" && listening?.dictation[i]) return { kind, sentence: listening.dictation[i], lesson, unit };
  return null;
}

export const KIND_LABEL: Record<MistakeKind, string> = {
  read: "Reading",
  listen: "Listening",
  dict: "Dictation",
  ex: "Grammar",
  quiz: "Quiz",
};

/** Finds the key for a question object taken from a lesson (used by unit reviews). */
export function keyForQuestion(unit: Unit, q: ChoiceQuestion): string | null {
  for (const l of unit.lessons) {
    const qi = l.quiz.indexOf(q);
    if (qi >= 0) return mistakeKey(l.id, "quiz", qi);
    const ri = l.reading.questions.indexOf(q);
    if (ri >= 0) return mistakeKey(l.id, "read", ri);
  }
  return null;
}

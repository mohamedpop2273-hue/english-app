import a1 from "@/content/a1-unit1.json";
import a2 from "@/content/a2-unit1.json";
import b1 from "@/content/b1-unit1.json";
import b2 from "@/content/b2-unit1.json";
import c1 from "@/content/c1-unit1.json";
import c2 from "@/content/c2-unit1.json";
import listening from "@/content/listening.json";
import type { Lesson, LessonProgress, Level, Listening, Unit, Word } from "./types";
import { levelIndex } from "./levels";

export const UNITS: Unit[] = [a1, a2, b1, b2, c1, c2] as Unit[];

export const PASS_SCORE = 70; // unit review score needed to unlock the next unit

export function reviewId(unitId: string) {
  return `${unitId}-review`;
}

export function findLesson(id: string): { unit: Unit; lesson: Lesson } | null {
  for (const unit of UNITS) {
    const lesson = unit.lessons.find((l) => l.id === id);
    if (lesson) return { unit, lesson };
  }
  return null;
}

const LISTENING = listening as Record<string, Listening>;
export function findListening(lessonId: string): Listening | null {
  return LISTENING[lessonId] ?? null;
}

/** Sentences for "Repeat after me": the lesson's grammar examples (already matched to the level). */
export function speakingSentences(lesson: Lesson): string[] {
  // Some examples are written as "direct → reported"; speak the result part only.
  return lesson.grammar.examples.slice(0, 3).map((e) => (e.includes("→") ? e.split("→")[1].trim() : e));
}

export function findUnit(id: string) {
  return UNITS.find((u) => u.id === id) ?? null;
}

type Status = "locked" | "open" | "done";

/** Units at or below the learner's placement level are open; higher ones open after the previous unit review is passed. */
export function unitStatus(unit: Unit, idx: number, level: Level | null, progress: LessonProgress[]): Status {
  const done = progress.find((p) => p.lesson_id === reviewId(unit.id));
  if (done && done.score >= PASS_SCORE) return "done";
  if (level && levelIndex(unit.level) <= levelIndex(level)) return "open";
  if (idx === 0) return "open";
  const prev = UNITS[idx - 1];
  const prevReview = progress.find((p) => p.lesson_id === reviewId(prev.id));
  return prevReview && prevReview.score >= PASS_SCORE ? "open" : "locked";
}

/** Lessons inside an open unit unlock one after another. */
export function lessonStatus(unit: Unit, lessonIdx: number, progress: LessonProgress[]): Status {
  const l = unit.lessons[lessonIdx];
  if (progress.some((p) => p.lesson_id === l.id)) return "done";
  if (lessonIdx === 0) return "open";
  return progress.some((p) => p.lesson_id === unit.lessons[lessonIdx - 1].id) ? "open" : "locked";
}

export function reviewStatus(unit: Unit, progress: LessonProgress[]): Status {
  const r = progress.find((p) => p.lesson_id === reviewId(unit.id));
  if (r && r.score >= PASS_SCORE) return "done";
  return unit.lessons.every((l) => progress.some((p) => p.lesson_id === l.id)) ? "open" : "locked";
}

/** Next thing to study: first open, unfinished lesson/review starting from the learner's level. */
export function nextStep(level: Level | null, progress: LessonProgress[]):
  | { kind: "lesson"; unit: Unit; lesson: Lesson }
  | { kind: "review"; unit: Unit }
  | null {
  const start = level ? UNITS.findIndex((u) => u.level === level) : 0;
  for (let i = Math.max(0, start); i < UNITS.length; i++) {
    const unit = UNITS[i];
    if (unitStatus(unit, i, level, progress) === "locked") return null;
    for (let j = 0; j < unit.lessons.length; j++) {
      if (lessonStatus(unit, j, progress) === "open") return { kind: "lesson", unit, lesson: unit.lessons[j] };
    }
    if (reviewStatus(unit, progress) === "open") return { kind: "review", unit };
  }
  return null;
}

export interface CatalogWord extends Word {
  key: string; // lower-case English, unique
  level: Level;
  lessonId: string;
  topic: string; // the lesson title, e.g. "My family"
}

/** Every vocabulary item in the course, in course order. */
export const WORDS: CatalogWord[] = (() => {
  const seen = new Set<string>();
  const out: CatalogWord[] = [];
  for (const u of UNITS)
    for (const l of u.lessons)
      for (const w of l.words) {
        const key = w.en.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ ...w, key, level: u.level, lessonId: l.id, topic: l.title_en });
      }
  return out;
})();

export function findWord(key: string) {
  return WORDS.find((w) => w.key === key) ?? null;
}

export function lessonWords(lessonId: string) {
  return WORDS.filter((w) => w.lessonId === lessonId);
}

export function wordsLearned(progress: LessonProgress[]) {
  let n = 0;
  for (const u of UNITS) for (const l of u.lessons) if (progress.some((p) => p.lesson_id === l.id)) n += l.words.length;
  return n;
}

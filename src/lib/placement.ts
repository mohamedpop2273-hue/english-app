import questions from "@/content/placement.json";
import type { Level, PlacementResult, Skill } from "./types";
import { LEVELS } from "./types";

export interface PlacementQuestion {
  level: Level;
  skill: Skill;
  q: string;
  passage?: string;
  options: string[];
  answer: number;
}

export const PLACEMENT: PlacementQuestion[] = questions as PlacementQuestion[];

/**
 * Non-adaptive scoring (Phase 1):
 * Go up the levels; a level is "passed" with 3 of 4 correct.
 * The learner is placed at the first level they did NOT pass (that's what they need to study).
 * Passing everything → C1.
 */
export function scorePlacement(answers: number[]): PlacementResult {
  let level: Level = "C1";
  for (const l of LEVELS) {
    const qs = PLACEMENT.map((q, i) => ({ q, i })).filter((x) => x.q.level === l);
    const correct = qs.filter((x) => answers[x.i] === x.q.answer).length;
    if (correct < 3) {
      level = l;
      break;
    }
  }
  const skills: Skill[] = ["grammar", "vocabulary", "reading"];
  const scores = Object.fromEntries(
    skills.map((s) => {
      const qs = PLACEMENT.map((q, i) => ({ q, i })).filter((x) => x.q.skill === s);
      const c = qs.filter((x) => answers[x.i] === x.q.answer).length;
      return [s, Math.round((c / qs.length) * 100)];
    }),
  ) as Record<Skill, number>;
  return { level, scores_per_skill: scores, taken_at: new Date().toISOString() };
}

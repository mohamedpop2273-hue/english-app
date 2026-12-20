/**
 * A learner's full personal plan, built from the placement test, the daily goal and progress (rule-based, no AI).
 */
import { BOOKS, type Book } from "./books";
import { nextStep, PASS_SCORE, reviewId, UNITS } from "./content";
import { LEVEL_INFO, levelIndex } from "./levels";
import type { Level, Skill, UserData } from "./types";

export interface PlanLine {
  text: string;
  ar: string;
  href?: string;
  cta?: string;
}

export interface RoutineItem {
  label: string;
  ar: string;
  perWeek: number;
  minutes: number;
  href: string;
}

export interface PathUnit {
  id: string;
  level: Level;
  title: string;
  done: number;
  total: number;
  passed: boolean;
  current: boolean;
}

export interface LearningPlan {
  level: Level;
  info: (typeof LEVEL_INFO)[Level];
  start: { title: string; detail: string; href: string } | null;
  strongest: { skill: string; score: number } | null;
  focus: { skill: string; score: number; tips: PlanLine[] } | null;
  goal: number;
  routine: RoutineItem[];
  path: PathUnit[];
  stepsLeftAtLevel: number;
  weeksAtLevel: number;
  books: Book[];
}

const SKILL_NAME: Record<Skill, string> = { grammar: "Grammar", vocabulary: "Vocabulary", reading: "Reading" };

const FOCUS_TIPS: Record<Skill, PlanLine[]> = {
  grammar: [
    {
      text: "Take your time on the grammar step of every lesson. Read the rule, then do the exercise without guessing.",
      ar: "خد وقتك في جزء القواعد في كل درس. اقرا القاعدة كويس، وبعدين حل التمرين من غير تخمين.",
    },
    {
      text: "Write a short text twice a week. The checker shows each grammar mistake and how to fix it.",
      ar: "اكتب نص قصير مرتين في الأسبوع. البرنامج هيوريك كل غلطة في القواعد وإزاي تصلّحها.",
      href: "/practice/write",
      cta: "Writing practice",
    },
  ],
  vocabulary: [
    {
      text: "Review your words every day. It only takes a few minutes and stops you forgetting them.",
      ar: "راجع كلماتك كل يوم. دي دقايق قليلة بس، وبتمنعك تنساها.",
      href: "/words",
      cta: "My words",
    },
    {
      text: "Read short books and tap the words you don't know. Save them to your list.",
      ar: "اقرا الكتب القصيرة ودوس على الكلمات اللي مش عارفها، واحفظها في قايمتك.",
      href: "/books",
      cta: "Short books",
    },
  ],
  reading: [
    {
      text: "Read one chapter of a short book every day and answer the questions at the end.",
      ar: "اقرا فصل واحد من كتاب قصير كل يوم، وجاوب على الأسئلة اللي في الآخر.",
      href: "/books",
      cta: "Short books",
    },
    {
      text: "Read each lesson text twice: first for the general idea, then slowly for the details.",
      ar: "اقرا نص كل درس مرتين: الأول عشان الفكرة العامة، وبعدين بالراحة عشان التفاصيل.",
      href: "/library",
      cta: "Library",
    },
  ],
};

function routineFor(goal: number): RoutineItem[] {
  const lessons = goal >= 30 ? 7 : goal >= 20 ? 5 : 3;
  const items: RoutineItem[] = [
    { label: "New lesson", ar: "درس جديد", perWeek: lessons, minutes: 15, href: "/home" },
    { label: "Word review", ar: "مراجعة الكلمات", perWeek: 7, minutes: 3, href: "/words/review" },
    { label: "Short book chapter", ar: "فصل من كتاب قصير", perWeek: goal >= 30 ? 4 : goal >= 20 ? 3 : 2, minutes: 5, href: "/books" },
  ];
  if (goal >= 20) items.push({ label: "Writing practice", ar: "تمرين كتابة", perWeek: goal >= 30 ? 2 : 1, minutes: 10, href: "/practice/write" });
  if (goal >= 20) items.push({ label: "Conversation", ar: "محادثة", perWeek: goal >= 30 ? 2 : 1, minutes: 6, href: "/practice/speak" });
  if (goal >= 30) items.push({ label: "Pronunciation drill", ar: "تمرين نطق", perWeek: 1, minutes: 5, href: "/practice/pronounce" });
  return items;
}

export function learningPlan(data: UserData): LearningPlan | null {
  const level = data.profile.level;
  if (!level) return null;
  const goal = data.profile.daily_goal_min;
  const step = nextStep(level, data.progress);
  const done = (id: string) => data.progress.some((p) => p.lesson_id === id);

  // Strongest and weakest skill from the placement test
  const scores = data.placement ? (Object.entries(data.placement.scores_per_skill) as [Skill, number][]) : [];
  const sorted = [...scores].sort((a, b) => a[1] - b[1]);
  const weak = sorted[0];
  const strong = sorted[sorted.length - 1];

  // Units from the learner's level upwards (plus any started earlier)
  const path: PathUnit[] = UNITS.filter((u) => levelIndex(u.level) >= levelIndex(level) || u.lessons.some((l) => done(l.id))).map((u) => {
    const review = data.progress.find((p) => p.lesson_id === reviewId(u.id));
    return {
      id: u.id,
      level: u.level,
      title: u.title_en,
      done: u.lessons.filter((l) => done(l.id)).length,
      total: u.lessons.length,
      passed: !!review && review.score >= PASS_SCORE,
      current: !!step && step.unit.id === u.id,
    };
  });

  const atLevel = path.filter((p) => p.level === level);
  const stepsLeftAtLevel = atLevel.reduce((n, p) => n + (p.total - p.done) + (p.passed ? 0 : 1), 0);
  const lessonsPerWeek = routineFor(goal)[0].perWeek;

  return {
    level,
    info: LEVEL_INFO[level],
    start: step
      ? step.kind === "lesson"
        ? { title: step.lesson.title_en, detail: `${step.unit.level} · ${step.unit.title_en}`, href: `/lesson/${step.lesson.id}` }
        : { title: `Unit review: ${step.unit.title_en}`, detail: `Score ${PASS_SCORE}% to unlock the next unit`, href: `/review/${step.unit.id}` }
      : null,
    strongest: strong && weak && strong[0] !== weak[0] ? { skill: SKILL_NAME[strong[0]], score: strong[1] } : null,
    focus: weak ? { skill: SKILL_NAME[weak[0]], score: weak[1], tips: FOCUS_TIPS[weak[0]] } : null,
    goal,
    routine: routineFor(goal),
    path,
    stepsLeftAtLevel,
    weeksAtLevel: stepsLeftAtLevel ? Math.max(1, Math.ceil(stepsLeftAtLevel / lessonsPerWeek)) : 0,
    books: BOOKS.filter((b) => b.level === level),
  };
}

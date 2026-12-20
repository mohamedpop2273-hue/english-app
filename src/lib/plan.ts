/**
 * Personal roadmap and recommendations (rule-based, no AI).
 * Uses the learner's level, daily goal, lesson scores, answers per skill, words and practice history.
 */
import { findLesson, nextStep, UNITS, reviewId, PASS_SCORE } from "./content";
import { levelIndex } from "./levels";
import { dateKey, today } from "./progress";
import type { WordState } from "./srs";
import type { Activity, UserData } from "./types";

export interface SkillStat {
  activity: Activity;
  label: string;
  answers: number;
  accuracy: number; // % correct (speaking: average score)
  recent: number | null; // last 14 days
  earlier: number | null; // before that
}

export type Attempt = { activity: Activity; correct: boolean | null; score: number | null; created_at: string };

const LABEL: Record<Activity, string> = {
  reading: "Reading",
  listening: "Listening",
  dictation: "Dictation (listening + spelling)",
  grammar: "Grammar",
  quiz: "Lesson quizzes",
  review: "Unit reviews",
  speaking: "Speaking (repeat after me)",
};

export function skillStats(attempts: Attempt[]): SkillStat[] {
  const cut = Date.now() - 14 * 86400_000;
  const acc = (xs: Attempt[]) => {
    if (!xs.length) return null;
    const speaking = xs[0].activity === "speaking";
    const sum = xs.reduce((s, x) => s + (speaking ? x.score ?? 0 : x.correct ? 100 : 0), 0);
    return Math.round(sum / xs.length);
  };
  return (Object.keys(LABEL) as Activity[])
    .map((a) => {
      const xs = attempts.filter((x) => x.activity === a);
      const recent = xs.filter((x) => new Date(x.created_at).getTime() >= cut);
      const earlier = xs.filter((x) => new Date(x.created_at).getTime() < cut);
      return { activity: a, label: LABEL[a], answers: xs.length, accuracy: acc(xs) ?? 0, recent: acc(recent), earlier: acc(earlier) };
    })
    .filter((s) => s.answers > 0);
}

export function last7Days(data: UserData) {
  const out: { date: string; label: string; minutes: number }[] = [];
  const d = new Date();
  d.setDate(d.getDate() - 6);
  for (let i = 0; i < 7; i++) {
    const k = dateKey(d);
    out.push({ date: k, label: d.toLocaleDateString("en-GB", { weekday: "short" }), minutes: data.activity.find((a) => a.date === k)?.minutes ?? 0 });
    d.setDate(d.getDate() + 1);
  }
  return out;
}

export interface Task {
  id: string;
  title: string;
  detail: string;
  href: string;
  minutes: number;
  done: boolean;
}

/** Today's plan, sized to the learner's daily goal. */
export function todaysPlan(data: UserData, words: WordState[] | null, weakest: SkillStat | null, mistakesDue = 0): Task[] {
  const t = today();
  const goal = data.profile.daily_goal_min;
  const step = nextStep(data.profile.level, data.progress);
  const doneToday = data.progress.filter((p) => p.completed_at.slice(0, 10) === t).length;
  const tasks: Task[] = [];
  if (step) {
    const name = step.kind === "lesson" ? `Lesson: ${step.lesson.title_en}` : `Unit review: ${step.unit.title_en}`;
    tasks.push({
      id: "lesson",
      title: doneToday > 0 ? "Today's lesson is done" : name,
      detail:
        doneToday > 0
          ? `Want more? Next: ${name}`
          : step.kind === "lesson"
            ? `${step.unit.level} · new words, reading, listening, grammar, speaking`
            : "10 questions, 70% to unlock the next unit",
      href: step.kind === "lesson" ? `/lesson/${step.lesson.id}` : `/review/${step.unit.id}`,
      minutes: step.kind === "lesson" ? 15 : 6,
      done: doneToday > 0,
    });
  }
  const due = words?.filter((w) => w.due_date <= t).length ?? 0;
  if (due > 0 || (words && words.some((w) => w.last_reviewed?.slice(0, 10) === t)))
    tasks.push({
      id: "words",
      title: due ? `Review ${due} ${due === 1 ? "word" : "words"}` : "Word review",
      detail: "Spaced repetition keeps words in your memory",
      href: "/words/review",
      minutes: Math.min(10, Math.max(3, Math.ceil(due / 3))),
      done: due === 0,
    });
  if (mistakesDue > 0)
    tasks.push({
      id: "mistakes",
      title: `Fix ${mistakesDue} ${mistakesDue === 1 ? "mistake" : "mistakes"}`,
      detail: "Questions you got wrong before",
      href: "/mistakes",
      minutes: Math.min(8, Math.max(2, mistakesDue)),
      done: false,
    });
  if (goal >= 20 && weakest) {
    const target = practiceFor(weakest.activity, data.profile.level ?? "A1");
    tasks.push({ id: "weak", title: target.title, detail: `Your weakest skill: ${weakest.label} (${weakest.accuracy}%)`, href: target.href, minutes: 8, done: false });
  }
  if (goal >= 30) tasks.push({ id: "speak", title: "One conversation", detail: "Answer out loud in a real-life situation", href: "/practice/speak", minutes: 6, done: false });
  return tasks;
}

function practiceFor(a: Activity, level: string): { title: string; href: string } {
  if (a === "reading") return { title: `Read a ${level} text in the library`, href: "/library" };
  if (a === "listening" || a === "dictation") return { title: `Listen to a ${level} dialogue`, href: "/library" };
  if (a === "speaking") return { title: "Pronunciation drill", href: "/practice/pronounce" };
  if (a === "grammar") return { title: "Writing practice (grammar in use)", href: "/practice/write" };
  return { title: "Word review", href: "/words/review" };
}

export interface Advice {
  text: string;
  href?: string;
  cta?: string;
}

/** Adaptive recommendations: harder when ready, easier or revision when needed. */
export function recommendations(data: UserData, stats: SkillStat[], words: WordState[] | null): Advice[] {
  const out: Advice[] = [];
  const lessons = data.progress
    .filter((p) => !p.lesson_id.endsWith("-review"))
    .sort((a, b) => b.completed_at.localeCompare(a.completed_at));
  const recent = lessons.slice(0, 5);
  const avg = recent.length ? recent.reduce((s, p) => s + p.score, 0) / recent.length : null;

  if (avg !== null && recent.length >= 3 && avg >= 90) {
    const lvl = data.profile.level;
    const nextLevelUnit = UNITS.find((u) => lvl && levelIndex(u.level) === levelIndex(lvl) + 1);
    out.push({
      text: `Your last ${recent.length} lessons average ${Math.round(avg)}%. You may be ready for harder material.`,
      href: nextLevelUnit ? "/placement" : undefined,
      cta: nextLevelUnit ? "Retake the placement test" : undefined,
    });
  }
  const weakLesson = lessons.filter((p) => p.score < 60).sort((a, b) => a.score - b.score)[0];
  if (weakLesson) {
    const f = findLesson(weakLesson.lesson_id);
    if (f) out.push({ text: `"${f.lesson.title_en}" scored ${weakLesson.score}%. Repeating it will help (your best score is kept).`, href: `/lesson/${f.lesson.id}`, cta: "Repeat lesson" });
  }
  const failedReview = data.progress.find((p) => p.lesson_id.endsWith("-review") && p.score < PASS_SCORE);
  if (failedReview) {
    const u = UNITS.find((x) => reviewId(x.id) === failedReview.lesson_id);
    if (u) out.push({ text: `The ${u.title_en} unit review needs ${PASS_SCORE}% (you have ${failedReview.score}%).`, href: `/review/${u.id}`, cta: "Try the review again" });
  }
  const weak = stats.filter((s) => s.answers >= 5).sort((a, b) => a.accuracy - b.accuracy)[0];
  if (weak && weak.accuracy < 70) {
    const p = practiceFor(weak.activity, data.profile.level ?? "A1");
    out.push({ text: `${weak.label} is your weakest skill (${weak.accuracy}% correct).`, href: p.href, cta: p.title });
  }
  const improving = stats.find((s) => s.recent !== null && s.earlier !== null && s.recent - s.earlier >= 10);
  if (improving) out.push({ text: `${improving.label} improved from ${improving.earlier}% to ${improving.recent}% in the last two weeks. Well done!` });
  const difficult = words?.filter((w) => w.status === "difficult").length ?? 0;
  if (difficult >= 3) out.push({ text: `${difficult} words keep slipping away. Review them in quiz mode.`, href: "/words/review", cta: "Review words" });
  if (!out.length) out.push({ text: "Keep going! Finish today's plan to build your streak." });
  return out;
}

/** Weekly objectives from the daily goal. */
export function weeklyGoals(data: UserData) {
  const goal = data.profile.daily_goal_min;
  const lessons = goal >= 30 ? 7 : goal >= 20 ? 5 : 3;
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 6);
  const since = dateKey(weekAgo);
  const doneLessons = data.progress.filter((p) => !p.lesson_id.endsWith("-review") && p.completed_at.slice(0, 10) >= since).length;
  const minutes = data.activity.filter((a) => a.date >= since).reduce((s, a) => s + a.minutes, 0);
  const activeDays = data.activity.filter((a) => a.date >= since).length;
  return [
    { label: "Lessons this week", value: doneLessons, target: lessons },
    { label: "Minutes this week", value: minutes, target: goal * 7 },
    { label: "Active days", value: activeDays, target: 7 },
  ];
}

/** Next milestones on the learner's path. */
export function milestones(data: UserData) {
  const out: { label: string; done: number; total: number }[] = [];
  for (const u of UNITS) {
    const lessonsDone = u.lessons.filter((l) => data.progress.some((p) => p.lesson_id === l.id)).length;
    const review = data.progress.find((p) => p.lesson_id === reviewId(u.id));
    const passed = !!review && review.score >= PASS_SCORE;
    if (!passed && (lessonsDone > 0 || (data.profile.level && levelIndex(u.level) >= levelIndex(data.profile.level)))) {
      out.push({ label: `${u.level} · ${u.title_en}: ${passed ? "passed" : "lessons + unit review"}`, done: lessonsDone + (passed ? 1 : 0), total: u.lessons.length + 1 });
      if (out.length >= 2) break;
    }
  }
  return out;
}

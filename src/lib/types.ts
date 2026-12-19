export type Level = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export const LEVELS: Level[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export type Skill = "grammar" | "vocabulary" | "reading";

export interface Word {
  en: string;
  ar: string; // Egyptian Arabic meaning
  def: string; // simple English definition
  example: string;
}

export interface ChoiceQuestion {
  q: string;
  options: string[];
  answer: number; // index into options
  explain?: string;
}

export type GrammarExercise =
  | ({ type: "choose" } & ChoiceQuestion)
  | { type: "order"; q: string; words: string[]; answer: string };

export interface Lesson {
  id: string; // e.g. "a1-u1-l1"
  order: number;
  title_en: string;
  title_ar: string;
  words: Word[];
  reading: { title: string; text: string; questions: ChoiceQuestion[] };
  grammar: {
    title: string;
    explanation_en: string;
    explanation_ar: string;
    examples: string[];
    exercises: GrammarExercise[];
  };
  quiz: ChoiceQuestion[];
}

export interface Listening {
  title: string;
  lines: { who: string; text: string }[];
  questions: ChoiceQuestion[];
  dictation: string[];
}

/** One "Repeat after me" try. */
export interface SpeakingTry {
  target: string;
  transcript: string;
  score: number;
}

export type Activity = "reading" | "listening" | "dictation" | "grammar" | "quiz" | "review" | "speaking";

/** One answer inside a lesson or review. Speaking items have a score instead of correct/incorrect. */
export interface AttemptResult {
  activity: Activity;
  item: number;
  correct?: boolean;
  score?: number;
  duration?: number; // active seconds spent on this item
}

/** Everything needed to save a finished lesson or review (sent once, retried safely). */
export interface CompletionInput {
  id: string; // unique per completion, so retries never count twice
  lessonId: string;
  date: string; // learner's local date YYYY-MM-DD
  activeSeconds: number;
  results: AttemptResult[];
  speaking: SpeakingTry[];
}

export interface CompletionResult {
  score: number;
  xpGained: number;
  duplicate: boolean;
  progress: LessonProgress;
  day: ActivityDay;
  xp: number;
  streak: number;
}

/** One issue found by the free writing checker (LanguageTool). */
export interface WritingIssue {
  offset: number;
  length: number;
  message: string;
  shortMessage: string;
  replacements: string[];
  rule: string; // rule description
  category: string; // e.g. GRAMMAR, TYPOS, PUNCTUATION
}

export interface WritingFeedback {
  issues: WritingIssue[];
  checker: "languagetool";
  minWords: number;
}

export interface WritingSubmission {
  id: number;
  lesson_id: string; // writing task id
  text: string;
  corrected: string;
  feedback: WritingFeedback;
  score: number;
  level: string | null;
  word_count: number;
  created_at: string;
}

export interface ConversationRecord {
  id: number;
  scenario: string;
  messages: { who: "partner" | "me"; text: string; score?: number }[];
  feedback: { issues: number; words: number; keywordsHit: number; keywordsTotal: number };
  level: string | null;
  score: number;
  created_at: string;
}

export interface OwnerOverview {
  learners: number;
  active_7d: number;
  minutes_7d: number;
  minutes_total: number;
  completions: number;
  avg_score: number | null;
  xp_buckets: { from: number; learners: number }[];
  hardest: { lesson_id: string; attempts: number; avg_score: number }[];
  words_tracked: number;
  writing_count: number;
  speaking_count: number;
}

export interface OwnerLearner {
  id: string;
  email: string;
  name: string;
  role: "owner" | "learner";
  level: Level | null;
  xp: number;
  streak: number;
  last_active: string | null;
  lessons_done: number;
  avg_best_score: number | null;
  minutes_7d: number;
  last_sign_in: string | null;
  invited_at: string;
}

export interface Unit {
  id: string; // e.g. "a1-u1"
  level: Level;
  order: number;
  title_en: string;
  title_ar: string;
  lessons: Lesson[];
}

export interface Profile {
  id: string;
  name: string;
  role: "owner" | "learner";
  level: Level | null;
  daily_goal_min: number;
  streak: number;
  xp: number;
}

export interface LessonProgress {
  lesson_id: string;
  status: "completed";
  score: number; // 0-100
  completed_at: string;
}

export interface PlacementResult {
  level: Level;
  scores_per_skill: Record<Skill, number>; // 0-100
  taken_at: string;
}

export interface ActivityDay {
  date: string; // YYYY-MM-DD
  minutes: number;
  xp: number;
}

export interface UserData {
  profile: Profile;
  progress: LessonProgress[];
  placement: PlacementResult | null;
  activity: ActivityDay[];
}

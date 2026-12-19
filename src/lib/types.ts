export type Level = "A1" | "A2" | "B1" | "B2" | "C1";
export const LEVELS: Level[] = ["A1", "A2", "B1", "B2", "C1"];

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

export interface SpeakingAttempt {
  lesson_id: string;
  target_text: string;
  transcript: string;
  score: number;
  created_at: string;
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

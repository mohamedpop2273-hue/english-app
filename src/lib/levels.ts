import { Level, LEVELS } from "./types";

export const LEVEL_INFO: Record<Level, { en: string; ar: string; canDo: string; canDoAr: string }> = {
  A1: {
    en: "Beginner",
    ar: "مبتدئ",
    canDo: "Introduce yourself, talk about your daily routine, ask simple questions.",
    canDoAr: "تعرّف نفسك، تتكلم عن يومك، وتسأل أسئلة بسيطة.",
  },
  A2: {
    en: "Elementary",
    ar: "أساسي",
    canDo: "Go shopping, travel, talk about past events and simple plans.",
    canDoAr: "تشتري حاجات، تسافر، تحكي عن حاجات حصلت وخطط بسيطة.",
  },
  B1: {
    en: "Intermediate",
    ar: "متوسط",
    canDo: "Give opinions, talk about work, tell stories, handle most daily situations.",
    canDoAr: "تقول رأيك، تتكلم عن الشغل، تحكي قصص، وتتصرف في أغلب مواقف اليوم.",
  },
  B2: {
    en: "Upper-Intermediate",
    ar: "فوق المتوسط",
    canDo: "Discuss abstract topics, do job interviews, argue a point.",
    canDoAr: "تناقش مواضيع مجردة، تعمل انترفيو شغل، وتدافع عن رأيك.",
  },
  C1: {
    en: "Advanced",
    ar: "متقدم",
    canDo: "Use fluent, flexible English for work and study, with idioms and nuance.",
    canDoAr: "تتكلم بطلاقة ومرونة في الشغل والدراسة، وتستخدم تعبيرات ومعاني دقيقة.",
  },
  C2: {
    en: "Proficient",
    ar: "متمكّن",
    canDo: "Understand almost everything, write precise formal texts, and catch irony and subtle meaning.",
    canDoAr: "تفهم تقريباً كل حاجة، تكتب نصوص رسمية دقيقة، وتلقط السخرية والمعاني الخفية.",
  },
};

/**
 * How much Arabic help the learner gets, by level:
 * - "ar":     A1 — Arabic shown first (meanings + grammar explanations)
 * - "both":   A2 — Arabic and English shown together
 * - "toggle": B1+ — English only, with a "Show Arabic" button
 * - C1 is also "toggle" but meanings default to English definitions only.
 */
export type HelpMode = "ar" | "both" | "toggle";
export function helpMode(level: Level): HelpMode {
  if (level === "A1") return "ar";
  if (level === "A2") return "both";
  return "toggle";
}

export function levelIndex(l: Level) {
  return LEVELS.indexOf(l);
}

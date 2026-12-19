import tasks from "@/content/writing.json";
import { isLocalMode, supabase } from "./store";
import type { Level, WritingIssue } from "./types";

export interface WritingTask {
  id: string;
  level: Level;
  type: "guided" | "free";
  title: string;
  prompt: string;
  prompt_ar?: string;
  tips: string[];
  useWords: string[];
  minWords: number;
  maxWords: number;
  model: string;
}

export const WRITING_TASKS = tasks as WritingTask[];

export function findTask(id: string) {
  return WRITING_TASKS.find((t) => t.id === id) ?? null;
}

export function countWords(text: string) {
  return (text.trim().match(/[A-Za-z0-9'’-]+/g) ?? []).length;
}

/** Sends the text to our server, which asks the free LanguageTool checker. */
export async function checkWriting(text: string): Promise<WritingIssue[]> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (!isLocalMode) {
    const { data } = await supabase().auth.getSession();
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  let res: Response;
  try {
    res = await fetch("/api/check", { method: "POST", headers, body: JSON.stringify({ text }) });
  } catch {
    throw new Error("Couldn't reach the server. Check your internet connection and try again.");
  }
  const body = (await res.json().catch(() => ({}))) as { issues?: WritingIssue[]; error?: string };
  if (!res.ok || !body.issues) throw new Error(body.error ?? "The checker isn't available right now.");
  return body.issues;
}

/** The text with the first suggestion for each issue applied. */
export function correctedText(text: string, issues: WritingIssue[]) {
  let out = "";
  let last = 0;
  for (const i of [...issues].sort((a, b) => a.offset - b.offset)) {
    if (i.offset < last || !i.replacements.length) continue;
    out += text.slice(last, i.offset) + i.replacements[0];
    last = i.offset + i.length;
  }
  return out + text.slice(last);
}

/**
 * Automatic accuracy score (0–100), not an AI or examiner grade:
 * fewer issues per 100 words → higher score; texts shorter than the task asks are capped at 60.
 */
export function writingScore(words: number, issues: WritingIssue[], minWords: number) {
  if (!words) return 0;
  const serious = issues.filter((i) => i.category !== "STYLE" && i.category !== "REDUNDANCY").length;
  const per100 = (serious / words) * 100;
  let score = Math.round(100 - per100 * 3);
  if (words < minWords) score = Math.min(score, 60);
  return Math.max(0, Math.min(100, score));
}

/** "How to avoid this mistake" advice per kind of issue. */
export const CATEGORY_HELP: Record<string, { label: string; tip: string }> = {
  GRAMMAR: { label: "Grammar", tip: "Check that the verb agrees with the subject (he goes, they go) and that the tense matches the time you mean." },
  TYPOS: { label: "Spelling", tip: "Say the word slowly and check each letter. Add words you misspell to your word list and review them." },
  PUNCTUATION: { label: "Punctuation", tip: "End each sentence with . ? or !, and use a comma before 'but' and 'so' when they join two sentences." },
  CASING: { label: "Capital letters", tip: "Use a capital letter for 'I', the first word of a sentence, names, days, months and languages." },
  CONFUSED_WORDS: { label: "Word choice", tip: "These words look or sound alike. Learn them as a pair with one example sentence each." },
  COLLOCATIONS: { label: "Word partners", tip: "Some words go together (make a mistake, do homework). Learn them as chunks, not single words." },
  STYLE: { label: "Style", tip: "Not wrong, but it could sound more natural. Try a shorter or more precise expression." },
  REDUNDANCY: { label: "Repetition", tip: "You are saying the same thing twice. Remove the extra words." },
  SEMANTICS: { label: "Meaning", tip: "This may not mean what you want. Check dates, numbers and logic." },
  TYPOGRAPHY: { label: "Typing", tip: "Check spaces and symbols: one space after a full stop, no space before a comma." },
};

/** LanguageTool files capital-letter problems under TYPOS; show them as capital letters. */
export function kindOf(i: Pick<WritingIssue, "category" | "message">) {
  return /uppercase|capital/i.test(i.message) ? "CASING" : i.category;
}

export function helpFor(category: string) {
  return CATEGORY_HELP[category] ??{ label: "Other", tip: "Read the sentence aloud. If it sounds strange, try writing it in a simpler way." };
}

import type { Level } from "./types";
import { WORDS } from "./content";
import dict from "@/content/dictionary.json";
import a1 from "@/content/books/a1-omar.json";
import a2 from "@/content/books/a2-cat.json";
import b1 from "@/content/books/b1-train.json";
import b2 from "@/content/books/b2-interview.json";
import c1 from "@/content/books/c1-bookshop.json";
import c2 from "@/content/books/c2-translator.json";
import a1b from "@/content/books/a1-birthday.json";
import a2b from "@/content/books/a2-match.json";
import b1b from "@/content/books/b1-phone.json";
import b2b from "@/content/books/b2-rooftop.json";
import c1b from "@/content/books/c1-nightshift.json";
import c2b from "@/content/books/c2-inventory.json";

export interface Paragraph {
  en: string;
  ar?: string;
}
export interface Book {
  id: string;
  title: string;
  level: Level;
  emoji: string;
  blurb: string;
  chapters: { title: string; paragraphs: Paragraph[] }[];
  questions: { q: string; options: string[]; answer: number }[];
  /** Words and phrases with their meaning in this story: [Arabic, English definition] */
  glossary: Record<string, [string, string]>;
}

export const BOOKS: Book[] = [a1, a1b, a2, a2b, b1, b1b, b2, b2b, c1, c1b, c2, c2b] as unknown as Book[];

export function findBook(id: string) {
  return BOOKS.find((b) => b.id === id) ?? null;
}

export function wordCount(b: Book) {
  return b.chapters.reduce((n, c) => n + c.paragraphs.reduce((m, p) => m + p.en.split(/\s+/).length, 0), 0);
}

const DICT = (dict as { words: Record<string, string>; forms: Record<string, string> }).words;
const FORMS = (dict as { words: Record<string, string>; forms: Record<string, string> }).forms;
const CATALOG = new Map(WORDS.map((w) => [w.key, w]));

/** Possible dictionary forms of a word as it appears in a text: "studies" → studies, study… */
export function candidates(raw: string): string[] {
  const w = raw.toLowerCase().replace(/[’]/g, "'").replace(/'s$/, "");
  const out = [w];
  if (FORMS[w]) out.push(FORMS[w]);
  const add = (s: string) => s.length > 1 && !out.includes(s) && out.push(s);
  if (w.endsWith("ies") || w.endsWith("ied")) add(w.slice(0, -3) + "y");
  if (w.endsWith("es")) add(w.slice(0, -2));
  if (w.endsWith("s") && !w.endsWith("ss")) add(w.slice(0, -1));
  if (w.endsWith("ed")) {
    add(w.slice(0, -2));
    add(w.slice(0, -1));
    if (/(.)\1ed$/.test(w)) add(w.slice(0, -3));
  }
  if (w.endsWith("ing")) {
    add(w.slice(0, -3));
    add(w.slice(0, -3) + "e");
    if (/(.)\1ing$/.test(w)) add(w.slice(0, -4));
  }
  if (w.endsWith("er")) add(w.slice(0, -2));
  if (w.endsWith("est")) add(w.slice(0, -3));
  if (w.endsWith("ly")) add(w.slice(0, -2));
  for (const c of [...out]) if (FORMS[c]) add(FORMS[c]);
  return out;
}

export interface Meaning {
  head: string; // dictionary form, used as the key in the review list
  ar: string;
  def: string;
}

/** Meaning of a word or phrase in this book: story glossary first, then course words, then the general dictionary. */
export function lookup(raw: string, book: Book): Meaning | null {
  const phrase = raw.toLowerCase();
  if (book.glossary[phrase]) return { head: phrase, ar: book.glossary[phrase][0], def: book.glossary[phrase][1] };
  const cs = candidates(raw);
  for (const c of cs) if (book.glossary[c]) return { head: c, ar: book.glossary[c][0], def: book.glossary[c][1] };
  for (const c of cs) {
    const w = CATALOG.get(c);
    if (w) return { head: c, ar: w.ar, def: w.def };
  }
  for (const c of cs) if (DICT[c]) return { head: c, ar: DICT[c], def: "" };
  return null;
}

export type Token = { text: string; word: boolean };

/** Splits a paragraph into words, glossary phrases and the text between them. */
export function tokenize(text: string, book: Book): Token[] {
  const phrases = Object.keys(book.glossary)
    .filter((k) => k.includes(" "))
    .sort((a, b) => b.length - a.length);
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const phraseRe = phrases.map((p) => p.split(" ").map(escape).join("\\s+"));
  const re = new RegExp([...phraseRe.map((p) => `\\b${p}\\b`), "[A-Za-zÀ-ÿ]+(?:['’-][A-Za-zÀ-ÿ]+)*"].join("|"), "gi");
  const out: Token[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index), word: false });
    out.push({ text: m[0], word: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), word: false });
  return out;
}

/** The sentence around a position, used as the example when a word is saved. */
export function sentenceAround(text: string, phrase: string) {
  const sentences = text.match(/[^.!?]+[.!?"]*/g) ?? [text];
  const low = phrase.toLowerCase();
  return (sentences.find((s) => s.toLowerCase().includes(low)) ?? text).trim();
}

/** Any word a learner saved from a book: rebuilt from the books so the review screens can show it. */
export function bookWord(key: string, lessonId?: string | null) {
  const first = BOOKS.find((b) => `book-${b.id}` === lessonId);
  for (const b of first ? [first, ...BOOKS] : BOOKS) {
    const m = lookup(key, b);
    if (!m || m.head !== key) continue;
    const para = b.chapters.flatMap((c) => c.paragraphs).find((p) => p.en.toLowerCase().includes(key));
    return { en: key, ar: m.ar, def: m.def, example: para ? sentenceAround(para.en, key) : "", key, level: b.level, lessonId: `book-${b.id}`, topic: b.title };
  }
  return null;
}

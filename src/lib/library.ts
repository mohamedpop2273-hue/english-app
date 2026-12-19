import { findListening, UNITS } from "./content";
import type { ChoiceQuestion, Level, Listening, Word } from "./types";

export interface LibraryItem {
  id: string; // "read-a1-u1-l1" or "listen-a1-u1-l1"
  kind: "reading" | "listening";
  level: Level;
  title: string;
  topic: string; // lesson title
  words: number;
  lines: number;
  text?: string;
  listening?: Listening;
  questions: ChoiceQuestion[];
  vocab: Word[];
}

/** The reading texts and listening dialogues from every lesson, as a browsable library. */
export const LIBRARY: LibraryItem[] = UNITS.flatMap((u) =>
  u.lessons.flatMap((l) => {
    const out: LibraryItem[] = [
      {
        id: `read-${l.id}`,
        kind: "reading",
        level: u.level,
        title: l.reading.title,
        topic: l.title_en,
        words: l.reading.text.split(/\s+/).length,
        lines: 0,
        text: l.reading.text,
        questions: l.reading.questions,
        vocab: l.words,
      },
    ];
    const li = findListening(l.id);
    if (li)
      out.push({
        id: `listen-${l.id}`,
        kind: "listening",
        level: u.level,
        title: li.title,
        topic: l.title_en,
        words: 0,
        lines: li.lines.length,
        listening: li,
        questions: li.questions,
        vocab: l.words,
      });
    return out;
  }),
);

export function findItem(id: string) {
  return LIBRARY.find((i) => i.id === id) ?? null;
}

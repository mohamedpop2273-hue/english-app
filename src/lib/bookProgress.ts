// Which chapter each book is on, kept on this device only (a reading bookmark).
const KEY = "english-app-books-v1";
type Saved = Record<string, { chapter: number; finished?: boolean }>;

function read(): Saved {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Saved;
  } catch {
    return {};
  }
}

export function bookmark(id: string) {
  return read()[id] ?? null;
}

export function saveBookmark(id: string, chapter: number, finished = false) {
  try {
    const all = read();
    all[id] = { chapter, finished: finished || all[id]?.finished };
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage blocked (private mode): the book still works, it just won't remember the page.
  }
}

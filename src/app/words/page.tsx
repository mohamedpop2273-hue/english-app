"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { BottomNav } from "@/components/Nav";
import { Ar, Button, ButtonLink, Card, SpeakButton } from "@/components/ui";
import { bookWord } from "@/lib/books";
import { findWord, WORDS, type CatalogWord } from "@/lib/content";
import { LEVELS } from "@/lib/types";
import { today } from "@/lib/progress";
import { addWords } from "@/lib/store";
import { newWordState, type WordState, type WordStatus } from "@/lib/srs";

const STATUS_LABEL: Record<WordStatus | "untracked", string> = {
  new: "New",
  learning: "Learning",
  difficult: "Difficult",
  mastered: "Mastered",
  untracked: "Not in my list",
};
const STATUS_STYLE: Record<WordStatus | "untracked", string> = {
  new: "bg-brand-soft text-brand",
  learning: "bg-gold/15 text-gold",
  difficult: "bg-bad-soft text-bad",
  mastered: "bg-ok-soft text-ok",
  untracked: "bg-line text-muted",
};

type Filter = "mine" | "due" | "favorite" | "difficult" | "mastered" | "all";

function WordRow({ w, s, onAdd, onFav }: { w: CatalogWord; s?: WordState; onAdd: () => Promise<void>; onFav: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const st = s?.status ?? "untracked";
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save. Try again.");
    }
    setBusy(false);
  };
  return (
    <li className="rounded-xl border border-line bg-card">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{w.en}</span>
          <span className="block truncate text-sm text-muted">{w.def}</span>
        </span>
        {s?.favorite && <span aria-label="Favorite">★</span>}
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[st]}`}>{STATUS_LABEL[st]}</span>
      </button>
      {open && (
        <div className="flex flex-col gap-2 border-t border-line px-3 py-3">
          <div className="flex items-center justify-between gap-2">
            <Ar className="text-lg font-bold text-brand">{w.ar}</Ar>
            <SpeakButton text={w.en} />
          </div>
          {w.example && (
            <div className="flex items-center gap-2 rounded-xl bg-brand-soft p-2.5">
              <p className="flex-1 text-sm italic">&ldquo;{w.example}&rdquo;</p>
              <SpeakButton text={w.example} />
            </div>
          )}
          <p className="text-xs text-muted">
            {w.level} · {w.topic}
            {s && s.last_reviewed && ` · next review ${s.due_date <= today() ? "today" : s.due_date}`}
          </p>
          {err && <p role="alert" className="text-sm text-bad">{err}</p>}
          {s ? (
            <Button variant="ghost" disabled={busy} onClick={() => run(onFav)}>
              {s.favorite ? "★ Remove from favorites" : "☆ Add to favorites"}
            </Button>
          ) : (
            <Button variant="ghost" disabled={busy} onClick={() => run(onAdd)}>
              + Add to my review list
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function Words() {
  const { userId, words, wordsError, loadWords, saveWord } = useApp();
  const [filter, setFilter] = useState<Filter>("mine");
  const [q, setQ] = useState("");

  useEffect(() => {
    if (words === null) loadWords();
  }, [words, loadWords]);

  const byKey = useMemo(() => new Map((words ?? []).map((w) => [w.word, w])), [words]);
  const t = today();
  const counts = useMemo(() => {
    const c = { new: 0, learning: 0, difficult: 0, mastered: 0, due: 0 };
    for (const w of words ?? []) {
      c[w.status]++;
      if (w.due_date <= t) c.due++;
    }
    return c;
  }, [words, t]);

  if (wordsError)
    return (
      <div className="py-10">
        <Card className="flex flex-col gap-3">
          <p className="font-bold text-bad">Couldn&apos;t load your words.</p>
          <p className="text-sm text-muted">{wordsError}</p>
          <Button onClick={loadWords}>Try again</Button>
        </Card>
      </div>
    );
  if (!words) return <p className="py-10 text-center text-muted">Loading your words…</p>;

  const query = q.trim().toLowerCase();
  // Words saved from books are not course words: rebuild them from the books.
  const fromBooks = words
    .filter((s) => !findWord(s.word))
    .map((s) => bookWord(s.word, s.lesson_id))
    .filter((w): w is CatalogWord => !!w);
  const shown = [...WORDS, ...fromBooks].filter((w) => {
    const s = byKey.get(w.key);
    if (query && !(`${w.en} ${w.def} ${w.ar} ${w.topic}`.toLowerCase().includes(query))) return false;
    if (filter === "mine") return !!s;
    if (filter === "due") return !!s && s.due_date <= t;
    if (filter === "favorite") return !!s?.favorite;
    if (filter === "difficult") return s?.status === "difficult";
    if (filter === "mastered") return s?.status === "mastered";
    return true;
  });

  const add = async (w: CatalogWord) => {
    if (!userId) return;
    const st = newWordState(w.key, w.ar, w.level, w.lessonId, t);
    await addWords(userId, [st]);
    await loadWords();
  };

  return (
    <div className="flex flex-col gap-4 py-5">
      <h1 className="text-2xl font-extrabold">My words</h1>

      <div className="grid grid-cols-4 gap-2 text-center">
        {(["new", "learning", "difficult", "mastered"] as const).map((k) => (
          <div key={k} className="rounded-xl border border-line bg-card py-2">
            <p className="text-lg font-extrabold tabular-nums">{counts[k]}</p>
            <p className="text-[11px] text-muted">{STATUS_LABEL[k]}</p>
          </div>
        ))}
      </div>

      <Card className="flex flex-col gap-3">
        <p className="font-semibold">
          {counts.due > 0 ? `${counts.due} ${counts.due === 1 ? "word is" : "words are"} due for review today` : "No words due today 🎉"}
        </p>
        <p className="text-sm text-muted">
          Words come back just before you would forget them. Each review moves a word further into the future.
        </p>
        {counts.due > 0 ? (
          <ButtonLink href="/words/review">Review now</ButtonLink>
        ) : words.length > 0 ? (
          <ButtonLink href="/words/review?extra=1" variant="ghost">Practise anyway</ButtonLink>
        ) : (
          <p className="text-sm">Finish a lesson to add its words here.</p>
        )}
      </Card>

      <input
        id="word-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search words, meanings, topics…"
        className="w-full rounded-xl border-2 border-line bg-card px-4 py-3 text-base outline-none focus:border-brand"
      />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Filter words">
        {([
          ["mine", "My list"],
          ["due", "Due"],
          ["favorite", "Favorites"],
          ["difficult", "Difficult"],
          ["mastered", "Mastered"],
          ["all", "All course words"],
        ] as [Filter, string][]).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={filter === k}
            onClick={() => setFilter(k)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold ${filter === k ? "border-brand bg-brand text-white" : "border-line text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Card>
          <p className="text-muted">
            {filter === "mine" && !query ? "Your list is empty. Finish a lesson, or add words from \"All course words\"." : "No words match."}
          </p>
        </Card>
      ) : (
        LEVELS.map((lv) => {
          const list = shown.filter((w) => w.level === lv);
          if (!list.length) return null;
          return (
            <section key={lv} className="flex flex-col gap-2">
              <h2 className="text-sm font-bold text-brand">{lv}</h2>
              <ul className="flex flex-col gap-2">
                {list.map((w) => (
                  <WordRow
                    key={w.key}
                    w={w}
                    s={byKey.get(w.key)}
                    onAdd={() => add(w)}
                    onFav={async () => {
                      const s = byKey.get(w.key)!;
                      await saveWord({ ...s, favorite: !s.favorite });
                    }}
                  />
                ))}
              </ul>
            </section>
          );
        })
      )}
      <p className="text-center text-xs text-muted">
        <Link href="/home" className="underline">Back to lessons</Link>
      </p>
      <BottomNav />
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="placement">
      <Words />
    </Guard>
  );
}

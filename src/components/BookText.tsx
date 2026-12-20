"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "./AppProvider";
import { Ar, Button, Card, SpeakButton } from "./ui";
import { lookup, sentenceAround, tokenize, type Book, type Meaning } from "@/lib/books";
import { today } from "@/lib/progress";
import { newWordState } from "@/lib/srs";
import { addWords } from "@/lib/store";

type Picked = { said: string; m: Meaning | null; sentence: string };

/** Bottom sheet with the meaning of the tapped word and a button to add it to the review list. */
function WordSheet({ p, book, onClose }: { p: Picked; book: Book; onClose: () => void }) {
  const { userId, words, loadWords } = useApp();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inList = !!p.m && !!words?.some((w) => w.word === p.m!.head);
  useEffect(() => {
    if (words === null) loadWords();
  }, [words, loadWords]);

  async function add() {
    if (!userId || !p.m) return;
    setBusy(true);
    setErr(null);
    try {
      await addWords(userId, [newWordState(p.m.head, p.m.ar, book.level, `book-${book.id}`, today())]);
      await loadWords();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save. Try again.");
    }
    setBusy(false);
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md safe-bottom px-4 pb-3" role="dialog" aria-label={`Meaning of ${p.said}`}>
      <Card className="flex flex-col gap-2 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xl font-extrabold">{p.said}</p>
          <SpeakButton text={p.said} />
        </div>
        {p.m ? (
          <>
            {p.m.head !== p.said.toLowerCase().replace(/['’]s$/, "") && <p className="text-sm text-muted">from: <b>{p.m.head}</b></p>}
            <Ar className="text-lg font-bold text-brand">{p.m.ar}</Ar>
            {p.m.def && <p className="text-sm text-muted">{p.m.def}</p>}
          </>
        ) : (
          <p className="text-sm text-muted">No meaning saved for this word yet.</p>
        )}
        <p className="rounded-xl bg-brand-soft p-2 text-sm italic">&ldquo;{p.sentence}&rdquo;</p>
        {err && <p role="alert" className="text-sm text-bad">{err}</p>}
        <div className="flex gap-2">
          {p.m && (inList ? (
            <p className="flex-1 self-center text-sm font-semibold text-ok">✓ In my words</p>
          ) : (
            <Button className="flex-1" disabled={busy || !words} onClick={add}>{busy ? "Saving…" : "+ My words"}</Button>
          ))}
          <Button variant="ghost" className="flex-1" onClick={onClose}>Close</Button>
        </div>
      </Card>
    </div>
  );
}

/** Text where every word can be tapped to see its meaning. */
export function BookText({ text, book, as = "p", className = "" }: { text: string; book: Book; as?: "p" | "h2"; className?: string }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const tokens = useMemo(() => tokenize(text, book), [text, book]);
  const Tag = as;
  return (
    <>
      <Tag className={className}>
        {tokens.map((t, i) =>
          t.word ? (
            <button
              key={i}
              onClick={() => setPicked({ said: t.text, m: lookup(t.text, book), sentence: sentenceAround(text, t.text) })}
              className={`inline rounded px-px text-left hover:bg-brand-soft focus-visible:bg-brand-soft ${picked?.said === t.text ? "bg-brand-soft text-brand" : ""} ${t.text.includes(" ") ? "underline decoration-dotted underline-offset-4" : ""}`}
            >
              {t.text}
            </button>
          ) : (
            <span key={i}>{t.text}</span>
          ),
        )}
      </Tag>
      {picked && <WordSheet p={picked} book={book} onClose={() => setPicked(null)} />}
    </>
  );
}

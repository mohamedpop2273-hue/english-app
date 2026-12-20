"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArabicHelp } from "@/components/Reading";
import { useApp } from "@/components/AppProvider";
import { BookText } from "@/components/BookText";
import { Guard } from "@/components/Guard";
import { ChoiceQuestion } from "@/components/Questions";
import { Button, Card, SpeakButton, StepHeader } from "@/components/ui";
import { findBook } from "@/lib/books";
import { bookmark, saveBookmark } from "@/lib/bookProgress";
import { useActiveTime } from "@/lib/useActiveTime";

function Reader({ id }: { id: string }) {
  const book = findBook(id);
  const router = useRouter();
  const { logStudy } = useApp();
  const activeSeconds = useActiveTime();
  const [ch, setCh] = useState(0);
  const [q, setQ] = useState(-1); // -1 = reading; 0..n = questions after the last chapter
  const [correct, setCorrect] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const m = bookmark(id);
    if (m && !m.finished && book) setCh(Math.min(m.chapter, book.chapters.length - 1));
  }, [id, book]);

  if (!book) return <p className="py-10">Book not found. <Link href="/books" className="text-brand underline">Back to the books</Link></p>;

  const chapters = book.chapters.length;
  const total = chapters + book.questions.length;
  const step = q < 0 ? ch : chapters + q;
  const done = q >= book.questions.length;
  const chapter = book.chapters[ch];

  const go = (n: number) => {
    setCh(n);
    saveBookmark(book.id, n);
    window.scrollTo({ top: 0 });
  };

  async function finish() {
    setBusy(true);
    setErr(null);
    try {
      saveBookmark(book!.id, 0, true);
      await logStudy(activeSeconds());
      router.replace("/books");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save your study time.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 pb-10">
      <StepHeader
        progress={((done ? total : step + 1) / total) * 100}
        closeHref="/books"
        onBack={q > 0 && !done ? () => setQ(q - 1) : q === 0 ? () => setQ(-1) : ch > 0 ? () => go(ch - 1) : undefined}
      />

      {q < 0 && (
        <>
          <div>
            <p className="text-xs font-bold uppercase text-brand">{book.level} · {book.title}</p>
            <p className="text-sm text-muted">Chapter {ch + 1} of {chapters}</p>
          </div>
          <BookText as="h2" text={chapter.title} book={book} className="text-2xl font-extrabold" />
          {ch === 0 && <p className="rounded-xl bg-brand-soft p-3 text-sm">👆 Tap any word to see its meaning.</p>}
          {chapter.paragraphs.map((p, i) => (
            <Card key={`${ch}-${i}`} className="flex flex-col gap-2">
              <div className="flex items-start gap-2">
                <BookText text={p.en} book={book} className="flex-1 text-[17px] leading-8" />
                <SpeakButton text={p.en} label="Listen to this paragraph" />
              </div>
              {p.ar && <ArabicHelp mode="toggle" text={p.ar} className="text-sm text-muted" />}
            </Card>
          ))}
          {ch < chapters - 1 ? (
            <Button onClick={() => go(ch + 1)}>Next chapter →</Button>
          ) : (
            <>
              <Button onClick={() => setQ(0)}>Check my understanding ({book.questions.length} questions)</Button>
              <Button variant="ghost" disabled={busy} onClick={finish}>{busy ? "Saving…" : "Finish the book"}</Button>
            </>
          )}
        </>
      )}

      {q >= 0 && !done && (
        <ChoiceQuestion
          key={q}
          q={book.questions[q].q}
          options={book.questions[q].options}
          answer={book.questions[q].answer}
          onDone={(ok) => {
            if (ok) setCorrect((c) => c + 1);
            setQ(q + 1);
          }}
        />
      )}

      {done && (
        <div className="flex flex-col gap-3 text-center">
          <p className="text-5xl">{book.emoji}</p>
          <p className="text-2xl font-extrabold">You finished the book!</p>
          <p className="text-lg">{correct} / {book.questions.length} correct</p>
          <p className="text-sm text-muted">Words you added are waiting in My words for review.</p>
        </div>
      )}
      {err && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{err}</p>}
      {done && <Button disabled={busy} onClick={finish}>{busy ? "Saving…" : err ? "Try again" : "Finish"}</Button>}
    </div>
  );
}

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return (
    <Guard need="placement">
      <Reader id={id} />
    </Guard>
  );
}

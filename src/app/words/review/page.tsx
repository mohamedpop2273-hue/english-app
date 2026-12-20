"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { Ar, Button, Card, SpeakButton, StepHeader } from "@/components/ui";
import { bookWord } from "@/lib/books";
import { findWord, WORDS } from "@/lib/content";
import { today } from "@/lib/progress";
import { previewInterval, review, type Grade, type WordState } from "@/lib/srs";
import { useActiveTime } from "@/lib/useActiveTime";

const SESSION_MAX = 20;
type Mode = "cards" | "quiz";

const GRADES: { g: Grade; label: string; style: string }[] = [
  { g: "again", label: "Forgot", style: "bg-bad text-white" },
  { g: "hard", label: "Hard", style: "bg-gold text-white" },
  { g: "good", label: "Good", style: "bg-brand text-white" },
  { g: "easy", label: "Easy", style: "bg-ok text-white" },
];

function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

function Review() {
  const { words, wordsError, loadWords, saveWord, logStudy } = useApp();
  const router = useRouter();
  const extra = useSearchParams().get("extra") === "1";
  const t = today();
  const activeSeconds = useActiveTime();
  const [mode, setMode] = useState<Mode | null>(null);
  const [queue, setQueue] = useState<string[] | null>(null);
  const [shown, setShown] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState({ total: 0, remembered: 0 });
  const [finishErr, setFinishErr] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (words === null) loadWords();
  }, [words, loadWords]);

  // Due words first (difficult ones first), or any learnt words for extra practice.
  useEffect(() => {
    if (!words || queue) return;
    const due = words.filter((w) => w.due_date <= t);
    const pool = due.length || !extra ? due : words.filter((w) => w.last_reviewed);
    const order = { difficult: 0, learning: 1, new: 2, mastered: 3 } as const;
    const sorted = (extra && !due.length ? shuffle(pool) : [...pool].sort((a, b) => order[a.status] - order[b.status]));
    setQueue(sorted.slice(0, SESSION_MAX).map((w) => w.word));
  }, [words, queue, t, extra]);

  const current: WordState | undefined = useMemo(
    () => (queue && queue.length ? words?.find((w) => w.word === queue[0]) : undefined),
    [queue, words],
  );
  const info = current ? (findWord(current.word) ?? bookWord(current.word, current.lesson_id)) : null;

  // Quiz options: the right meaning + 3 others from the same level
  const options = useMemo(() => {
    if (!info) return [];
    const others = shuffle(WORDS.filter((w) => w.key !== info.key && w.level === info.level)).slice(0, 3);
    return shuffle([info, ...others]);
  }, [info]);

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
  if (!words || !queue) return <p className="py-10 text-center text-muted">Loading…</p>;

  async function grade(g: Grade) {
    if (!current || busy) return;
    setBusy(true);
    setErr(null);
    try {
      await saveWord(review(current, g, t));
      setDone((d) => ({ total: d.total + 1, remembered: d.remembered + (g === "again" ? 0 : 1) }));
      // "Forgot" cards come back at the end of this session
      setQueue((q) => (q ? (g === "again" ? [...q.slice(1), q[0]] : q.slice(1)) : q));
      setShown(false);
      setPicked(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save. Try again.");
    }
    setBusy(false);
  }

  async function finish() {
    setBusy(true);
    setFinishErr(null);
    try {
      await logStudy(activeSeconds());
      setFinished(true);
    } catch (e) {
      setFinishErr(e instanceof Error ? e.message : "Couldn't save your study time.");
    }
    setBusy(false);
  }

  // ---- Start screen
  if (!mode) {
    return (
      <div className="flex flex-col gap-4 pt-10">
        <h1 className="text-2xl font-extrabold">Word review</h1>
        {queue.length === 0 ? (
          <Card className="flex flex-col gap-3">
            <p className="font-semibold">Nothing to review right now 🎉</p>
            <p className="text-sm text-muted">Come back tomorrow, or finish a new lesson to add words.</p>
            <Button variant="ghost" onClick={() => router.push("/words")}>Back to my words</Button>
          </Card>
        ) : (
          <>
            <p className="text-muted">{queue.length} {queue.length === 1 ? "word" : "words"} in this session. Choose how to practise:</p>
            <Button onClick={() => setMode("cards")}>Flashcards: remember the meaning</Button>
            <Button variant="ghost" onClick={() => setMode("quiz")}>Quiz: choose the meaning</Button>
          </>
        )}
      </div>
    );
  }

  // ---- Summary
  if (!current) {
    return (
      <div className="flex flex-col gap-4 pt-10 text-center">
        <p className="text-5xl">🧠</p>
        <h2 className="text-2xl font-extrabold">Review finished</h2>
        <Card>
          <p className="text-3xl font-extrabold text-brand">{done.remembered} / {done.total}</p>
          <p className="text-sm text-muted">answers remembered (forgotten words were repeated)</p>
        </Card>
        {finishErr && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{finishErr}</p>}
        {finished ? (
          <>
            <p className="font-semibold text-ok">Saved ✓</p>
            <Button onClick={() => router.replace("/words")}>Back to my words</Button>
          </>
        ) : (
          <Button disabled={busy} onClick={finish}>{busy ? "Saving…" : finishErr ? "Try again" : "Save and finish"}</Button>
        )}
      </div>
    );
  }

  const progress = done.total / Math.max(1, done.total + queue.length);
  return (
    <div className="pb-10">
      <StepHeader progress={progress * 100} closeHref="/words" />
      <p className="mb-3 text-sm text-muted">{queue.length} left · {current.status}</p>

      <Card className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-3xl font-extrabold">{info?.en ?? current.word}</p>
          <SpeakButton text={info?.en ?? current.word} />
        </div>
        {info && !shown && mode === "cards" && <p className="text-sm text-muted">Say the meaning to yourself, then check.</p>}

        {mode === "quiz" && info && (
          <div className="flex flex-col gap-2">
            <p className="font-semibold">What does it mean?</p>
            {options.map((o, i) => {
              const right = o.key === info.key;
              const style =
                picked === null ? "border-line" : right ? "border-ok bg-ok-soft" : picked === i ? "border-bad bg-bad-soft" : "border-line opacity-60";
              return (
                <button
                  key={o.key}
                  disabled={picked !== null}
                  onClick={() => {
                    setPicked(i);
                    setShown(true);
                  }}
                  className={`rounded-xl border-2 px-4 py-3 text-left ${style}`}
                >
                  {info.def ? o.def : <Ar inline>{o.ar}</Ar>}
                </button>
              );
            })}
          </div>
        )}

        {shown && info && (
          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <Ar className="text-xl font-bold text-brand">{info.ar}</Ar>
            {info.def && <p>{info.def}</p>}
            {info.example && (
              <div className="flex items-center gap-2 rounded-xl bg-brand-soft p-3">
                <p className="flex-1 italic">&ldquo;{info.example}&rdquo;</p>
                <SpeakButton text={info.example} />
              </div>
            )}
          </div>
        )}
      </Card>

      {err && <p role="alert" className="mt-3 rounded-xl bg-bad-soft p-3 text-sm text-bad">{err}</p>}

      <div className="mt-4">
        {mode === "cards" && !shown && <Button onClick={() => setShown(true)}>Show the answer</Button>}
        {mode === "cards" && shown && (
          <div className="grid grid-cols-4 gap-2">
            {GRADES.map((x) => (
              <button key={x.g} disabled={busy} onClick={() => grade(x.g)} className={`rounded-xl py-3 text-sm font-bold disabled:opacity-50 ${x.style}`}>
                {x.label}
                <span className="block text-[11px] font-medium opacity-80">{previewInterval(current, x.g, t)}</span>
              </button>
            ))}
          </div>
        )}
        {mode === "quiz" && picked !== null && info && (
          <Button disabled={busy} onClick={() => grade(options[picked].key === info.key ? "good" : "again")}>
            {busy ? "Saving…" : "Next"}
          </Button>
        )}
      </div>
      <p className="mt-6 text-center text-xs text-muted">
        <Link href="/words" className="underline">Stop and go back</Link> (reviews so far are saved)
      </p>
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="placement">
      <Suspense fallback={null}>
        <Review />
      </Suspense>
    </Guard>
  );
}

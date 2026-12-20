"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { BottomNav } from "@/components/Nav";
import { ChoiceQuestion, OrderQuestion } from "@/components/Questions";
import { ArabicHelp } from "@/components/Reading";
import { Button, Card, StepHeader } from "@/components/ui";
import { Dictation, ListeningPlayer } from "@/components/Voice";
import { helpMode } from "@/lib/levels";
import { FIX_AFTER, KIND_LABEL, resolveMistake, reviewMistake, type MistakeKind, type MistakeState, type ResolvedMistake } from "@/lib/mistakes";
import { today } from "@/lib/progress";
import { useActiveTime } from "@/lib/useActiveTime";

const SESSION_MAX = 15;

/** Shows the original question again, with the help the learner had in the lesson. */
function Question({ r, onDone }: { r: ResolvedMistake; onDone: (ok: boolean) => void }) {
  const mode = helpMode(r.unit.level);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs font-bold uppercase tracking-wider text-brand">
        {KIND_LABEL[r.kind]} · {r.unit.level} · {r.lesson.title_en}
      </p>
      {r.kind === "read" && (
        <details className="rounded-xl border border-line bg-card p-3 text-sm">
          <summary className="cursor-pointer font-semibold text-brand">Show the text</summary>
          <p className="mt-2 whitespace-pre-line leading-7">{r.lesson.reading.text}</p>
        </details>
      )}
      {r.kind === "listen" && (
        <details className="rounded-xl border border-line bg-card p-3 text-sm" open>
          <summary className="cursor-pointer font-semibold text-brand">Listen</summary>
          <div className="mt-3"><ListeningPlayer title={r.listening.title} lines={r.listening.lines} /></div>
        </details>
      )}
      {r.kind === "ex" && (
        <details className="rounded-xl border border-line bg-card p-3 text-sm">
          <summary className="cursor-pointer font-semibold text-brand">Show the rule: {r.lesson.grammar.title}</summary>
          <p className="mt-2 leading-7">{r.lesson.grammar.explanation_en}</p>
          <ArabicHelp mode={mode === "toggle" ? "toggle" : "ar"} text={r.lesson.grammar.explanation_ar} className="mt-2 text-muted" />
        </details>
      )}
      {(r.kind === "read" || r.kind === "listen" || r.kind === "quiz") && (
        <ChoiceQuestion q={r.q.q} options={r.q.options} answer={r.q.answer} onDone={onDone} />
      )}
      {r.kind === "ex" &&
        (r.ex.type === "choose" ? (
          <ChoiceQuestion q={r.ex.q} options={r.ex.options} answer={r.ex.answer} onDone={onDone} />
        ) : (
          <OrderQuestion q={r.ex.q} words={r.ex.words} answer={r.ex.answer} onDone={onDone} />
        ))}
      {r.kind === "dict" && <Dictation sentence={r.sentence} onDone={onDone} />}
    </div>
  );
}

function Mistakes() {
  const { mistakes, mistakesError, loadMistakes, saveMistake, logStudy } = useApp();
  const activeSeconds = useActiveTime();
  const t = today();
  const [queue, setQueue] = useState<string[] | null>(null);
  const [stats, setStats] = useState({ right: 0, fixed: 0, total: 0 });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (mistakes === null) loadMistakes();
  }, [mistakes, loadMistakes]);

  // Only mistakes whose question still exists in the course
  const open = useMemo(() => (mistakes ?? []).filter((m) => !m.mastered && resolveMistake(m.key)), [mistakes]);
  const due = open.filter((m) => m.due_date <= t);
  const fixed = (mistakes ?? []).filter((m) => m.mastered).length;
  const byKind = useMemo(() => {
    const c: Partial<Record<MistakeKind, number>> = {};
    for (const m of open) {
      const k = m.key.split(":")[1] as MistakeKind;
      c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [open]);

  if (mistakesError)
    return (
      <div className="py-10">
        <Card className="flex flex-col gap-3">
          <p className="font-bold text-bad">Couldn&apos;t load your mistakes.</p>
          <p className="text-sm text-muted">{mistakesError}</p>
          <Button onClick={loadMistakes}>Try again</Button>
        </Card>
      </div>
    );
  if (!mistakes) return <p className="py-10 text-center text-muted">Loading…</p>;

  const current: MistakeState | undefined = queue?.length ? mistakes.find((m) => m.key === queue[0]) : undefined;
  const resolved = current ? resolveMistake(current.key) : null;

  async function answer(ok: boolean) {
    if (!current || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const next = reviewMistake(current, ok, t);
      await saveMistake(next);
      setStats((s) => ({ right: s.right + (ok ? 1 : 0), fixed: s.fixed + (next.mastered ? 1 : 0), total: s.total + 1 }));
      // A wrong answer comes back at the end of this session
      setQueue((q) => (q ? (ok ? q.slice(1) : [...q.slice(1), q[0]]) : q));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save. Try again.");
    }
    setBusy(false);
  }

  async function finish() {
    setBusy(true);
    setErr(null);
    try {
      await logStudy(activeSeconds());
      setFinished(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save your study time.");
    }
    setBusy(false);
  }

  // ---- Session
  if (queue && (current || !finished)) {
    if (current && resolved)
      return (
        <div className="pb-10">
          <StepHeader progress={(stats.total / (stats.total + queue.length)) * 100} closeHref="/mistakes" />
          <p className="mb-3 text-sm text-muted">
            {queue.length} left · right {current.streak} of {FIX_AFTER} times in a row
          </p>
          <Question key={`${current.key}-${stats.total}`} r={resolved} onDone={answer} />
          {err && <p role="alert" className="mt-3 rounded-xl bg-bad-soft p-3 text-sm text-bad">{err}</p>}
        </div>
      );
    return (
      <div className="flex flex-col gap-4 pt-10 text-center">
        <p className="text-5xl">💪</p>
        <h2 className="text-2xl font-extrabold">Session finished</h2>
        <p className="text-muted">{stats.right} right answers out of {stats.total}.</p>
        {stats.fixed > 0 && <p className="font-semibold text-ok">{stats.fixed} {stats.fixed === 1 ? "mistake" : "mistakes"} fixed for good!</p>}
        {err && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{err}</p>}
        <Button disabled={busy} onClick={finish}>{busy ? "Saving…" : err ? "Try again" : "Done"}</Button>
      </div>
    );
  }

  // ---- Overview
  return (
    <div className="flex flex-col gap-4 py-5">
      <h1 className="text-2xl font-extrabold">My mistakes</h1>
      <p className="text-sm text-muted">
        Every question you get wrong is saved here. It comes back after 1, 3 and 7 days. Answer it right {FIX_AFTER} times in a row and it&apos;s fixed.
      </p>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          ["Due now", due.length],
          ["To fix", open.length],
          ["Fixed", fixed],
        ].map(([label, n]) => (
          <div key={label} className="rounded-xl border border-line bg-card py-2">
            <p className="text-lg font-extrabold tabular-nums">{n}</p>
            <p className="text-[11px] text-muted">{label}</p>
          </div>
        ))}
      </div>
      <Card className="flex flex-col gap-3">
        {due.length > 0 ? (
          <>
            <p className="font-semibold">{due.length} {due.length === 1 ? "mistake is" : "mistakes are"} waiting for you</p>
            <Button
              onClick={() => {
                setFinished(false);
                setStats({ right: 0, fixed: 0, total: 0 });
                setQueue(due.slice(0, SESSION_MAX).map((m) => m.key));
              }}
            >
              Fix my mistakes
            </Button>
          </>
        ) : open.length > 0 ? (
          <p className="text-sm">Nothing due right now 🎉 Your next mistakes come back on {open.map((m) => m.due_date).sort()[0]}.</p>
        ) : (
          <p className="text-sm">No mistakes to fix. When you get a question wrong in a lesson, it will appear here.</p>
        )}
      </Card>
      {open.length > 0 && (
        <Card className="flex flex-col gap-1">
          <p className="font-semibold">Where your mistakes are</p>
          {(Object.entries(byKind) as [MistakeKind, number][])
            .sort((a, b) => b[1] - a[1])
            .map(([k, n]) => (
              <div key={k} className="flex justify-between text-sm">
                <span>{KIND_LABEL[k]}</span>
                <span className="text-muted">{n}</span>
              </div>
            ))}
        </Card>
      )}
      <p className="text-center text-xs text-muted"><Link href="/practice" className="underline">Back to practice</Link></p>
      <BottomNav />
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="placement">
      <Mistakes />
    </Guard>
  );
}

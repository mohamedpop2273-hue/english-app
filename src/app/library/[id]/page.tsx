"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { ChoiceQuestion } from "@/components/Questions";
import { ReadingText } from "@/components/Reading";
import { Button, Card, SpeakButton, StepHeader } from "@/components/ui";
import { ListeningPlayer } from "@/components/Voice";
import { helpMode } from "@/lib/levels";
import { findItem } from "@/lib/library";
import { useActiveTime } from "@/lib/useActiveTime";

function Reader({ id }: { id: string }) {
  const item = findItem(id);
  const { logStudy } = useApp();
  const router = useRouter();
  const activeSeconds = useActiveTime();
  const [q, setQ] = useState(-1); // -1 = reading/listening, then question index
  const [correct, setCorrect] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!item) return <p className="py-10">Not found. <Link href="/library" className="text-brand underline">Back to the library</Link></p>;
  const done = q >= item.questions.length;

  async function finish() {
    setBusy(true);
    setErr(null);
    try {
      await logStudy(activeSeconds());
      router.replace("/library");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save your study time.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 pb-10">
      <StepHeader progress={((q + 1) / (item.questions.length + 1)) * 100} closeHref="/library" onBack={q >= 0 && !done ? () => setQ(q - 1) : undefined} />
      <p className="text-xs font-bold uppercase text-brand">{item.level} · {item.kind} · {item.topic}</p>
      {q === -1 && (
        <>
          {item.kind === "reading" ? (
            <Card className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-xl font-extrabold">{item.title}</h1>
                <SpeakButton text={item.text!} label="Listen to the text" />
              </div>
              <ReadingText text={item.text!} words={item.vocab} mode={helpMode(item.level)} />
            </Card>
          ) : (
            <ListeningPlayer title={item.title} lines={item.listening!.lines} />
          )}
          <Button onClick={() => setQ(0)}>Check my understanding ({item.questions.length} questions)</Button>
          <Button variant="ghost" onClick={finish} disabled={busy}>{busy ? "Saving…" : "Finish without questions"}</Button>
        </>
      )}
      {q >= 0 && !done && (
        <ChoiceQuestion
          key={q}
          q={item.questions[q].q}
          options={item.questions[q].options}
          answer={item.questions[q].answer}
          onDone={(ok) => {
            if (ok) setCorrect((c) => c + 1);
            setQ(q + 1);
          }}
        />
      )}
      {done && (
        <div className="flex flex-col gap-3 text-center">
          <p className="text-5xl">📖</p>
          <p className="text-2xl font-extrabold">{correct} / {item.questions.length} correct</p>
          <p className="text-sm text-muted">Library practice counts towards your daily minutes. It does not change your lesson scores.</p>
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

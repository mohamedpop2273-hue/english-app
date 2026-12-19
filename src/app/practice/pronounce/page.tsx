"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { Ar, Button, Card, SpeakButton, StepHeader } from "@/components/ui";
import { RepeatAfterMe } from "@/components/Voice";
import speaking from "@/content/speaking.json";
import { useActiveTime } from "@/lib/useActiveTime";

interface Drill { id: string; title: string; why: string; why_ar: string; pairs: string[][]; sentences: string[] }
const DRILLS = speaking.pronunciation as Drill[];

function DrillPlayer({ d, onExit }: { d: Drill; onExit: () => void }) {
  const { logStudy } = useApp();
  const activeSeconds = useActiveTime();
  const [step, setStep] = useState(0); // 0 = listen to pairs, 1..n = sentences
  const [scores, setScores] = useState<number[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const done = step > d.sentences.length;

  async function finish() {
    setBusy(true);
    setErr(null);
    try {
      await logStudy(activeSeconds());
      onExit();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save your study time.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 pb-10">
      <StepHeader progress={(step / (d.sentences.length + 1)) * 100} closeHref="/practice/pronounce" onBack={step > 0 && !done ? () => setStep(step - 1) : undefined} />
      <h1 className="text-2xl font-extrabold">{d.title}</h1>
      {step === 0 && (
        <>
          <Card className="flex flex-col gap-2">
            <p>{d.why}</p>
            <Ar className="text-sm text-muted">{d.why_ar}</Ar>
          </Card>
          <p className="font-semibold">Listen and compare each pair. Then say both words.</p>
          {d.pairs.map(([a, b]) => (
            <Card key={a} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-xl font-bold">{a} <SpeakButton text={a} /></span>
              <span className="text-muted">vs</span>
              <span className="flex items-center gap-2 text-xl font-bold">{b} <SpeakButton text={b} /></span>
            </Card>
          ))}
          <Button onClick={() => setStep(1)}>Practise sentences</Button>
        </>
      )}
      {step >= 1 && !done && (
        <RepeatAfterMe
          key={step}
          sentence={d.sentences[step - 1]}
          onAttempt={() => {}}
          onDone={(best) => {
            if (best !== null) setScores((s) => [...s, best]);
            setStep(step + 1);
          }}
        />
      )}
      {done && (
        <div className="flex flex-col gap-3 text-center">
          <p className="text-5xl">🗣️</p>
          <p className="text-xl font-extrabold">Drill complete</p>
          {scores.length > 0 && <p className="text-muted">Average: {Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)}/100 (words recognised)</p>}
          {err && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{err}</p>}
          <Button disabled={busy} onClick={finish}>{busy ? "Saving…" : err ? "Try again" : "Finish"}</Button>
        </div>
      )}
    </div>
  );
}

function Pronounce() {
  const [d, setD] = useState<Drill | null>(null);
  if (d) return <DrillPlayer d={d} onExit={() => setD(null)} />;
  return (
    <div className="flex flex-col gap-4 py-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Pronunciation</h1>
        <Link href="/practice" className="text-sm font-semibold text-brand">Back</Link>
      </div>
      <Card className="text-sm text-muted">Sounds that are hard for Arabic speakers. Listen, compare, then say the sentences out loud.</Card>
      {DRILLS.map((x) => (
        <button key={x.id} onClick={() => setD(x)} className="text-left">
          <Card>
            <p className="text-lg font-bold">{x.title}</p>
            <p className="text-sm text-muted">{x.pairs.map((p) => p.join("/")).join(" · ")}</p>
          </Card>
        </button>
      ))}
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="placement">
      <Pronounce />
    </Guard>
  );
}

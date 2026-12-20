"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { recordingSupported, ShadowRecorder } from "@/components/Shadow";
import { Button, Card, StepHeader } from "@/components/ui";
import { speakingSentences, UNITS } from "@/lib/content";
import { LEVELS, type Level } from "@/lib/types";
import { useActiveTime } from "@/lib/useActiveTime";
import speaking from "@/content/speaking.json";

const ROUND = 5;

type Roleplay = { level: Level; turns: { example: string }[] };

function sentencesFor(level: Level): string[] {
  const fromLessons = UNITS.filter((u) => u.level === level).flatMap((u) => u.lessons.flatMap((l) => speakingSentences(l)));
  const fromTalks = (speaking.roleplays as Roleplay[]).filter((r) => r.level === level).flatMap((r) => r.turns.map((t) => t.example));
  return [...new Set([...fromLessons, ...fromTalks])];
}

function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

function Shadow() {
  const { data, logStudy } = useApp();
  const activeSeconds = useActiveTime();
  const [level, setLevel] = useState<Level>(data?.profile.level ?? "A1");
  const [round, setRound] = useState<string[] | null>(null);
  const [i, setI] = useState(0);
  const [close, setClose] = useState(0);
  const [supported, setSupported] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pool = useMemo(() => sentencesFor(level), [level]);
  useEffect(() => setSupported(recordingSupported()), []);

  async function finish() {
    setBusy(true);
    setErr(null);
    try {
      await logStudy(activeSeconds());
      setRound(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save your study time.");
    }
    setBusy(false);
  }

  if (!round)
    return (
      <div className="flex flex-col gap-4 py-5">
        <Link href="/practice" className="text-sm text-brand underline">← Practice</Link>
        <h1 className="text-2xl font-extrabold">Record and compare</h1>
        <Card className="flex flex-col gap-2 text-[15px]">
          <p>1. 🔊 Listen to the sentence.</p>
          <p>2. 🎙️ Record yourself saying it the same way.</p>
          <p>3. 🔁 Play both and compare: the sounds, the stress, the rhythm.</p>
          <p lang="ar" dir="rtl" className="text-sm text-muted">اسمع الجملة، وسجّل صوتك وإنت بتقولها بنفس الطريقة، وبعدين اسمع الاتنين ورا بعض وقارن.</p>
        </Card>
        {!supported && (
          <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">
            This browser can&apos;t record audio. Please use Chrome, Edge or Safari (iOS 14.3 or newer).
          </p>
        )}
        <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="Level">
          {LEVELS.map((l) => (
            <button key={l} role="tab" aria-selected={level === l} onClick={() => setLevel(l)} className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold ${level === l ? "border-brand bg-brand text-white" : "border-line text-muted"}`}>{l}</button>
          ))}
        </div>
        <p className="text-sm text-muted">{pool.length} sentences at {level}. Each round has {ROUND}.</p>
        <Button
          disabled={!supported || !pool.length}
          onClick={() => {
            setRound(shuffle(pool).slice(0, ROUND));
            setI(0);
            setClose(0);
          }}
        >
          Start a round
        </Button>
      </div>
    );

  const done = i >= round.length;
  return (
    <div className="flex flex-col gap-4 pb-10">
      <StepHeader progress={(i / round.length) * 100} closeHref="/practice" onBack={undefined} />
      {!done ? (
        <>
          <p className="text-xs font-bold uppercase tracking-wider text-brand">Sentence {i + 1} / {round.length} · {level}</p>
          <Card><p className="text-2xl font-bold leading-snug">{round[i]}</p></Card>
          <ShadowRecorder
            key={i}
            sentence={round[i]}
            onRated={(ok) => {
              if (ok) setClose((c) => c + 1);
              setI(i + 1);
            }}
          />
        </>
      ) : (
        <div className="flex flex-col gap-3 pt-6 text-center">
          <p className="text-5xl">🎙️</p>
          <h2 className="text-2xl font-extrabold">Round finished</h2>
          <p className="text-muted">You felt close on {close} of {round.length} sentences.</p>
          <p className="text-sm text-muted">Tip: say each sentence 3 times before you record. Copy the music of the sentence, not just the words.</p>
          {err && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{err}</p>}
          <Button disabled={busy} onClick={finish}>{busy ? "Saving…" : err ? "Try again" : "Finish"}</Button>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="placement">
      <Shadow />
    </Guard>
  );
}

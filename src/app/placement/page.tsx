"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { Ar, Button, Card, ProgressBar, StepHeader } from "@/components/ui";
import { LEVEL_INFO } from "@/lib/levels";
import { PLACEMENT, scorePlacement } from "@/lib/placement";
import type { PlacementResult } from "@/lib/types";

const SKILL_LABEL = { grammar: "Grammar", vocabulary: "Vocabulary", reading: "Reading" } as const;

function Placement() {
  const { finishPlacement, data } = useApp();
  const router = useRouter();
  const [stage, setStage] = useState<"intro" | "test" | "result">("intro");
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (stage === "intro")
    return (
      <div className="flex min-h-dvh flex-col gap-5 py-10">
        <h1 className="text-3xl font-extrabold">Placement test</h1>
        <Card className="flex flex-col gap-2">
          <p>{PLACEMENT.length} questions · about 12 minutes</p>
          <p className="text-muted text-[15px]">
            Questions start easy and get harder. If you don&apos;t know an answer, just make your best guess. It&apos;s fine!
          </p>
          <Ar className="text-sm text-muted">
            الأسئلة بتبدأ سهلة وبتصعب واحدة واحدة. لو مش عارف الإجابة اختار أقرب حاجة، عادي خالص.
          </Ar>
        </Card>
        <Button onClick={() => setStage("test")} className="mt-auto">Start the test</Button>
        {data?.placement && (
          <Button variant="ghost" onClick={() => router.replace("/home")}>Back</Button>
        )}
      </div>
    );

  if (stage === "test") {
    const q = PLACEMENT[i];
    return (
      <div className="pb-10">
        <StepHeader
          progress={(i / PLACEMENT.length) * 100}
          closeHref={data?.placement ? "/home" : "/welcome"}
          onBack={i > 0 ? () => setI(i - 1) : undefined}
        />
        <p className="mb-3 text-sm text-muted">Question {i + 1} of {PLACEMENT.length}</p>
        <BlindQuestion
          key={i}
          q={q.q}
          passage={q.passage}
          options={q.options}
          initial={answers[i]}
          last={i + 1 === PLACEMENT.length}
          onPick={(picked) => {
            const next = [...answers];
            next[i] = picked;
            setAnswers(next);
            if (i + 1 < PLACEMENT.length) setI(i + 1);
            else {
              setResult(scorePlacement(next));
              setStage("result");
            }
          }}
        />
      </div>
    );
  }

  // result
  const r = result!;
  const info = LEVEL_INFO[r.level];
  const skills = Object.entries(r.scores_per_skill) as [keyof typeof SKILL_LABEL, number][];
  const best = [...skills].sort((a, b) => b[1] - a[1])[0];
  const worst = [...skills].sort((a, b) => a[1] - b[1])[0];

  return (
    <div className="flex min-h-dvh flex-col gap-5 py-10">
      <div className="text-center">
        <p className="text-muted">Your level</p>
        <div className="mx-auto my-3 flex h-28 w-28 items-center justify-center rounded-full bg-brand text-5xl font-extrabold text-white shadow-lg">
          {r.level}
        </div>
        <h1 className="text-2xl font-extrabold">{info.en}</h1>
        <Ar className="text-center! text-muted">{info.ar}</Ar>
      </div>
      <Card className="flex flex-col gap-2">
        <p className="font-semibold">At the end of this level you can:</p>
        <p className="text-[15px]">{info.canDo}</p>
        <Ar className="text-sm text-muted">{info.canDoAr}</Ar>
      </Card>
      <Card className="flex flex-col gap-3">
        <p className="font-semibold">Your skills</p>
        {skills.map(([s, v]) => (
          <div key={s}>
            <div className="flex justify-between text-sm"><span>{SKILL_LABEL[s]}</span><span className="text-muted">{v}%</span></div>
            <ProgressBar value={v} className="mt-1" />
          </div>
        ))}
        <p className="text-sm text-muted">
          Strongest: <b className="text-ink">{SKILL_LABEL[best[0]]}</b> · Needs work: <b className="text-ink">{SKILL_LABEL[worst[0]]}</b>
        </p>
      </Card>
      {err && (
        <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">
          Your result isn&apos;t saved yet. {err}
        </p>
      )}
      <Button
        disabled={saving}
        className={err ? "" : "mt-auto"}
        onClick={async () => {
          if (saving) return;
          setSaving(true);
          setErr(null);
          try {
            await finishPlacement(r);
            router.replace("/home");
          } catch (e) {
            setErr(e instanceof Error ? e.message : "Could not save. Please try again.");
            setSaving(false);
          }
        }}
      >
        {saving ? "Saving…" : err ? "Try again" : `Start learning at ${r.level}`}
      </Button>
    </div>
  );
}

/** Placement questions don't reveal the right answer: pick, then Next. */
function BlindQuestion({
  q,
  passage,
  options,
  initial,
  last,
  onPick,
}: {
  q: string;
  passage?: string;
  options: string[];
  initial?: number;
  last: boolean;
  onPick: (i: number) => void;
}) {
  // When coming Back to a question, show the answer picked before
  const [sel, setSel] = useState<number | null>(initial ?? null);
  return (
    <div className="flex flex-col gap-4">
      {passage && <div className="rounded-xl bg-brand-soft p-4 text-[15px] leading-relaxed">{passage}</div>}
      <h2 className="text-xl font-bold leading-snug">{q}</h2>
      <div className="flex flex-col gap-2.5">
        {options.map((o, idx) => (
          <button
            key={idx}
            onClick={() => setSel(idx)}
            className={`w-full rounded-xl border-2 px-4 py-3.5 text-left text-base font-medium transition ${
              sel === idx ? "border-brand bg-brand-soft" : "border-line bg-card"
            }`}
          >
            {o}
          </button>
        ))}
      </div>
      <Button disabled={sel === null} onClick={() => sel !== null && onPick(sel)}>
        {last ? "See my level" : "Next"}
      </Button>
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="name">
      <Placement />
    </Guard>
  );
}

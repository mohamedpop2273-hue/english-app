"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { ChoiceQuestion } from "@/components/Questions";
import { Button, Card, StepHeader } from "@/components/ui";
import { findUnit, PASS_SCORE, reviewId, reviewStatus, UNITS } from "@/lib/content";
import type { ChoiceQuestion as CQ } from "@/lib/types";

const COUNT = 10;

function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

function Review({ unitId }: { unitId: string }) {
  const unit = findUnit(unitId);
  const { data, completeLesson } = useApp();
  const router = useRouter();
  // Mixed quiz: 2 questions from each lesson (quiz + reading), shuffled.
  const questions = useMemo<CQ[]>(() => {
    if (!unit) return [];
    const picked = unit.lessons.flatMap((l) => shuffle([...l.quiz, ...l.reading.questions]).slice(0, 2));
    return shuffle(picked).slice(0, COUNT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId]);
  const [idx, setIdx] = useState(-1);
  const [correct, setCorrect] = useState(0);
  const [saving, setSaving] = useState(false);
  const started = useRef(Date.now());

  if (!unit || !data) return <p className="py-10">Unit not found. <Link href="/home" className="text-brand underline">Back</Link></p>;
  if (reviewStatus(unit, data.progress) === "locked")
    return (
      <div className="py-10 flex flex-col gap-4">
        <p>Finish all 5 lessons of this unit first.</p>
        <Link href="/home" className="text-brand underline">Back home</Link>
      </div>
    );

  const done = idx >= questions.length;
  const score = Math.round((correct / questions.length) * 100);
  const passed = score >= PASS_SCORE;
  const nextUnit = UNITS[UNITS.findIndex((u) => u.id === unit.id) + 1];

  return (
    <div className="pb-10">
      <StepHeader progress={done ? 100 : (Math.max(0, idx) / questions.length) * 100} />

      {idx === -1 && (
        <div className="flex flex-col gap-4 pt-10 text-center">
          <p className="text-5xl">⭐</p>
          <h1 className="text-2xl font-extrabold">Unit review: {unit.title_en}</h1>
          <p className="text-muted">{COUNT} mixed questions from all 5 lessons. Score {PASS_SCORE}% or more to pass.</p>
          <Button onClick={() => setIdx(0)}>Start</Button>
        </div>
      )}

      {idx >= 0 && !done && (
        <div className="pt-2">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-brand">Question {idx + 1} / {questions.length}</p>
          <ChoiceQuestion
            key={idx}
            q={questions[idx].q}
            options={questions[idx].options}
            answer={questions[idx].answer}
            onDone={(ok) => {
              if (ok) setCorrect((c) => c + 1);
              setIdx((i) => i + 1);
            }}
          />
        </div>
      )}

      {done && (
        <div className="flex flex-col gap-4 pt-10 text-center">
          <p className="text-6xl">{passed ? "🏆" : "💪"}</p>
          <h2 className="text-3xl font-extrabold">{passed ? "Unit passed!" : "Almost there"}</h2>
          <Card>
            <p className="text-4xl font-extrabold text-brand">{score}%</p>
            <p className="text-sm text-muted">{correct} / {questions.length} correct · pass mark {PASS_SCORE}%</p>
            {passed && nextUnit && <p className="mt-2 font-semibold">You unlocked {nextUnit.level}: {nextUnit.title_en} 🔓</p>}
            {!passed && <p className="mt-2 text-muted">Review the lessons and try again. You can do it!</p>}
          </Card>
          <Button
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              const minutes = Math.max(1, Math.round((Date.now() - started.current) / 60000));
              await completeLesson(reviewId(unit.id), score, minutes, passed ? 20 : 5);
              router.replace("/home");
            }}
          >
            {saving ? "Saving…" : "Continue"}
          </Button>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  const { unitId } = useParams<{ unitId: string }>();
  return (
    <Guard need="placement">
      <Review unitId={unitId} />
    </Guard>
  );
}

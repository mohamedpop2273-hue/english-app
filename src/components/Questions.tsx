"use client";

import { useMemo, useState } from "react";
import { Button } from "./ui";

/** Detects Arabic text so options like "مامته" render right-to-left. */
function dirOf(s: string) {
  return /[؀-ۿ]/.test(s) ? "rtl" : "ltr";
}

export function ChoiceQuestion({
  q,
  options,
  answer,
  passage,
  onDone,
}: {
  q: string;
  options: string[];
  answer: number;
  passage?: string;
  onDone: (correct: boolean) => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
  const correct = picked === answer;

  return (
    <div className="flex flex-col gap-4">
      {passage && (
        <div className="rounded-xl bg-brand-soft p-4 text-[15px] leading-relaxed">{passage}</div>
      )}
      <h2 className="text-xl font-bold leading-snug" dir={dirOf(q)}>{q}</h2>
      <div className="flex flex-col gap-2.5">
        {options.map((o, i) => {
          let style = "border-line bg-card";
          if (answered && i === answer) style = "border-ok bg-ok-soft";
          else if (answered && i === picked) style = "border-bad bg-bad-soft";
          return (
            <button
              key={i}
              disabled={answered}
              onClick={() => setPicked(i)}
              dir={dirOf(o)}
              className={`w-full rounded-xl border-2 px-4 py-3.5 text-left text-base font-medium transition active:scale-[0.99] ${style} ${dirOf(o) === "rtl" ? "text-right ar-inline" : ""}`}
            >
              {o}
            </button>
          );
        })}
      </div>
      {answered && (
        <Feedback correct={correct} right={options[answer]} onNext={() => { onDone(correct); setPicked(null); }} />
      )}
    </div>
  );
}

function normalise(s: string) {
  return s.toLowerCase().replace(/[.,!?'’"]/g, "").replace(/\s+/g, " ").trim();
}

export function OrderQuestion({
  q,
  words,
  answer,
  onDone,
}: {
  q: string;
  words: string[];
  answer: string;
  onDone: (correct: boolean) => void;
}) {
  const pool = useMemo(() => words.map((w, i) => ({ w, i })), [words]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const sentence = chosen.map((i) => words[i]).join(" ");
  const correct = normalise(sentence) === normalise(answer);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-bold">{q}</h2>
      <div className="min-h-16 rounded-xl border-2 border-dashed border-line bg-card p-3 flex flex-wrap gap-2">
        {chosen.length === 0 && <span className="text-muted">Tap the words below…</span>}
        {chosen.map((i) => (
          <button
            key={i}
            disabled={checked}
            onClick={() => setChosen(chosen.filter((x) => x !== i))}
            className="rounded-lg bg-brand text-white px-3 py-2 font-medium"
          >
            {words[i]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {pool.filter((p) => !chosen.includes(p.i)).map((p) => (
          <button
            key={p.i}
            disabled={checked}
            onClick={() => setChosen([...chosen, p.i])}
            className="rounded-lg border-2 border-line bg-card px-3 py-2 font-medium active:scale-95"
          >
            {p.w}
          </button>
        ))}
      </div>
      {!checked ? (
        <Button disabled={chosen.length !== words.length} onClick={() => setChecked(true)}>
          Check
        </Button>
      ) : (
        <Feedback correct={correct} right={answer} onNext={() => { onDone(correct); setChosen([]); setChecked(false); }} />
      )}
    </div>
  );
}

function Feedback({ correct, right, onNext }: { correct: boolean; right: string; onNext: () => void }) {
  return (
    <div className={`rounded-xl p-4 ${correct ? "bg-ok-soft" : "bg-bad-soft"}`}>
      <p className={`font-bold ${correct ? "text-ok" : "text-bad"}`}>{correct ? "Correct! 🎉" : "Not quite."}</p>
      {!correct && (
        <p className="mt-1 text-sm">
          Correct answer: <b dir={dirOf(right)}>{right}</b>
        </p>
      )}
      <Button className="mt-3" variant={correct ? "ok" : "bad"} onClick={onNext}>
        Continue
      </Button>
    </div>
  );
}

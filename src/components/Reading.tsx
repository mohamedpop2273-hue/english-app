"use client";

import { useMemo, useState } from "react";
import type { HelpMode } from "@/lib/levels";
import type { Word } from "@/lib/types";
import { Ar, Button, Card, SpeakButton } from "./ui";

/** Shows Arabic according to the level: always (A1/A2) or behind a "Show Arabic" button (B1+). */
export function ArabicHelp({ mode, text, className = "" }: { mode: HelpMode; text: string; className?: string }) {
  const [show, setShow] = useState(false);
  if (mode !== "toggle") return <Ar className={className}>{text}</Ar>;
  return show ? (
    <Ar className={className}>{text}</Ar>
  ) : (
    <button onClick={() => setShow(true)} className="self-start text-sm font-semibold text-brand underline underline-offset-4">
      Show Arabic
    </button>
  );
}

/** Reading text where lesson words are highlighted; tap one to see its meaning. */
export function ReadingText({ text, words, mode }: { text: string; words: Word[]; mode: HelpMode }) {
  const [open, setOpen] = useState<Word | null>(null);
  const parts = useMemo(() => {
    if (!words.length) return [{ t: text }] as { t: string; w?: Word }[];
    const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Match word forms too: apply → applied/applies, like → liked, wake up → wakes up.
    const pattern = (en: string) => {
      const [first, ...rest] = en.split(" ");
      const stem = first.length >= 4 ? first.replace(/(e|y)$/, "") : first;
      const head = stem === first ? `${escape(stem)}(?:s|es|d|ed|ing)?` : `${escape(stem)}(?:e|y|s|es|d|ed|ied|ies|ing|ying)`;
      return [head, ...rest.map(escape)].join("\\s+");
    };
    const sorted = [...words].sort((a, b) => b.en.length - a.en.length);
    const re = new RegExp(sorted.map((w) => `\\b(${pattern(w.en)})\\b`).join("|"), "gi");
    const out: { t: string; w?: Word }[] = [];
    let last = 0;
    for (const m of text.matchAll(re)) {
      if (m.index! > last) out.push({ t: text.slice(last, m.index) });
      const gi = m.slice(1).findIndex((g) => g !== undefined);
      out.push({ t: m[0], w: sorted[gi] });
      last = m.index! + m[0].length;
    }
    out.push({ t: text.slice(last) });
    return out;
  }, [text, words]);

  return (
    <>
      <p className="whitespace-pre-line text-[17px] leading-8">
        {parts.map((p, i) =>
          p.w ? (
            <button
              key={i}
              onClick={() => setOpen(p.w!)}
              className="rounded bg-brand-soft px-0.5 font-semibold text-brand underline decoration-dotted underline-offset-4"
            >
              {p.t}
            </button>
          ) : (
            <span key={i}>{p.t}</span>
          ),
        )}
      </p>
      {open && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md safe-bottom px-4" role="dialog">
          <Card className="shadow-2xl">
            <div className="flex items-center justify-between">
              <p className="text-xl font-extrabold">{open.en}</p>
              <SpeakButton text={open.en} />
            </div>
            <p className="mt-1 text-muted">{open.def}</p>
            {mode !== "toggle" ? <Ar className="mt-1 text-lg font-bold text-brand">{open.ar}</Ar> : <ArabicHelp mode={mode} text={open.ar} className="mt-1 text-lg font-bold text-brand" />}
            <Button variant="ghost" className="mt-3" onClick={() => setOpen(null)}>Close</Button>
          </Card>
        </div>
      )}
    </>
  );
}

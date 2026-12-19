"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { ChoiceQuestion, OrderQuestion } from "@/components/Questions";
import { Ar, Button, Card, SpeakButton, StepHeader } from "@/components/ui";
import { Dictation, ListeningPlayer, RepeatAfterMe } from "@/components/Voice";
import { findLesson, findListening, speakingSentences } from "@/lib/content";
import { helpMode, HelpMode } from "@/lib/levels";
import { newId, scoreOf, today, xpFor } from "@/lib/progress";
import { useActiveTime } from "@/lib/useActiveTime";
import type { Activity, AttemptResult, ChoiceQuestion as CQ, GrammarExercise, Lesson, Listening, SpeakingTry, Word } from "@/lib/types";

type Screen =
  | { kind: "intro" }
  | { kind: "word"; w: Word; i: number }
  | { kind: "text" }
  | { kind: "readQ"; q: CQ; i: number }
  | { kind: "listen"; l: Listening }
  | { kind: "listenQ"; q: CQ; i: number; n: number }
  | { kind: "dictation"; sentence: string; i: number; n: number }
  | { kind: "grammar" }
  | { kind: "ex"; ex: GrammarExercise; i: number }
  | { kind: "speak"; sentence: string; i: number; n: number }
  | { kind: "quizIntro" }
  | { kind: "quiz"; q: CQ; i: number }
  | { kind: "done" };

function buildScreens(l: Lesson, listening: Listening | null): Screen[] {
  const speak = speakingSentences(l);
  return [
    { kind: "intro" },
    ...l.words.map((w, i) => ({ kind: "word" as const, w, i })),
    { kind: "text" },
    ...l.reading.questions.map((q, i) => ({ kind: "readQ" as const, q, i })),
    ...(listening
      ? [
          { kind: "listen" as const, l: listening },
          ...listening.questions.map((q, i) => ({ kind: "listenQ" as const, q, i, n: listening.questions.length })),
          ...listening.dictation.map((sentence, i) => ({ kind: "dictation" as const, sentence, i, n: listening.dictation.length })),
        ]
      : []),
    { kind: "grammar" },
    ...l.grammar.exercises.map((ex, i) => ({ kind: "ex" as const, ex, i })),
    ...speak.map((sentence, i) => ({ kind: "speak" as const, sentence, i, n: speak.length })),
    { kind: "quizIntro" },
    ...l.quiz.map((q, i) => ({ kind: "quiz" as const, q, i })),
    { kind: "done" },
  ];
}

function SectionTag({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 text-xs font-bold uppercase tracking-wider text-brand">{children}</p>;
}

/** Shows Arabic according to the level: always (A1/A2) or behind a "Show Arabic" button (B1+). */
function ArabicHelp({ mode, text, className = "" }: { mode: HelpMode; text: string; className?: string }) {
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

function WordCard({ w, mode }: { w: Word; mode: HelpMode }) {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-3xl font-extrabold">{w.en}</p>
        <SpeakButton text={w.en} />
      </div>
      {mode === "ar" && <Ar className="text-2xl font-bold text-brand">{w.ar}</Ar>}
      {mode === "both" && (
        <>
          <Ar className="text-xl font-bold text-brand">{w.ar}</Ar>
          <p className="text-muted">{w.def}</p>
        </>
      )}
      {mode === "toggle" && (
        <>
          <p className="text-lg">{w.def}</p>
          <ArabicHelp mode={mode} text={w.ar} className="text-lg font-bold text-brand" />
        </>
      )}
      <div className="flex items-center gap-2 rounded-xl bg-brand-soft p-3">
        <p className="flex-1 italic">&ldquo;{w.example}&rdquo;</p>
        <SpeakButton text={w.example} />
      </div>
    </Card>
  );
}

/** Reading text where lesson words are highlighted; tap one to see its meaning. */
function ReadingText({ text, words, mode }: { text: string; words: Word[]; mode: HelpMode }) {
  const [open, setOpen] = useState<Word | null>(null);
  const parts = useMemo(() => {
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

function GrammarExplain({ g, mode }: { g: Lesson["grammar"]; mode: HelpMode }) {
  const [showEn, setShowEn] = useState(false);
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-xl font-extrabold">{g.title}</h2>
      {mode === "ar" && (
        <>
          <Ar className="text-[16px]">{g.explanation_ar}</Ar>
          {showEn ? (
            <p className="text-[15px] text-muted">{g.explanation_en}</p>
          ) : (
            <button onClick={() => setShowEn(true)} className="self-start text-sm font-semibold text-brand underline underline-offset-4">
              Show in English
            </button>
          )}
        </>
      )}
      {mode === "both" && (
        <>
          <p className="text-[16px] leading-relaxed">{g.explanation_en}</p>
          <Ar className="text-[15px] text-muted border-t border-line pt-3">{g.explanation_ar}</Ar>
        </>
      )}
      {mode === "toggle" && (
        <>
          <p className="text-[16px] leading-relaxed">{g.explanation_en}</p>
          <ArabicHelp mode={mode} text={g.explanation_ar} className="text-[15px] text-muted border-t border-line pt-3" />
        </>
      )}
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold text-muted">Examples</p>
        {g.examples.map((e) => (
          <div key={e} className="flex items-center gap-2 rounded-xl bg-brand-soft p-3">
            <p className="flex-1 font-medium">{e}</p>
            <SpeakButton text={e} />
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Which skill a graded screen belongs to (stored with each answer). */
const ACTIVITY: Partial<Record<Screen["kind"], Activity>> = {
  readQ: "reading",
  listenQ: "listening",
  dictation: "dictation",
  ex: "grammar",
  quiz: "quiz",
  speak: "speaking",
};

function LessonPlayer({ id }: { id: string }) {
  const found = findLesson(id);
  const { completeLesson } = useApp();
  const router = useRouter();
  const listening = findListening(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const screens = useMemo(() => (found ? buildScreens(found.lesson, listening) : []), [id]);
  const [idx, setIdx] = useState(0);
  // Results are stored per screen, so going Back and answering again replaces the old answer.
  const [results, setResults] = useState<Record<number, { ok: boolean; secs: number }>>({});
  const [spokenBy, setSpokenBy] = useState<Record<number, number>>({}); // best score per speaking screen
  const [tries, setTries] = useState<SpeakingTry[]>([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const activeSeconds = useActiveTime();
  const shownAt = useRef(0);
  // One id per finished lesson: retrying a failed save can never add XP twice.
  const completionId = useRef(newId());

  useEffect(() => {
    shownAt.current = activeSeconds();
  }, [idx, activeSeconds]);

  if (!found)
    return (
      <div className="py-10">
        <p>Lesson not found.</p>
        <Link href="/home" className="text-brand underline">Back home</Link>
      </div>
    );

  const { unit, lesson } = found;
  const mode = helpMode(unit.level);
  const s = screens[idx];
  const total =
    lesson.reading.questions.length +
    (listening ? listening.questions.length + listening.dictation.length : 0) +
    lesson.grammar.exercises.length +
    lesson.quiz.length;
  const next = () => setIdx((i) => i + 1);
  const back = () => setIdx((i) => Math.max(0, i - 1));
  const answered = (ok: boolean) => {
    setResults((r) => ({ ...r, [idx]: { ok, secs: activeSeconds() - shownAt.current } }));
    next();
  };

  // Every answer, tagged with its skill and position (sent to the database with the lesson).
  const attempts: AttemptResult[] = [
    ...Object.entries(results).map(([k, r]) => {
      const sc = screens[Number(k)] as Extract<Screen, { i: number }>;
      return { activity: ACTIVITY[sc.kind]!, item: sc.i, correct: r.ok, duration: r.secs };
    }),
    ...Object.entries(spokenBy).map(([k, best]) => {
      const sc = screens[Number(k)] as Extract<Screen, { i: number }>;
      return { activity: "speaking" as const, item: sc.i, score: best };
    }),
  ];
  const correct = Object.values(results).filter((r) => r.ok).length;
  const spoken = Object.values(spokenBy);
  const score = scoreOf(attempts);
  const speakingAvg = spoken.length ? Math.round(spoken.reduce((a, b) => a + b, 0) / spoken.length) : null;
  const xp = xpFor(lesson.id, attempts);

  async function finish() {
    if (saving) return; // no double submits
    setSaving(true);
    setErr(null);
    try {
      await completeLesson({
        id: completionId.current,
        lessonId: lesson.id,
        date: today(),
        activeSeconds: activeSeconds(),
        results: attempts,
        speaking: tries,
      });
      router.replace("/home");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save. Check your internet and try again.");
      setSaving(false);
    }
  }

  return (
    <div className="pb-10">
      <StepHeader
        progress={(idx / (screens.length - 1)) * 100}
        onBack={idx > 0 && s.kind !== "done" && !saving ? back : undefined}
      />

      {s.kind === "intro" && (
        <div className="flex flex-col gap-4 pt-6">
          <p className="text-sm font-bold text-brand">{unit.level} · {unit.title_en} · Lesson {lesson.order}</p>
          <h1 className="text-3xl font-extrabold">{lesson.title_en}</h1>
          {mode !== "toggle" && <Ar className="text-lg text-muted">{lesson.title_ar}</Ar>}
          <Card>
            <ul className="flex flex-col gap-2 text-[15px]">
              <li>📖 {lesson.words.length} new words</li>
              <li>📰 Reading: {lesson.reading.title}</li>
              {listening && <li>🎧 Listening: {listening.title}</li>}
              <li>🧩 Grammar: {lesson.grammar.title}</li>
              <li>🎤 Speaking: repeat after me</li>
              <li>✅ Mini quiz ({lesson.quiz.length} questions)</li>
            </ul>
          </Card>
          <Button onClick={next}>Let&apos;s go</Button>
        </div>
      )}

      {s.kind === "word" && (
        <div className="flex flex-col gap-4 pt-2">
          <SectionTag>New word {s.i + 1} / {lesson.words.length}</SectionTag>
          <WordCard w={s.w} mode={mode} />
          <Button onClick={next}>{s.i + 1 === lesson.words.length ? "Start reading" : "Next word"}</Button>
        </div>
      )}

      {s.kind === "text" && (
        <div className="flex flex-col gap-4 pt-2">
          <SectionTag>Reading</SectionTag>
          <Card className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-extrabold">{lesson.reading.title}</h2>
              <SpeakButton text={lesson.reading.text} label="Listen to the text" />
            </div>
            <ReadingText text={lesson.reading.text} words={lesson.words} mode={mode} />
          </Card>
          <p className="text-sm text-muted text-center">Tap a highlighted word to see its meaning.</p>
          <Button onClick={next}>Answer the questions</Button>
        </div>
      )}

      {s.kind === "readQ" && (
        <div className="pt-2">
          <SectionTag>Reading · Question {s.i + 1} / {lesson.reading.questions.length}</SectionTag>
          <details className="mb-4 rounded-xl border border-line bg-card p-3 text-sm">
            <summary className="cursor-pointer font-semibold text-brand">Show the text again</summary>
            <p className="mt-2 whitespace-pre-line leading-7">{lesson.reading.text}</p>
          </details>
          <ChoiceQuestion key={idx} q={s.q.q} options={s.q.options} answer={s.q.answer} onDone={answered} />
        </div>
      )}

      {s.kind === "listen" && (
        <div className="flex flex-col gap-4 pt-2">
          <SectionTag>Listening</SectionTag>
          <ListeningPlayer title={s.l.title} lines={s.l.lines} />
          <p className="text-center text-sm text-muted">Try to understand without the transcript first.</p>
          <Button onClick={next}>Answer the questions</Button>
        </div>
      )}

      {s.kind === "listenQ" && listening && (
        <div className="pt-2">
          <SectionTag>Listening · Question {s.i + 1} / {s.n}</SectionTag>
          <details className="mb-4 rounded-xl border border-line bg-card p-3 text-sm">
            <summary className="cursor-pointer font-semibold text-brand">Listen again</summary>
            <div className="mt-3"><ListeningPlayer title={listening.title} lines={listening.lines} /></div>
          </details>
          <ChoiceQuestion key={idx} q={s.q.q} options={s.q.options} answer={s.q.answer} onDone={answered} />
        </div>
      )}

      {s.kind === "dictation" && (
        <div className="pt-2">
          <SectionTag>Dictation {s.i + 1} / {s.n}</SectionTag>
          <Dictation key={idx} sentence={s.sentence} onDone={answered} />
        </div>
      )}

      {s.kind === "speak" && (
        <div className="pt-2">
          <SectionTag>Speaking {s.i + 1} / {s.n}</SectionTag>
          <RepeatAfterMe
            key={idx}
            sentence={s.sentence}
            onAttempt={(transcript, sc) =>
              setTries((t) => [...t, { target: s.sentence, transcript, score: sc }].slice(-30))
            }
            onDone={(best) => {
              if (best !== null) setSpokenBy((m) => ({ ...m, [idx]: Math.max(m[idx] ?? 0, best) }));
              next();
            }}
          />
        </div>
      )}

      {s.kind === "grammar" && (
        <div className="flex flex-col gap-4 pt-2">
          <SectionTag>Grammar</SectionTag>
          <GrammarExplain g={lesson.grammar} mode={mode} />
          <Button onClick={next}>Practise</Button>
        </div>
      )}

      {s.kind === "ex" && (
        <div className="pt-2">
          <SectionTag>Grammar practice {s.i + 1} / {lesson.grammar.exercises.length}</SectionTag>
          {s.ex.type === "choose" ? (
            <ChoiceQuestion key={idx} q={s.ex.q} options={s.ex.options} answer={s.ex.answer} onDone={answered} />
          ) : (
            <OrderQuestion key={idx} q={s.ex.q} words={s.ex.words} answer={s.ex.answer} onDone={answered} />
          )}
        </div>
      )}

      {s.kind === "quizIntro" && (
        <div className="flex flex-col gap-4 pt-10 text-center">
          <p className="text-5xl">🏁</p>
          <h2 className="text-2xl font-extrabold">Mini quiz</h2>
          <p className="text-muted">{lesson.quiz.length} quick questions about this lesson.</p>
          <Button onClick={next}>Start quiz</Button>
        </div>
      )}

      {s.kind === "quiz" && (
        <div className="pt-2">
          <SectionTag>Quiz {s.i + 1} / {lesson.quiz.length}</SectionTag>
          <ChoiceQuestion key={idx} q={s.q.q} options={s.q.options} answer={s.q.answer} onDone={answered} />
        </div>
      )}

      {s.kind === "done" && (
        <div className="flex flex-col gap-4 pt-10 text-center">
          <p className="text-6xl">🎉</p>
          <h2 className="text-3xl font-extrabold">Lesson complete!</h2>
          <Card className="grid grid-cols-2 gap-2">
            <div>
              <p className="text-3xl font-extrabold text-brand">{score}%</p>
              <p className="text-sm text-muted">{correct} / {total} correct</p>
            </div>
            <div>
              <p className="text-3xl font-extrabold text-gold">+{xp}</p>
              <p className="text-sm text-muted">XP</p>
            </div>
          </Card>
          {speakingAvg !== null && (
            <Card>
              <p className="text-sm text-muted">Speaking score</p>
              <p className="text-2xl font-extrabold">{speakingAvg}/100</p>
            </Card>
          )}
          {err && (
            <div role="alert" className="rounded-xl bg-bad-soft p-3 text-left text-sm text-bad">
              <p className="font-semibold">Your lesson isn&apos;t saved yet.</p>
              <p className="mt-1">{err}</p>
              <p className="mt-1 text-muted">It&apos;s kept on this device, so you won&apos;t lose it.</p>
            </div>
          )}
          <Button disabled={saving} onClick={finish}>{saving ? "Saving…" : err ? "Try again" : "Save and continue"}</Button>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return (
    <Guard need="placement">
      <LessonPlayer id={id} />
    </Guard>
  );
}

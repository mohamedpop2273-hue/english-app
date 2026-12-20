"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { BookText } from "@/components/BookText";
import { Guard } from "@/components/Guard";
import { ChoiceQuestion } from "@/components/Questions";
import { ArabicHelp } from "@/components/Reading";
import { Button, Card, StepHeader } from "@/components/ui";
import { findPodcast, podcastAsBook, podcastMinutes } from "@/lib/books";
import { speak, stopSpeaking, ttsSupported } from "@/lib/speech";
import { useActiveTime } from "@/lib/useActiveTime";

function Player({ id }: { id: string }) {
  const pod = findPodcast(id);
  const book = useMemo(() => (pod ? podcastAsBook(pod) : null), [pod]);
  const router = useRouter();
  const { logStudy } = useApp();
  const activeSeconds = useActiveTime();
  const lines = useMemo(() => (pod ? pod.segments.flatMap((s, si) => s.lines.map((l) => ({ ...l, si }))) : []), [pod]);
  const [current, setCurrent] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(0.9);
  const [showText, setShowText] = useState(false);
  const [q, setQ] = useState(-1);
  const [correct, setCorrect] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [canSpeak, setCanSpeak] = useState(true);
  const run = useRef(0); // increases on every play/pause, so an old loop stops by itself
  const rateRef = useRef(rate);
  rateRef.current = rate;

  useEffect(() => {
    setCanSpeak(ttsSupported());
    const loop = run; // stop the reading loop when leaving the page
    return () => {
      loop.current++;
      stopSpeaking();
    };
  }, []);

  // Keep the line being read in view when the transcript is open
  useEffect(() => {
    if (showText && current >= 0) document.getElementById(`line-${current}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [current, showText]);

  if (!pod || !book) return <p className="py-10">Episode not found. <Link href="/podcasts" className="text-brand underline">Back to podcasts</Link></p>;

  async function playFrom(start: number) {
    const me = ++run.current;
    stopSpeaking();
    setPlaying(true);
    for (let i = start; i < lines.length; i++) {
      if (run.current !== me) return;
      setCurrent(i);
      await speak(lines[i].text, { rate: rateRef.current, voiceIndex: Math.max(0, pod!.hosts.indexOf(lines[i].who)) });
      if (run.current !== me) return;
      await new Promise((r) => setTimeout(r, 350));
    }
    if (run.current === me) {
      setPlaying(false);
      setCurrent(lines.length);
    }
  }

  function pause() {
    run.current++;
    stopSpeaking();
    setPlaying(false);
  }

  async function finish() {
    setBusy(true);
    setErr(null);
    try {
      pause();
      await logStudy(activeSeconds());
      router.replace("/podcasts");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save your study time.");
      setBusy(false);
    }
  }

  const ended = current >= lines.length;
  const done = q >= pod.questions.length;
  const resumeAt = current < 0 || ended ? 0 : current;

  if (q >= 0)
    return (
      <div className="flex flex-col gap-4 pb-10">
        <StepHeader progress={(Math.min(q, pod.questions.length) / pod.questions.length) * 100} closeHref="/podcasts" onBack={undefined} />
        {!done ? (
          <ChoiceQuestion
            key={q}
            q={pod.questions[q].q}
            options={pod.questions[q].options}
            answer={pod.questions[q].answer}
            onDone={(ok) => {
              if (ok) setCorrect((c) => c + 1);
              setQ(q + 1);
            }}
          />
        ) : (
          <div className="flex flex-col gap-3 pt-6 text-center">
            <p className="text-5xl">{pod.emoji}</p>
            <h2 className="text-2xl font-extrabold">Episode finished</h2>
            <p className="text-lg">{correct} / {pod.questions.length} correct</p>
            {err && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{err}</p>}
            <Button disabled={busy} onClick={finish}>{busy ? "Saving…" : err ? "Try again" : "Finish"}</Button>
          </div>
        )}
      </div>
    );

  return (
    <div className="flex flex-col gap-4 pb-10">
      <StepHeader progress={lines.length ? (Math.max(0, Math.min(current, lines.length)) / lines.length) * 100 : 0} closeHref="/podcasts" onBack={undefined} />
      <div className="flex items-start gap-3">
        <span className="text-4xl" aria-hidden>{pod.emoji}</span>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase text-brand">{pod.level} · Podcast · about {podcastMinutes(pod)} min</p>
          <h1 className="text-2xl font-extrabold leading-tight">{pod.title}</h1>
          <p className="text-sm text-muted">with {pod.hosts.join(" and ")}</p>
        </div>
      </div>
      <Card className="flex flex-col gap-2">
        <p className="text-[15px]">{pod.blurb}</p>
        <ArabicHelp mode="toggle" text={pod.summary_ar} className="text-sm text-muted" />
      </Card>

      {!canSpeak && (
        <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">This browser can&apos;t read text aloud. You can still read the transcript below.</p>
      )}

      <Card className="sticky top-14 z-10 flex flex-col gap-3 shadow-md">
        <p className="text-sm text-muted">
          {current >= 0 && !ended ? `${pod.segments[lines[current].si].title} · line ${current + 1} of ${lines.length}` : ended ? "You reached the end 🎉" : `${pod.segments.length} parts · ${lines.length} lines`}
        </p>
        <div className="flex gap-2">
          {playing ? (
            <Button onClick={pause}>⏸ Pause</Button>
          ) : (
            <Button disabled={!canSpeak} onClick={() => playFrom(resumeAt)}>▶ {current > 0 && !ended ? "Continue" : "Play"}</Button>
          )}
          <select
            aria-label="Speed"
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            className="rounded-xl border border-line bg-card px-2 text-sm"
          >
            <option value={0.7}>Slow</option>
            <option value={0.9}>Normal</option>
            <option value={1.1}>Fast</option>
          </select>
        </div>
        {current > 0 && (
          <button className="self-start text-sm text-brand underline" onClick={() => playFrom(Math.max(0, current - 1))}>↺ Back one line</button>
        )}
      </Card>

      <button onClick={() => setShowText(!showText)} className="self-start text-sm font-semibold text-brand underline">
        {showText ? "Hide the transcript" : "Show the transcript (tap any word for its meaning)"}
      </button>
      {!showText && <p className="text-sm text-muted">Tip: listen once without reading, then again with the transcript.</p>}

      {showText &&
        pod.segments.map((s, si) => (
          <section key={s.title} className="flex flex-col gap-2">
            <BookText as="h2" text={s.title} book={book} className="text-lg font-extrabold" />
            {lines.map((l, i) =>
              l.si !== si ? null : (
                <div
                  key={i}
                  id={`line-${i}`}
                  className={`flex gap-2 rounded-xl border p-3 ${i === current ? "border-brand bg-brand-soft" : "border-line bg-card"}`}
                >
                  <button
                    onClick={() => playFrom(i)}
                    aria-label={`Play from: ${l.text}`}
                    className="h-8 w-8 shrink-0 rounded-full bg-brand-soft text-sm text-brand"
                  >
                    ▶
                  </button>
                  <div className="min-w-0">
                    <p className={`text-xs font-bold ${pod.hosts.indexOf(l.who) === 0 ? "text-brand" : "text-gold"}`}>{l.who}</p>
                    <BookText text={l.text} book={book} className="text-[16px] leading-7" />
                  </div>
                </div>
              ),
            )}
          </section>
        ))}

      <Button variant={ended ? "primary" : "ghost"} onClick={() => { pause(); setQ(0); }}>
        Check my understanding ({pod.questions.length} questions)
      </Button>
    </div>
  );
}

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return (
    <Guard need="placement">
      <Player id={id} />
    </Guard>
  );
}

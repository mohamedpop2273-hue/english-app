"use client";

import { useEffect, useRef, useState } from "react";
import { listenOnce, speak, speakLines, stopSpeaking, sttSupported, ttsSupported } from "@/lib/speech";
import { matchWords } from "@/lib/textMatch";
import { Button, Card } from "./ui";

const SPEEDS = [
  { label: "0.75x", rate: 0.75 },
  { label: "1x", rate: 1 },
];

function SpeedToggle({ rate, setRate }: { rate: number; setRate: (r: number) => void }) {
  return (
    <div className="inline-flex rounded-full border border-line p-0.5" role="group" aria-label="Speed">
      {SPEEDS.map((s) => (
        <button
          key={s.label}
          onClick={() => setRate(s.rate)}
          className={`rounded-full px-3 py-1 text-sm font-semibold ${rate === s.rate ? "bg-brand text-white" : "text-muted"}`}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

function PlayIcon({ playing }: { playing: boolean }) {
  return playing ? (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
  ) : (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5v14l11-7z" /></svg>
  );
}

/** Plays a dialogue with speed control and a show/hide transcript. */
export function ListeningPlayer({ title, lines }: { title: string; lines: { who: string; text: string }[] }) {
  const [rate, setRate] = useState(0.75);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(-1);
  const [showText, setShowText] = useState(false);
  const [played, setPlayed] = useState(false);
  const cancelled = useRef(false);

  useEffect(() => () => { cancelled.current = true; stopSpeaking(); }, []);

  async function toggle() {
    if (playing) {
      cancelled.current = true;
      stopSpeaking();
      setPlaying(false);
      setCurrent(-1);
      return;
    }
    cancelled.current = false;
    setPlaying(true);
    setPlayed(true);
    await speakLines(lines, rate, setCurrent, () => cancelled.current);
    setPlaying(false);
  }

  if (!ttsSupported())
    return <Card><p className="text-bad">Audio isn&apos;t supported in this browser. Try Chrome or Safari.</p></Card>;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold">{title}</h2>
        <SpeedToggle rate={rate} setRate={setRate} />
      </div>
      <button
        onClick={toggle}
        aria-label={playing ? "Stop" : "Play"}
        className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-brand text-white shadow-lg active:scale-95"
      >
        <PlayIcon playing={playing} />
      </button>
      <p className="text-center text-sm text-muted">
        {playing ? `Playing… (line ${current + 1} of ${lines.length})` : played ? "Tap to listen again" : "Tap to listen"}
      </p>
      <button onClick={() => setShowText(!showText)} className="self-center text-sm font-semibold text-brand underline underline-offset-4">
        {showText ? "Hide transcript" : "Show transcript"}
      </button>
      {showText && (
        <div className="flex flex-col gap-2 rounded-xl bg-brand-soft p-3">
          {lines.map((l, i) => (
            <p key={i} className={`leading-relaxed ${i === current ? "font-bold text-brand" : ""}`}>
              <span className="text-muted">{l.who}:</span> {l.text}
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}

function ColoredWords({ words }: { words: { w: string; ok: boolean }[] }) {
  return (
    <p className="text-xl font-bold leading-relaxed">
      {words.map((x, i) => (
        <span key={i} className={x.ok ? "text-ok" : "text-bad underline decoration-wavy underline-offset-4"}>
          {x.w}{" "}
        </span>
      ))}
    </p>
  );
}

/** Listen to a sentence and type it. Counts as correct at 80%+. */
export function Dictation({ sentence, onDone }: { sentence: string; onDone: (correct: boolean) => void }) {
  const [rate, setRate] = useState(0.75);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<ReturnType<typeof matchWords> | null>(null);

  useEffect(() => () => stopSpeaking(), []);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-bold">Listen and type the sentence</h2>
      <div className="flex items-center justify-center gap-3">
        <button
          onClick={() => { stopSpeaking(); speak(sentence, { rate }); }}
          aria-label="Play sentence"
          className="flex h-16 w-16 items-center justify-center rounded-full bg-brand text-white shadow active:scale-95"
        >
          <PlayIcon playing={false} />
        </button>
        <SpeedToggle rate={rate} setRate={setRate} />
      </div>
      <textarea
        value={typed}
        disabled={!!result}
        onChange={(e) => setTyped(e.target.value)}
        rows={2}
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        placeholder="Type what you hear…"
        className="w-full rounded-xl border-2 border-line bg-card px-4 py-3 text-lg outline-none focus:border-brand"
      />
      {!result ? (
        <Button disabled={!typed.trim()} onClick={() => setResult(matchWords(sentence, typed))}>Check</Button>
      ) : (
        <div className={`rounded-xl p-4 ${result.score >= 80 ? "bg-ok-soft" : "bg-bad-soft"}`}>
          <p className={`font-bold ${result.score >= 80 ? "text-ok" : "text-bad"}`}>
            {result.score >= 80 ? "Great listening! 🎧" : "Keep practising."} · {result.score}%
          </p>
          <p className="mt-2 text-sm text-muted">Correct sentence:</p>
          <ColoredWords words={result.words} />
          <Button className="mt-3" variant={result.score >= 80 ? "ok" : "bad"} onClick={() => onDone(result.score >= 80)}>
            Continue
          </Button>
        </div>
      )}
    </div>
  );
}

function MicIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <path d="M12 17v5" />
    </svg>
  );
}

const MIC_ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access was blocked. Allow the microphone in your browser settings and try again.",
  "service-not-allowed": "Microphone access was blocked. Allow the microphone in your browser settings and try again.",
  "no-speech": "We didn't hear anything. Tap the mic and speak clearly.",
  "audio-capture": "No microphone was found.",
  network: "Speech recognition needs an internet connection.",
  "not-supported": "Speaking practice isn't supported in this browser. Use Chrome (Android/PC) or Safari (iPhone).",
};

/**
 * "Repeat after me": hear the sentence, say it, see each word in green/red and a score out of 100.
 * Calls onAttempt for every try (to save it), onDone when the learner moves on with their best score.
 */
export function RepeatAfterMe({
  sentence,
  onAttempt,
  onDone,
}: {
  sentence: string;
  onAttempt: (transcript: string, score: number) => void;
  onDone: (bestScore: number | null) => void;
}) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const [result, setResult] = useState<ReturnType<typeof matchWords> | null>(null);
  const [best, setBest] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const handle = useRef<{ stop: () => void } | null>(null);
  const supported = sttSupported();

  useEffect(() => () => { handle.current?.stop(); stopSpeaking(); }, []);

  function record() {
    if (listening) {
      handle.current?.stop();
      return;
    }
    setErr(null);
    setListening(true);
    handle.current = listenOnce((r) => {
      setListening(false);
      if ("error" in r) {
        setErr(MIC_ERRORS[r.error] ?? `Something went wrong (${r.error}). Try again.`);
        return;
      }
      // Pick the alternative that matches best (recognisers often have the right one second)
      const scored = r.alternatives.map((a) => ({ a, m: matchWords(sentence, a) })).sort((x, y) => y.m.score - x.m.score)[0];
      setHeard(scored.a);
      setResult(scored.m);
      setBest((b) => Math.max(b ?? 0, scored.m.score));
      onAttempt(scored.a, scored.m.score);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-bold">Repeat after me</h2>
      <Card className="flex items-start gap-3">
        <div className="flex-1">
          {result ? <ColoredWords words={result.words} /> : <p className="text-xl font-bold leading-relaxed">{sentence}</p>}
        </div>
        <button
          onClick={() => { stopSpeaking(); speak(sentence, { rate: 0.85 }); }}
          aria-label="Listen to the sentence"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand active:scale-95"
        >
          <PlayIcon playing={false} />
        </button>
      </Card>

      {!supported ? (
        <Card><p className="text-sm">{MIC_ERRORS["not-supported"]}</p></Card>
      ) : (
        <>
          <button
            onClick={record}
            aria-label={listening ? "Stop recording" : "Start recording"}
            className={`mx-auto flex h-24 w-24 items-center justify-center rounded-full text-white shadow-lg transition active:scale-95 ${
              listening ? "bg-bad animate-pulse" : "bg-brand"
            }`}
          >
            <MicIcon />
          </button>
          <p className="text-center text-sm text-muted">
            {listening ? "Listening… speak now" : result ? "Tap the mic to try again" : "Tap the mic, then read the sentence aloud"}
          </p>
        </>
      )}

      {err && <p className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{err}</p>}

      {result && (
        <Card className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between">
            <span className="font-semibold">Your score</span>
            <span className={`text-3xl font-extrabold ${result.score >= 80 ? "text-ok" : result.score >= 50 ? "text-gold" : "text-bad"}`}>
              {result.score}<span className="text-base text-muted">/100</span>
            </span>
          </div>
          <p className="text-sm text-muted">We heard: &ldquo;{heard}&rdquo;</p>
          {result.score < 80 && <p className="text-sm">Tip: listen again, then say the red words slowly.</p>}
        </Card>
      )}

      <Button variant={result ? "primary" : "ghost"} onClick={() => onDone(best)}>
        {result ? "Continue" : "Skip (can't speak now)"}
      </Button>
    </div>
  );
}

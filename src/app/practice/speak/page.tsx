"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { Ar, Button, Card, SpeakButton, StepHeader } from "@/components/ui";
import speaking from "@/content/speaking.json";
import { levelIndex } from "@/lib/levels";
import { listenOnce, speak, stopSpeaking, sttSupported } from "@/lib/speech";
import { loadConversations, saveConversation } from "@/lib/store";
import { LEVELS, type ConversationRecord, type Level, type WritingIssue } from "@/lib/types";
import { useActiveTime } from "@/lib/useActiveTime";
import { checkWriting, helpFor, kindOf } from "@/lib/writing";

interface Turn { partner: string; task: string; task_ar?: string; example: string; keywords: string[] }
interface Roleplay { id: string; level: Level; title: string; setting: string; setting_ar?: string; turns: Turn[] }
const ROLEPLAYS = speaking.roleplays as Roleplay[];

const MIN_WORDS: Record<Level, number> = { A1: 3, A2: 5, B1: 8, B2: 10, C1: 12, C2: 14 };

function norm(s: string) {
  return s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();
}

/** Score for one answer: useful phrases used (60%) + long enough for the level (40%). */
function turnScore(answer: string, t: Turn, level: Level) {
  const a = ` ${norm(answer)} `;
  const hit = t.keywords.filter((k) => a.includes(` ${norm(k)} `) || a.includes(norm(k))).length;
  const words = norm(answer).split(" ").filter(Boolean).length;
  const kw = t.keywords.length ? hit / t.keywords.length : 1;
  const len = Math.min(1, words / MIN_WORDS[level]);
  return { score: Math.round(kw * 60 + len * 40), hit, words };
}

function Player({ rp, onExit, onSaved }: { rp: Roleplay; onExit: () => void; onSaved: () => void }) {
  const { userId, logStudy } = useApp();
  const activeSeconds = useActiveTime();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [current, setCurrent] = useState("");
  const [listening, setListening] = useState(false);
  const [micErr, setMicErr] = useState<string | null>(null);
  const [typing, setTyping] = useState(!sttSupported());
  const [issues, setIssues] = useState<WritingIssue[] | null>(null);
  const [checkErr, setCheckErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const handle = useRef<{ stop: () => void } | null>(null);
  const beginner = levelIndex(rp.level) <= 1;
  const done = i >= rp.turns.length;
  const turn = rp.turns[i];

  // The partner speaks each new line automatically
  useEffect(() => {
    if (turn) speak(turn.partner, { rate: beginner ? 0.8 : 0.95, voiceIndex: 1 });
    return () => stopSpeaking();
  }, [turn, beginner]);

  useEffect(() => () => handle.current?.stop(), []);

  function record() {
    if (listening) return handle.current?.stop();
    setMicErr(null);
    setListening(true);
    handle.current = listenOnce((r) => {
      setListening(false);
      if ("error" in r) {
        setMicErr(r.error === "no-speech" ? "We didn't hear anything. Tap the mic and try again." : r.error === "not-allowed" ? "Microphone access is blocked. Allow it in your browser settings, or type your answer." : `The microphone didn't work (${r.error}). You can type your answer instead.`);
        return;
      }
      setCurrent(r.transcript);
    });
  }

  const results = answers.map((a, n) => ({ a, t: rp.turns[n], ...turnScore(a, rp.turns[n], rp.level) }));
  const total = results.length ? Math.round(results.reduce((s, r) => s + r.score, 0) / results.length) : 0;

  async function runCheck() {
    setCheckErr(null);
    try {
      // One check for all answers (stays inside the free checker's limits)
      setIssues(await checkWriting(answers.map((a) => (/[.!?]$/.test(a.trim()) ? a.trim() : a.trim() + ".")).join("\n")));
    } catch (e) {
      setCheckErr(e instanceof Error ? e.message : "The grammar check isn't available right now.");
    }
  }

  async function save() {
    if (!userId || busy) return;
    setBusy(true);
    setSaveErr(null);
    try {
      await saveConversation(userId, {
        scenario: rp.id,
        messages: rp.turns.flatMap((t, n) => [
          { who: "partner" as const, text: t.partner },
          { who: "me" as const, text: answers[n] ?? "", score: results[n]?.score },
        ]),
        feedback: {
          issues: issues?.length ?? 0,
          words: results.reduce((s, r) => s + r.words, 0),
          keywordsHit: results.reduce((s, r) => s + r.hit, 0),
          keywordsTotal: rp.turns.reduce((s, t) => s + t.keywords.length, 0),
        },
        level: rp.level,
        score: total,
      });
      await logStudy(activeSeconds());
      setSaved(true);
      onSaved();
    } catch (e) {
      setSaveErr(e instanceof Error ? e.message : "Couldn't save. Try again.");
    }
    setBusy(false);
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4 pb-10">
        <StepHeader progress={100} closeHref="/practice/speak" />
        <h1 className="text-2xl font-extrabold">{rp.title}: your results</h1>
        <Card className="flex items-center justify-between">
          <div>
            <p className="font-semibold">Speaking task score</p>
            <p className="text-xs text-muted">Useful phrases used and answer length. Not a pronunciation grade.</p>
          </div>
          <p className="text-3xl font-extrabold text-brand">{total}</p>
        </Card>
        {results.map((r, n) => (
          <Card key={n} className="flex flex-col gap-1 text-sm">
            <p className="text-muted">Partner: {r.t.partner}</p>
            <p><b>You said:</b> {r.a || <i>(no answer)</i>}</p>
            <p className="text-muted">Phrases used: {r.hit}/{r.t.keywords.length} ({r.t.keywords.join(", ")}) · {r.words} words · {r.score}/100</p>
            <div className="flex items-center gap-2 rounded-xl bg-brand-soft p-2.5">
              <p className="flex-1"><b>A natural way to say it:</b> {r.t.example}</p>
              <SpeakButton text={r.t.example} />
            </div>
          </Card>
        ))}

        <Card className="flex flex-col gap-2">
          <p className="font-semibold">Grammar check of your answers</p>
          {issues === null ? (
            <>
              <p className="text-sm text-muted">Speech recognition writes what it heard, so small errors may come from the microphone, not from you.</p>
              {checkErr && <p role="alert" className="text-sm text-bad">{checkErr}</p>}
              <Button variant="ghost" onClick={runCheck}>Check grammar</Button>
            </>
          ) : issues.length === 0 ? (
            <p className="text-sm text-ok">No grammar problems found 🎉</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {issues.map((x, n) => (
                <li key={n} className="rounded-xl border border-line p-2.5">
                  <p className="text-xs font-bold uppercase text-brand">{helpFor(kindOf(x)).label}</p>
                  <p>{x.message}{x.replacements.length ? ` → ${x.replacements.join(" / ")}` : ""}</p>
                  <p className="text-muted">{helpFor(kindOf(x)).tip}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {saveErr && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{saveErr}</p>}
        {saved ? (
          <>
            <p role="status" className="rounded-xl bg-ok-soft p-3 text-center font-semibold text-ok">Saved ✓</p>
            <Button onClick={onExit}>Choose another conversation</Button>
          </>
        ) : (
          <Button disabled={busy} onClick={save}>{busy ? "Saving…" : saveErr ? "Try again" : "Save and finish"}</Button>
        )}
        <Button variant="ghost" onClick={() => { setI(0); setAnswers([]); setIssues(null); setSaved(false); }}>Practise this conversation again</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-10">
      <StepHeader progress={(i / rp.turns.length) * 100} closeHref="/practice/speak" onBack={i > 0 ? () => { setI(i - 1); setAnswers(answers.slice(0, i - 1)); setCurrent(""); } : undefined} />
      <div>
        <p className="text-xs font-bold uppercase text-brand">{rp.level} · Conversation practice · {i + 1}/{rp.turns.length}</p>
        <h1 className="text-xl font-extrabold">{rp.title}</h1>
        <p className="text-sm text-muted">{rp.setting}</p>
        {beginner && rp.setting_ar && <Ar className="text-sm text-muted">{rp.setting_ar}</Ar>}
      </div>
      <Card className="flex items-start gap-3">
        <span aria-hidden className="text-2xl">🧑‍💼</span>
        <p className="flex-1 text-lg font-semibold">{turn.partner}</p>
        <SpeakButton text={turn.partner} label="Listen again" />
      </Card>
      <Card className="flex flex-col gap-1">
        <p className="text-sm font-semibold">Your turn: {turn.task}</p>
        {beginner && turn.task_ar && <Ar className="text-sm text-muted">{turn.task_ar}</Ar>}
        <p className="text-xs text-muted">Useful phrases: {turn.keywords.join(" · ")}</p>
      </Card>

      {!typing ? (
        <div className="flex flex-col items-center gap-2">
          <button
            onClick={record}
            aria-label={listening ? "Stop recording" : "Start recording"}
            className={`flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg ${listening ? "bg-bad animate-pulse" : "bg-brand"}`}
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0M12 17v5" /></svg>
          </button>
          <p className="text-sm text-muted">{listening ? "Listening… speak now" : "Tap the mic and answer"}</p>
          <button onClick={() => setTyping(true)} className="text-sm text-brand underline underline-offset-4">Type instead</button>
        </div>
      ) : (
        <textarea
          id="answer"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          rows={3}
          placeholder="Type your answer…"
          className="w-full rounded-xl border-2 border-line bg-card px-4 py-3 text-base outline-none focus:border-brand"
        />
      )}
      {micErr && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{micErr}</p>}
      {current && !typing && (
        <Card><p className="text-sm text-muted">We heard:</p><p className="text-lg">&ldquo;{current}&rdquo;</p></Card>
      )}
      <Button
        disabled={!current.trim()}
        onClick={() => {
          setAnswers([...answers, current.trim()]);
          setCurrent("");
          setI(i + 1);
        }}
      >
        {i + 1 === rp.turns.length ? "Finish" : "Next"}
      </Button>
      <details className="rounded-xl border border-line bg-card p-3 text-sm">
        <summary className="cursor-pointer font-semibold text-brand">Need help? See an example answer</summary>
        <div className="mt-2 flex items-center gap-2"><p className="flex-1">{turn.example}</p><SpeakButton text={turn.example} /></div>
      </details>
    </div>
  );
}

function Speak() {
  const { userId, data } = useApp();
  const [lv, setLv] = useState<Level>(data?.profile.level ?? "A1");
  const [rp, setRp] = useState<Roleplay | null>(null);
  const [history, setHistory] = useState<ConversationRecord[] | null>(null);
  const refresh = () => {
    if (userId) loadConversations(userId).then(setHistory, () => setHistory([]));
  };
  useEffect(refresh, [userId]);

  if (rp) return <Player rp={rp} onExit={() => setRp(null)} onSaved={refresh} />;
  const best = (id: string) => history?.filter((h) => h.scenario === id).reduce((m, h) => Math.max(m, h.score), -1) ?? -1;

  return (
    <div className="flex flex-col gap-4 py-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Conversation practice</h1>
        <Link href="/practice" className="text-sm font-semibold text-brand">Back</Link>
      </div>
      <Card className="text-sm text-muted">
        Real-life situations. Your partner speaks, you answer out loud, then you see useful phrases, a natural example and a grammar check.
        <span className="mt-1 block text-xs">Scripted practice partner. A live AI speaking teacher is planned for later.</span>
      </Card>
      <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="Level">
        {LEVELS.map((l) => (
          <button key={l} role="tab" aria-selected={lv === l} onClick={() => setLv(l)} className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold ${lv === l ? "border-brand bg-brand text-white" : "border-line text-muted"}`}>{l}</button>
        ))}
      </div>
      {ROLEPLAYS.filter((r) => r.level === lv).map((r) => {
        const b = best(r.id);
        return (
          <button key={r.id} onClick={() => setRp(r)} className="text-left">
            <Card className="flex items-start justify-between gap-3">
              <div>
                <p className="text-lg font-bold">{r.title}</p>
                <p className="text-sm text-muted">{r.setting}</p>
              </div>
              {b >= 0 && <span className="shrink-0 rounded-full bg-ok-soft px-2 py-1 text-xs font-bold text-ok">Best {b}</span>}
            </Card>
          </button>
        );
      })}
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="placement">
      <Speak />
    </Guard>
  );
}

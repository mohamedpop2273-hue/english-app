"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { Ar, Button, Card, StepHeader } from "@/components/ui";
import { levelIndex } from "@/lib/levels";
import { loadWriting, saveWriting } from "@/lib/store";
import { LEVELS, type Level, type WritingIssue, type WritingSubmission } from "@/lib/types";
import { useActiveTime } from "@/lib/useActiveTime";
import { checkWriting, correctedText, countWords, helpFor, kindOf, WRITING_TASKS, writingScore, type WritingTask } from "@/lib/writing";

/** The learner's text with each issue underlined and numbered. */
function Marked({ text, issues }: { text: string; issues: WritingIssue[] }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  [...issues]
    .sort((a, b) => a.offset - b.offset)
    .forEach((i, n) => {
      if (i.offset < last) return;
      parts.push(text.slice(last, i.offset));
      parts.push(
        <mark key={n} className="rounded bg-bad-soft px-0.5 text-bad underline decoration-wavy underline-offset-4">
          {text.slice(i.offset, i.offset + i.length) || "␣"}
          <sup className="ml-0.5 font-bold">{n + 1}</sup>
        </mark>,
      );
      last = i.offset + i.length;
    });
  parts.push(text.slice(last));
  return <p className="whitespace-pre-wrap text-[16px] leading-8">{parts}</p>;
}

function TaskPicker({ level, onPick, history }: { level: Level; onPick: (t: WritingTask) => void; history: WritingSubmission[] | null }) {
  const [lv, setLv] = useState<Level>(level);
  const best = (id: string) => history?.filter((h) => h.lesson_id === id).reduce((m, h) => Math.max(m, h.score), -1) ?? -1;
  return (
    <div className="flex flex-col gap-4 py-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Writing practice</h1>
        <Link href="/practice" className="text-sm font-semibold text-brand">Back</Link>
      </div>
      <Card className="text-sm text-muted">
        Write, then get an automatic check of grammar, spelling and punctuation, with an explanation of each mistake and how to avoid it.
        <span className="mt-1 block text-xs">Checked by LanguageTool (free). AI teacher feedback is coming later.</span>
      </Card>
      <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="Level">
        {LEVELS.map((l) => (
          <button
            key={l}
            role="tab"
            aria-selected={lv === l}
            onClick={() => setLv(l)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold ${lv === l ? "border-brand bg-brand text-white" : "border-line text-muted"}`}
          >
            {l}
          </button>
        ))}
      </div>
      {WRITING_TASKS.filter((t) => t.level === lv).map((t) => {
        const b = best(t.id);
        return (
          <button key={t.id} onClick={() => onPick(t)} className="text-left">
            <Card className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase text-brand">{t.type === "guided" ? "Guided" : "Free writing"} · {t.minWords}–{t.maxWords} words</p>
                <p className="text-lg font-bold">{t.title}</p>
                <p className="text-sm text-muted">{t.prompt}</p>
              </div>
              {b >= 0 && <span className="shrink-0 rounded-full bg-ok-soft px-2 py-1 text-xs font-bold text-ok">Best {b}</span>}
            </Card>
          </button>
        );
      })}
      {history && history.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-extrabold">My writing history</h2>
          {history.slice(0, 10).map((h) => (
            <Card key={h.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">
                {WRITING_TASKS.find((t) => t.id === h.lesson_id)?.title ?? h.lesson_id} · {h.word_count} words
              </span>
              <span className="shrink-0 font-bold tabular-nums">{h.score}/100</span>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}

function Writer({ task, onBack, onSaved }: { task: WritingTask; onBack: () => void; onSaved: () => void }) {
  const { userId, data, logStudy } = useApp();
  const activeSeconds = useActiveTime();
  const [text, setText] = useState("");
  const [issues, setIssues] = useState<WritingIssue[] | null>(null);
  const [checked, setChecked] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [showModel, setShowModel] = useState(false);
  const words = countWords(text);
  const beginner = levelIndex(task.level) <= 1;

  const result = useMemo(() => {
    if (!issues) return null;
    const w = countWords(checked);
    const score = writingScore(w, issues, task.minWords);
    const byCat = new Map<string, number>();
    for (const i of issues) byCat.set(kindOf(i), (byCat.get(kindOf(i)) ?? 0) + 1);
    const top = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const used = task.useWords.filter((u) => checked.toLowerCase().includes(u.toLowerCase()));
    return { w, score, top, used, corrected: correctedText(checked, issues) };
  }, [issues, checked, task]);

  async function check() {
    if (busy) return;
    setBusy(true);
    setErr(null);
    setSaved(false);
    try {
      const found = await checkWriting(text);
      setIssues(found);
      setChecked(text.trim());
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't check your text.");
    }
    setBusy(false);
  }

  async function save() {
    if (!result || !userId || busy) return;
    setBusy(true);
    setErr(null);
    try {
      await saveWriting(userId, {
        lesson_id: task.id,
        text: checked,
        corrected: result.corrected,
        feedback: { issues: issues!, checker: "languagetool", minWords: task.minWords },
        score: result.score,
        level: data?.profile.level ?? task.level,
        word_count: result.w,
      });
      await logStudy(activeSeconds());
      setSaved(true);
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save. Try again.");
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-4 pb-10">
      <StepHeader progress={issues ? 100 : Math.min(95, (words / task.minWords) * 90)} closeHref="/practice/write" onBack={onBack} />
      <div>
        <p className="text-xs font-bold uppercase text-brand">{task.level} · {task.type === "guided" ? "Guided writing" : "Free writing"}</p>
        <h1 className="text-2xl font-extrabold">{task.title}</h1>
      </div>
      <Card className="flex flex-col gap-2">
        <p className="font-semibold">{task.prompt}</p>
        {beginner && task.prompt_ar && <Ar className="text-sm text-muted">{task.prompt_ar}</Ar>}
        <ul className="list-disc pl-5 text-sm text-muted">
          {task.tips.map((t) => <li key={t}>{t}</li>)}
        </ul>
        <p className="text-sm">Try to use: {task.useWords.map((u) => <b key={u} className="mr-2">{u}</b>)}</p>
        {task.model && (
          <button onClick={() => setShowModel(!showModel)} className="self-start text-sm font-semibold text-brand underline underline-offset-4">
            {showModel ? "Hide example" : "Show an example answer"}
          </button>
        )}
        {showModel && <p className="whitespace-pre-wrap rounded-xl bg-brand-soft p-3 text-sm italic">{task.model}</p>}
      </Card>

      <label htmlFor="writing" className="sr-only">Your text</label>
      <textarea
        id="writing"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={9}
        maxLength={3000}
        spellCheck={false}
        placeholder="Start writing here…"
        className="w-full rounded-xl border-2 border-line bg-card px-4 py-3 text-base leading-7 outline-none focus:border-brand"
      />
      <p className={`text-sm ${words < task.minWords ? "text-muted" : words > task.maxWords ? "text-bad" : "text-ok"}`}>
        {words} words · aim for {task.minWords}–{task.maxWords}
      </p>
      {err && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{err}</p>}
      <Button disabled={busy || words < 3} onClick={check}>
        {busy && !issues ? "Checking…" : issues ? "Check again" : "Check my writing"}
      </Button>

      {result && issues && (
        <>
          <Card className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold">Accuracy score</p>
              <p className="text-xs text-muted">Automatic check, based on mistakes per 100 words{result.w < task.minWords ? " (capped: text is shorter than the task asks)" : ""}.</p>
            </div>
            <p className={`text-3xl font-extrabold ${result.score >= 80 ? "text-ok" : result.score >= 50 ? "text-gold" : "text-bad"}`}>{result.score}</p>
          </Card>

          <Card className="flex flex-col gap-3">
            <p className="font-semibold">{issues.length === 0 ? "No mistakes found 🎉" : `${issues.length} ${issues.length === 1 ? "thing" : "things"} to fix`}</p>
            <Marked text={checked} issues={issues} />
          </Card>

          {issues.length > 0 && (
            <ol className="flex flex-col gap-2">
              {[...issues].sort((a, b) => a.offset - b.offset).map((i, n) => {
                const h = helpFor(kindOf(i));
                return (
                  <li key={n}>
                    <Card className="flex flex-col gap-1 text-sm">
                      <p className="text-xs font-bold uppercase text-brand">{n + 1} · {h.label}</p>
                      <p><b>What&apos;s wrong:</b> &ldquo;{checked.slice(i.offset, i.offset + i.length)}&rdquo; — {i.message}</p>
                      {i.replacements.length > 0 && <p><b>Correct form:</b> {i.replacements.join(" / ")}</p>}
                      <p className="text-muted"><b className="text-ink">Why:</b> {i.rule}</p>
                      <p className="text-muted"><b className="text-ink">How to avoid it:</b> {h.tip}</p>
                    </Card>
                  </li>
                );
              })}
            </ol>
          )}

          {issues.length > 0 && (
            <Card className="flex flex-col gap-2">
              <p className="font-semibold">Corrected version</p>
              <p className="whitespace-pre-wrap text-[15px] leading-7">{result.corrected}</p>
              <p className="text-xs text-muted">Only the marked mistakes are changed. Read it, then try writing the sentences again yourself.</p>
            </Card>
          )}

          <Card className="flex flex-col gap-1 text-sm">
            <p className="font-semibold">What to practise next</p>
            {result.top ? <p>Your most common issue: <b>{helpFor(result.top).label}</b>. {helpFor(result.top).tip}</p> : <p>Great accuracy. Next time, write a little more and use more linking words.</p>}
            <p className="text-muted">
              Target words used: {result.used.length}/{task.useWords.length}
              {result.used.length < task.useWords.length && ` · missing: ${task.useWords.filter((u) => !result.used.includes(u)).join(", ")}`}
            </p>
          </Card>

          {saved ? (
            <p role="status" className="rounded-xl bg-ok-soft p-3 text-center font-semibold text-ok">Saved to your writing history ✓</p>
          ) : (
            <Button variant="ghost" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save to my history"}</Button>
          )}
        </>
      )}
    </div>
  );
}

function Write() {
  const { userId, data } = useApp();
  const [task, setTask] = useState<WritingTask | null>(null);
  const [history, setHistory] = useState<WritingSubmission[] | null>(null);
  const [histErr, setHistErr] = useState<string | null>(null);
  const refresh = () => {
    if (userId) loadWriting(userId).then(setHistory, (e) => setHistErr(e instanceof Error ? e.message : String(e)));
  };
  useEffect(refresh, [userId]);

  if (task) return <Writer task={task} onBack={() => setTask(null)} onSaved={refresh} />;
  return (
    <>
      {histErr && <p role="alert" className="mt-4 rounded-xl bg-bad-soft p-3 text-sm text-bad">Couldn&apos;t load your history: {histErr}</p>}
      <TaskPicker level={data?.profile.level ?? "A1"} onPick={setTask} history={history} />
    </>
  );
}

export default function Page() {
  return (
    <Guard need="placement">
      <Write />
    </Guard>
  );
}

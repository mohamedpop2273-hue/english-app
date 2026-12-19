"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { computeStreak, useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { BottomNav } from "@/components/Nav";
import { Card, ProgressBar } from "@/components/ui";
import { UNITS } from "@/lib/content";
import { LEVEL_INFO } from "@/lib/levels";
import { last7Days, milestones, recommendations, skillStats, weeklyGoals, type Attempt } from "@/lib/plan";
import { loadConversations, loadMyAttempts, loadWriting } from "@/lib/store";

function Progress() {
  const { userId, data, words, loadWords } = useApp();
  const [attempts, setAttempts] = useState<Attempt[] | null>(null);
  const [extra, setExtra] = useState<{ writing: number[]; speaking: number[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (words === null) loadWords();
  }, [words, loadWords]);
  useEffect(() => {
    if (!userId) return;
    Promise.all([loadMyAttempts(userId), loadWriting(userId), loadConversations(userId)]).then(
      ([a, w, c]) => {
        setAttempts(a);
        setExtra({ writing: w.map((x) => x.score).reverse(), speaking: c.map((x) => x.score).reverse() });
      },
      (e) => setErr(e instanceof Error ? e.message : String(e)),
    );
  }, [userId]);

  const stats = useMemo(() => skillStats(attempts ?? []), [attempts]);
  if (!data) return null;
  const week = last7Days(data);
  const maxMin = Math.max(data.profile.daily_goal_min, ...week.map((d) => d.minutes));
  const totalMin = data.activity.reduce((s, a) => s + a.minutes, 0);
  const lessonsDone = data.progress.filter((p) => !p.lesson_id.endsWith("-review")).length;
  const totalLessons = UNITS.reduce((s, u) => s + u.lessons.length, 0);
  const wordCounts = { new: 0, learning: 0, difficult: 0, mastered: 0 };
  for (const w of words ?? []) wordCounts[w.status]++;
  const advice = recommendations(data, stats, words);
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  const trend = (xs: number[]) => {
    if (xs.length < 4) return null;
    const h = Math.floor(xs.length / 2);
    return avg(xs.slice(h))! - avg(xs.slice(0, h))!;
  };

  return (
    <div className="flex flex-col gap-4 py-5">
      <h1 className="text-2xl font-extrabold">My progress</h1>
      {err && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">Some details couldn&apos;t load: {err}</p>}

      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          ["Level", data.profile.level ? `${data.profile.level}` : "–"],
          ["Streak", `${computeStreak(data.activity.map((a) => a.date))} 🔥`],
          ["Total time", totalMin >= 60 ? `${Math.floor(totalMin / 60)}h ${totalMin % 60}m` : `${totalMin} min`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line bg-card py-2">
            <p className="text-lg font-extrabold">{v}</p>
            <p className="text-[11px] text-muted">{k}</p>
          </div>
        ))}
      </div>

      <Card className="flex flex-col gap-2">
        <p className="font-semibold">What to do next</p>
        <ul className="flex flex-col gap-2">
          {advice.map((a, i) => (
            <li key={i} className="text-sm">
              {a.text}{" "}
              {a.href && <Link href={a.href} className="font-semibold text-brand underline underline-offset-4">{a.cta}</Link>}
            </li>
          ))}
        </ul>
      </Card>

      <Card className="flex flex-col gap-3">
        <p className="font-semibold">This week</p>
        <div className="flex h-28 items-end gap-2" role="img" aria-label={`Minutes studied per day: ${week.map((d) => `${d.label} ${d.minutes}`).join(", ")}`}>
          {week.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px] tabular-nums text-muted">{d.minutes || ""}</span>
              <div className="w-full rounded-t bg-brand" style={{ height: `${Math.max(2, (d.minutes / maxMin) * 80)}px`, opacity: d.minutes ? 1 : 0.2 }} />
              <span className="text-[10px] text-muted">{d.label}</span>
            </div>
          ))}
        </div>
        {weeklyGoals(data).map((g) => (
          <div key={g.label}>
            <div className="flex justify-between text-sm"><span>{g.label}</span><span className="tabular-nums text-muted">{g.value} / {g.target}</span></div>
            <ProgressBar value={(g.value / g.target) * 100} className="mt-1" />
          </div>
        ))}
      </Card>

      <Card className="flex flex-col gap-3">
        <p className="font-semibold">Skills (from your answers)</p>
        {attempts === null ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : stats.length === 0 ? (
          <p className="text-sm text-muted">Finish a lesson to see your accuracy per skill.</p>
        ) : (
          stats.map((s) => (
            <div key={s.activity}>
              <div className="flex justify-between text-sm">
                <span>{s.label}</span>
                <span className="tabular-nums text-muted">
                  {s.accuracy}%{s.recent !== null && s.earlier !== null ? ` · ${s.recent - s.earlier >= 0 ? "▲" : "▼"} ${Math.abs(s.recent - s.earlier)}` : ""} · {s.answers} answers
                </span>
              </div>
              <ProgressBar value={s.accuracy} className="mt-1" />
            </div>
          ))
        )}
        {extra && (
          <p className="text-sm text-muted">
            Writing: {extra.writing.length ? `${extra.writing.length} texts, average ${avg(extra.writing)}/100${trend(extra.writing) !== null ? ` (${trend(extra.writing)! >= 0 ? "+" : ""}${trend(extra.writing)} recently)` : ""}` : "no texts yet"} ·
            Conversations: {extra.speaking.length ? `${extra.speaking.length}, average ${avg(extra.speaking)}/100` : "none yet"}
          </p>
        )}
      </Card>

      <Card className="flex flex-col gap-2">
        <p className="font-semibold">Vocabulary</p>
        <div className="grid grid-cols-4 gap-2 text-center text-sm">
          {(Object.keys(wordCounts) as (keyof typeof wordCounts)[]).map((k) => (
            <div key={k}><p className="text-lg font-extrabold tabular-nums">{wordCounts[k]}</p><p className="text-[11px] capitalize text-muted">{k}</p></div>
          ))}
        </div>
        <Link href="/words" className="text-sm font-semibold text-brand underline underline-offset-4">See my words</Link>
      </Card>

      <Card className="flex flex-col gap-3">
        <p className="font-semibold">My roadmap</p>
        <p className="text-sm text-muted">
          {lessonsDone} of {totalLessons} lessons done.{" "}
          {data.profile.level && `At the end of ${data.profile.level} you can: ${LEVEL_INFO[data.profile.level].canDo}`}
        </p>
        {milestones(data).map((m) => (
          <div key={m.label}>
            <div className="flex justify-between text-sm"><span>{m.label}</span><span className="tabular-nums text-muted">{m.done}/{m.total}</span></div>
            <ProgressBar value={(m.done / m.total) * 100} className="mt-1" />
          </div>
        ))}
      </Card>
      <BottomNav />
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="placement">
      <Progress />
    </Guard>
  );
}

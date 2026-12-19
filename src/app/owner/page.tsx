"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { Button, Card, Spinner } from "@/components/ui";
import { findLesson, findUnit } from "@/lib/content";
import { LEVEL_INFO } from "@/lib/levels";
import { isLocalMode, ownerLearnerDetail, ownerLearners, ownerOverview } from "@/lib/store";
import type { Activity, OwnerLearner, OwnerOverview } from "@/lib/types";

const ACTIVITY_LABEL: Record<Activity, string> = {
  reading: "Reading",
  listening: "Listening",
  dictation: "Dictation",
  grammar: "Grammar",
  quiz: "Lesson quiz",
  review: "Unit review",
  speaking: "Speaking",
};

function fmtDate(d: string | null) {
  if (!d) return "Never";
  return new Date(d.length === 10 ? d + "T00:00:00" : d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function lessonName(id: string) {
  if (id.endsWith("-review")) {
    const u = findUnit(id.replace(/-review$/, ""));
    return u ? `${u.level} · Unit review: ${u.title_en}` : id;
  }
  const f = findLesson(id);
  return f ? `${f.unit.level} · ${f.lesson.title_en}` : id;
}

type Detail = Awaited<ReturnType<typeof ownerLearnerDetail>>;

function LearnerDetail({ id }: { id: string }) {
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    ownerLearnerDetail(id).then(setD, (e) => setErr(e instanceof Error ? e.message : String(e)));
  }, [id]);

  if (err) return <p role="alert" className="text-sm text-bad">{err}</p>;
  if (!d) return <p className="text-sm text-muted">Loading…</p>;

  // Accuracy per skill from individual answers
  const bySkill = new Map<Activity, { n: number; ok: number; scoreSum: number }>();
  for (const a of d.attempts) {
    const s = bySkill.get(a.activity) ?? { n: 0, ok: 0, scoreSum: 0 };
    s.n++;
    if (a.correct) s.ok++;
    if (a.score !== null) s.scoreSum += a.score;
    bySkill.set(a.activity, s);
  }
  const lessons = [...d.progress].sort((a, b) => a.lesson_id.localeCompare(b.lesson_id));

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      <div>
        <p className="mb-1 text-sm font-semibold">Best lesson scores</p>
        {lessons.length === 0 ? (
          <p className="text-sm text-muted">No lessons finished yet.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {lessons.map((l) => (
              <li key={l.lesson_id} className="flex justify-between gap-3">
                <span className="min-w-0">{lessonName(l.lesson_id)}</span>
                <span className="shrink-0 font-semibold tabular-nums">{l.score}%</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <p className="mb-1 text-sm font-semibold">Results by skill</p>
        {bySkill.size === 0 ? (
          <p className="text-sm text-muted">No answers recorded yet. Answers are recorded from this update onwards.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {[...bySkill.entries()].map(([k, s]) => (
              <li key={k} className="flex justify-between gap-3">
                <span>{ACTIVITY_LABEL[k]}</span>
                <span className="tabular-nums text-muted">
                  {k === "speaking"
                    ? `avg ${Math.round(s.scoreSum / s.n)}/100 · ${s.n} sentences`
                    : `${Math.round((s.ok / s.n) * 100)}% correct · ${s.n} answers`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function LearnerCard({ l }: { l: OwnerLearner }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg font-bold leading-tight">
            {l.name || "(no name yet)"} {l.role === "owner" && <span className="text-xs font-semibold text-brand">· owner</span>}
          </p>
          <p className="truncate text-sm text-muted">{l.email}</p>
        </div>
        <span className="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-sm font-bold text-brand">
          {l.level ? `${l.level} · ${LEVEL_INFO[l.level].en}` : "No level yet"}
        </span>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          ["Last active", fmtDate(l.last_active)],
          ["Streak", `${l.streak} 🔥`],
          ["Lessons", String(l.lessons_done)],
          ["Avg best", l.avg_best_score === null ? "–" : `${l.avg_best_score}%`],
          ["Last 7 days", `${l.minutes_7d} min`],
          ["XP", String(l.xp)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-bg py-2">
            <dt className="text-[11px] text-muted">{k}</dt>
            <dd className="font-bold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted">
        Invited {fmtDate(l.invited_at)} · Last sign-in {l.last_sign_in ? fmtDate(l.last_sign_in) : "never (invite not opened yet)"}
      </p>
      <Button variant="ghost" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "Hide details" : "Show details"}
      </Button>
      {open && <LearnerDetail id={l.id} />}
    </Card>
  );
}

function Owner() {
  const { data } = useApp();
  const [list, setList] = useState<OwnerLearner[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [overview, setOverview] = useState<OwnerOverview | null>(null);
  const [ovErr, setOvErr] = useState<string | null>(null);

  const load = useCallback(() => {
    setErr(null);
    setList(null);
    ownerLearners().then(setList, (e) => setErr(e instanceof Error ? e.message : String(e)));
    // Totals need fix-04; if it isn't installed yet the learner list still works.
    ownerOverview().then(setOverview, (e) => setOvErr(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    if (!isLocalMode) load();
  }, [load]);

  return (
    <div className="flex flex-col gap-4 py-5 pb-12">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold">Learners</h1>
        <Link href="/home" className="text-sm font-semibold text-brand">Back home</Link>
      </header>

      {isLocalMode ? (
        <Card><p>The owner dashboard needs the online database. It isn&apos;t available in local test mode.</p></Card>
      ) : err ? (
        <Card className="flex flex-col gap-3">
          <p className="font-bold text-bad">
            {data?.profile.role === "owner" ? "Couldn't load learners." : "This page is for the app owner only."}
          </p>
          <p className="text-sm text-muted">{err}</p>
          {data?.profile.role === "owner" && <Button onClick={load}>Try again</Button>}
        </Card>
      ) : !list ? (
        <Spinner />
      ) : (
        <>
          {overview ? (
            <Card className="flex flex-col gap-3">
              <dl className="grid grid-cols-3 gap-2 text-center">
                {[
                  ["Learners", overview.learners],
                  ["Active (7 days)", overview.active_7d],
                  ["Minutes (7 days)", overview.minutes_7d],
                  ["Lessons finished", overview.completions],
                  ["Average score", overview.avg_score === null ? "–" : `${overview.avg_score}%`],
                  ["Total minutes", overview.minutes_total],
                  ["Words tracked", overview.words_tracked],
                  ["Texts written", overview.writing_count],
                  ["Conversations", overview.speaking_count],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-bg py-2">
                    <dt className="text-[11px] text-muted">{k}</dt>
                    <dd className="font-bold tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
              {overview.hardest.length > 0 && (
                <div>
                  <p className="mb-1 text-sm font-semibold">Hardest lessons (lowest average score)</p>
                  <ul className="flex flex-col gap-1 text-sm">
                    {overview.hardest.map((h) => (
                      <li key={h.lesson_id} className="flex justify-between gap-3">
                        <span className="min-w-0">{lessonName(h.lesson_id)}</span>
                        <span className="shrink-0 tabular-nums text-muted">{h.avg_score}% · {h.attempts}×</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {overview.xp_buckets.length > 0 && (
                <p className="text-sm text-muted">
                  XP spread: {overview.xp_buckets.map((b) => `${b.from}–${b.from + 99} XP: ${b.learners}`).join(" · ")}
                </p>
              )}
            </Card>
          ) : ovErr ? (
            <p className="text-xs text-muted">Totals aren&apos;t available yet ({ovErr}).</p>
          ) : null}
          <p className="text-sm text-muted">
            {list.length} {list.length === 1 ? "person" : "people"} · invite new learners in Supabase → Authentication → Users.
          </p>
          {list.map((l) => <LearnerCard key={l.id} l={l} />)}
        </>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="auth">
      <Owner />
    </Guard>
  );
}

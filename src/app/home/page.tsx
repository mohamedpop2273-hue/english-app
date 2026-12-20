"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { computeStreak, useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { Ar, Button, ButtonLink, Card, ProgressBar } from "@/components/ui";
import { lessonStatus, nextStep, reviewStatus, unitStatus, UNITS, wordsLearned, reviewId } from "@/lib/content";
import { LEVEL_INFO } from "@/lib/levels";
import { isLocalMode, today } from "@/lib/store";
import { todaysPlan } from "@/lib/plan";
import { BottomNav } from "@/components/Nav";
import { ReminderCard } from "@/components/ReminderCard";

function Stat({ icon, value, label }: { icon: string; value: string | number; label: string }) {
  return (
    <div className="flex flex-col items-center rounded-2xl bg-card border border-line py-3">
      <span className="text-xl" aria-hidden>{icon}</span>
      <span className="text-lg font-extrabold leading-tight">{value}</span>
      <span className="text-[11px] text-muted">{label}</span>
    </div>
  );
}

function Dot({ status, n }: { status: "locked" | "open" | "done"; n: number | string }) {
  const s =
    status === "done" ? "bg-ok text-white" : status === "open" ? "bg-brand text-white ring-4 ring-brand-soft" : "bg-line text-muted";
  return (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${s}`}>
      {status === "done" ? "✓" : status === "locked" ? "🔒" : n}
    </span>
  );
}

function Home() {
  const { data, signOut, pending, retryPending, flash, clearFlash, words, loadWords, mistakes, loadMistakes } = useApp();
  const [menu, setMenu] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryErr, setRetryErr] = useState<string | null>(null);
  const [signOutErr, setSignOutErr] = useState<string | null>(null);

  // The "Saved ✓" message disappears by itself after a few seconds.
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(clearFlash, 4000);
    return () => clearTimeout(t);
  }, [flash, clearFlash]);

  useEffect(() => {
    if (words === null && data) loadWords();
  }, [words, data, loadWords]);
  useEffect(() => {
    if (mistakes === null && data) loadMistakes();
  }, [mistakes, data, loadMistakes]);

  if (!data) return null;
  const mistakesDue = mistakes?.filter((m) => !m.mastered && m.due_date <= today()).length ?? 0;
  const plan = todaysPlan(data, words, null, mistakesDue);
  const { profile, progress, placement, activity } = data;
  const level = profile.level;
  const step = nextStep(level, progress);
  const streak = computeStreak(activity.map((a) => a.date));
  const todayMin = activity.find((a) => a.date === today())?.minutes ?? 0;

  return (
    <div className="flex flex-col gap-4 py-5 pb-12">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted">Hi,</p>
          <h1 className="text-2xl font-extrabold leading-tight">{profile.name} 👋</h1>
        </div>
        <div className="relative flex items-center gap-2">
          {level && (
            <span className="rounded-full bg-brand-soft px-3 py-1 text-sm font-bold text-brand">
              {level} · {LEVEL_INFO[level].en}
            </span>
          )}
          <button aria-label="Menu" onClick={() => setMenu(!menu)} className="h-9 w-9 rounded-full border border-line text-lg">
            ⋯
          </button>
          {menu && (
            <div className="absolute right-0 top-11 z-20 w-48 rounded-xl border border-line bg-card p-1 shadow-lg">
              <Link href="/placement" className="block rounded-lg px-3 py-2.5 text-sm hover:bg-brand-soft">Retake placement test</Link>
              <Link href="/welcome" className="block rounded-lg px-3 py-2.5 text-sm hover:bg-brand-soft">Edit name & goal</Link>
              {profile.role === "owner" && !isLocalMode && (
                <Link href="/owner" className="block rounded-lg px-3 py-2.5 text-sm hover:bg-brand-soft">Owner dashboard</Link>
              )}
              <button
                onClick={() => signOut().catch((e) => setSignOutErr(e instanceof Error ? e.message : "Could not sign out."))}
                className="block w-full rounded-lg px-3 py-2.5 text-left text-sm text-bad hover:bg-bad-soft"
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>

      {flash && (
        <p role="status" className="rounded-xl bg-ok-soft px-4 py-3 text-sm font-semibold text-ok">{flash}</p>
      )}
      {signOutErr && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{signOutErr}</p>}

      {pending > 0 && (
        <Card className="flex flex-col gap-2 border-bad!">
          <p className="font-semibold">
            {pending === 1 ? "1 finished lesson isn't saved yet." : `${pending} finished lessons aren't saved yet.`}
          </p>
          <p className="text-sm text-muted">It&apos;s kept on this device. Connect to the internet and try again.</p>
          {retryErr && <p role="alert" className="text-sm text-bad">{retryErr}</p>}
          <Button
            disabled={retrying}
            onClick={async () => {
              setRetrying(true);
              setRetryErr(null);
              try {
                await retryPending();
              } catch (e) {
                setRetryErr(e instanceof Error ? e.message : "Still couldn't save.");
              }
              setRetrying(false);
            }}
          >
            {retrying ? "Saving…" : "Save now"}
          </Button>
        </Card>
      )}

      <div className="grid grid-cols-3 gap-2">
        <Stat icon="🔥" value={streak} label="day streak" />
        <Stat icon="⭐" value={profile.xp} label="XP" />
        <Stat icon="📚" value={wordsLearned(progress)} label="words" />
      </div>

      <Card>
        <div className="flex justify-between text-sm">
          <span className="font-semibold">Today&apos;s goal</span>
          <span className="text-muted">{Math.min(todayMin, profile.daily_goal_min)} / {profile.daily_goal_min} min</span>
        </div>
        <ProgressBar value={(todayMin / profile.daily_goal_min) * 100} className="mt-2" />
      </Card>

      {plan.length > 0 && (
        <Card className="flex flex-col gap-2">
          <p className="font-semibold">Today&apos;s plan · about {plan.reduce((s, t) => s + t.minutes, 0)} min</p>
          <ul className="flex flex-col gap-1">
            {plan.map((t) => (
              <li key={t.id}>
                <Link href={t.href} className="flex items-center gap-3 rounded-xl py-1.5">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${t.done ? "bg-ok text-white" : "border-2 border-line"}`}>
                    {t.done ? "✓" : ""}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block font-medium ${t.done ? "text-muted line-through" : ""}`}>{t.title}</span>
                    <span className="block truncate text-xs text-muted">{t.detail} · ~{t.minutes} min</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/plan" className="text-sm font-semibold text-brand underline">See my full plan →</Link>
        </Card>
      )}

      <ReminderCard onlyWhenOff />

      {step ? (
        <Card className="bg-brand! text-white border-0!">
          <p className="text-sm opacity-80">
            {step.kind === "lesson" ? `Today's lesson · ${step.unit.level}` : `Unit review · ${step.unit.level}`}
          </p>
          <p className="mt-1 text-xl font-extrabold">
            {step.kind === "lesson" ? step.lesson.title_en : step.unit.title_en}
          </p>
          <Link
            href={step.kind === "lesson" ? `/lesson/${step.lesson.id}` : `/review/${step.unit.id}`}
            className="mt-4 block rounded-xl bg-white py-3 text-center font-bold text-brand"
          >
            {step.kind === "lesson" ? "Start lesson" : "Start review"}
          </Link>
        </Card>
      ) : (
        <Card>
          <p className="font-bold">You finished all available lessons! 🎉</p>
          <p className="text-sm text-muted mt-1">New units are coming soon.</p>
        </Card>
      )}

      {placement && (
        <Card>
          <p className="font-semibold mb-2">Your skills</p>
          {(["vocabulary", "grammar", "reading"] as const).map((s) => (
            <div key={s} className="mb-2">
              <div className="flex justify-between text-sm capitalize"><span>{s}</span><span className="text-muted">{placement.scores_per_skill[s]}%</span></div>
              <ProgressBar value={placement.scores_per_skill[s]} className="mt-1" />
            </div>
          ))}
          <p className="text-xs text-muted mt-1">From your placement test. <Link href="/progress" className="underline">See your skills from lessons</Link>.</p>
        </Card>
      )}

      <h2 className="mt-2 text-lg font-extrabold">Learning path</h2>
      {UNITS.map((unit, ui) => {
        const us = unitStatus(unit, ui, level, progress);
        const rs = reviewStatus(unit, progress);
        const review = progress.find((p) => p.lesson_id === reviewId(unit.id));
        return (
          <Card key={unit.id} className={us === "locked" ? "opacity-60" : ""}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-brand">{unit.level} · {LEVEL_INFO[unit.level].en}</p>
                <p className="text-lg font-bold leading-tight">{unit.title_en}</p>
                {(unit.level === "A1" || unit.level === "A2") && <Ar className="text-sm text-muted">{unit.title_ar}</Ar>}
              </div>
              {us === "done" && <span className="rounded-full bg-ok-soft px-2 py-1 text-xs font-bold text-ok">Passed</span>}
              {us === "locked" && <span className="text-xl" aria-label="Locked">🔒</span>}
            </div>
            {us !== "locked" && (
              <ul className="mt-3 flex flex-col gap-1">
                {unit.lessons.map((l, li) => {
                  const st = lessonStatus(unit, li, progress);
                  const score = progress.find((p) => p.lesson_id === l.id)?.score;
                  const row = (
                    <div className="flex items-center gap-3 rounded-xl py-1.5">
                      <Dot status={st} n={li + 1} />
                      <span className={`flex-1 font-medium ${st === "locked" ? "text-muted" : ""}`}>{l.title_en}</span>
                      {score !== undefined && <span className="text-xs text-muted">{score}%</span>}
                    </div>
                  );
                  return <li key={l.id}>{st === "locked" ? row : <Link href={`/lesson/${l.id}`}>{row}</Link>}</li>;
                })}
                <li>
                  {(() => {
                    const row = (
                      <div className="flex items-center gap-3 rounded-xl py-1.5">
                        <Dot status={rs} n="★" />
                        <span className={`flex-1 font-semibold ${rs === "locked" ? "text-muted" : ""}`}>Unit review</span>
                        {review && <span className="text-xs text-muted">{review.score}%</span>}
                      </div>
                    );
                    return rs === "locked" ? row : <Link href={`/review/${unit.id}`}>{row}</Link>;
                  })()}
                </li>
              </ul>
            )}
            {us === "locked" && <p className="mt-2 text-sm text-muted">Pass the previous unit review (70%+) to unlock.</p>}
          </Card>
        );
      })}

      {!step && <ButtonLink href="/placement" variant="ghost">Retake placement test</ButtonLink>}
      <BottomNav />
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="placement">
      <Home />
    </Guard>
  );
}

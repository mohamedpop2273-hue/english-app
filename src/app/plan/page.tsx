"use client";

import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { BottomNav } from "@/components/Nav";
import { ArabicHelp } from "@/components/Reading";
import { ReminderCard } from "@/components/ReminderCard";
import { ButtonLink, Card, ProgressBar } from "@/components/ui";
import { PASS_SCORE } from "@/lib/content";
import { learningPlan } from "@/lib/learningPlan";
import { helpMode } from "@/lib/levels";

function Plan() {
  const { data } = useApp();
  const plan = data ? learningPlan(data) : null;
  if (!plan) return null;
  const mode = helpMode(plan.level);
  const weekMinutes = plan.routine.reduce((s, r) => s + r.perWeek * r.minutes, 0);

  return (
    <div className="flex flex-col gap-4 py-5">
      <div className="flex items-center gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand text-xl font-extrabold text-white">{plan.level}</div>
        <div>
          <h1 className="text-2xl font-extrabold">My plan</h1>
          <p className="text-sm text-muted">{plan.info.en} · {plan.goal} minutes a day</p>
        </div>
      </div>

      <Card className="flex flex-col gap-2">
        <p className="font-semibold">🎯 Your goal for {plan.level}</p>
        <p className="text-[15px]">{plan.info.canDo}</p>
        <ArabicHelp mode={mode} text={plan.info.canDoAr} className="text-sm text-muted" />
      </Card>

      {plan.start ? (
        <Card className="flex flex-col gap-2 border-0! bg-brand! text-white">
          <p className="text-sm opacity-80">📍 Start here</p>
          <p className="text-xl font-extrabold">{plan.start.title}</p>
          <p className="text-sm opacity-80">{plan.start.detail}</p>
          <Link href={plan.start.href} className="mt-1 block rounded-xl bg-white py-3 text-center font-semibold text-brand">Start now</Link>
        </Card>
      ) : (
        <Card><p className="font-semibold">🎉 You have finished every unit in the course. Keep reading books and practising.</p></Card>
      )}

      {plan.focus && (
        <Card className="flex flex-col gap-3">
          <p className="font-semibold">💪 Your focus</p>
          <div className="grid grid-cols-2 gap-2 text-center">
            {plan.strongest && (
              <div className="rounded-xl bg-ok-soft p-2">
                <p className="text-xs text-muted">Strongest</p>
                <p className="font-bold text-ok">{plan.strongest.skill} · {plan.strongest.score}%</p>
              </div>
            )}
            <div className={`rounded-xl bg-bad-soft p-2 ${plan.strongest ? "" : "col-span-2"}`}>
              <p className="text-xs text-muted">Needs work</p>
              <p className="font-bold text-bad">{plan.focus.skill} · {plan.focus.score}%</p>
            </div>
          </div>
          <ul className="flex flex-col gap-3">
            {plan.focus.tips.map((t) => (
              <li key={t.text} className="flex flex-col gap-1">
                <p className="text-[15px]">• {t.text}</p>
                <ArabicHelp mode={mode} text={t.ar} className="text-sm text-muted" />
                {t.href && <Link href={t.href} className="text-sm font-semibold text-brand underline">{t.cta} →</Link>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="flex flex-col gap-2">
        <p className="font-semibold">📅 Your week</p>
        <p className="text-sm text-muted">Based on {plan.goal} minutes a day (about {weekMinutes} minutes a week).</p>
        <ul className="flex flex-col divide-y divide-line">
          {plan.routine.map((r) => (
            <li key={r.label}>
              <Link href={r.href} className="flex items-center justify-between gap-3 py-2.5">
                <span>
                  <span className="block font-medium">{r.label}</span>
                  {mode !== "toggle" && <span lang="ar" dir="rtl" className="block text-xs text-muted">{r.ar}</span>}
                </span>
                <span className="shrink-0 text-sm text-muted">{r.perWeek === 7 ? "every day" : `${r.perWeek}× a week`} · {r.minutes} min</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">The home screen shows exactly what to do each day.</p>
      </Card>

      <Card className="flex flex-col gap-3">
        <p className="font-semibold">🗺️ Your path</p>
        {plan.stepsLeftAtLevel > 0 && (
          <p className="text-sm">
            {plan.stepsLeftAtLevel} {plan.stepsLeftAtLevel === 1 ? "step" : "steps"} left to finish the {plan.level} lessons: about{" "}
            <b>{plan.weeksAtLevel} {plan.weeksAtLevel === 1 ? "week" : "weeks"}</b> at your pace.
          </p>
        )}
        <ul className="flex flex-col gap-3">
          {plan.path.map((u) => (
            <li key={u.id} className={`rounded-xl border p-3 ${u.current ? "border-brand bg-brand-soft" : "border-line"}`}>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold">{u.level} · {u.title}</span>
                <span className="shrink-0 text-muted">{u.passed ? "✓ Passed" : u.current ? "Now" : `${u.done}/${u.total}`}</span>
              </div>
              <ProgressBar value={((u.done + (u.passed ? 1 : 0)) / (u.total + 1)) * 100} className="mt-2" />
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">Each unit: {plan.path[0]?.total ?? 5} lessons, then a unit review ({PASS_SCORE}% to pass). Finishing the lessons is the first step; reading, listening and speaking every week is what makes the level stick.</p>
      </Card>

      {plan.books.length > 0 && (
        <Card className="flex flex-col gap-2">
          <p className="font-semibold">📚 Books for your level</p>
          {plan.books.map((b) => (
            <Link key={b.id} href={`/books/${b.id}`} className="flex items-center gap-3 rounded-xl py-1.5">
              <span className="text-2xl" aria-hidden>{b.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{b.title}</span>
                <span className="block truncate text-xs text-muted">{b.blurb}</span>
              </span>
            </Link>
          ))}
        </Card>
      )}

      <ReminderCard />

      <ButtonLink href="/home">Go to today&apos;s lessons</ButtonLink>
      <p className="text-center text-xs text-muted">
        Think your level is wrong? <Link href="/placement" className="underline">Retake the placement test</Link>
      </p>
      <BottomNav />
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="placement">
      <Plan />
    </Guard>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { Ar, Button, Card } from "@/components/ui";

const GOALS = [10, 20, 30];

function Welcome() {
  const { data, setName } = useApp();
  const router = useRouter();
  const [name, setN] = useState(data?.profile.name ?? "");
  const [goal, setGoal] = useState(data?.profile.daily_goal_min ?? 10);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function next() {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      await setName(name.trim(), goal);
      router.replace(data?.placement ? "/home" : "/placement");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save. Please try again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col gap-5 py-10">
      <div>
        <h1 className="text-3xl font-extrabold">Welcome! 👋</h1>
        <p className="mt-2 text-muted">Let&apos;s set things up. It takes one minute.</p>
      </div>

      <Card className="flex flex-col gap-3">
        <label htmlFor="name" className="font-semibold">What&apos;s your name?</label>
        <input
          id="name"
          value={name}
          onChange={(e) => setN(e.target.value)}
          placeholder="Your name"
          autoComplete="given-name"
          className="w-full rounded-xl border-2 border-line bg-bg px-4 py-3 text-base outline-none focus:border-brand"
        />
      </Card>

      <Card className="flex flex-col gap-3">
        <p className="font-semibold">Daily goal</p>
        <div className="grid grid-cols-3 gap-2">
          {GOALS.map((g) => (
            <button
              key={g}
              onClick={() => setGoal(g)}
              className={`rounded-xl border-2 py-3 font-semibold ${goal === g ? "border-brand bg-brand-soft text-brand" : "border-line"}`}
            >
              {g} min
            </button>
          ))}
        </div>
      </Card>

      <Card className="flex flex-col gap-2">
        <p className="font-semibold">How it works</p>
        <ol className="list-decimal pl-5 text-[15px] text-muted space-y-1">
          <li>Take a short placement test (about 10 minutes).</li>
          <li>Get your level: A1 (beginner) to C2 (proficient).</li>
          <li>Follow your daily plan: lessons, word review, writing, speaking and listening.</li>
        </ol>
        <Ar className="text-sm text-muted">
          هتعمل اختبار قصير يحدد مستواك، وبعدين تمشي على دروس يومية فيها كلمات جديدة وقراءة وقواعد واختبار صغير.
        </Ar>
      </Card>

      {err && (
        <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">
          Couldn&apos;t save your details. {err}
        </p>
      )}
      <Button disabled={!name.trim() || busy} onClick={next} className={err ? "" : "mt-auto"}>
        {busy ? "Saving…" : err ? "Try again" : "Continue"}
      </Button>
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="auth">
      <Welcome />
    </Guard>
  );
}

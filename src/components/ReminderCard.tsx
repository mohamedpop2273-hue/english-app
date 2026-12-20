"use client";

import { useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { Button, Card } from "./ui";
import { pushStatus, turnOffReminders, turnOnReminders, type PushStatus } from "@/lib/push";
import { isLocalMode } from "@/lib/store";

/** Turns the daily reminder on or off for this phone. */
export function ReminderCard({ onlyWhenOff = false }: { onlyWhenOff?: boolean }) {
  const { userId } = useApp();
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [touched, setTouched] = useState(false); // used the card during this visit

  useEffect(() => {
    pushStatus().then(setStatus, () => setStatus("unsupported"));
  }, []);

  if (!status || status === "not-configured" || isLocalMode) return null;
  // On the home screen: only an invitation to turn it on (kept visible right after using it)
  if (onlyWhenOff && status !== "off" && !touched) return null;

  async function run(fn: () => Promise<void>) {
    setTouched(true);
    setBusy(true);
    setErr(null);
    try {
      await fn();
      setStatus(await pushStatus());
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    }
    setBusy(false);
  }

  return (
    <Card className="flex flex-col gap-2">
      <p className="font-semibold">🔔 Daily reminder</p>
      {status === "on" && (
        <>
          <p className="text-sm text-muted">On for this phone. You get one reminder in the evening, only on days you haven&apos;t studied yet.</p>
          <Button variant="ghost" disabled={busy} onClick={() => run(turnOffReminders)}>Turn off</Button>
        </>
      )}
      {status === "off" && (
        <>
          <p className="text-sm text-muted">Get one reminder in the evening on days you haven&apos;t studied yet.</p>
          <Button disabled={busy || !userId} onClick={() => run(() => turnOnReminders(userId!))}>{busy ? "Turning on…" : "Turn on reminders"}</Button>
        </>
      )}
      {status === "needs-install" && (
        <p className="text-sm text-muted">
          On iPhone, reminders work only when the app is on your Home Screen: tap Share <span aria-hidden>⬆️</span>, then &ldquo;Add to Home Screen&rdquo;, and open the app from there.
        </p>
      )}
      {status === "blocked" && <p className="text-sm text-muted">Notifications are blocked for this site. Allow them in your browser settings, then come back.</p>}
      {status === "unsupported" && <p className="text-sm text-muted">This browser can&apos;t show reminders. Try Chrome on Android, or Safari on iPhone (iOS 16.4 or newer).</p>}
      {err && <p role="alert" className="text-sm text-bad">{err}</p>}
    </Card>
  );
}

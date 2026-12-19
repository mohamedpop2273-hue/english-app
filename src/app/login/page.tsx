"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Ar, Button, Card } from "@/components/ui";
import { isLocalMode, sendMagicLink } from "@/lib/store";

export default function Login() {
  const { ready, userId, startLocal } = useApp();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (ready && userId) router.replace("/");
  }, [ready, userId, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await sendMagicLink(email.trim());
    setBusy(false);
    if (r.error) setErr(r.error);
    else setSent(true);
  }

  return (
    <div className="flex min-h-dvh flex-col justify-center gap-6 py-10">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-brand text-3xl font-extrabold text-white shadow-lg">
          En
        </div>
        <h1 className="text-3xl font-extrabold">Learn English</h1>
        <p className="mt-2 text-muted">From beginner to advanced, a few minutes a day.</p>
        <Ar className="mt-1 text-center! text-muted">اتعلم إنجليزي من الصفر للاحتراف، كام دقيقة كل يوم.</Ar>
      </div>

      {isLocalMode ? (
        <Card className="flex flex-col gap-3">
          <p className="font-semibold">Local test mode</p>
          <p className="text-sm text-muted">
            No account is connected yet, so your progress is saved only in this browser.
          </p>
          <Button onClick={() => { startLocal(); router.replace("/welcome"); }}>Start</Button>
        </Card>
      ) : sent ? (
        <Card>
          <p className="text-lg font-bold">Check your email 📬</p>
          <p className="mt-2 text-muted">
            We sent a login link to <b>{email}</b>. Open it on this device to sign in.
          </p>
          <Ar className="mt-2 text-sm text-muted">بعتنالك لينك على الإيميل. افتحه من نفس الموبايل عشان تدخل.</Ar>
        </Card>
      ) : (
        <Card>
          <form onSubmit={submit} className="flex flex-col gap-3">
            <label htmlFor="email" className="font-semibold">Your email</label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-xl border-2 border-line bg-bg px-4 py-3 text-base outline-none focus:border-brand"
            />
            {err && <p className="text-sm text-bad">{err}</p>}
            <Button disabled={busy || !email}>{busy ? "Sending…" : "Send me a login link"}</Button>
            <p className="text-xs text-muted text-center">No password needed. Only invited learners can sign in.</p>
          </form>
        </Card>
      )}
    </div>
  );
}

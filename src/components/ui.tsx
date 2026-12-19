"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** English runs inside Arabic text, e.g. "I am a student." or "have / has". */
const LATIN_RUN = /[A-Za-z][A-Za-z0-9'’\-]*(?:(?:\s*[,/+]\s*|\s+)[A-Za-z0-9'’\-]+)*[.!?]?/g;

/** Wraps each English run in an LTR <bdi> so it never gets scrambled inside RTL text. */
function isolateLatin(node: React.ReactNode): React.ReactNode {
  if (typeof node !== "string") return node;
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of node.matchAll(LATIN_RUN)) {
    if (m.index! > last) out.push(node.slice(last, m.index));
    out.push(
      <bdi key={m.index} dir="ltr" lang="en">
        {m[0]}
      </bdi>,
    );
    last = m.index! + m[0].length;
  }
  out.push(node.slice(last));
  return out;
}

export function Ar({ children, inline = false, className = "" }: { children: React.ReactNode; inline?: boolean; className?: string }) {
  const content = isolateLatin(children);
  return inline ? (
    <span lang="ar" dir="rtl" className={`ar-inline ${className}`}>{content}</span>
  ) : (
    <p lang="ar" dir="rtl" className={`ar ${className}`}>{content}</p>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-card border border-line p-4 shadow-sm ${className}`}>{children}</div>;
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "ok" | "bad" };
export function Button({ variant = "primary", className = "", ...p }: BtnProps) {
  const styles = {
    primary: "bg-brand text-white active:opacity-90 disabled:opacity-40",
    ghost: "bg-transparent text-brand border border-line active:bg-brand-soft",
    ok: "bg-ok text-white",
    bad: "bg-bad text-white",
  }[variant];
  return <button {...p} className={`w-full rounded-xl px-4 py-3.5 text-base font-semibold transition ${styles} ${className}`} />;
}

export function ButtonLink({ href, children, variant = "primary" }: { href: string; children: React.ReactNode; variant?: "primary" | "ghost" }) {
  const styles = variant === "primary" ? "bg-brand text-white" : "text-brand border border-line";
  return (
    <Link href={href} className={`block w-full text-center rounded-xl px-4 py-3.5 text-base font-semibold ${styles}`}>
      {children}
    </Link>
  );
}

export function ProgressBar({ value, className = "" }: { value: number; className?: string }) {
  return (
    <div className={`h-2.5 w-full rounded-full bg-line overflow-hidden ${className}`}>
      <div className="h-full rounded-full bg-brand transition-all duration-500" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function Spinner() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand border-t-transparent" />
    </div>
  );
}

/** Speaks English text with the phone's built-in voice (free). */
export function SpeakButton({ text, label = "Listen" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  useEffect(() => setOk(typeof window !== "undefined" && "speechSynthesis" in window), []);
  if (!ok) return null;
  return (
    <button
      type="button"
      aria-label={`${label}: ${text}`}
      onClick={(e) => {
        e.stopPropagation();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "en-US";
        u.rate = 0.9;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      }}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand active:scale-95"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M11 5 6 9H2v6h4l5 4V5z" />
        <path d="M15.5 8.5a5 5 0 0 1 0 7" />
        <path d="M19 5a10 10 0 0 1 0 14" />
      </svg>
    </button>
  );
}

/** Top bar with close (X), optional back (‹) button, and progress. */
export function StepHeader({
  progress,
  closeHref = "/home",
  onBack,
}: {
  progress: number;
  closeHref?: string;
  onBack?: () => void;
}) {
  return (
    <div className="sticky top-0 z-10 -mx-4 flex items-center gap-2 bg-bg/95 px-4 py-3 backdrop-blur">
      <Link href={closeHref} aria-label="Close" className="flex h-9 w-9 items-center justify-center text-muted text-2xl leading-none">
        ×
      </Link>
      <button
        type="button"
        onClick={onBack}
        disabled={!onBack}
        aria-label="Back"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-2xl leading-none text-brand disabled:invisible active:bg-brand-soft"
      >
        ‹
      </button>
      <ProgressBar value={progress} />
    </div>
  );
}

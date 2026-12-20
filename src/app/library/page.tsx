"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { BottomNav } from "@/components/Nav";
import { Card } from "@/components/ui";
import { LIBRARY } from "@/lib/library";
import { LEVELS, type Level } from "@/lib/types";

function Library() {
  const { data } = useApp();
  const [lv, setLv] = useState<Level>(data?.profile.level ?? "A1");
  const [kind, setKind] = useState<"all" | "reading" | "listening">("all");
  const items = LIBRARY.filter((i) => i.level === lv && (kind === "all" || i.kind === kind));
  return (
    <div className="flex flex-col gap-4 py-5">
      <h1 className="text-2xl font-extrabold">Library</h1>
      <Link href="/books">
        <Card className="flex items-center gap-3 border-brand bg-brand-soft">
          <span className="text-3xl" aria-hidden>📖</span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">Short books</span>
            <span className="block text-sm text-muted">Stories for every level. Tap any word to see its meaning.</span>
          </span>
          <span className="text-brand" aria-hidden>→</span>
        </Card>
      </Link>
      <Link href="/podcasts">
        <Card className="flex items-center gap-3 border-brand bg-brand-soft">
          <span className="text-3xl" aria-hidden>🎧</span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">Podcasts</span>
            <span className="block text-sm text-muted">Long conversations on real topics, with a transcript you can tap.</span>
          </span>
          <span className="text-brand" aria-hidden>→</span>
        </Card>
      </Link>
      <p className="text-sm text-muted">Every reading text and listening dialogue in the course. Read or listen any time, as often as you like.</p>
      <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="Level">
        {LEVELS.map((l) => (
          <button key={l} role="tab" aria-selected={lv === l} onClick={() => setLv(l)} className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold ${lv === l ? "border-brand bg-brand text-white" : "border-line text-muted"}`}>{l}</button>
        ))}
      </div>
      <div className="flex gap-2" role="tablist" aria-label="Type">
        {(["all", "reading", "listening"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={`rounded-full border px-3 py-1 text-sm capitalize ${kind === k ? "border-ink font-semibold" : "border-line text-muted"}`}>{k}</button>
        ))}
      </div>
      {items.map((i) => (
        <Link key={i.id} href={`/library/${i.id}`}>
          <Card className="flex items-center gap-3">
            <span className="text-2xl" aria-hidden>{i.kind === "reading" ? "📰" : "🎧"}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{i.title}</span>
              <span className="block text-sm text-muted">{i.kind === "reading" ? `${i.words} words` : `${i.lines} lines`} · topic: {i.topic}</span>
            </span>
          </Card>
        </Link>
      ))}
      <BottomNav />
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="placement">
      <Library />
    </Guard>
  );
}

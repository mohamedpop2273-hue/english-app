"use client";

import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { BottomNav } from "@/components/Nav";
import { Card } from "@/components/ui";
import { PODCASTS, podcastMinutes } from "@/lib/books";
import { LEVELS } from "@/lib/types";

function Shelf() {
  const { data } = useApp();
  const mine = data?.profile.level ?? "A1";
  return (
    <div className="flex flex-col gap-4 py-5">
      <Link href="/library" className="text-sm text-brand underline">← Library</Link>
      <h1 className="text-2xl font-extrabold">Podcasts</h1>
      <p className="text-sm text-muted">
        Long conversations between Mona and Adam about real topics. Listen first, then open the transcript and tap any word to see its meaning.
      </p>
      {LEVELS.map((lv) => {
        const list = PODCASTS.filter((p) => p.level === lv);
        if (!list.length) return null;
        return (
          <section key={lv} className="flex flex-col gap-2">
            <h2 className="text-sm font-bold text-brand">
              {lv} {lv === mine && <span className="ml-1 rounded-full bg-brand px-2 py-0.5 text-[11px] text-white">Your level</span>}
            </h2>
            {list.map((p) => (
              <Link key={p.id} href={`/podcasts/${p.id}`}>
                <Card className="flex items-center gap-3">
                  <span className="text-3xl" aria-hidden>{p.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{p.title}</span>
                    <span className="block text-sm text-muted">{p.blurb}</span>
                    <span className="mt-1 block text-xs text-muted">🎧 about {podcastMinutes(p)} min · {p.segments.length} parts</span>
                  </span>
                </Card>
              </Link>
            ))}
          </section>
        );
      })}
      <BottomNav />
    </div>
  );
}

export default function Page() {
  return (
    <Guard need="placement">
      <Shelf />
    </Guard>
  );
}

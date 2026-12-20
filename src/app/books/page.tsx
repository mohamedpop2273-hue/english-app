"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { BottomNav } from "@/components/Nav";
import { Card } from "@/components/ui";
import { BOOKS, wordCount } from "@/lib/books";
import { bookmark } from "@/lib/bookProgress";
import { levelIndex } from "@/lib/levels";
import { LEVELS } from "@/lib/types";

function Shelf() {
  const { data } = useApp();
  const mine = data?.profile.level ?? "A1";
  const [marks, setMarks] = useState<Record<string, ReturnType<typeof bookmark>>>({});
  useEffect(() => setMarks(Object.fromEntries(BOOKS.map((b) => [b.id, bookmark(b.id)]))), []);

  return (
    <div className="flex flex-col gap-4 py-5">
      <Link href="/library" className="text-sm text-brand underline">← Library</Link>
      <h1 className="text-2xl font-extrabold">Short books</h1>
      <p className="text-sm text-muted">Short stories written for learners. Tap any word to see its meaning in Arabic, hear it, and add it to your words.</p>
      {LEVELS.map((lv) => {
        const list = BOOKS.filter((b) => b.level === lv);
        if (!list.length) return null;
        const hard = levelIndex(lv) > levelIndex(mine) + 1;
        return (
          <section key={lv} className="flex flex-col gap-2">
            <h2 className="text-sm font-bold text-brand">
              {lv} {lv === mine && <span className="ml-1 rounded-full bg-brand px-2 py-0.5 text-[11px] text-white">Your level</span>}
              {hard && <span className="ml-1 text-[11px] font-normal text-muted">· a challenge for now</span>}
            </h2>
            {list.map((b) => {
              const m = marks[b.id];
              return (
                <Link key={b.id} href={`/books/${b.id}`}>
                  <Card className="flex items-center gap-3">
                    <span className="text-3xl" aria-hidden>{b.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{b.title}</span>
                      <span className="block text-sm text-muted">{b.blurb}</span>
                      <span className="mt-1 block text-xs text-muted">
                        {b.chapters.length} chapters · {wordCount(b)} words
                        {m?.finished ? " · ✓ Finished" : m ? ` · Chapter ${m.chapter + 1}` : ""}
                      </span>
                    </span>
                  </Card>
                </Link>
              );
            })}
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

"use client";

import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { Guard } from "@/components/Guard";
import { BottomNav } from "@/components/Nav";
import { Card } from "@/components/ui";
import { today } from "@/lib/progress";

const AREAS = [
  { href: "/words/review", icon: "🧠", title: "Word review", text: "Review the words that are due today." },
  { href: "/practice/write", icon: "✍️", title: "Writing", text: "Write short texts and get an automatic check with explanations." },
  { href: "/practice/speak", icon: "💬", title: "Conversations", text: "Answer out loud in real-life situations." },
  { href: "/practice/pronounce", icon: "🗣️", title: "Pronunciation", text: "Practise sounds that are hard for Arabic speakers." },
  { href: "/library", icon: "📚", title: "Reading & listening library", text: "All texts and dialogues, any time, by level." },
];

function Practice() {
  const { words } = useApp();
  const due = words?.filter((w) => w.due_date <= today()).length;
  return (
    <div className="flex flex-col gap-3 py-5">
      <h1 className="text-2xl font-extrabold">Practice</h1>
      <p className="text-sm text-muted">Extra practice beyond your lessons. Every minute counts towards your daily goal.</p>
      {AREAS.map((a) => (
        <Link key={a.href} href={a.href}>
          <Card className="flex items-center gap-3">
            <span className="text-3xl" aria-hidden>{a.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold">{a.title}</span>
              <span className="block text-sm text-muted">{a.text}</span>
            </span>
            {a.href === "/words/review" && !!due && (
              <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">{due}</span>
            )}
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
      <Practice />
    </Guard>
  );
}

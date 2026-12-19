/**
 * Free writing checker: forwards the learner's text to the public LanguageTool API
 * (https://languagetool.org/http-api/) and returns the issues it finds.
 * - Runs on the server so the browser never talks to the third party directly.
 * - Only signed-in learners can use it (checked with their Supabase session).
 * - Small per-user limit to stay inside LanguageTool's free limits.
 * This is a grammar/spelling checker, not AI. AI feedback is a deferred paid feature.
 */
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

const LT_URL = process.env.LANGUAGETOOL_URL || "https://api.languagetool.org/v2/check";
const MAX_CHARS = 3000;
const PER_MINUTE = 6;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const SUPABASE_KEY = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?.trim();
const localMode = !SUPABASE_URL || !SUPABASE_KEY;

// Best-effort limit per server instance (enough for a small invited group).
const recent = new Map<string, number[]>();

type LTMatch = {
  message: string;
  shortMessage?: string;
  offset: number;
  length: number;
  replacements: { value: string }[];
  rule: { description: string; category: { id: string } };
};

export async function POST(req: Request) {
  // 1) Who is asking?
  let who = "local";
  if (!localMode) {
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    const sb = createClient(SUPABASE_URL!, SUPABASE_KEY!, { auth: { persistSession: false } });
    const { data, error } = await sb.auth.getUser(token);
    if (error || !data.user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    who = data.user.id;
  }

  // 2) Limit
  const now = Date.now();
  const times = (recent.get(who) ?? []).filter((t) => now - t < 60_000);
  if (times.length >= PER_MINUTE)
    return NextResponse.json({ error: "Too many checks in a minute. Wait a moment and try again." }, { status: 429 });
  times.push(now);
  recent.set(who, times);

  // 3) Validate
  let text = "";
  try {
    const body = (await req.json()) as { text?: unknown };
    text = typeof body.text === "string" ? body.text : "";
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  text = text.trim();
  if (!text) return NextResponse.json({ error: "Write something first." }, { status: 400 });
  if (text.length > MAX_CHARS)
    return NextResponse.json({ error: `Please keep it under ${MAX_CHARS} characters.` }, { status: 400 });

  // 4) Check
  try {
    const res = await fetch(LT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ text, language: "en-US", enabledOnly: "false" }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 429)
      return NextResponse.json({ error: "The free checker is busy. Try again in a minute." }, { status: 503 });
    if (!res.ok) return NextResponse.json({ error: "The checker isn't available right now. Try again later." }, { status: 502 });
    const data = (await res.json()) as { matches: LTMatch[] };
    const issues = data.matches.map((m) => ({
      offset: m.offset,
      length: m.length,
      message: m.message,
      shortMessage: m.shortMessage ?? "",
      replacements: m.replacements.slice(0, 3).map((r) => r.value),
      rule: m.rule.description,
      category: m.rule.category.id,
    }));
    return NextResponse.json({ text, issues });
  } catch {
    return NextResponse.json({ error: "Couldn't reach the checker. Check your connection and try again." }, { status: 502 });
  }
}

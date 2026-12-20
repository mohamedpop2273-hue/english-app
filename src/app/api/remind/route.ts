import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";

/**
 * Daily reminder, called once a day by Vercel Cron (see vercel.json).
 * Sends one notification to each subscribed phone whose owner hasn't studied today (Cairo time).
 * Needs these server-only settings in Vercel: CRON_SECRET, SUPABASE_SERVICE_ROLE_KEY,
 * NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.
 */
export const dynamic = "force-dynamic";

function cairoDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!url || !serviceKey || !publicKey || !privateKey) return Response.json({ error: "Reminders are not set up yet" }, { status: 503 });

  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://english-app-ruddy-psi.vercel.app", publicKey, privateKey);
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const today = cairoDate();

  const [subs, studied, profiles] = await Promise.all([
    db.from("push_subscriptions").select("endpoint,p256dh,auth,user_id"),
    db.from("activity_log").select("user_id").eq("date", today),
    db.from("profiles").select("id,name,streak"),
  ]);
  if (subs.error || studied.error || profiles.error) return Response.json({ error: "Database read failed" }, { status: 500 });

  const done = new Set((studied.data ?? []).map((r) => r.user_id as string));
  const people = new Map((profiles.data ?? []).map((p) => [p.id as string, p as { name: string; streak: number }]));
  let sent = 0;
  let removed = 0;

  for (const s of subs.data ?? []) {
    if (done.has(s.user_id)) continue;
    const p = people.get(s.user_id);
    const first = p?.name?.split(" ")[0];
    const body =
      p && p.streak > 0
        ? `Keep your ${p.streak}-day streak going 🔥 A short lesson is enough.`
        : "10 minutes of English today? Your next lesson is ready.";
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: first ? `${first}, time for English` : "Time for English", body, url: "/home" }),
        { TTL: 6 * 3600 },
      );
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      // The phone unsubscribed or the app was removed: forget this address
      if (code === 404 || code === 410) {
        await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        removed++;
      }
    }
  }
  return Response.json({ date: today, sent, removed });
}

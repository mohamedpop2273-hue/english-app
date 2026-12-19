/**
 * Storage layer.
 * - If NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set → data is saved in Supabase
 *   (login with email magic link).
 * - If not set → "local test mode": data is saved only in this browser (for testing on your PC).
 */
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { ActivityDay, LessonProgress, PlacementResult, Profile, SpeakingAttempt, UserData } from "./types";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Supabase calls this the "publishable" key (older projects: "anon" key). Either works.
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isLocalMode = !SUPABASE_URL?.trim() || !SUPABASE_ANON_KEY?.trim();

let _sb: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!_sb) {
    _sb = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
      auth: { flowType: "implicit", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
    });
  }
  return _sb;
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ---------------- Local mode ----------------
const LS_KEY = "english-app-local-v1";

function readLocal(): UserData | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as UserData) : null;
  } catch {
    return null;
  }
}
function writeLocal(d: UserData) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(d));
  } catch {
    /* ignore */
  }
}

function emptyProfile(id: string): Profile {
  return { id, name: "", role: "owner", level: null, daily_goal_min: 10, streak: 0, xp: 0 };
}

// ---------------- Public API ----------------

export async function getUserId(): Promise<string | null> {
  if (isLocalMode) return readLocal()?.profile.id ?? null;
  const { data } = await supabase().auth.getSession();
  return data.session?.user.id ?? null;
}

export async function sendMagicLink(email: string): Promise<{ error?: string }> {
  const { error } = await supabase().auth.signInWithOtp({
    email,
    options: {
      // Only people the owner invited in Supabase can log in.
      shouldCreateUser: false,
      emailRedirectTo: window.location.origin,
    },
  });
  if (error) {
    if (/signups not allowed|not found|otp_disabled/i.test(error.message)) {
      return { error: "This email is not invited yet. Ask the app owner to invite you." };
    }
    if (/rate limit|too many/i.test(error.message)) {
      return { error: "Too many login emails were sent. Please wait a few minutes and try again." };
    }
    if (/for security purposes/i.test(error.message)) {
      return { error: "Please wait a minute before asking for another login link." };
    }
    return { error: error.message };
  }
  return {};
}

export function startLocal(): UserData {
  const d: UserData = { profile: emptyProfile("local-user"), progress: [], placement: null, activity: [] };
  writeLocal(d);
  return d;
}

export async function signOut() {
  if (isLocalMode) {
    localStorage.removeItem(LS_KEY);
    localStorage.removeItem("english-app-local-speaking-v1");
    return;
  }
  await supabase().auth.signOut();
}

export async function loadUserData(userId: string): Promise<UserData> {
  if (isLocalMode) return readLocal() ?? startLocal();
  const sb = supabase();
  const [p, prog, place, act] = await Promise.all([
    sb.from("profiles").select("*").eq("id", userId).maybeSingle(),
    sb.from("lesson_progress").select("lesson_id,status,score,completed_at").eq("user_id", userId),
    sb.from("placement_results").select("level,scores_per_skill,taken_at").eq("user_id", userId)
      .order("taken_at", { ascending: false }).limit(1),
    sb.from("activity_log").select("date,minutes,xp").eq("user_id", userId),
  ]);
  if (p.error) throw p.error;
  return {
    profile: (p.data as Profile) ?? emptyProfile(userId),
    progress: (prog.data as LessonProgress[]) ?? [],
    placement: ((place.data ?? [])[0] as PlacementResult) ?? null,
    activity: (act.data as ActivityDay[]) ?? [],
  };
}

export async function saveProfile(p: Profile) {
  if (isLocalMode) {
    const d = readLocal() ?? startLocal();
    writeLocal({ ...d, profile: p });
    return;
  }
  const { error } = await supabase()
    .from("profiles")
    .update({ name: p.name, level: p.level, daily_goal_min: p.daily_goal_min, streak: p.streak, xp: p.xp })
    .eq("id", p.id);
  if (error) throw error;
}

export async function savePlacement(userId: string, r: PlacementResult) {
  if (isLocalMode) {
    const d = readLocal() ?? startLocal();
    writeLocal({ ...d, placement: r });
    return;
  }
  const { error } = await supabase().from("placement_results").insert({ user_id: userId, ...r });
  if (error) throw error;
}

export async function saveLessonProgress(userId: string, lp: LessonProgress) {
  if (isLocalMode) {
    const d = readLocal() ?? startLocal();
    const others = d.progress.filter((x) => x.lesson_id !== lp.lesson_id);
    writeLocal({ ...d, progress: [...others, lp] });
    return;
  }
  const { error } = await supabase()
    .from("lesson_progress")
    .upsert({ user_id: userId, ...lp }, { onConflict: "user_id,lesson_id" });
  if (error) throw error;
}

const LS_SPEAK = "english-app-local-speaking-v1";

/** Saves one "Repeat after me" try (kept for progress tracking / the owner dashboard later). */
export async function saveSpeakingAttempt(userId: string, a: SpeakingAttempt) {
  if (isLocalMode) {
    try {
      const list = JSON.parse(localStorage.getItem(LS_SPEAK) ?? "[]") as SpeakingAttempt[];
      list.push(a);
      localStorage.setItem(LS_SPEAK, JSON.stringify(list.slice(-200)));
    } catch {
      /* ignore */
    }
    return;
  }
  const { error } = await supabase().from("speaking_attempts").insert({ user_id: userId, ...a });
  if (error) throw error;
}

export async function saveActivity(userId: string, day: ActivityDay) {
  if (isLocalMode) {
    const d = readLocal() ?? startLocal();
    const others = d.activity.filter((x) => x.date !== day.date);
    writeLocal({ ...d, activity: [...others, day] });
    return;
  }
  const { error } = await supabase()
    .from("activity_log")
    .upsert({ user_id: userId, ...day }, { onConflict: "user_id,date" });
  if (error) throw error;
}

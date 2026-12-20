/**
 * Storage layer.
 * - If NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are set → data is saved in Supabase
 *   (login with email magic link). Lessons are saved through the database function complete_lesson().
 * - If not set → "local test mode": data is saved only in this browser (for testing on your PC).
 */
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { WordState } from "./srs";
import type { MistakeState } from "./mistakes";
import type {
  Activity,
  ActivityDay,
  AttemptResult,
  ConversationRecord,
  OwnerOverview,
  WritingSubmission,
  CompletionInput,
  CompletionResult,
  LessonProgress,
  OwnerLearner,
  PlacementResult,
  Profile,
  SpeakingTry,
  UserData,
} from "./types";
import { computeStreak, friendlyError, scoreOf, today as todayKey, xpFor } from "./progress";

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

export const today = todayKey;

/** Throws a readable Error instead of a raw Supabase error object. */
function fail(e: unknown): never {
  throw new Error(friendlyError(e));
}

// ---------------- Local mode ----------------
const LS_KEY = "english-app-local-v1";
const LS_SPEAK = "english-app-local-speaking-v1";
const LS_DONE = "english-app-local-completions-v1";

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: nothing else we can do in local mode */
  }
}
const readLocal = () => readJSON<UserData | null>(LS_KEY, null);
const writeLocal = (d: UserData) => writeJSON(LS_KEY, d);

function emptyProfile(id: string): Profile {
  return { id, name: "", role: "owner", level: null, daily_goal_min: 10, streak: 0, xp: 0 };
}

// ---------------- Auth ----------------

export async function getUserId(): Promise<string | null> {
  if (isLocalMode) return readLocal()?.profile.id ?? null;
  const { data } = await supabase().auth.getSession();
  return data.session?.user.id ?? null;
}

export async function sendMagicLink(email: string): Promise<{ error?: string }> {
  try {
    const { error } = await supabase().auth.signInWithOtp({
      email,
      options: {
        // Only people the owner invited in Supabase can log in.
        shouldCreateUser: false,
        // Must be listed in Supabase → Authentication → URL Configuration → Redirect URLs.
        emailRedirectTo: window.location.origin,
      },
    });
    if (!error) return {};
    const m = error.message;
    if (/signups not allowed|not found|otp_disabled/i.test(m))
      return { error: "This email is not invited yet. Ask the app owner to invite you." };
    if (/rate limit|too many/i.test(m))
      return { error: "Too many login emails were sent. Please wait a few minutes and try again." };
    if (/for security purposes/i.test(m)) return { error: "Please wait a minute before asking for another login link." };
    if (/invalid.*email|validate email|email.*invalid/i.test(m)) return { error: "Please enter a valid email address." };
    if (/error sending|smtp|sending.*email/i.test(m))
      return { error: "We couldn't send the login email right now. Please try again later, or tell the app owner." };
    return { error: friendlyError(error) };
  } catch (e) {
    return { error: friendlyError(e) };
  }
}

const AUTH_ERR_KEY = "english-app-auth-error";

/** A login link that failed (expired / already used) comes back with an error in the URL. Keep it for the login page. */
export function captureAuthLinkError() {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, "") || window.location.search);
  const code = params.get("error_code") || params.get("error");
  if (!code) return;
  const msg = /expired|otp/i.test(code + (params.get("error_description") ?? ""))
    ? "This login link has expired or was already used. Enter your email to get a new one."
    : "This login link didn't work. Please ask for a new one.";
  try {
    sessionStorage.setItem(AUTH_ERR_KEY, msg);
  } catch {
    /* ignore */
  }
  history.replaceState(null, "", window.location.pathname);
}

export function takeAuthLinkError(): string | null {
  try {
    const m = sessionStorage.getItem(AUTH_ERR_KEY);
    sessionStorage.removeItem(AUTH_ERR_KEY);
    return m;
  } catch {
    return null;
  }
}

export function startLocal(): UserData {
  const d: UserData = { profile: emptyProfile("local-user"), progress: [], placement: null, activity: [] };
  writeLocal(d);
  return d;
}

export async function signOut() {
  if (isLocalMode) {
    for (const k of [LS_KEY, LS_SPEAK, LS_DONE, LS_WORDS, LS_WRITING, LS_SPEAKING, LS_MISTAKES]) localStorage.removeItem(k);
    return;
  }
  const { error } = await supabase().auth.signOut();
  if (error) fail(error);
}

// ---------------- Data ----------------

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
  for (const r of [p, prog, place, act]) if (r.error) fail(r.error);
  return {
    profile: (p.data as Profile) ?? emptyProfile(userId),
    progress: (prog.data as LessonProgress[]) ?? [],
    placement: ((place.data ?? [])[0] as PlacementResult) ?? null,
    activity: (act.data as ActivityDay[]) ?? [],
  };
}

/** Name, level and daily goal only. XP and streak can only change through complete_lesson(). */
export async function saveProfile(p: Profile) {
  if (isLocalMode) {
    const d = readLocal() ?? startLocal();
    writeLocal({ ...d, profile: { ...d.profile, name: p.name, level: p.level, daily_goal_min: p.daily_goal_min } });
    return;
  }
  const { error } = await supabase()
    .from("profiles")
    .update({ name: p.name, level: p.level, daily_goal_min: p.daily_goal_min })
    .eq("id", p.id);
  if (error) fail(error);
}

export async function savePlacement(userId: string, r: PlacementResult) {
  if (isLocalMode) {
    const d = readLocal() ?? startLocal();
    writeLocal({ ...d, placement: r });
    return;
  }
  const { error } = await supabase().from("placement_results").insert({ user_id: userId, ...r });
  if (error) fail(error);
}

/** Saves a finished lesson/review. Safe to call again with the same input: it never counts twice. */
export async function completeLesson(input: CompletionInput): Promise<CompletionResult> {
  if (isLocalMode) return completeLocal(input);
  const { data, error } = await supabase().rpc("complete_lesson", {
    p_completion_id: input.id,
    p_lesson_id: input.lessonId,
    p_local_date: input.date,
    p_active_seconds: Math.round(input.activeSeconds),
    p_results: input.results,
    p_speaking: input.speaking,
  });
  if (error) fail(error);
  const r = data as {
    score: number; xp_gained: number; duplicate: boolean;
    progress: LessonProgress; day: ActivityDay; xp: number; streak: number;
  };
  return { score: r.score, xpGained: r.xp_gained, duplicate: r.duplicate, progress: r.progress, day: r.day, xp: r.xp, streak: r.streak };
}

/** Same rules as the database function, for local test mode. */
function completeLocal(input: CompletionInput): CompletionResult {
  const d = readLocal() ?? startLocal();
  const done = readJSON<string[]>(LS_DONE, []);
  const score = scoreOf(input.results);
  const xpGained = xpFor(input.lessonId, input.results);
  const duplicate = done.includes(input.id);
  if (!duplicate) {
    const prev = d.progress.find((p) => p.lesson_id === input.lessonId);
    const progress: LessonProgress = {
      lesson_id: input.lessonId,
      status: "completed",
      score: Math.max(prev?.score ?? 0, score),
      completed_at: new Date().toISOString(),
    };
    const old = d.activity.find((a) => a.date === input.date);
    const minutes = Math.max(1, Math.round(Math.min(input.activeSeconds, 3600) / 60));
    const day = { date: input.date, minutes: (old?.minutes ?? 0) + minutes, xp: (old?.xp ?? 0) + xpGained };
    const activity = [...d.activity.filter((a) => a.date !== input.date), day];
    writeLocal({
      ...d,
      progress: [...d.progress.filter((p) => p.lesson_id !== input.lessonId), progress],
      activity,
      profile: { ...d.profile, xp: d.profile.xp + xpGained, streak: computeStreak(activity.map((a) => a.date)) },
    });
    writeJSON(LS_DONE, [...done, input.id].slice(-500));
    if (input.speaking.length) {
      const list = readJSON<(SpeakingTry & { lesson_id: string })[]>(LS_SPEAK, []);
      writeJSON(LS_SPEAK, [...list, ...input.speaking.map((s) => ({ ...s, lesson_id: input.lessonId }))].slice(-200));
    }
  }
  const after = readLocal()!;
  return {
    score,
    xpGained,
    duplicate,
    progress: after.progress.find((p) => p.lesson_id === input.lessonId)!,
    day: after.activity.find((a) => a.date === input.date)!,
    xp: after.profile.xp,
    streak: after.profile.streak,
  };
}

// ---------------- Lessons waiting to be saved ----------------
// A finished lesson is kept on the device until the server confirms it, so progress is never lost
// if the internet drops or the app is closed while saving.
const LS_PENDING = "english-app-pending-v1";
type Pending = { userId: string; input: CompletionInput };

export function pendingFor(userId: string): CompletionInput[] {
  return readJSON<Pending[]>(LS_PENDING, []).filter((p) => p.userId === userId).map((p) => p.input);
}
export function addPending(userId: string, input: CompletionInput) {
  const list = readJSON<Pending[]>(LS_PENDING, []).filter((p) => p.input.id !== input.id);
  writeJSON(LS_PENDING, [...list, { userId, input }]);
}
export function removePending(id: string) {
  writeJSON(LS_PENDING, readJSON<Pending[]>(LS_PENDING, []).filter((p) => p.input.id !== id));
}

// ---------------- Vocabulary review ----------------
const LS_WORDS = "english-app-local-words-v1";
const WORD_COLS = "word,meaning_ar,ease,interval_days,due_date,reps,lapses,status,favorite,last_reviewed,level,lesson_id";

export async function loadWords(userId: string): Promise<WordState[]> {
  if (isLocalMode) return Object.values(readJSON<Record<string, WordState>>(LS_WORDS, {}));
  const { data, error } = await supabase().from("user_words").select(WORD_COLS).eq("user_id", userId);
  if (error) fail(error);
  return (data ?? []) as WordState[];
}

/** Adds words to the learner's review list; words already there are left unchanged. */
export async function addWords(userId: string, words: WordState[]) {
  if (!words.length) return;
  if (isLocalMode) {
    const all = readJSON<Record<string, WordState>>(LS_WORDS, {});
    for (const w of words) if (!all[w.word]) all[w.word] = w;
    writeJSON(LS_WORDS, all);
    return;
  }
  const { error } = await supabase()
    .from("user_words")
    .upsert(words.map((w) => ({ ...w, user_id: userId })), { onConflict: "user_id,word", ignoreDuplicates: true });
  if (error) fail(error);
}

export async function saveWord(userId: string, w: WordState) {
  if (isLocalMode) {
    const all = readJSON<Record<string, WordState>>(LS_WORDS, {});
    all[w.word] = w;
    writeJSON(LS_WORDS, all);
    return;
  }
  const { word, ...rest } = w;
  const { error } = await supabase().from("user_words").update(rest).eq("user_id", userId).eq("word", word);
  if (error) fail(error);
}

// ---------------- My mistakes ----------------
const LS_MISTAKES = "english-app-local-mistakes-v1";
const MISTAKE_COLS = "key,lesson_id,due_date,interval_days,streak,lapses,mastered,last_reviewed";

export async function loadMistakes(userId: string): Promise<MistakeState[]> {
  if (isLocalMode) return Object.values(readJSON<Record<string, MistakeState>>(LS_MISTAKES, {}));
  const { data, error } = await supabase().from("user_mistakes").select(MISTAKE_COLS).eq("user_id", userId);
  if (error) fail(error);
  return (data ?? []) as MistakeState[];
}

/** Saves mistakes; a question answered wrong again starts over (due today, not fixed). */
export async function saveMistakes(userId: string, list: MistakeState[]) {
  if (!list.length) return;
  if (isLocalMode) {
    const all = readJSON<Record<string, MistakeState>>(LS_MISTAKES, {});
    for (const m of list) all[m.key] = m;
    writeJSON(LS_MISTAKES, all);
    return;
  }
  const { error } = await supabase()
    .from("user_mistakes")
    .upsert(list.map((m) => ({ ...m, user_id: userId })), { onConflict: "user_id,key" });
  if (error) fail(error);
}

// ---------------- Daily reminder (push) ----------------
export async function savePushSubscription(userId: string, sub: { endpoint: string; p256dh: string; auth: string }) {
  if (isLocalMode) throw new Error("Reminders need the online app (they don't work in local test mode).");
  const { error } = await supabase().from("push_subscriptions").upsert({ ...sub, user_id: userId }, { onConflict: "endpoint" });
  if (error) fail(error);
}

export async function deletePushSubscription(endpoint: string) {
  if (isLocalMode) return;
  const { error } = await supabase().from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) fail(error);
}

/** Adds practice time (no XP) to today and keeps the streak current. */
export async function logStudy(seconds: number): Promise<{ day?: ActivityDay; streak?: number }> {
  if (seconds < 30) return {};
  if (isLocalMode) {
    const d = readLocal() ?? startLocal();
    const date = todayKey();
    const old = d.activity.find((a) => a.date === date);
    const day = { date, minutes: (old?.minutes ?? 0) + Math.max(1, Math.round(Math.min(seconds, 1800) / 60)), xp: old?.xp ?? 0 };
    const activity = [...d.activity.filter((a) => a.date !== date), day];
    const streak = computeStreak(activity.map((a) => a.date));
    writeLocal({ ...d, activity, profile: { ...d.profile, streak } });
    return { day, streak };
  }
  const { data, error } = await supabase().rpc("log_study", { p_seconds: Math.round(seconds), p_local_date: todayKey() });
  if (error) fail(error);
  const r = data as { logged: boolean; day?: ActivityDay; streak?: number };
  return r.logged ? { day: r.day, streak: r.streak } : {};
}

// ---------------- Writing & speaking practice history ----------------
const LS_WRITING = "english-app-local-writing-v1";
const LS_SPEAKING = "english-app-local-conversations-v1";

export async function saveWriting(userId: string, w: Omit<WritingSubmission, "id" | "created_at">) {
  const row = { ...w, created_at: new Date().toISOString() };
  if (isLocalMode) {
    const list = readJSON<WritingSubmission[]>(LS_WRITING, []);
    writeJSON(LS_WRITING, [...list, { ...row, id: list.length + 1 }].slice(-100));
    return;
  }
  const { error } = await supabase().from("writing_submissions").insert({ ...w, user_id: userId });
  if (error) fail(error);
}

export async function loadWriting(userId: string): Promise<WritingSubmission[]> {
  if (isLocalMode) return readJSON<WritingSubmission[]>(LS_WRITING, []).reverse();
  const { data, error } = await supabase()
    .from("writing_submissions")
    .select("id,lesson_id,text,corrected,feedback,score,level,word_count,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) fail(error);
  return (data ?? []) as WritingSubmission[];
}

export async function saveConversation(userId: string, c: Omit<ConversationRecord, "id" | "created_at">) {
  if (isLocalMode) {
    const list = readJSON<ConversationRecord[]>(LS_SPEAKING, []);
    writeJSON(LS_SPEAKING, [...list, { ...c, id: list.length + 1, created_at: new Date().toISOString() }].slice(-100));
    return;
  }
  const { error } = await supabase().from("conversations").insert({ ...c, user_id: userId });
  if (error) fail(error);
}

export async function loadConversations(userId: string): Promise<ConversationRecord[]> {
  if (isLocalMode) return readJSON<ConversationRecord[]>(LS_SPEAKING, []).reverse();
  const { data, error } = await supabase()
    .from("conversations")
    .select("id,scenario,messages,feedback,level,score,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) fail(error);
  return (data ?? []) as ConversationRecord[];
}

/** The learner's own answers, for the progress page (local mode has none). */
export async function loadMyAttempts(userId: string) {
  if (isLocalMode) return [] as { activity: Activity; correct: boolean | null; score: number | null; created_at: string }[];
  const { data, error } = await supabase()
    .from("attempt_results")
    .select("activity,correct,score,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) fail(error);
  return (data ?? []) as { activity: Activity; correct: boolean | null; score: number | null; created_at: string }[];
}

// ---------------- Owner dashboard ----------------

export async function ownerOverview(): Promise<OwnerOverview> {
  const { data, error } = await supabase().rpc("owner_overview");
  if (error) fail(error);
  return data as OwnerOverview;
}


/** Allowed only for owners; the database refuses everyone else. */
export async function ownerLearners(): Promise<OwnerLearner[]> {
  const { data, error } = await supabase().rpc("owner_learners");
  if (error) fail(error);
  return (data ?? []) as OwnerLearner[];
}

export async function ownerLearnerDetail(userId: string) {
  const sb = supabase();
  const [prog, att] = await Promise.all([
    sb.from("lesson_progress").select("lesson_id,score,completed_at").eq("user_id", userId),
    sb.from("attempt_results").select("activity,correct,score").eq("user_id", userId)
      .order("created_at", { ascending: false }).limit(1000),
  ]);
  if (prog.error) fail(prog.error);
  if (att.error) fail(att.error);
  return {
    progress: (prog.data ?? []) as { lesson_id: string; score: number; completed_at: string }[],
    attempts: (att.data ?? []) as (Pick<AttemptResult, "activity"> & { correct: boolean | null; score: number | null })[],
  };
}

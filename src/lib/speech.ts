/**
 * Free voice features using the phone's built-in browser APIs:
 * - Text to speech (speechSynthesis)
 * - Speech to text (SpeechRecognition / webkitSpeechRecognition)
 */

// ---------------- Text to speech ----------------

function englishVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const all = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  // Prefer US/UK voices, local voices first (they work offline and start faster)
  const rank = (v: SpeechSynthesisVoice) =>
    (v.lang.startsWith("en-US") ? 0 : v.lang.startsWith("en-GB") ? 1 : 2) + (v.localService ? 0 : 0.5);
  return all.sort((a, b) => rank(a) - rank(b));
}

export function ttsSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Speaks one sentence. Resolves when finished (or stopped). */
export function speak(text: string, opts: { rate?: number; voiceIndex?: number } = {}): Promise<void> {
  return new Promise((resolve) => {
    if (!ttsSupported()) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = opts.rate ?? 1;
    const voices = englishVoices();
    if (voices.length) {
      const v = voices[(opts.voiceIndex ?? 0) % voices.length];
      u.voice = v;
      u.lang = v.lang;
      // If there is only one voice, change pitch so two speakers sound different
      if (voices.length === 1 && opts.voiceIndex) u.pitch = 0.8;
    }
    u.onend = () => resolve();
    u.onerror = () => resolve();
    window.speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  if (ttsSupported()) window.speechSynthesis.cancel();
}

/** Plays a list of lines one after another; speakers alternate voices. */
export async function speakLines(
  lines: { who: string; text: string }[],
  rate: number,
  onLine: (i: number) => void,
  isCancelled: () => boolean,
) {
  stopSpeaking();
  const speakers = [...new Set(lines.map((l) => l.who))];
  for (let i = 0; i < lines.length; i++) {
    if (isCancelled()) return;
    onLine(i);
    await speak(lines[i].text, { rate, voiceIndex: speakers.indexOf(lines[i].who) });
    await new Promise((r) => setTimeout(r, 250));
  }
  onLine(-1);
}

// ---------------- Speech to text ----------------

/* Minimal typing for the Web Speech API (not in TypeScript's DOM lib everywhere). */
interface RecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

function RecognitionCtor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function sttSupported() {
  return RecognitionCtor() !== null;
}

export type ListenResult = { transcript: string; alternatives: string[] } | { error: string };

/**
 * Listens once and returns what was heard.
 * Returns a handle so the caller can stop early.
 */
export function listenOnce(onDone: (r: ListenResult) => void): { stop: () => void } {
  const Ctor = RecognitionCtor();
  if (!Ctor) {
    onDone({ error: "not-supported" });
    return { stop: () => {} };
  }
  const rec = new Ctor();
  rec.lang = "en-US";
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  rec.continuous = false;
  let finished = false;
  const finish = (r: ListenResult) => {
    if (finished) return;
    finished = true;
    onDone(r);
  };
  rec.onresult = (e) => {
    const res = e.results[0];
    const alts: string[] = [];
    for (let i = 0; i < res.length; i++) alts.push(res[i].transcript);
    finish({ transcript: alts[0] ?? "", alternatives: alts });
  };
  rec.onerror = (e) => finish({ error: e.error });
  rec.onend = () => finish({ error: "no-speech" });
  try {
    stopSpeaking();
    rec.start();
  } catch {
    finish({ error: "start-failed" });
  }
  return { stop: () => rec.stop() };
}

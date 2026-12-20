"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "./ui";
import { speak, stopSpeaking } from "@/lib/speech";

const MAX_SECONDS = 15;

/** Picks an audio format the browser can record (Safari: mp4, Chrome/Android: webm). */
function recorderType() {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"]) if (MediaRecorder.isTypeSupported?.(t)) return t;
  return "";
}

export function recordingSupported() {
  return typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
}

/**
 * Hear a sentence, record yourself saying it, then play the two one after the other.
 * The recording stays on this phone: it is never uploaded.
 */
export function ShadowRecorder({ sentence, onRated }: { sentence: string; onRated: (close: boolean) => void }) {
  const [state, setState] = useState<"idle" | "recording" | "ready">("idle");
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [secs, setSecs] = useState(0);
  const [rate, setRate] = useState(0.85);
  const rec = useRef<MediaRecorder | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Free the recording and the microphone when the sentence changes or the page closes
  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      rec.current?.stream.getTracks().forEach((t) => t.stop());
      stopSpeaking();
    },
    [],
  );
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  async function start() {
    setErr(null);
    stopSpeaking();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = recorderType();
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timer.current) clearInterval(timer.current);
        setUrl(URL.createObjectURL(new Blob(chunks, { type: r.mimeType || type || "audio/webm" })));
        setState("ready");
      };
      rec.current = r;
      r.start();
      setSecs(0);
      setState("recording");
      timer.current = setInterval(() => {
        setSecs((s) => {
          if (s + 1 >= MAX_SECONDS && r.state === "recording") r.stop();
          return s + 1;
        });
      }, 1000);
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      setErr(
        name === "NotAllowedError"
          ? "The microphone is blocked. Allow it for this site in your browser settings, then try again."
          : name === "NotFoundError"
            ? "No microphone was found on this device."
            : "Recording didn't start. Please try again.",
      );
      setState("idle");
    }
  }

  const stop = () => rec.current?.state === "recording" && rec.current.stop();

  function playMine(): Promise<void> {
    return new Promise((resolve) => {
      if (!url) return resolve();
      const a = audio.current ?? new Audio();
      audio.current = a;
      a.src = url;
      a.onended = () => resolve();
      a.onerror = () => resolve();
      a.play().catch(() => resolve());
    });
  }

  async function playBoth() {
    await speak(sentence, { rate });
    await new Promise((r) => setTimeout(r, 400));
    await playMine();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Button variant="ghost" className="flex-1" onClick={() => speak(sentence, { rate })}>🔊 Listen</Button>
        <select
          aria-label="Speed"
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
          className="rounded-xl border border-line bg-card px-2 py-3 text-sm"
        >
          <option value={0.65}>Slow</option>
          <option value={0.85}>Normal</option>
          <option value={1}>Fast</option>
        </select>
      </div>

      {state === "recording" ? (
        <Button variant="bad" onClick={stop}>⏹ Stop recording ({MAX_SECONDS - secs}s)</Button>
      ) : (
        <Button onClick={start}>🎙️ {state === "ready" ? "Record again" : "Record myself"}</Button>
      )}

      {state === "ready" && url && (
        <div className="flex flex-col gap-2 rounded-xl bg-brand-soft p-3">
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" className="bg-card" onClick={() => void playMine()}>▶ My voice</Button>
            <Button variant="ghost" className="bg-card" onClick={() => void playBoth()}>🔁 Both</Button>
          </div>
          <p className="text-sm text-muted">Listen to both. Do you sound close to the model?</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ok" onClick={() => onRated(true)}>👍 Close</Button>
            <Button variant="ghost" className="bg-card" onClick={() => onRated(false)}>Try another</Button>
          </div>
        </div>
      )}
      {err && <p role="alert" className="rounded-xl bg-bad-soft p-3 text-sm text-bad">{err}</p>}
      <p className="text-center text-xs text-muted">Your recording stays on this phone. It is not uploaded.</p>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Counts seconds of real study time:
 * - paused while the app is hidden (other app, locked phone, other tab)
 * - paused after `idleMs` with no taps/keys/scrolling, unless audio is playing
 * Returns a function that reads the current total.
 */
export function useActiveTime(idleMs = 120_000) {
  const seconds = useRef(0);
  const lastInput = useRef(Date.now());

  useEffect(() => {
    const touch = () => {
      lastInput.current = Date.now();
    };
    const events = ["pointerdown", "keydown", "touchstart", "scroll", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const onVisible = () => {
      if (document.visibilityState === "visible") touch();
    };
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const speaking = "speechSynthesis" in window && window.speechSynthesis.speaking;
      if (speaking || Date.now() - lastInput.current < idleMs) seconds.current += 1;
    }, 1000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch));
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [idleMs]);

  return useCallback(() => seconds.current, []);
}

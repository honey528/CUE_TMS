import { useEffect, useRef, useState } from "react";

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Animates a number from 0 up to `target` over `duration` ms using
 * requestAnimationFrame (never setInterval, so it stays in sync with the
 * browser's paint cycle instead of drifting). Re-triggers whenever
 * `target` changes, so a refreshed dashboard re-counts to the new value
 * rather than silently jumping.
 *
 * Respects prefers-reduced-motion: when the user has that set, this
 * returns `target` immediately with no animation at all, matching the
 * app-wide rule that reduced motion changes movement only, never the
 * final, correct value shown.
 */
export function useCountUp(target, duration = 900) {
  const [value, setValue] = useState(0);
  const frameRef = useRef(null);

  useEffect(() => {
    const numericTarget = Number(target) || 0;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      // setState can't be called synchronously at the top of an effect
      // body (react-hooks/set-state-in-effect) - deferring via a 0ms
      // timer, same workaround used elsewhere in this app, satisfies that
      // without introducing any visible delay.
      const timer = setTimeout(() => setValue(numericTarget), 0);
      return () => clearTimeout(timer);
    }

    const start = performance.now();
    const from = 0;

    function tick(now) {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = easeOutCubic(progress);
      setValue(Math.round(from + (numericTarget - from) * eased));
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(tick);
      }
    }

    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, [target, duration]);

  return value;
}

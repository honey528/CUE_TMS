import { useEffect, useState } from "react";

/**
 * Tracks the user's prefers-reduced-motion setting live (not just at mount)
 * so a component can disable its own JS-driven animations (chart draw-ins,
 * count-ups, etc.) the same way the CSS `@media (prefers-reduced-motion:
 * reduce)` blocks already do for pure-CSS animations elsewhere in the app.
 */
export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = (event) => setReduced(event.matches);
    query.addEventListener("change", handler);
    return () => query.removeEventListener("change", handler);
  }, []);

  return reduced;
}

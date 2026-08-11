import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/**
 * ScrollToTop — scrolls the given container ref to the top
 * whenever the route (pathname) changes.
 * Used because the scrollable element is <main>, not window.
 */
export default function ScrollToTop({ scrollRef }) {
  const { pathname } = useLocation();

  useEffect(() => {
    if (scrollRef?.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [pathname, scrollRef]);

  return null;
}

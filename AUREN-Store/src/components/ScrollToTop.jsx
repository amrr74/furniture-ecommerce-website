/**
 * =========================================================
 * src/components/ScrollToTop.jsx
 * React Router keeps the scroll position when you change page, so a new page
 * would open half way down. This component fixes that:
 *   - new page (pathname changes)  -> jump to the top (instantly, no animation)
 *   - link with a #hash (/#rooms)  -> scroll to that section instead
 *   - only ?filter / ?sort changed -> do NOT scroll (the customer stays where they are)
 * Renders nothing. Placed once inside <BrowserRouter> in App.jsx.
 * =========================================================
 */
import { useEffect } from "react";
import { useLocation } from "react-router-dom";

export default function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      let id = hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {
        /* keep the raw value if it is not valid URI text */
      }
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView();
        return;
      }
    }
    // "instant" ignores the CSS rule `scroll-behavior: smooth`, so changing page
    // does not show a slow scroll animation.
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash]);

  return null;
}
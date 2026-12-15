/**
 * =========================================================
 * src/components/BrandIntro.jsx
 * Luxury SVG Logo Intro for AUREN (plays on site entry,
 * then lifts smoothly like a curtain into the storefront).
 * =========================================================
 */
import React, { useEffect, useState } from "react";
import { useSettings } from "../context/SettingsContext";

export default function BrandIntro() {
  const { lang } = useSettings();
  const [exiting, setExiting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // Respect users who disable animations
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDone(true);
      return undefined;
    }

    const exitTimer = setTimeout(() => setExiting(true), 1350);
    const doneTimer = setTimeout(() => setDone(true), 2050);

    return () => {
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  if (done) return null;

  return (
    <div
      className={`auren-intro ${exiting ? "is-exiting" : ""}`}
      aria-hidden="true"
    >
      <div className="auren-intro-content">
        {/* Custom architectural gold SVG monogram for AUREN */}
        <div className="auren-intro-emblem">
          <svg
            viewBox="0 0 120 120"
            width="92"
            height="92"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Outer architectural arch */}
            <path
              className="intro-draw intro-arch"
              d="M22 102V54C22 33.0132 39.0132 16 60 16C80.9868 16 98 33.0132 98 54V102"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {/* Inner minimalist "A" */}
            <path
              className="intro-draw intro-letter"
              d="M38 98L60 36L82 98"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Gold crossbar */}
            <path
              className="intro-draw intro-bar"
              d="M46 76H74"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <span className="auren-intro-wordmark" dir="ltr">
          AUREN
        </span>
        <span className="auren-intro-sub">
          {lang === "ar" ? "الأثاث المعماري الفاخر" : "ARCHITECTURAL LIVING"}
        </span>
      </div>
    </div>
  );
}
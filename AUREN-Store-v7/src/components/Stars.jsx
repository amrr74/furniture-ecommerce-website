/**
 * src/components/Stars.jsx
 * Five-star rating. Purely visual: give the wrapper an aria-label with the real value.
 */
import React from "react";

export default function Stars({ rating = 0 }) {
  const rounded = Math.round(Math.min(5, Math.max(0, rating)));
  return (
    <span className="stars" aria-hidden="true">
      {"★".repeat(rounded)}
      <span className="stars-empty">{"★".repeat(5 - rounded)}</span>
    </span>
  );
}
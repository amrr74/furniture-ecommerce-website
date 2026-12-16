/**
 * =========================================================
 * src/hooks/useDialog.js
 * Shared behaviour for every drawer / modal / mobile menu:
 *   1. Closes on the Escape key.
 *   2. Locks page scroll while open.
 *   3. Moves focus into the dialog, then returns it to the
 *      button that opened it when it closes (keyboard users).
 *
 * Usage:
 *   const closeRef = useRef(null);
 *   useDialog(isOpen, onClose, closeRef);
 * =========================================================
 */
import { useEffect, useRef } from "react";

export default function useDialog(isOpen, onClose, focusRef) {
  // Always call the LATEST onClose without restarting the effect below.
  // (Parents often pass a new inline function on every render; restarting the
  // effect would reset page scroll lock and steal focus from the field being typed in.)
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return undefined;

    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Wait one frame so the dialog is mounted before focusing it.
    const frame = requestAnimationFrame(() => focusRef?.current?.focus());

    const onKeyDown = (event) => {
      if (event.key === "Escape") onCloseRef.current?.();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [isOpen, focusRef]);
}
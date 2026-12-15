/**
 * src/hooks/usePageTitle.js
 * Sets the browser tab title for the current page, e.g. "Living room | AUREN".
 * Good for SEO, browser history and accessibility. Pass a translated string.
 */
import { useEffect } from "react";
import { useSettings } from "../context/SettingsContext";

export default function usePageTitle(title) {
  const { t } = useSettings();
  useEffect(() => {
    document.title = title ? `${title} | ${t.brand}` : t.brand;
  }, [title, t]);
}
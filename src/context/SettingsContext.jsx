/**
 * =========================================================
 * src/context/SettingsContext.jsx
 * Language (English / Arabic + RTL) and theme (dark / light).
 *
 * Provides:
 *   lang, dir, isRtl            -> current language info
 *   theme                       -> "dark" | "light"
 *   toggleLang(), toggleTheme() -> switch buttons (Navbar)
 *   setLang(code)               -> set a language directly
 *   t                           -> translations object: t.navHome, t.addToCart ...
 *
 * Texts live in src/i18n/en.js and src/i18n/ar.js (not in this file).
 * If a key is missing in the active language, `t` falls back to English;
 * if it is missing everywhere it shows the key itself and prints a warning
 * in the console during development, so mistakes are easy to spot.
 *
 * The choice is saved on the server (data/preferences.json, see
 * server/routes/state.routes.js) because localStorage keeps ONE item only:
 * currentUser. It is applied to <html>:
 *   <html lang="ar" dir="rtl" data-theme="light">  -> CSS reacts to these attributes.
 * =========================================================
 */
import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from "react";
import { TRANSLATIONS, DEFAULT_LANG, RTL_LANGS } from "../i18n";
import { fetchPreferencesApi, savePreferencesApi } from "../services/api";

const SettingsContext = createContext(null);

const DEFAULT_THEME = "dark"; // brand default

const isTheme = (value) => value === "light" || value === "dark";
const isLang = (value) => Boolean(value && TRANSLATIONS[value]);

/**
 * Builds `t` for a language. A Proxy lets us fall back to English and warn about
 * missing keys without writing any extra code in the components.
 */
function buildTranslator(lang) {
  const dictionary = TRANSLATIONS[lang] || TRANSLATIONS[DEFAULT_LANG];
  const fallback = TRANSLATIONS[DEFAULT_LANG];

  return new Proxy(
    {},
    {
      get(_target, key) {
        if (typeof key !== "string") return undefined;
        const value = dictionary[key] ?? fallback[key];
        if (value === undefined) {
          if (import.meta.env.DEV) console.warn(`[i18n] Missing translation key: "${key}"`);
          return key;
        }
        return value;
      }
    }
  );
}

export function SettingsProvider({ children }) {
  const [theme, setTheme] = useState(DEFAULT_THEME);
  const [lang, setLangState] = useState(DEFAULT_LANG);

  const [hydrated, setHydrated] = useState(false);
  const touched = useRef(false);          // the visitor changed something before the load finished
  const lastSaved = useRef(null);         // what the server already has

  // Load the saved choice from the server (data/preferences.json).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const prefs = await fetchPreferencesApi();
        if (cancelled) return;
        if (!touched.current) {
          const nextTheme = isTheme(prefs?.theme) ? prefs.theme : DEFAULT_THEME;
          const nextLang = isLang(prefs?.lang) ? prefs.lang : DEFAULT_LANG;
          setTheme(nextTheme);
          setLangState(nextLang);
          lastSaved.current = { theme: nextTheme, lang: nextLang };
        }
      } catch {
        /* offline: the defaults above are used */
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Apply theme to <html data-theme="...">
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  // Apply language + direction to <html lang dir>
  const isRtl = RTL_LANGS.includes(lang);
  useEffect(() => {
    document.documentElement.setAttribute("lang", lang);
    document.documentElement.setAttribute("dir", isRtl ? "rtl" : "ltr");
  }, [lang, isRtl]);

  // Save a change back to the server (never on the first render).
  useEffect(() => {
    if (!hydrated) return;
    const current = { theme, lang };
    if (lastSaved.current && lastSaved.current.theme === theme && lastSaved.current.lang === lang) return;
    lastSaved.current = current;
    savePreferencesApi(current).catch(() => {});
  }, [hydrated, theme, lang]);

  const setLang = useCallback((code) => {
    if (TRANSLATIONS[code]) {
      touched.current = true;
      setLangState(code);
    }
  }, []);
  const toggleLang = useCallback(() => {
    touched.current = true;
    setLangState((prev) => (prev === "en" ? "ar" : "en"));
  }, []);
  const toggleTheme = useCallback(() => {
    touched.current = true;
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const t = useMemo(() => buildTranslator(lang), [lang]);

  // useMemo: the object only changes when something really changed,
  // so components do not re-render for no reason.
  const value = useMemo(
    () => ({
      theme,
      lang,
      dir: isRtl ? "rtl" : "ltr",
      isRtl,
      setLang,
      toggleLang,
      toggleTheme,
      t
    }),
    [theme, lang, isRtl, setLang, toggleLang, toggleTheme, t]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) throw new Error("useSettings must be used inside <SettingsProvider>");
  return context;
}
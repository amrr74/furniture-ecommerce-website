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
 * The choice is remembered in localStorage and applied to <html>:
 *   <html lang="ar" dir="rtl" data-theme="light">  -> CSS reacts to these attributes.
 * =========================================================
 */
import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import { TRANSLATIONS, DEFAULT_LANG, RTL_LANGS } from "../i18n";

const SettingsContext = createContext(null);

const THEME_KEY = "auren-theme";
const LANG_KEY = "auren-lang";

// ---- safe localStorage helpers (never crash if storage is blocked) ----
function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function getInitialTheme() {
  const saved = readStorage(THEME_KEY);
  return saved === "light" || saved === "dark" ? saved : "dark"; // brand default = dark
}

function getInitialLang() {
  const saved = readStorage(LANG_KEY);
  if (saved && TRANSLATIONS[saved]) return saved; // ignores invalid saved values
  return DEFAULT_LANG;
}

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
  const [theme, setTheme] = useState(getInitialTheme);
  const [lang, setLangState] = useState(getInitialLang);

  // Apply theme to <html data-theme="...">
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    writeStorage(THEME_KEY, theme);
  }, [theme]);

  // Apply language + direction to <html lang dir>
  const isRtl = RTL_LANGS.includes(lang);
  useEffect(() => {
    document.documentElement.setAttribute("lang", lang);
    document.documentElement.setAttribute("dir", isRtl ? "rtl" : "ltr");
    writeStorage(LANG_KEY, lang);
  }, [lang, isRtl]);

  const setLang = useCallback((code) => {
    if (TRANSLATIONS[code]) setLangState(code);
  }, []);
  const toggleLang = useCallback(() => setLangState((prev) => (prev === "en" ? "ar" : "en")), []);
  const toggleTheme = useCallback(
    () => setTheme((prev) => (prev === "dark" ? "light" : "dark")),
    []
  );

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
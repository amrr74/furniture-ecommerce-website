/**
 * src/i18n/index.js
 * Registry of all languages. To add a new language (e.g. French):
 *   1. Copy en.js to fr.js and translate the values.
 *   2. Import it here and add it to TRANSLATIONS.
 */
import en from "./en";
import ar from "./ar";

export const TRANSLATIONS = { en, ar };
export const DEFAULT_LANG = "en";
export const RTL_LANGS = ["ar"];
/**
 * =========================================================
 * src/utils/format.js
 * Small shared helpers used by many components.
 * =========================================================
 */
import { CURRENCY } from "../config/store";

/**
 * Format a number as money using the active language.
 * Latin digits are used in Arabic too ("ar-EG-u-nu-latn") so prices
 * look the same everywhere on the site.
 */
export function formatPrice(value, lang = "en", currency = CURRENCY) {
  const amount = Number(value) || 0;
  const locale = lang === "ar" ? "ar-EG-u-nu-latn" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

/**
 * Pick the Arabic or English version of a field from an API object.
 * Convention: Arabic fields end with "Ar" (name -> nameAr).
 * Falls back to English if the Arabic value is missing.
 *
 * Example: pick(product, "name", "ar") -> product.nameAr || product.name
 */
export function pick(item, field, lang) {
  if (!item) return "";
  const arabic = item[`${field}Ar`];
  return lang === "ar" && arabic ? arabic : item[field] ?? "";
}
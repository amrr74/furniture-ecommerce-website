/**
 * src/admin/adminFormat.js - number / date formatting for the admin panel.
 * Latin digits are used in Arabic too (same rule as utils/format.js).
 */
const localeOf = (lang) => (lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB");

export function formatDate(iso, lang) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(localeOf(lang), {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(date);
}

export function formatDateTime(iso, lang) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(localeOf(lang), {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

/** short label for a chart axis: "12 Nov" */
export function formatDayMonth(iso, lang) {
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(localeOf(lang), {
    day: "numeric",
    month: "short",
    timeZone: "UTC"
  }).format(date);
}

export const formatNumber = (value, lang) =>
  new Intl.NumberFormat(localeOf(lang)).format(Number(value) || 0);
/**
 * =========================================================
 * src/config/store.js
 * Central store settings. Change values HERE, not inside components.
 * =========================================================
 * TODO(backend): these values can later come from GET /api/v1/settings
 * so the business can change them without redeploying the frontend.
 */

// ISO 4217 currency code used by every price in the UI.
export const CURRENCY = "USD";

// Orders above this amount get free delivery (shown in the top bar + cart progress).
export const FREE_SHIPPING_THRESHOLD = 500;

// Shown when a product image is missing or fails to load.
// File lives in: public/images/placeholder.svg
export const PLACEHOLDER_IMAGE = "/images/placeholder.svg";

// Store contact details (used in Footer). Replace with real data.
export const CONTACT = {
  email: "hello@auren.example",
  phone: "+45 00 00 00 00"
};

// Social links (used in Footer). Replace "#" with real profile URLs.
export const SOCIAL_LINKS = [
  { label: "Instagram", href: "#" },
  { label: "Facebook", href: "#" },
  { label: "Pinterest", href: "#" }
];
/**
 * =========================================================
 * src/utils/webgl.js
 * هل المتصفح بيقدر يشغّل WebGL؟ (الـ 3D محتاجه)
 *
 * Some browsers and laptops have WebGL turned off (hardware acceleration
 * disabled, an old driver, a remote desktop session, a locked-down laptop).
 * THREE.WebGLRenderer throws in that case, and an uncaught throw inside an
 * effect takes the whole page down with it - a blank screen.
 * So the 3D viewers ask this first and fall back to the product photo.
 * =========================================================
 */
let cached = null;

export function isWebGLAvailable() {
  if (cached !== null) return cached;

  try {
    const canvas = document.createElement("canvas");
    const context =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    cached = Boolean(context);
  } catch {
    cached = false;
  }

  return cached;
}

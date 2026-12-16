/**
 * =========================================================
 * src/utils/model3d.js
 * Everything that decides "is this a 3D model we can open?".
 *
 * The admin product form and the 3D viewer both import this, so the field
 * can never accept a file the viewer cannot display. The server has the
 * same list in server/lib/products.js.
 *
 * Supported: GLB and GLTF (GLTFLoader) and FBX (FBXLoader).
 * =========================================================
 */

export const MODEL_EXTENSIONS = ["glb", "gltf", "fbx"];

/** "fbx" / "glb" / "gltf", or "" when the path has no known 3D extension. */
export function modelFormat(url) {
  const clean = String(url ?? "").trim().split(/[?#]/)[0].toLowerCase();
  const dot = clean.lastIndexOf(".");
  if (dot === -1) return "";
  const extension = clean.slice(dot + 1);
  return MODEL_EXTENSIONS.includes(extension) ? extension : "";
}

export function isSupportedModelUrl(url) {
  return modelFormat(url) !== "";
}

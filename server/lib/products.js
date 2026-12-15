/**
 * =========================================================
 * server/lib/products.js
 * قواعد المنتج الواحد في مكان واحد: التحقق + شكل المنتج.
 * Used by the public product routes, the admin create/edit routes,
 * the order route (price + stock) and the AI assistant.
 * =========================================================
 */
import { CATEGORY_AR, LOW_STOCK_THRESHOLD } from "../config.js";
import { badRequest } from "./errors.js";
import { text } from "./validate.js";

/**
 * The admin field takes a path or a link to a model file, not an upload.
 * Same three formats as src/utils/model3d.js - the browser checks first,
 * the server checks again.
 */
const MODEL_EXTENSIONS = ["glb", "gltf", "fbx"];

function modelExtension(url) {
  const clean = String(url ?? "").split(/[?#]/)[0].toLowerCase();
  const dot = clean.lastIndexOf(".");
  return dot === -1 ? "" : clean.slice(dot + 1);
}

/** Stock is the real number; inStock is only a flag the storefront reads. */
export const stockOf = (product) =>
  typeof product?.stock === "number" ? product.stock : product?.inStock === false ? 0 : 0;

export const isLowStock = (product) => stockOf(product) <= LOW_STOCK_THRESHOLD;

/**
 * Checks the admin form and returns only the fields a product owns.
 * Throws 422 with a readable message when something is wrong.
 */
export function normalizeProduct(input = {}) {
  const name = text(input.name);
  const nameAr = text(input.nameAr);
  const category = text(input.category);
  const subCategory = text(input.subCategory);
  const price = Number(input.price);
  const stock = Number(input.stock);
  const hasOldPrice = input.oldPrice !== "" && input.oldPrice !== null && input.oldPrice !== undefined;
  const oldPrice = hasOldPrice ? Number(input.oldPrice) : undefined;
  const model3dUrl = text(input.model3dUrl);

  if (!name || !nameAr || !CATEGORY_AR[category] || !subCategory) {
    throw badRequest("Missing required fields");
  }
  if (!(price > 0)) throw badRequest("Invalid price");
  if (!Number.isInteger(stock) || stock < 0) throw badRequest("Invalid stock");
  if (oldPrice !== undefined && !(oldPrice > price)) {
    throw badRequest("Old price must be higher than the price");
  }
  if (model3dUrl && !MODEL_EXTENSIONS.includes(modelExtension(model3dUrl))) {
    throw badRequest("3D model must be a .glb, .gltf or .fbx file");
  }

  const product = {
    name,
    nameAr,
    category,
    categoryAr: CATEGORY_AR[category],
    subCategory,
    subCategoryAr: text(input.subCategoryAr) || subCategory,
    price,
    stock,
    inStock: stock > 0,
    badge: text(input.badge),
    badgeAr: text(input.badgeAr),
    featured: Boolean(input.featured),
    image: text(input.image),
    model3dUrl,
    description: text(input.description),
    descriptionAr: text(input.descriptionAr)
  };

  if (oldPrice !== undefined) product.oldPrice = oldPrice;
  return product;
}

/**
 * The gallery (images[]) must follow the main image, otherwise the product
 * page keeps showing the old picture after the admin changes it.
 */
export function withGallery(product, nextImage, previousImage) {
  const image = text(nextImage);
  if (!image) {
    if (Array.isArray(product.images)) delete product.images;
    return product;
  }
  const kept = Array.isArray(product.images) ? product.images.filter((item) => item && item !== previousImage) : [];
  product.images = [image, ...kept.filter((item) => item !== image)].slice(0, 4);
  return product;
}

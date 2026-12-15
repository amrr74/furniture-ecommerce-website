/**
 * =========================================================
 * src/components/ProductCard.jsx
 * One product tile used in every listing (Home, Living, Bedroom, New Designs).
 *
 * Props:
 *   product   -> product object from the API (see contract below)
 *   onOpen3D  -> function(product) that opens the 3D modal
 *
 * TODO(backend): GET /api/v1/products must return objects shaped like:
 *   {
 *     id: string,                 // unique, also used in the URL: /product/:id
 *     name, nameAr: string,
 *     category, categoryAr: string,
 *     subCategory, subCategoryAr: string,
 *     price: number,              // current selling price
 *     oldPrice?: number,          // optional: price before discount (shows a % badge)
 *     badge?, badgeAr?: string,   // optional label such as "New"
 *     rating?: number (0-5),      // optional average rating
 *     reviewsCount?: number,      // optional number of reviews
 *     inStock?: boolean,          // default true when missing
 *     image: string,              // main image URL
 *     model3dUrl?: string         // GLB, GLTF or FBX file for the 3D viewer
 *   }
 * =========================================================
 */
import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import { formatPrice, pick } from "../utils/format";
import { PLACEHOLDER_IMAGE } from "../config/store";
import { CheckIcon, CubeIcon, PlusIcon } from "./Icons";

/** Five stars. Purely visual: the real value is announced through aria-label. */
function Stars({ rating }) {
  const rounded = Math.round(Math.min(5, Math.max(0, rating)));
  return (
    <span className="stars" aria-hidden="true">
      {"★".repeat(rounded)}
      <span className="stars-empty">{"★".repeat(5 - rounded)}</span>
    </span>
  );
}

export default function ProductCard({ product, onOpen3D }) {
  const { addToCart } = useCart();
  const { lang, t } = useSettings();
  const [justAdded, setJustAdded] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const timerRef = useRef(null);

  // Clear the "added" timer if the card unmounts (avoids a React warning).
  useEffect(() => () => clearTimeout(timerRef.current), []);

  if (!product) return null;

  const name = pick(product, "name", lang);
  const category = pick(product, "category", lang);
  const subCategory = pick(product, "subCategory", lang);
  const badge = pick(product, "badge", lang);

  const inStock = product.inStock !== false;
  const hasDiscount = product.oldPrice && product.oldPrice > product.price;
  const discountPercent = hasDiscount
    ? Math.round((1 - product.price / product.oldPrice) * 100)
    : 0;
  const hasRating = typeof product.rating === "number" && product.rating > 0;
  const detailsPath = `/product/${product.id}`;
  const imageSrc = imageFailed || !product.image ? PLACEHOLDER_IMAGE : product.image;

  const handleAdd = () => {
    if (!inStock) return;
    addToCart(product);
    setJustAdded(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article className="product-card">
      <div className="product-media">
        {/* Whole image is a link to the product page. Buttons below sit on top of it. */}
        <Link to={detailsPath} className="product-media-link" aria-label={name} tabIndex={-1}>
          <img
            src={imageSrc}
            alt={name}
            loading="lazy"
            decoding="async"
            onError={() => setImageFailed(true)}
          />
        </Link>

        {/* Badges: "New", discount %, out of stock */}
        <div className="product-badges">
          {badge && <span className="product-badge">{badge}</span>}
          {hasDiscount && <span className="product-badge product-badge--sale">-{discountPercent}%</span>}
          {!inStock && <span className="product-badge product-badge--out">{t.outOfStock}</span>}
        </div>

        {/* 3D view: every product has a model slot (see Product3DViewport.jsx) */}
        <button
          type="button"
          className="btn-3d-trigger"
          onClick={() => onOpen3D?.(product)}
          aria-label={`${t.aView3d}: ${name}`}
        >
          <CubeIcon size={14} />
          <span>{t.view3d}</span>
        </button>

        {/* Quick add to cart */}
        <button
          type="button"
          className={`add-cart-btn ${justAdded ? "added" : ""}`}
          onClick={handleAdd}
          disabled={!inStock}
          aria-label={`${t.aAddToCart}: ${name}`}
        >
          {justAdded ? <CheckIcon size={20} /> : <PlusIcon size={20} />}
        </button>
      </div>

      <div className="product-meta">
        <span className="product-cat">
          {category}
          {subCategory ? ` · ${subCategory}` : ""}
        </span>

        <h3>
          <Link to={detailsPath}>{name}</Link>
        </h3>

        {hasRating && (
          <div
            className="product-rating"
            aria-label={t.aRating.replace("{rating}", product.rating.toFixed(1))}
          >
            <Stars rating={product.rating} />
            {product.reviewsCount > 0 && <span>({product.reviewsCount})</span>}
          </div>
        )}

        <div className="product-price-row">
          <span className="product-price">{formatPrice(product.price, lang)}</span>
          {hasDiscount && <del className="product-price-old">{formatPrice(product.oldPrice, lang)}</del>}
        </div>
      </div>
    </article>
  );
}
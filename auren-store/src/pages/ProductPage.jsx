/**
 * =========================================================
 * src/pages/ProductPage.jsx   (route: /product/:id)
 * Product details: gallery, price, stock, quantity, add to cart,
 * 3D view button, delivery info, related products.
 *
 * Props: onOpen3D(product)
 *
 * TODO(backend):
 *   GET /api/v1/products/:id  -> Product, answers 404 if it does not exist.
 *   Extra optional fields used here (all optional):
 *     images: string[]   // gallery; falls back to [image]
 *     description / descriptionAr: string  (long text)
 *     rating, reviewsCount, oldPrice, inStock, model3dUrl
 *   Related products reuse GET /api/v1/products?category=<same category>.
 * =========================================================
 */
import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import useProduct from "../hooks/useProduct";
import useProducts from "../hooks/useProducts";
import usePageTitle from "../hooks/usePageTitle";
import { formatPrice, pick } from "../utils/format";
import { PLACEHOLDER_IMAGE } from "../config/store";
import { Breadcrumb } from "../components/PageHeader";
import ProductGrid from "../components/ProductGrid";
import Stars from "../components/Stars";
import { CheckIcon, CubeIcon, MinusIcon, PlusIcon } from "../components/Icons";

// Where each room's listing lives (for the breadcrumb).
const CATEGORY_PATHS = { Living: "/living", Bedroom: "/bedroom" };
const MAX_QUANTITY = 99;

const useFallbackImage = () => (event) => {
  // Guard: do not loop if the placeholder itself fails.
  if (!event.currentTarget.src.endsWith(PLACEHOLDER_IMAGE)) {
    event.currentTarget.src = PLACEHOLDER_IMAGE;
  }
};

export default function ProductPage({ onOpen3D }) {
  const { id } = useParams();
  const { lang, t } = useSettings();
  const { addToCart, setIsCartOpen } = useCart();
  const handleImageError = useFallbackImage();

  const { product, loading, error, notFound, retry } = useProduct(id);
  const [activeImage, setActiveImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const timerRef = useRef(null);

  // Related products: same room, loaded only after the main product is known.
  const related = useProducts(product?.category ?? "All", { enabled: Boolean(product) });

  // New product -> reset the local state (scrolling to top is done by ScrollToTop in App.jsx).
  useEffect(() => {
    setActiveImage(0);
    setQuantity(1);
    setJustAdded(false);
  }, [id]);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  const name = product ? pick(product, "name", lang) : "";
  usePageTitle(name || t.loading);

  /* ----- States: loading / not found / error ----- */
  if (loading) {
    return (
      <section className="section-pad page-offset">
        <div className="container" aria-busy="true">
          <span className="visually-hidden" role="status">
            {t.loading}
          </span>
          <div className="row g-5">
            <div className="col-lg-7">
              <div className="product-skeleton product-skeleton--large" />
            </div>
            <div className="col-lg-5">
              <div className="product-skeleton product-skeleton--text" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (notFound || error || !product) {
    return (
      <section className="section-pad page-offset">
        <div className="container">
          <div className="state-box" role="alert">
            <p>{notFound ? t.productNotFound : t.loadError}</p>
            <div className="d-flex flex-wrap justify-content-center gap-2">
              {error && (
                <button type="button" className="btn-ghost-auren" onClick={retry}>
                  {t.retry}
                </button>
              )}
              <Link to="/new-designs" className="btn-ghost-auren">
                {t.backToShop}
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* ----- Data for the page ----- */
  const category = pick(product, "category", lang);
  const subCategory = pick(product, "subCategory", lang);
  const description = pick(product, "description", lang);
  const inStock = product.inStock !== false;
  const hasDiscount = product.oldPrice && product.oldPrice > product.price;
  const discountPercent = hasDiscount ? Math.round((1 - product.price / product.oldPrice) * 100) : 0;
  const hasRating = typeof product.rating === "number" && product.rating > 0;

  const images =
    Array.isArray(product.images) && product.images.length > 0
      ? product.images
      : [product.image || PLACEHOLDER_IMAGE];
  const mainImage = images[Math.min(activeImage, images.length - 1)];

  const categoryPath = CATEGORY_PATHS[product.category] ?? `/new-designs?category=${product.category}`;
  const relatedItems = related.products.filter((p) => p.id !== product.id).slice(0, 4);

  const changeQuantity = (next) => setQuantity(Math.min(MAX_QUANTITY, Math.max(1, next)));

  const handleAdd = () => {
    if (!inStock) return;
    addToCart(product, quantity);
    setJustAdded(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setJustAdded(false), 1500);
    setIsCartOpen(true);
  };

  return (
    <>
      <section className="section-pad page-offset">
        <div className="container">
          <Breadcrumb
            items={[
              { label: t.navHome, to: "/" },
              { label: category, to: categoryPath },
              { label: name }
            ]}
          />

          <div className="row g-5 product-detail">
            {/* ---------- Gallery ---------- */}
            <div className="col-lg-7">
              <div className="gallery-main">
                <img src={mainImage} alt={name} onError={handleImageError} />
                {hasDiscount && (
                  <span className="product-badge product-badge--sale gallery-badge">
                    -{discountPercent}%
                  </span>
                )}
              </div>

              {images.length > 1 && (
                <div className="gallery-thumbs">
                  {images.map((src, index) => (
                    <button
                      key={`${src}-${index}`}
                      type="button"
                      className={`gallery-thumb ${index === activeImage ? "active" : ""}`}
                      onClick={() => setActiveImage(index)}
                      aria-label={`${name} ${index + 1}`}
                      aria-current={index === activeImage}
                    >
                      <img src={src} alt="" loading="lazy" onError={handleImageError} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* ---------- Info ---------- */}
            <div className="col-lg-5">
              <span className="product-cat">
                {category}
                {subCategory ? ` · ${subCategory}` : ""}
              </span>
              <h1 className="sec-title product-title">{name}</h1>

              {hasRating && (
                <div
                  className="product-rating"
                  aria-label={t.aRating.replace("{rating}", product.rating.toFixed(1))}
                >
                  <Stars rating={product.rating} />
                  {product.reviewsCount > 0 && (
                    <span>
                      ({product.reviewsCount} {t.reviewsLabel})
                    </span>
                  )}
                </div>
              )}

              <div className="product-price-row product-price-row--large">
                <span className="product-price">{formatPrice(product.price, lang)}</span>
                {hasDiscount && (
                  <del className="product-price-old">{formatPrice(product.oldPrice, lang)}</del>
                )}
              </div>

              {description && <p className="product-description">{description}</p>}

              <p className={`stock-line ${inStock ? "in-stock" : "out-of-stock"}`}>
                {inStock ? t.inStock : t.outOfStock}
              </p>

              {/* Quantity + add to cart */}
              <div className="product-actions">
                <div className="qty-stepper" role="group" aria-label={t.aQuantity}>
                  <button
                    type="button"
                    onClick={() => changeQuantity(quantity - 1)}
                    aria-label={t.aDecrease}
                    disabled={quantity <= 1}
                  >
                    <MinusIcon size={14} />
                  </button>
                  <span aria-live="polite">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => changeQuantity(quantity + 1)}
                    aria-label={t.aIncrease}
                    disabled={quantity >= MAX_QUANTITY}
                  >
                    <PlusIcon size={14} />
                  </button>
                </div>

                <button
                  type="button"
                  className="btn-primary-auren product-add-btn"
                  onClick={handleAdd}
                  disabled={!inStock}
                >
                  <span>{inStock ? t.addToCart : t.outOfStock}</span>
                  <span className="btn-icon">
                    {justAdded ? <CheckIcon size={18} /> : <PlusIcon size={18} />}
                  </span>
                </button>
              </div>

              <button
                type="button"
                className="btn-ghost-auren product-3d-btn"
                onClick={() => onOpen3D?.(product)}
              >
                <CubeIcon size={16} />
                <span>{t.view3d}</span>
              </button>

              <ul className="product-perks">
                <li>
                  <CheckIcon size={16} />
                  <span>{t.deliveryInfo}</span>
                </li>
                <li>
                  <CheckIcon size={16} />
                  <span>{t.why3Title}</span>
                </li>
                <li>
                  <CheckIcon size={16} />
                  <span>{t.why4Title}</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Related products ---------- */}
      {(related.loading || relatedItems.length > 0) && (
        <section className="section-pad section-divider">
          <div className="container">
            <h2 className="sec-title mb-5">{t.relatedProducts}</h2>
            <ProductGrid
              products={relatedItems}
              loading={related.loading}
              error={related.error}
              onRetry={related.retry}
              onOpen3D={onOpen3D}
              skeletonCount={4}
            />
          </div>
        </section>
      )}
    </>
  );
}
/**
 * =========================================================
 * src/components/ProductGrid.jsx
 * Responsive grid of ProductCards that also handles the three
 * "other" states every real shop needs: loading, error, empty.
 *
 * Props:
 *   products, loading, error, onRetry, onOpen3D
 *   skeletonCount  -> how many grey placeholders to show while loading
 *   emptyContent   -> optional extra element under "no products" (e.g. a clear-filters button)
 * =========================================================
 */
import React from "react";
import { useSettings } from "../context/SettingsContext";
import ProductCard from "./ProductCard";

// 2 columns on phones, 3 on tablets, 4 on desktop.
const COLUMN_CLASS = "col-lg-3 col-md-4 col-6";

export default function ProductGrid({
  products,
  loading,
  error,
  onRetry,
  onOpen3D,
  skeletonCount = 8,
  emptyContent = null
}) {
  const { t } = useSettings();

  if (loading) {
    return (
      <div className="row g-4" aria-busy="true">
        <span className="visually-hidden" role="status">
          {t.loading}
        </span>
        {Array.from({ length: skeletonCount }, (_, index) => (
          <div className={COLUMN_CLASS} key={index}>
            <div className="product-skeleton" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="state-box" role="alert">
        <p>{t.loadError}</p>
        <button type="button" className="btn-ghost-auren" onClick={onRetry}>
          {t.retry}
        </button>
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="state-box">
        <p>{t.noProducts}</p>
        {emptyContent}
      </div>
    );
  }

  return (
    <div className="row g-4">
      {products.map((product) => (
        <div className={COLUMN_CLASS} key={product.id}>
          <ProductCard product={product} onOpen3D={onOpen3D} />
        </div>
      ))}
    </div>
  );
}
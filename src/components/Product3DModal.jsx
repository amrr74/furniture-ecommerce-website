/**
 * =========================================================
 * src/components/Product3DModal.jsx
 * Centered pop-up opened by the "3D View" button on any product.
 *
 * Props:
 *   product -> the selected product (null = closed)
 *   onClose -> function
 *
 * This file only handles the modal (title, price, add to cart, close).
 * The 3D itself is rendered by <Product3DViewport /> - that is the file
 * the 3D developer edits. No change is needed here for 3D work.
 * =========================================================
 */
import React, { useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import useDialog from "../hooks/useDialog";
import { formatPrice, pick } from "../utils/format";
import { ArrowIcon, CloseIcon, PlusIcon } from "./Icons";
import Product3DViewport from "./Product3DViewport";

export default function Product3DModal({ product, onClose }) {
  const { addToCart } = useCart();
  const { lang, t } = useSettings();
  const closeBtnRef = useRef(null);

  const handleClose = useCallback(() => onClose?.(), [onClose]);
  useDialog(Boolean(product), handleClose, closeBtnRef);

  if (!product) return null;

  const name = pick(product, "name", lang);
  const category = pick(product, "category", lang);
  const description = pick(product, "description", lang);
  const inStock = product.inStock !== false;

  return (
    <div className="modal-center-backdrop" onClick={handleClose}>
      <div
        className="modal-3d-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal3d-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <div>
            <span className="eyebrow eyebrow-left drawer-eyebrow">{t.modal3dEyebrow}</span>
            <h3 id="modal3d-title" className="font-serif drawer-title">
              {name}
            </h3>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="drawer-close"
            onClick={handleClose}
            aria-label={t.aClose}
          >
            <CloseIcon size={18} />
          </button>
        </div>

        {/* The 3D slot (see Product3DViewport.jsx) */}
        <Product3DViewport
          modelUrl={product.model3dUrl}
          posterImage={product.image}
          productName={name}
        />

        {description && <p className="modal-desc">{description}</p>}

        <div className="modal-footer">
          <div>
            <span className="product-cat d-block">{category}</span>
            <strong className="modal-price">{formatPrice(product.price, lang)}</strong>
          </div>

          <div className="d-flex flex-wrap gap-2">
            <Link to={`/product/${product.id}`} className="btn-ghost-auren" onClick={handleClose}>
              <span>{t.viewDetails}</span>
            </Link>
            <button
              type="button"
              className="btn-primary-auren"
              disabled={!inStock}
              onClick={() => {
                addToCart(product);
                handleClose();
              }}
            >
              <span>{inStock ? t.addToCart : t.outOfStock}</span>
              <span className="btn-icon">
                {inStock ? <PlusIcon size={18} /> : <ArrowIcon size={18} />}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
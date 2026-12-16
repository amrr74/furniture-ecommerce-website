/**
 * =========================================================
 * src/components/CartDrawer.jsx
 * Slide-in shopping cart. Opened from the Navbar (setIsCartOpen(true)).
 *
 * Features: quantity stepper, remove, free-shipping progress,
 * login check before checkout, Esc to close, page scroll lock.
 *
 * Needs from CartContext:
 *   cartItems, isCartOpen, setIsCartOpen, removeFromCart,
 *   updateQuantity(productId, newQuantity), totalPrice
 *
 * Backend notes:
 *   - The cart is only a UI helper. The real price is ALWAYS recalculated
 *     by the server when the order is created (POST /api/v1/orders),
 *     so prices shown here are never trusted.
 * =========================================================
 */
import React, { useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import useDialog from "../hooks/useDialog";
import { formatPrice, pick } from "../utils/format";
import { FREE_SHIPPING_THRESHOLD, PLACEHOLDER_IMAGE } from "../config/store";
import { ArrowIcon, CloseIcon, MinusIcon, PlusIcon, TrashIcon } from "./Icons";

export default function CartDrawer() {
  const { cartItems, isCartOpen, setIsCartOpen, removeFromCart, updateQuantity, totalPrice } =
    useCart();
  const { isAuthenticated } = useAuth();
  const { lang, t } = useSettings();
  const navigate = useNavigate();
  const closeBtnRef = useRef(null);

  const closeCart = useCallback(() => setIsCartOpen(false), [setIsCartOpen]);
  useDialog(isCartOpen, closeCart, closeBtnRef);

  if (!isCartOpen) return null;

  // Guests are sent to /login and returned to /checkout afterwards
  // (LoginPage reads location.state.from).
  const handleCheckoutClick = () => {
    closeCart();
    if (isAuthenticated) {
      navigate("/checkout");
    } else {
      navigate("/login", { state: { from: "/checkout" } });
    }
  };

  const changeQuantity = (item, nextQuantity) => {
    if (nextQuantity < 1) removeFromCart(item.id);
    else updateQuantity(item.id, nextQuantity);
  };

  // Free shipping progress (0-100)
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - totalPrice);
  const progress = Math.min(100, (totalPrice / FREE_SHIPPING_THRESHOLD) * 100);

  return (
    <div className="drawer-backdrop" onClick={closeCart}>
      <aside
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ---------- Header ---------- */}
        <div className="drawer-header">
          <h3 id="cart-title" className="font-serif drawer-title">
            {t.yourCart}
          </h3>
          <button
            ref={closeBtnRef}
            type="button"
            className="drawer-close"
            onClick={closeCart}
            aria-label={t.aClose}
          >
            <CloseIcon size={18} />
          </button>
        </div>

        {/* ---------- Items ---------- */}
        <div className="drawer-body">
          {cartItems.length === 0 ? (
            <div className="drawer-empty">
              <p>{t.cartEmpty}</p>
              <Link to="/new-designs" className="btn-ghost-auren" onClick={closeCart}>
                {t.continueShopping}
              </Link>
            </div>
          ) : (
            <>
              {/* Free shipping progress */}
              <div className="ship-progress">
                <p>
                  {remaining > 0
                    ? t.freeShipLeft.replace("{amount}", formatPrice(remaining, lang))
                    : t.freeShipDone}
                </p>
                <div className="ship-progress-track" aria-hidden="true">
                  <div className="ship-progress-bar" style={{ width: `${progress}%` }} />
                </div>
              </div>

              <ul className="cart-list">
                {cartItems.map((item) => {
                  const name = pick(item, "name", lang);
                  return (
                    <li key={item.id} className="cart-item">
                      <Link
                        to={`/product/${item.id}`}
                        className="cart-item-thumb"
                        onClick={closeCart}
                        tabIndex={-1}
                      >
                        <img
                          src={item.image || PLACEHOLDER_IMAGE}
                          alt=""
                          onError={(e) => {
                            e.currentTarget.src = PLACEHOLDER_IMAGE;
                          }}
                        />
                      </Link>

                      <div className="cart-item-info">
                        <Link
                          to={`/product/${item.id}`}
                          className="cart-item-name font-serif"
                          onClick={closeCart}
                        >
                          {name}
                        </Link>
                        <span className="cart-item-unit">{formatPrice(item.price, lang)}</span>

                        <div className="qty-stepper" role="group" aria-label={t.aQuantity}>
                          <button
                            type="button"
                            onClick={() => changeQuantity(item, item.quantity - 1)}
                            aria-label={`${t.aDecrease}: ${name}`}
                          >
                            <MinusIcon size={14} />
                          </button>
                          <span aria-live="polite">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => changeQuantity(item, item.quantity + 1)}
                            aria-label={`${t.aIncrease}: ${name}`}
                          >
                            <PlusIcon size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="cart-item-side">
                        <strong>{formatPrice(item.price * item.quantity, lang)}</strong>
                        <button
                          type="button"
                          className="cart-item-remove"
                          onClick={() => removeFromCart(item.id)}
                          aria-label={`${t.remove}: ${name}`}
                        >
                          <TrashIcon size={16} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>

        {/* ---------- Footer: total + checkout ---------- */}
        <div className="drawer-footer">
          <div className="drawer-total">
            <span>{t.subtotal}</span>
            <strong>{formatPrice(totalPrice, lang)}</strong>
          </div>
          <p className="drawer-note">{t.shippingNote}</p>
          <button
            type="button"
            className="btn-primary-auren w-100 justify-content-between"
            disabled={cartItems.length === 0}
            onClick={handleCheckoutClick}
          >
            <span>{isAuthenticated ? t.proceedCheckout : t.loginToCheckout}</span>
            <span className="btn-icon">
              <ArrowIcon size={18} />
            </span>
          </button>
        </div>
      </aside>
    </div>
  );
}
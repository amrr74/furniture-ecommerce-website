/**
 * =========================================================
 * src/pages/CheckoutPage.jsx   (route: /checkout, login required)
 * Shipping details + Cash on Delivery + order summary + confirmation.
 *
 * TODO(backend): POST /api/v1/orders   (needs the user's token)
 *   Request body:
 *     {
 *       items:    [{ productId: string, quantity: number }],   // NO prices: the server reads them from the DB
 *       shipping: { address: string, city: string, phone: string },
 *       paymentMethod: "cod",
 *       lang: "en" | "ar"
 *     }
 *   Response: 201 { success: true, orderId: "AUR-123456" }
 * =========================================================
 */
import React, { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import usePageTitle from "../hooks/usePageTitle";
import { formatPrice, pick } from "../utils/format";
import { isValidPhone } from "../utils/validators";
import { FREE_SHIPPING_THRESHOLD } from "../config/store";
import { createOrderApi } from "../services/api";
import { ArrowIcon, CheckIcon } from "../components/Icons";

export default function CheckoutPage() {
  const { cartItems, totalPrice, clearCart } = useCart();
  const { isAuthenticated } = useAuth();
  const { lang, t } = useSettings();
  usePageTitle(t.checkoutTitle);

  const [shipping, setShipping] = useState({ address: "", city: "", phone: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderId, setOrderId] = useState(null);

  // Route protection: only logged-in customers can check out.
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: "/checkout" }} replace />;
  }

  const updateShipping = (field) => (e) =>
    setShipping((prev) => ({ ...prev, [field]: e.target.value }));

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (submitting) return; // blocks double clicks / double orders

    if (!shipping.address.trim() || !shipping.city.trim() || !shipping.phone.trim()) {
      setError(t.formRequired);
      return;
    }
    if (!isValidPhone(shipping.phone)) {
      setError(t.checkoutErrPhone);
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const response = await createOrderApi({
        items: cartItems.map((item) => ({ productId: item.id, quantity: item.quantity })),
        shipping: {
          address: shipping.address.trim(),
          city: shipping.city.trim(),
          phone: shipping.phone.trim()
        },
        paymentMethod: "cod",
        lang
      });

      if (response?.success && response.orderId) {
        setOrderId(response.orderId);
        clearCart();
      } else {
        setError(t.checkoutError);
      }
    } catch {
      setError(t.checkoutError);
    } finally {
      setSubmitting(false);
    }
  };

  /* ---------- 1) Order confirmed ---------- */
  if (orderId) {
    return (
      <section className="section-pad page-offset">
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-lg-6 text-center">
              <div className="auren-card success-card">
                <span className="success-icon" aria-hidden="true">
                  <CheckIcon size={28} />
                </span>
                <h1 className="sec-title">{t.orderSuccess}</h1>
                <p className="sec-desc mx-auto mb-3">{t.orderSuccessMsg}</p>
                <p className="order-number" dir="ltr">
                  {orderId}
                </p>
                <Link to="/" className="btn-primary-auren">
                  <span>{t.backHome}</span>
                  <span className="btn-icon">
                    <ArrowIcon size={18} />
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* ---------- 2) Empty cart ---------- */
  if (cartItems.length === 0) {
    return (
      <section className="section-pad page-offset">
        <div className="container">
          <div className="state-box">
            <p>{t.checkoutEmpty}</p>
            <Link to="/new-designs" className="btn-ghost-auren">
              {t.continueShopping}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  /* ---------- 3) Checkout form ---------- */
  const freeDelivery = totalPrice >= FREE_SHIPPING_THRESHOLD;

  return (
    <section className="section-pad page-offset">
      <div className="container">
        <h1 className="sec-title mb-5">{t.checkoutTitle}</h1>

        <div className="row g-4">
          {/* ----- Form ----- */}
          <div className="col-lg-7">
            <div className="auren-card">
              <form onSubmit={handlePlaceOrder} className="form-stack form-stack--lg" noValidate>
                {/* Shipping */}
                <div>
                  <h2 className="font-serif card-title-brass">{t.shippingDetails}</h2>
                  <div className="form-stack">
                    <div>
                      <label htmlFor="co-address" className="field-label">
                        {t.address}
                      </label>
                      <input
                        id="co-address"
                        type="text"
                        className="auren-input"
                        autoComplete="street-address"
                        maxLength={200}
                        value={shipping.address}
                        onChange={updateShipping("address")}
                      />
                    </div>
                    <div className="row g-3">
                      <div className="col-md-6">
                        <label htmlFor="co-city" className="field-label">
                          {t.city}
                        </label>
                        <input
                          id="co-city"
                          type="text"
                          className="auren-input"
                          autoComplete="address-level2"
                          maxLength={80}
                          value={shipping.city}
                          onChange={updateShipping("city")}
                        />
                      </div>
                      <div className="col-md-6">
                        <label htmlFor="co-phone" className="field-label">
                          {t.phone}
                        </label>
                        <input
                          id="co-phone"
                          type="tel"
                          className="auren-input"
                          autoComplete="tel"
                          maxLength={25}
                          dir="ltr"
                          value={shipping.phone}
                          onChange={updateShipping("phone")}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Payment (Cash on Delivery only) */}
                <div className="form-section-divider">
                  <h2 className="font-serif card-title-brass">{t.paymentMethod}</h2>
                  <div className="d-inline-flex align-items-center gap-2 filter-chip active">
                    <CheckIcon size={16} />
                    <span>{t.payCod}</span>
                  </div>
                </div>

                {error && (
                  <p className="form-status is-error" role="alert">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="btn-primary-auren justify-content-between"
                  disabled={submitting}
                >
                  <span>{submitting ? t.placingOrder : t.placeOrder}</span>
                  <span className="btn-icon">
                    <CheckIcon size={18} />
                  </span>
                </button>
              </form>
            </div>
          </div>

          {/* ----- Order summary ----- */}
          <div className="col-lg-5">
            <div className="auren-card summary-card">
              <h2 className="font-serif card-title-brass">{t.orderSummary}</h2>

              <ul className="summary-list">
                {cartItems.map((item) => (
                  <li key={item.id}>
                    <span>
                      {pick(item, "name", lang)} ×{item.quantity}
                    </span>
                    <strong>{formatPrice(item.price * item.quantity, lang)}</strong>
                  </li>
                ))}
              </ul>

              <div className="summary-row">
                <span>{t.subtotal}</span>
                <span>{formatPrice(totalPrice, lang)}</span>
              </div>
              <div className="summary-row">
                <span>{t.shippingLabel}</span>
                <span>{freeDelivery ? t.shippingFreeLabel : "—"}</span>
              </div>
              {!freeDelivery && <p className="card-text-soft summary-note">{t.shippingNote}</p>}

              <div className="summary-row summary-total">
                <span>{t.totalLabel}</span>
                <strong>{formatPrice(totalPrice, lang)}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
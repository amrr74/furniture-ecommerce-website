/**
 * =========================================================
 * src/context/CartContext.jsx
 * Shopping cart state, saved in the browser so it survives a refresh.
 *
 * Provides:
 *   cartItems        -> [{ id, name, nameAr, price, image, quantity }]
 *   totalCount       -> total number of units (shown on the cart badge)
 *   totalPrice       -> sum of price * quantity
 *   addToCart(product, quantity = 1)
 *   updateQuantity(productId, quantity)   -> quantity < 1 removes the item
 *   removeFromCart(productId)
 *   clearCart()                           -> call after a successful order
 *   isCartOpen, setIsCartOpen             -> controls the CartDrawer
 *
 * IMPORTANT FOR BACKEND:
 *   - The cart only stores a SNAPSHOT of name/price/image for display.
 *   - Prices here are NOT trusted. When creating an order the frontend sends
 *     only { productId, quantity } and the server must load the real price
 *     from the database and compute the total itself.
 *
 * TODO(backend, optional): sync the cart with the account so it follows the
 *   customer across devices:
 *     GET  /api/v1/cart            -> { items: [{ productId, quantity }] }
 *     PUT  /api/v1/cart            -> body { items: [{ productId, quantity }] }
 *   Call GET after login and merge with the local cart; call PUT on changes.
 * =========================================================
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const CartContext = createContext(null);

const CART_KEY = "auren-cart";
const MAX_QUANTITY = 99; // per product

/** Keeps only the fields the UI needs (smaller storage, no surprises). */
function toCartItem(product, quantity) {
  return {
    id: product.id,
    name: product.name ?? "",
    nameAr: product.nameAr ?? product.name ?? "",
    price: Number(product.price) || 0,
    image: product.image ?? "",
    quantity
  };
}

/** Reads the saved cart and drops anything invalid or corrupted. */
function readSavedCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          item.id !== undefined &&
          Number.isFinite(Number(item.price)) &&
          Number(item.price) >= 0 &&
          Number.isFinite(Number(item.quantity)) &&
          Number(item.quantity) >= 1
      )
      .map((item) => toCartItem(item, Math.min(MAX_QUANTITY, Math.floor(Number(item.quantity)))));
  } catch {
    return [];
  }
}

const clampQuantity = (value) => Math.min(MAX_QUANTITY, Math.max(1, Math.floor(value)));

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState(readSavedCart);
  const [isCartOpen, setIsCartOpen] = useState(false);

  // Save on every change.
  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cartItems));
    } catch {
      /* storage unavailable: cart just won't survive a refresh */
    }
  }, [cartItems]);

  // Keep several tabs in sync.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === CART_KEY) setCartItems(readSavedCart());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const addToCart = useCallback((product, quantity = 1) => {
    if (!product || product.id === undefined || product.inStock === false) return;
    setCartItems((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.id === product.id
            ? { ...item, quantity: clampQuantity(item.quantity + quantity) }
            : item
        );
      }
      return [...prev, toCartItem(product, clampQuantity(quantity))];
    });
  }, []);

  const updateQuantity = useCallback((productId, quantity) => {
    setCartItems((prev) =>
      quantity < 1
        ? prev.filter((item) => item.id !== productId)
        : prev.map((item) =>
            item.id === productId ? { ...item, quantity: clampQuantity(quantity) } : item
          )
    );
  }, []);

  const removeFromCart = useCallback((productId) => {
    setCartItems((prev) => prev.filter((item) => item.id !== productId));
  }, []);

  const clearCart = useCallback(() => setCartItems([]), []);

  const totalCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );
  // Rounded to 2 decimals to avoid floating point noise (e.g. 0.1 + 0.2).
  const totalPrice = useMemo(
    () => Math.round(cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100,
    [cartItems]
  );

  const value = useMemo(
    () => ({
      cartItems,
      isCartOpen,
      setIsCartOpen,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
      totalCount,
      totalPrice
    }),
    [cartItems, isCartOpen, addToCart, updateQuantity, removeFromCart, clearCart, totalCount, totalPrice]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside <CartProvider>");
  return context;
}
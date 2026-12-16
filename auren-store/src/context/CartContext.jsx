/**
 * =========================================================
 * src/context/CartContext.jsx
 * Shopping cart state. The cart is saved on the SERVER (data/carts.json),
 * not in the browser: localStorage keeps only `currentUser`.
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
 * IMPORTANT:
 *   - Prices here are only for display. When creating an order the frontend
 *     sends { productId, quantity } and the server loads the real price from
 *     products.json and computes the total itself.
 *   - The server decides who owns the cart: the signed-in account, or a guest
 *     cookie for a visitor who has not logged in.
 * =========================================================
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { fetchCartApi, saveCartApi } from "../services/api";
import { useAuth } from "./AuthContext";

const CartContext = createContext(null);

const MAX_QUANTITY = 99; // per product

/** Keeps only the fields the UI needs. */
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

/** One row as the server returns it -> the shape the components use. */
function fromServer(row) {
  return toCartItem(
    {
      id: row.productId,
      name: row.name,
      nameAr: row.nameAr,
      price: row.price,
      image: row.image
    },
    Math.min(MAX_QUANTITY, Math.max(1, Math.floor(Number(row.quantity)) || 1))
  );
}

const clampQuantity = (value) => Math.min(MAX_QUANTITY, Math.max(1, Math.floor(value)));

export function CartProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [cartItems, setCartItems] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [ready, setReady] = useState(false);

  const itemsRef = useRef(cartItems);
  itemsRef.current = cartItems;
  const skipPersist = useRef(true);

  // Load the saved cart. Runs again when the account changes (login / logout),
  // because a different owner means a different cart on the server.
  useEffect(() => {
    let cancelled = false;
    skipPersist.current = true;

    (async () => {
      let serverItems = [];
      try {
        const data = await fetchCartApi();
        serverItems = Array.isArray(data?.items) ? data.items.map(fromServer) : [];
      } catch {
        serverItems = [];
      }
      if (cancelled) return;

      const localItems = itemsRef.current;
      // The server cart wins. A guest cart is pushed up after signing in.
      const chosen = serverItems.length > 0 ? serverItems : localItems;
      setCartItems(chosen);
      setReady(true);
      skipPersist.current = true;

      if (serverItems.length === 0 && localItems.length > 0) {
        saveCartApi(localItems).catch(() => {});
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Save every change (one request per change; the server keeps the last one).
  useEffect(() => {
    if (!ready) return;
    if (skipPersist.current) {
      skipPersist.current = false;
      return;
    }
    saveCartApi(cartItems).catch(() => {});
  }, [cartItems, ready]);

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

/**
 * =========================================================
 * src/hooks/useProducts.js
 * Loads a list of products and tells the page what state it is in.
 *
 *   const { products, loading, error, retry } = useProducts("Living");
 *
 * - category: "All" | "Living" | "Bedroom" | "Dining" | "Lighting"
 * - options.enabled: set false to skip the request (e.g. wait for another request)
 *
 * TODO(backend): GET /api/v1/products?category=Living
 *   -> Product[]   (shape documented in components/ProductCard.jsx)
 * =========================================================
 */
import { useCallback, useEffect, useState } from "react";
import { fetchProducts } from "../services/api";

export default function useProducts(category = "All", { enabled = true } = {}) {
  const [state, setState] = useState({ products: [], loading: enabled, error: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false; // ignore the answer if the page changed meanwhile

    setState((prev) => ({ ...prev, loading: true, error: false }));
    fetchProducts(category)
      .then((data) => {
        if (cancelled) return;
        setState({ products: Array.isArray(data) ? data : [], loading: false, error: false });
      })
      .catch(() => {
        if (cancelled) return;
        setState({ products: [], loading: false, error: true });
      });

    return () => {
      cancelled = true;
    };
  }, [category, enabled, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
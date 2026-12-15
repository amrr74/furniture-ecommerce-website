/**
 * =========================================================
 * src/hooks/useProduct.js
 * Loads ONE product by id (product details page).
 *
 *   const { product, loading, error, notFound, retry } = useProduct(id);
 *
 * TODO(backend): GET /api/v1/products/:id
 *   200 -> Product (same shape as ProductCard.jsx; may also include
 *          images: string[] for the gallery and a long `description`)
 *   404 -> product does not exist (the page shows "not found")
 * =========================================================
 */
import { useCallback, useEffect, useState } from "react";
import { fetchProductById } from "../services/api";

const INITIAL = { product: null, loading: true, error: false, notFound: false };

export default function useProduct(id) {
  const [state, setState] = useState(INITIAL);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState(INITIAL);

    fetchProductById(id)
      .then((product) => {
        if (cancelled) return;
        if (!product) setState({ ...INITIAL, loading: false, notFound: true });
        else setState({ ...INITIAL, product, loading: false });
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 404) setState({ ...INITIAL, loading: false, notFound: true });
        else setState({ ...INITIAL, loading: false, error: true });
      });

    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
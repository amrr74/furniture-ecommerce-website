/**
 * src/admin/hooks.js - small hooks shared by the admin pages.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Loads data and re-loads it when `key` changes (use JSON.stringify(params)).
 * `data` keeps the previous answer while the next one loads (no flicker).
 */
export function useAdminQuery(fetcher, key) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [nonce, setNonce] = useState(0);
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    fetcherRef
      .current()
      .then((data) => !cancelled && setState({ data, loading: false, error: null }))
      .catch((error) => !cancelled && setState((prev) => ({ data: prev.data, loading: false, error })));
    return () => {
      cancelled = true;
    };
  }, [key, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, reload };
}

export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * Keeps list filters in the URL (?q=sofa&page=2) so a filtered view can be bookmarked or linked to.
 */
export function useUrlFilters(defaults) {
  const [params, setParams] = useSearchParams();
  const filters = {};
  Object.keys(defaults).forEach((name) => {
    filters[name] = params.get(name) ?? defaults[name];
  });

  const setFilters = useCallback(
    (patch) => {
      const next = new URLSearchParams(params);
      Object.entries(patch).forEach(([name, value]) => {
        if (value === undefined || value === null || value === "" || String(value) === defaults[name]) {
          next.delete(name);
        } else {
          next.set(name, String(value));
        }
      });
      if (!("page" in patch)) next.delete("page");
      setParams(next, { replace: true });
    },
    [params, setParams, defaults]
  );

  return [filters, setFilters];
}
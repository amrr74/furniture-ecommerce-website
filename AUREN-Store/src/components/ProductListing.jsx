/**
 * =========================================================
 * src/components/ProductListing.jsx
 * ONE reusable page body for Living, Bedroom and New Designs.
 * (Before, the same ~80 lines were copied three times.)
 *
 * Props:
 *   apiCategory   "All" | "Living" | "Bedroom"   -> what to request from the API
 *   filterField   "category" | "subCategory"     -> which product field the chips filter
 *   filterOptions ["All", "Sofas", ...]          -> chip values (also what the API sends)
 *   crumbKey      translation key of the breadcrumb label (e.g. "navLiving")
 *   titleKeys     [titleKey1, titleKey2]         -> translation keys of the page title
 *   descKey       translation key of the page description
 *   onOpen3D      function(product)
 *
 * The chosen filter and sort live in the URL, so a customer can share or
 * bookmark a filtered view:  /new-designs?category=Dining&sort=lo
 * =========================================================
 */
import React from "react";
import { useSearchParams } from "react-router-dom";
import { useSettings } from "../context/SettingsContext";
import useProducts from "../hooks/useProducts";
import usePageTitle from "../hooks/usePageTitle";
import PageHeader from "./PageHeader";
import ProductGrid from "./ProductGrid";

const SORT_OPTIONS = [
  { value: "feat", labelKey: "sortFeat" },
  { value: "lo", labelKey: "sortLo" },
  { value: "hi", labelKey: "sortHi" }
];

// Room value (sent by/for the API) -> translation key of its name.
const CATEGORY_LABEL_KEYS = {
  All: "all",
  Living: "roomLiving",
  Bedroom: "roomBedroom",
  Dining: "roomDining",
  Lighting: "roomLighting"
};

// Sub-category value (sent by/for the API) -> translation key of its name.
// To support a NEW sub-category: add it here and add its key to i18n/en.js + ar.js.
// Anything not listed is shown exactly as the API sends it.
const SUB_CATEGORY_LABEL_KEYS = {
  All: "all",
  Sofas: "subSofas",
  Chairs: "subChairs",
  Tables: "subTables",
  Storage: "subStorage",
  Beds: "subBeds",
  Nightstands: "subNightstands",
  Lamps: "subLamps"
};

export default function ProductListing({
  apiCategory = "All",
  filterField,
  filterOptions,
  crumbKey,
  titleKeys,
  descKey,
  onOpen3D
}) {
  const { t } = useSettings();
  const [params, setParams] = useSearchParams();
  const { products, loading, error, retry } = useProducts(apiCategory);

  const paramName = filterField === "category" ? "category" : "sub";
  const title1 = t[titleKeys[0]];
  const title2 = t[titleKeys[1]];
  usePageTitle(`${title1} ${title2}`);

  // Read filter + sort from the URL and ignore any invalid value.
  const rawFilter = params.get(paramName);
  const activeFilter = filterOptions.includes(rawFilter) ? rawFilter : "All";
  const rawSort = params.get("sort");
  const sortBy = SORT_OPTIONS.some((o) => o.value === rawSort) ? rawSort : "feat";

  const updateParam = (name, value, defaultValue) => {
    const next = new URLSearchParams(params);
    if (value === defaultValue) next.delete(name);
    else next.set(name, value);
    setParams(next, { replace: true });
  };

  // Human readable (translated) name for a chip.
  const labelFor = (value) => {
    const keys = filterField === "category" ? CATEGORY_LABEL_KEYS : SUB_CATEGORY_LABEL_KEYS;
    const key = keys[value];
    return key ? t[key] : value; // unknown value: show it as it comes from the API
  };

  const visible = products
    .filter((item) => activeFilter === "All" || item[filterField] === activeFilter)
    // slice() so we never mutate the original array
    .slice()
    .sort((a, b) => {
      if (sortBy === "lo") return a.price - b.price;
      if (sortBy === "hi") return b.price - a.price;
      return 0; // "featured" keeps the order sent by the API
    });

  const countText =
    visible.length === 1 ? t.resultsOne : t.resultsMany.replace("{count}", visible.length);

  return (
    <>
      <PageHeader
        crumbs={[{ label: t.navHome, to: "/" }, { label: t[crumbKey] }]}
        title1={title1}
        title2={title2}
        desc={t[descKey]}
      />

      <section className="section-pad">
        <div className="container">
          {/* Filter chips + sort */}
          <div className="listing-toolbar">
            <div className="d-flex flex-wrap gap-2">
              {filterOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`filter-chip ${activeFilter === option ? "active" : ""}`}
                  aria-pressed={activeFilter === option}
                  onClick={() => updateParam(paramName, option, "All")}
                >
                  {labelFor(option)}
                </button>
              ))}
            </div>

            <select
              className="sort-select"
              value={sortBy}
              onChange={(e) => updateParam("sort", e.target.value, "feat")}
              aria-label={t.aSort}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t[option.labelKey]}
                </option>
              ))}
            </select>
          </div>

          {!loading && !error && <p className="results-count">{countText}</p>}

          <ProductGrid
            products={visible}
            loading={loading}
            error={error}
            onRetry={retry}
            onOpen3D={onOpen3D}
            emptyContent={
              activeFilter !== "All" ? (
                <button
                  type="button"
                  className="btn-ghost-auren"
                  onClick={() => updateParam(paramName, "All", "All")}
                >
                  {t.clearFilters}
                </button>
              ) : null
            }
          />
        </div>
      </section>
    </>
  );
}
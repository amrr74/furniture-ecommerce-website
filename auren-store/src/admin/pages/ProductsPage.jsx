import React, { useState } from "react";
import { useSettings } from "../../context/SettingsContext";
import usePageTitle from "../../hooks/usePageTitle";
import { createProduct, deleteProduct, listAdminProducts, updateProduct } from "../../services/adminApi";
import { formatPrice } from "../../utils/format";
import { isSupportedModelUrl } from "../../utils/model3d";
import { useAdminQuery, useUrlFilters } from "../hooks";
import { useToast } from "../toast";
import {
  AdminModal,
  AdminPageHeader,
  AsyncState,
  ConfirmDialog,
  Pagination,
  SearchBox,
  StatusBadge
} from "../components/ui";
import { EditIcon, PlusIcon, TrashIcon } from "../AdminIcons";

const DEFAULTS = { q: "", category: "all", stock: "all", page: "1" };
const PAGE_SIZE = 10;
const LOW_STOCK = 5;
const CATEGORIES = ["Living", "Bedroom", "Dining", "Lighting"];

const EMPTY_FORM = {
  name: "",
  nameAr: "",
  category: "Living",
  subCategory: "",
  subCategoryAr: "",
  price: "",
  oldPrice: "",
  stock: "10",
  badge: "",
  badgeAr: "",
  image: "",
  model3dUrl: "",
  description: "",
  descriptionAr: "",
  featured: false
};

function toForm(product) {
  if (!product) return { ...EMPTY_FORM };
  return {
    name: product.name || "",
    nameAr: product.nameAr || "",
    category: product.category || "Living",
    subCategory: product.subCategory || "",
    subCategoryAr: product.subCategoryAr || "",
    price: product.price ?? "",
    oldPrice: product.oldPrice ?? "",
    stock: typeof product.stock === "number" ? product.stock : product.inStock === false ? 0 : 10,
    badge: product.badge || "",
    badgeAr: product.badgeAr || "",
    image: product.image || "",
    model3dUrl: product.model3dUrl || "",
    description: product.description || "",
    descriptionAr: product.descriptionAr || "",
    featured: Boolean(product.featured)
  };
}

export default function ProductsPage() {
  const { t, lang } = useSettings();
  const toast = useToast();
  usePageTitle(`${t.admProductsTitle} — ${t.admPanel}`);

  const [filters, setFilters] = useUrlFilters(DEFAULTS);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const params = {
    q: filters.q,
    category: filters.category,
    stock: filters.stock,
    page: Number(filters.page) || 1,
    pageSize: PAGE_SIZE
  };
  const { data, loading, error, reload } = useAdminQuery(() => listAdminProducts(params), JSON.stringify(params));
  const isAr = lang === "ar";

  const catLabels = {
    Living: t.roomLiving,
    Bedroom: t.roomBedroom,
    Dining: t.roomDining,
    Lighting: t.roomLighting
  };

  const openCreate = () => {
    setForm({ ...EMPTY_FORM });
    setFormErr("");
    setEditing({});
  };

  const openEdit = (product) => {
    setForm(toForm(product));
    setFormErr("");
    setEditing(product);
  };

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormErr("");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;

    const price = Number(form.price);
    const stock = Number(form.stock);
    const hasOld = String(form.oldPrice).trim() !== "";
    const oldPrice = hasOld ? Number(form.oldPrice) : undefined;

    if (!form.name.trim() || !form.nameAr.trim() || !form.category || !form.subCategory.trim()) {
      setFormErr(t.admProdErrRequired);
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setFormErr(t.admProdErrPrice);
      return;
    }
    if (hasOld && (!Number.isFinite(oldPrice) || oldPrice <= price)) {
      setFormErr(t.admProdErrOldPrice);
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      setFormErr(t.admProdErrStock);
      return;
    }
    if (form.model3dUrl.trim() && !isSupportedModelUrl(form.model3dUrl)) {
      setFormErr(t.admProdErrModel);
      return;
    }

    setSaving(true);
    try {
      const payload = { ...form, price, oldPrice, stock };
      if (editing?.id) await updateProduct(editing.id, payload);
      else await createProduct(payload);
      toast.success(t.admSaved);
      setEditing(null);
      reload();
    } catch {
      setFormErr(t.admActionError);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!toDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteProduct(toDelete.id);
      toast.success(t.admDeleted);
      setToDelete(null);
      reload();
    } catch {
      toast.error(t.admActionError);
    } finally {
      setDeleting(false);
    }
  };

  const stockOf = (p) => (typeof p.stock === "number" ? p.stock : p.inStock === false ? 0 : 0);
  const stockBadge = (n) => (n === 0 ? "out" : n <= LOW_STOCK ? "low" : "ok");

  return (
    <div className="adm-page">
      <AdminPageHeader
        title={t.admProductsTitle}
        desc={t.admProductsDesc}
        actions={
          <button type="button" className="adm-btn adm-btn--primary" onClick={openCreate}>
            <PlusIcon size={17} />
            <span>{t.admAddProduct}</span>
          </button>
        }
      />

      <div className="adm-toolbar">
        <div className="adm-filters-row">
          <select
            className="sort-select"
            value={filters.category}
            aria-label={t.admProdCat}
            onChange={(e) => setFilters({ category: e.target.value })}
          >
            <option value="all">{t.admAll}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{catLabels[c]}</option>
            ))}
          </select>

          <select
            className="sort-select"
            value={filters.stock}
            aria-label={t.admProdColStock}
            onChange={(e) => setFilters({ stock: e.target.value })}
          >
            <option value="all">{t.admStockFilterAll}</option>
            <option value="in">{t.admStockFilterIn}</option>
            <option value="low">{t.admStockFilterLow}</option>
            <option value="out">{t.admStockFilterOut}</option>
          </select>
        </div>

        <SearchBox
          value={filters.q}
          onCommit={(q) => setFilters({ q })}
          placeholder={t.admProductsSearch}
          label={t.admProductsSearch}
        />
      </div>

      <AsyncState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        isEmpty={data?.items.length === 0}
        onRetry={reload}
        emptyText={t.admProductsEmpty}
      >
        {data && (
          <div className="adm-card adm-card--table">
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>{t.admProdColProduct}</th>
                    <th>{t.admProdColCategory}</th>
                    <th>{t.admProdColPrice}</th>
                    <th>{t.admProdColStock}</th>
                    <th>{t.admProdColStatus}</th>
                    <th>{t.admActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((p) => {
                    const qty = stockOf(p);
                    return (
                      <tr key={p.id}>
                        <td>
                          <div className="adm-prod-cell">
                            {p.image && <img src={p.image} alt="" className="adm-thumb" />}
                            <div className="adm-cell-stack">
                              <strong>{isAr ? p.nameAr || p.name : p.name}</strong>
                              <small className="adm-muted" dir="ltr">{p.id}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="adm-cell-stack">
                            <span>{catLabels[p.category] || p.category}</span>
                            <small className="adm-muted">{isAr ? p.subCategoryAr || p.subCategory : p.subCategory}</small>
                          </div>
                        </td>
                        <td>
                          <div className="adm-cell-stack">
                            <strong>{formatPrice(p.price, lang)}</strong>
                            {p.oldPrice && <del className="adm-muted">{formatPrice(p.oldPrice, lang)}</del>}
                          </div>
                        </td>
                        <td><strong>{qty}</strong></td>
                        <td><StatusBadge status={stockBadge(qty)} /></td>
                        <td>
                          <div className="adm-row-actions">
                            <button type="button" className="adm-icon-btn" onClick={() => openEdit(p)} aria-label={t.admEdit} title={t.admEdit}>
                              <EditIcon size={16} />
                            </button>
                            <button type="button" className="adm-icon-btn adm-icon-btn--danger" onClick={() => setToDelete(p)} aria-label={t.admDelete} title={t.admDelete}>
                              <TrashIcon size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onChange={(page) => setFilters({ page })}
            />
          </div>
        )}
      </AsyncState>

      {editing && (
        <AdminModal
          title={editing.id ? t.admEditProduct : t.admAddProduct}
          onClose={() => !saving && setEditing(null)}
          wide
          footer={
            <>
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setEditing(null)} disabled={saving}>
                {t.admCancel}
              </button>
              <button type="submit" form="adm-product-form" className="adm-btn adm-btn--primary" disabled={saving}>
                {saving ? t.admWorking : t.admSave}
              </button>
            </>
          }
        >
          <form id="adm-product-form" onSubmit={handleSave} className="adm-form-grid" noValidate>
            <div>
              <label className="field-label" htmlFor="p-name">{t.admProdNameEn}</label>
              <input id="p-name" className="auren-input" dir="ltr" value={form.name} onChange={(e) => setField("name", e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="p-name-ar">{t.admProdNameAr}</label>
              <input id="p-name-ar" className="auren-input" dir="rtl" value={form.nameAr} onChange={(e) => setField("nameAr", e.target.value)} />
            </div>

            <div>
              <label className="field-label" htmlFor="p-cat">{t.admProdCat}</label>
              <select id="p-cat" className="auren-input" value={form.category} onChange={(e) => setField("category", e.target.value)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{catLabels[c]}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="p-stock">{t.admProdStock}</label>
              <input id="p-stock" type="number" min="0" step="1" className="auren-input" value={form.stock} onChange={(e) => setField("stock", e.target.value)} />
            </div>

            <div>
              <label className="field-label" htmlFor="p-sub">{t.admProdSubEn}</label>
              <input id="p-sub" className="auren-input" dir="ltr" placeholder="Sofas, Chairs, Tables..." value={form.subCategory} onChange={(e) => setField("subCategory", e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="p-sub-ar">{t.admProdSubAr}</label>
              <input id="p-sub-ar" className="auren-input" dir="rtl" placeholder="كنب، كراسي، طاولات..." value={form.subCategoryAr} onChange={(e) => setField("subCategoryAr", e.target.value)} />
            </div>

            <div>
              <label className="field-label" htmlFor="p-price">{t.admProdPrice}</label>
              <input id="p-price" type="number" min="1" step="0.01" className="auren-input" value={form.price} onChange={(e) => setField("price", e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="p-old">{t.admProdOldPrice}</label>
              <input id="p-old" type="number" min="1" step="0.01" className="auren-input" value={form.oldPrice} onChange={(e) => setField("oldPrice", e.target.value)} />
            </div>

            <div>
              <label className="field-label" htmlFor="p-badge">{t.admProdBadgeEn}</label>
              <input id="p-badge" className="auren-input" dir="ltr" value={form.badge} onChange={(e) => setField("badge", e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="p-badge-ar">{t.admProdBadgeAr}</label>
              <input id="p-badge-ar" className="auren-input" dir="rtl" value={form.badgeAr} onChange={(e) => setField("badgeAr", e.target.value)} />
            </div>

            <div className="adm-span-2">
              <label className="field-label" htmlFor="p-img">{t.admProdImage}</label>
              <input id="p-img" type="url" className="auren-input" dir="ltr" placeholder="https://... or /images/..." value={form.image} onChange={(e) => setField("image", e.target.value)} />
            </div>

            <div className="adm-span-2">
              <label className="field-label" htmlFor="p-3d">{t.admProdModel3d}</label>
              <input id="p-3d" type="text" className="auren-input" dir="ltr" placeholder="/models/piece.glb or /models/piece.fbx" value={form.model3dUrl} onChange={(e) => setField("model3dUrl", e.target.value)} />
              <small className="adm-muted">{t.admProdModel3dHint}</small>
            </div>

            <div>
              <label className="field-label" htmlFor="p-desc">{t.admProdDescEn}</label>
              <textarea id="p-desc" className="auren-input" dir="ltr" value={form.description} onChange={(e) => setField("description", e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="p-desc-ar">{t.admProdDescAr}</label>
              <textarea id="p-desc-ar" className="auren-input" dir="rtl" value={form.descriptionAr} onChange={(e) => setField("descriptionAr", e.target.value)} />
            </div>

            <label className="adm-check adm-span-2">
              <input type="checkbox" checked={form.featured} onChange={(e) => setField("featured", e.target.checked)} />
              <span>{t.admProdFeatured}</span>
            </label>

            {formErr && <p className="form-status is-error adm-span-2" role="alert">{formErr}</p>}
          </form>
        </AdminModal>
      )}

      {toDelete && (
        <ConfirmDialog
          title={t.admConfirmDeleteTitle}
          message={t.admDeleteProductMsg.replace("{name}", isAr ? toDelete.nameAr || toDelete.name : toDelete.name)}
          confirmLabel={t.admDelete}
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => !deleting && setToDelete(null)}
        />
      )}
    </div>
  );
}
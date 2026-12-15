/**
 * =========================================================
 * src/admin/components/ui.jsx - shared building blocks for admin pages
 *   AdminPageHeader  title + description + action buttons
 *   StatusBadge      coloured pill for order / payment / stock status
 *   RoleBadge        "Admin" / "Customer" pill for the users list
 *   SearchBox        debounced search field
 *   Pagination       previous / next + "1-10 of 48"
 *   AdminModal       centred dialog (Esc closes, focus is handled)
 *   ConfirmDialog    "are you sure?" before deleting
 *   AsyncState       skeleton rows / error box / empty box / real content
 * =========================================================
 */
import React, { useEffect, useRef, useState } from "react";
import { useSettings } from "../../context/SettingsContext";
import useDialog from "../../hooks/useDialog";
import { CloseIcon } from "../../components/Icons";
import { ChevronIcon, SearchIcon } from "../AdminIcons";
import { useDebounced } from "../hooks";

export function AdminPageHeader({ title, desc, actions }) {
  return (
    <div className="adm-page-head">
      <div>
        <h1 className="adm-page-title">{title}</h1>
        {desc && <p className="adm-page-desc">{desc}</p>}
      </div>
      {actions && <div className="adm-page-actions">{actions}</div>}
    </div>
  );
}

// status value -> [css colour name, translation key]
const BADGES = {
  pending: ["warn", "admStatusPending"],
  processing: ["info", "admStatusProcessing"],
  shipped: ["violet", "admStatusShipped"],
  delivered: ["success", "admStatusDelivered"],
  cancelled: ["danger", "admStatusCancelled"],
  paid: ["success", "admPaid"],
  unpaid: ["warn", "admPaymentPending"],
  refunded: ["muted", "admRefunded"],
  out: ["danger", "admStockOut"],
  low: ["warn", "admStockLow"],
  ok: ["success", "admStockOk"]
};

export function StatusBadge({ status, label }) {
  const { t } = useSettings();
  const [tone, key] = BADGES[status] ?? ["muted", null];
  return <span className={`adm-badge adm-badge--${tone}`}>{label ?? (key ? t[key] : status)}</span>;
}

/**
 * Role pill for the account list. Admins are always the loud one, so nobody has
 * to read the whole row to see who can open the admin panel.
 */
export function RoleBadge({ role }) {
  const { t } = useSettings();
  const isAdmin = role === "admin";
  return (
    <span className={`adm-badge adm-badge--${isAdmin ? "violet" : "muted"}`}>
      {isAdmin ? t.admRoleAdmin : t.admRoleCustomer}
    </span>
  );
}

export function SearchBox({ value, onCommit, placeholder, label }) {
  const [text, setText] = useState(value);
  const debounced = useDebounced(text, 300);
  const latest = useRef({ value, onCommit });

  useEffect(() => {
    latest.current = { value, onCommit };
  });

  useEffect(() => {
    if (debounced !== latest.current.value) latest.current.onCommit(debounced);
  }, [debounced]);

  return (
    <label className="adm-search">
      <span className="visually-hidden">{label}</span>
      <SearchIcon size={18} />
      <input
        type="search"
        className="adm-search-input"
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
      />
    </label>
  );
}

export function Pagination({ page, pageSize, total, onChange }) {
  const { t } = useSettings();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <nav className="adm-pagination" aria-label={t.admPagination}>
      <span className="adm-pagination-info">
        {t.admShowingRange.replace("{from}", from).replace("{to}", to).replace("{total}", total)}
      </span>
      <div className="adm-pagination-buttons">
        <button
          type="button"
          className="adm-icon-btn adm-flip"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          aria-label={t.admPrev}
        >
          <ChevronIcon size={18} />
        </button>
        <span className="adm-pagination-page">
          {t.admPageOf.replace("{page}", page).replace("{pages}", pages)}
        </span>
        <button
          type="button"
          className="adm-icon-btn"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
          aria-label={t.admNext}
        >
          <ChevronIcon size={18} />
        </button>
      </div>
    </nav>
  );
}

export function AdminModal({ title, onClose, children, footer, wide = false }) {
  const { t } = useSettings();
  const closeRef = useRef(null);
  const titleId = useRef(`adm-modal-${Math.random().toString(36).slice(2, 8)}`).current;
  useDialog(true, onClose, closeRef);

  return (
    <div className="modal-center-backdrop" onClick={onClose}>
      <div
        className={`adm-modal ${wide ? "adm-modal--wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="adm-modal-head">
          <h2 id={titleId} className="adm-modal-title">{title}</h2>
          <button ref={closeRef} type="button" className="drawer-close" onClick={onClose} aria-label={t.aClose}>
            <CloseIcon size={18} />
          </button>
        </div>
        <div className="adm-modal-body">{children}</div>
        {footer && <div className="adm-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel, busy = false, onConfirm, onCancel }) {
  const { t } = useSettings();
  return (
    <AdminModal
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={onCancel} disabled={busy}>
            {t.admCancel}
          </button>
          <button type="button" className="adm-btn adm-btn--danger" onClick={onConfirm} disabled={busy}>
            {busy ? t.admWorking : confirmLabel}
          </button>
        </>
      }
    >
      <p className="adm-confirm-text">{message}</p>
    </AdminModal>
  );
}

/**
 * Decides what to show for a list: skeleton rows (first load), an error box with
 * a retry button, an empty message, or the real content.
 */
export function AsyncState({ loading, error, hasData, isEmpty, onRetry, emptyText, rows = 6, children }) {
  const { t } = useSettings();
  if (error && !hasData) {
    return (
      <div className="state-box" role="alert">
        <p>{t.admLoadError}</p>
        <button type="button" className="btn-ghost-auren" onClick={onRetry}>{t.retry}</button>
      </div>
    );
  }
  if (loading && !hasData) {
    return (
      <div className="adm-skeleton" aria-busy="true">
        <span className="visually-hidden" role="status">{t.loading}</span>
        {Array.from({ length: rows }, (_, i) => <div key={i} className="adm-skeleton-row" />)}
      </div>
    );
  }
  if (isEmpty) return <div className="state-box"><p>{emptyText ?? t.admNoResults}</p></div>;
  return children;
}
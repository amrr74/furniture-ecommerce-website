/**
 * src/admin/pages/UsersPage.jsx  (route: /admin/users)
 * كل الحسابات المسجلة + مين أدمن + إضافة أدمن جديد.
 * Every registered account (customers AND admins) in one list, with the role
 * written on each row, plus "Add admin" for the admins themselves.
 * The server checks the admin role on every call; this page only draws it.
 */
import React, { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useSettings } from "../../context/SettingsContext";
import usePageTitle from "../../hooks/usePageTitle";
import { createAdminUser, listUsers, setUserRole } from "../../services/adminApi";
import { formatDate, formatDateTime, formatNumber } from "../adminFormat";
import { useAdminQuery, useUrlFilters } from "../hooks";
import { AdminModal, AdminPageHeader, AsyncState, Pagination, RoleBadge, SearchBox } from "../components/ui";
import { useToast } from "../toast";
import { PlusIcon } from "../AdminIcons";

const DEFAULTS = { q: "", role: "all", page: "1" };
const PAGE_SIZE = 10;

const EMPTY_FORM = { name: "", email: "", password: "", confirm: "" };

// Same rules as the server (server/lib/validate.js). The server checks again.
const EMAIL_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,62}[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;
const NAME_RE = /^[A-Za-z\u0621-\u063A\u0641-\u064A]+(?:[ '-][A-Za-z\u0621-\u063A\u0641-\u064A]+)*$/;
const PASSWORD_RE = /^[\x21-\x7E]{8,64}$/;

function validate(form) {
  const name = form.name.trim().replace(/\s+/g, " ");
  const email = form.email.trim().toLowerCase();
  const errors = {};

  if (name.length < 3 || name.length > 50 || !NAME_RE.test(name)) errors.name = "name";
  if (!EMAIL_RE.test(email) || email.length > 254 || email.includes("..")) errors.email = "email";
  if (!PASSWORD_RE.test(form.password) || !/[A-Z]/.test(form.password) || !/[a-z]/.test(form.password) || !/\d/.test(form.password)) {
    errors.password = "password";
  } else if (form.password !== form.confirm) {
    errors.confirm = "confirm";
  }

  return { errors, name, email };
}

export default function UsersPage() {
  const { t, lang } = useSettings();
  const { user } = useAuth();
  const toast = useToast();
  usePageTitle(`${t.admUsersTitle} — ${t.admPanel}`);

  const [filters, setFilters] = useUrlFilters(DEFAULTS);
  const params = { q: filters.q, role: filters.role, page: Number(filters.page) || 1, pageSize: PAGE_SIZE };
  const { data, loading, error, reload } = useAdminQuery(() => listUsers(params), JSON.stringify(params));

  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [formErr, setFormErr] = useState({});
  const [saving, setSaving] = useState(false);
  const [busyRow, setBusyRow] = useState("");

  const openForm = () => {
    setForm(EMPTY_FORM);
    setFormErr({});
    setShowForm(true);
  };

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormErr((prev) => ({ ...prev, [key]: undefined, form: undefined }));
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    if (saving) return;

    const { errors, name, email } = validate(form);
    if (Object.keys(errors).length > 0) {
      setFormErr(errors);
      return;
    }

    setSaving(true);
    try {
      await createAdminUser({ name, email, password: form.password });
      toast.success(t.admUsersCreated);
      setShowForm(false);
      setForm(EMPTY_FORM);
      reload();
    } catch (err) {
      setFormErr({ form: err?.status === 409 ? t.admUsersEmailTaken : t.admActionError });
    } finally {
      setSaving(false);
    }
  };

  const changeRole = async (row, role) => {
    if (busyRow) return;
    setBusyRow(row.id);
    try {
      await setUserRole(row.id, role);
      toast.success(
        role === "admin"
          ? t.admUsersPromoted.replace("{name}", row.name)
          : t.admUsersDemoted.replace("{name}", row.name)
      );
      reload();
    } catch (err) {
      const message =
        err?.status === 409
          ? String(err.message || "").toLowerCase().includes("own")
            ? t.admUsersSelfRole
            : t.admUsersLastAdmin
          : t.admActionError;
      toast.error(message);
    } finally {
      setBusyRow("");
    }
  };

  const counts = data?.counts ?? { total: 0, admins: 0, customers: 0 };

  return (
    <div className="adm-page">
      <AdminPageHeader
        title={t.admUsersTitle}
        desc={t.admUsersDesc}
        actions={
          <button type="button" className="adm-btn adm-btn--primary" onClick={openForm}>
            <PlusIcon size={17} />
            <span>{t.admAddAdmin}</span>
          </button>
        }
      />

      <p className="adm-muted adm-users-summary" dir="auto">
        {t.admUsersSummary
          .replace("{total}", formatNumber(counts.total, lang))
          .replace("{admins}", formatNumber(counts.admins, lang))
          .replace("{customers}", formatNumber(counts.customers, lang))}
      </p>

      <div className="adm-toolbar">
        <div className="adm-filters-row">
          <select
            className="sort-select"
            value={filters.role}
            aria-label={t.admUsersColRole}
            onChange={(e) => setFilters({ role: e.target.value })}
          >
            <option value="all">{t.admUsersFilterAll}</option>
            <option value="admin">{t.admUsersFilterAdmins}</option>
            <option value="customer">{t.admUsersFilterCustomers}</option>
          </select>
        </div>

        <SearchBox
          value={filters.q}
          onCommit={(q) => setFilters({ q })}
          placeholder={t.admUsersSearch}
          label={t.admUsersSearch}
        />
      </div>

      <AsyncState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        isEmpty={data?.items.length === 0}
        onRetry={reload}
        emptyText={t.admUsersEmpty}
      >
        {data && (
          <div className="adm-card adm-card--table">
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>{t.admUsersColUser}</th>
                    <th>{t.admUsersColRole}</th>
                    <th>{t.admUsersColJoined}</th>
                    <th>{t.admUsersColLastLogin}</th>
                    <th>{t.admActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => {
                    const isSelf = String(row.id) === String(user?.id);
                    return (
                      <tr key={row.id} className={row.role === "admin" ? "is-admin" : undefined}>
                        <td>
                          <div className="adm-prod-cell">
                            <span className="adm-user-avatar" aria-hidden="true">
                              {(row.name || "U").charAt(0).toUpperCase()}
                            </span>
                            <div className="adm-cell-stack">
                              <strong>
                                {row.name}
                                {isSelf && <span className="adm-you"> ({t.admYou})</span>}
                              </strong>
                              <small className="adm-muted" dir="ltr">{row.email}</small>
                            </div>
                          </div>
                        </td>
                        <td><RoleBadge role={row.role} /></td>
                        <td className="adm-muted">{formatDate(row.createdAt, lang)}</td>
                        <td className="adm-muted">
                          {row.lastLoginAt ? formatDateTime(row.lastLoginAt, lang) : "—"}
                        </td>
                        <td>
                          {isSelf ? (
                            <span className="adm-muted">{t.admYou}</span>
                          ) : (
                            <div className="adm-row-actions">
                              {row.role === "admin" ? (
                                <button
                                  type="button"
                                  className="adm-btn adm-btn--ghost adm-btn--sm"
                                  disabled={busyRow === row.id}
                                  onClick={() => changeRole(row, "customer")}
                                >
                                  {t.admMakeCustomer}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="adm-btn adm-btn--ghost adm-btn--sm"
                                  disabled={busyRow === row.id}
                                  onClick={() => changeRole(row, "admin")}
                                >
                                  {t.admMakeAdmin}
                                </button>
                              )}
                            </div>
                          )}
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

      {showForm && (
        <AdminModal
          title={t.admAddAdmin}
          onClose={() => !saving && setShowForm(false)}
          footer={
            <>
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setShowForm(false)} disabled={saving}>
                {t.admCancel}
              </button>
              <button type="submit" form="adm-admin-form" className="adm-btn adm-btn--primary" disabled={saving}>
                {saving ? t.admWorking : t.admAddAdmin}
              </button>
            </>
          }
        >
          <form id="adm-admin-form" className="adm-form-grid adm-form-grid--single" onSubmit={handleCreate} noValidate>
            <p className="adm-muted adm-form-note">{t.admAddAdminDesc}</p>

            <div>
              <label className="field-label" htmlFor="u-name">{t.admAdminName}</label>
              <input
                id="u-name"
                className="auren-input"
                autoComplete="off"
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
                aria-invalid={formErr.name ? "true" : undefined}
              />
              {formErr.name && <small className="adm-field-error">{t.admUsersErrName}</small>}
            </div>

            <div>
              <label className="field-label" htmlFor="u-email">{t.admAdminEmail}</label>
              <input
                id="u-email"
                type="email"
                dir="ltr"
                className="auren-input"
                autoComplete="off"
                value={form.email}
                onChange={(e) => setField("email", e.target.value)}
                aria-invalid={formErr.email ? "true" : undefined}
              />
              {formErr.email && <small className="adm-field-error">{t.admUsersErrEmail}</small>}
            </div>

            <div>
              <label className="field-label" htmlFor="u-pass">{t.admAdminPassword}</label>
              <input
                id="u-pass"
                type="password"
                dir="ltr"
                className="auren-input"
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setField("password", e.target.value)}
                aria-invalid={formErr.password ? "true" : undefined}
              />
              <small className="adm-muted">{t.admAdminPasswordHint}</small>
              {formErr.password && <small className="adm-field-error">{t.admUsersErrPassword}</small>}
            </div>

            <div>
              <label className="field-label" htmlFor="u-pass2">{t.admAdminPasswordConfirm}</label>
              <input
                id="u-pass2"
                type="password"
                dir="ltr"
                className="auren-input"
                autoComplete="new-password"
                value={form.confirm}
                onChange={(e) => setField("confirm", e.target.value)}
                aria-invalid={formErr.confirm ? "true" : undefined}
              />
              {formErr.confirm && <small className="adm-field-error">{t.admUsersErrPasswordMatch}</small>}
            </div>

            {formErr.form && <p className="adm-form-error" role="alert">{formErr.form}</p>}
          </form>
        </AdminModal>
      )}
    </div>
  );
}

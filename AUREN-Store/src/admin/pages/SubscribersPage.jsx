
import React, { useState } from "react";
import { useSettings } from "../../context/SettingsContext";
import usePageTitle from "../../hooks/usePageTitle";
import { deleteSubscriber, listSubscribers } from "../../services/adminApi";
import { formatDate } from "../adminFormat";
import { useAdminQuery, useUrlFilters } from "../hooks";
import { useToast } from "../toast";
import {
  AdminPageHeader,
  AsyncState,
  ConfirmDialog,
  Pagination,
  SearchBox
} from "../components/ui";
import { DownloadIcon, TrashIcon } from "../AdminIcons";

const DEFAULTS = { q: "", page: "1" };
const PAGE_SIZE = 10;

function escapeCsv(val) {
  const s = String(val ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function SubscribersPage() {
  const { t, lang } = useSettings();
  const toast = useToast();
  usePageTitle(`${t.admSubscribersTitle} — ${t.admPanel}`);

  const [filters, setFilters] = useUrlFilters(DEFAULTS);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const params = { q: filters.q, page: Number(filters.page) || 1, pageSize: PAGE_SIZE };
  const { data, loading, error, reload } = useAdminQuery(() => listSubscribers(params), JSON.stringify(params));

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const all = await listSubscribers({ q: filters.q, page: 1, pageSize: 1000 });
      const rows = [
        ["Email", "Language", "Subscribed At"],
        ...(all?.items || []).map((s) => [s.email, s.lang || "en", s.createdAt])
      ];
      const csv = rows.map((r) => r.map(escapeCsv).join(",")).join("\n");
      const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `auren-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(t.admActionError);
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async () => {
    if (!toDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteSubscriber(toDelete.id);
      toast.success(t.admDeleted);
      setToDelete(null);
      reload();
    } catch {
      toast.error(t.admActionError);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="adm-page">
      <AdminPageHeader
        title={t.admSubscribersTitle}
        desc={t.admSubscribersDesc}
        actions={
          <button
            type="button"
            className="adm-btn adm-btn--ghost"
            onClick={handleExport}
            disabled={exporting || !data?.total}
          >
            <DownloadIcon size={17} />
            <span>{t.admExportCsv}</span>
          </button>
        }
      />

      <div className="adm-toolbar adm-toolbar--end">
        <SearchBox
          value={filters.q}
          onCommit={(q) => setFilters({ q })}
          placeholder={t.admSubscribersSearch}
          label={t.admSubscribersSearch}
        />
      </div>

      <AsyncState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        isEmpty={data?.items.length === 0}
        onRetry={reload}
        emptyText={t.admSubscribersEmpty}
      >
        {data && (
          <div className="adm-card adm-card--table">
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>{t.admSubColEmail}</th>
                    <th>{t.admSubColLang}</th>
                    <th>{t.admSubColDate}</th>
                    <th>{t.admActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((sub) => (
                    <tr key={sub.id}>
                      <td><strong dir="ltr">{sub.email}</strong></td>
                      <td>
                        <span className="adm-badge adm-badge--muted">
                          {sub.lang === "ar" ? "العربية" : "English"}
                        </span>
                      </td>
                      <td className="adm-muted">{formatDate(sub.createdAt, lang)}</td>
                      <td>
                        <button
                          type="button"
                          className="adm-icon-btn adm-icon-btn--danger"
                          onClick={() => setToDelete(sub)}
                          aria-label={t.admDelete}
                          title={t.admDelete}
                        >
                          <TrashIcon size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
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

      {toDelete && (
        <ConfirmDialog
          title={t.admConfirmDeleteTitle}
          message={t.admSubDeleteMsg.replace("{email}", toDelete.email)}
          confirmLabel={t.admDelete}
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => !deleting && setToDelete(null)}
        />
      )}
    </div>
  );
}
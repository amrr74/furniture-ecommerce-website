import React from "react";
import { useSettings } from "../../context/SettingsContext";
import usePageTitle from "../../hooks/usePageTitle";
import { listCustomers } from "../../services/adminApi";
import { formatPrice } from "../../utils/format";
import { formatDate, formatNumber } from "../adminFormat";
import { useAdminQuery, useUrlFilters } from "../hooks";
import { AdminPageHeader, AsyncState, Pagination, SearchBox } from "../components/ui";

const DEFAULTS = { q: "", page: "1" };
const PAGE_SIZE = 10;

export default function CustomersPage() {
  const { t, lang } = useSettings();
  usePageTitle(`${t.admCustomersTitle} — ${t.admPanel}`);

  const [filters, setFilters] = useUrlFilters(DEFAULTS);
  const params = { q: filters.q, page: Number(filters.page) || 1, pageSize: PAGE_SIZE };
  const { data, loading, error, reload } = useAdminQuery(() => listCustomers(params), JSON.stringify(params));

  return (
    <div className="adm-page">
      <AdminPageHeader title={t.admCustomersTitle} desc={t.admCustomersDesc} />

      <div className="adm-toolbar adm-toolbar--end">
        <SearchBox
          value={filters.q}
          onCommit={(q) => setFilters({ q })}
          placeholder={t.admCustomersSearch}
          label={t.admCustomersSearch}
        />
      </div>

      <AsyncState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        isEmpty={data?.items.length === 0}
        onRetry={reload}
        emptyText={t.admCustomersEmpty}
      >
        {data && (
          <div className="adm-card adm-card--table">
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>{t.admCustColName}</th>
                    <th>{t.admCustColContact}</th>
                    <th>{t.admCustColCity}</th>
                    <th>{t.admCustColOrders}</th>
                    <th>{t.admCustColSpent}</th>
                    <th>{t.admCustColJoined}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((c) => (
                    <tr key={c.id || c.email}>
                      <td>
                        <div className="adm-prod-cell">
                          <span className="adm-user-avatar" aria-hidden="true">
                            {(c.name || "C").charAt(0).toUpperCase()}
                          </span>
                          <strong>{c.name}</strong>
                        </div>
                      </td>
                      <td>
                        <div className="adm-cell-stack">
                          <span dir="ltr">{c.email}</span>
                          {c.phone && <small className="adm-muted" dir="ltr">{c.phone}</small>}
                        </div>
                      </td>
                      <td>{c.city || "—"}</td>
                      <td>{formatNumber(c.ordersCount, lang)}</td>
                      <td><strong>{formatPrice(c.totalSpent, lang)}</strong></td>
                      <td className="adm-muted">{formatDate(c.joinedAt, lang)}</td>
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
    </div>
  );
}
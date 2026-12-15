import React from "react";
import { Link } from "react-router-dom";
import { useSettings } from "../../context/SettingsContext";
import usePageTitle from "../../hooks/usePageTitle";
import { getAdminStats } from "../../services/adminApi";
import { formatPrice } from "../../utils/format";
import { formatDate, formatDayMonth, formatNumber } from "../adminFormat";
import { useAdminQuery } from "../hooks";
import { AdminPageHeader, AsyncState, RoleBadge, StatusBadge } from "../components/ui";
import { BarList, DonutChart, LineChart } from "../components/Charts";
import { TrendDownIcon, TrendUpIcon } from "../AdminIcons";

function KpiCard({ label, value, sub, changePct, subTone }) {
  const { t } = useSettings();
  const up = typeof changePct === "number" && changePct >= 0;
  return (
    <div className="adm-card adm-kpi">
      <span className="adm-kpi-label">{label}</span>
      <strong className="adm-kpi-value">{value}</strong>
      <div className="adm-kpi-foot">
        {typeof changePct === "number" ? (
          <span className={`adm-trend ${up ? "is-up" : "is-down"}`}>
            {up ? <TrendUpIcon size={14} /> : <TrendDownIcon size={14} />}
            <span>{up ? `+${changePct}%` : `${changePct}%`}</span>
            <small>{t.admVsPrev30}</small>
          </span>
        ) : (
          <span className={`adm-kpi-sub ${subTone ? `is-${subTone}` : ""}`}>{sub}</span>
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { t, lang } = useSettings();
  usePageTitle(`${t.admDashTitle} — ${t.admPanel}`);

  const { data, loading, error, reload } = useAdminQuery(getAdminStats, "stats");
  const isAr = lang === "ar";

  const salesData = (data?.salesByDay || []).map((d) => ({
    label: formatDayMonth(d.date, lang),
    value: d.revenue
  }));

  const statusSegments = data
    ? [
        { key: "pending", label: t.admStatusPending, value: data.ordersByStatus.pending || 0, color: "#e5b567" },
        { key: "processing", label: t.admStatusProcessing, value: data.ordersByStatus.processing || 0, color: "#6ea8fe" },
        { key: "shipped", label: t.admStatusShipped, value: data.ordersByStatus.shipped || 0, color: "#b197fc" },
        { key: "delivered", label: t.admStatusDelivered, value: data.ordersByStatus.delivered || 0, color: "var(--success)" },
        { key: "cancelled", label: t.admStatusCancelled, value: data.ordersByStatus.cancelled || 0, color: "var(--danger)" }
      ]
    : [];

  const topItems = (data?.topProducts || []).map((p) => ({
    key: p.id,
    label: isAr ? p.nameAr || p.name : p.name,
    value: p.revenue,
    valueLabel: formatPrice(p.revenue, lang),
    sub: t.admUnitsSold.replace("{count}", formatNumber(p.sold, lang))
  }));

  const formatChartVal = (val, compact) => {
    const n = Math.round(Number(val) || 0);
    if (compact && n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
    return formatPrice(n, lang);
  };

  return (
    <div className="adm-page">
      <AdminPageHeader title={t.admDashTitle} desc={t.admDashDesc} />

      <AsyncState loading={loading} error={error} hasData={Boolean(data)} isEmpty={!data} onRetry={reload} rows={5}>
        {data && (
          <>
            <div className="adm-kpi-grid">
              <KpiCard
                label={t.admKpiRevenue}
                value={formatPrice(data.revenue.value, lang)}
                changePct={data.revenue.changePct}
                sub={t.admLast30Days}
              />
              <KpiCard
                label={t.admKpiOrders}
                value={formatNumber(data.orders.value, lang)}
                changePct={data.orders.changePct}
                sub={t.admLast30Days}
              />
              <KpiCard
                label={t.admKpiCustomers}
                value={formatNumber(data.customers.value, lang)}
                sub={t.admNewThisPeriod.replace("{count}", formatNumber(data.customers.newThisPeriod, lang))}
              />
              <KpiCard
                label={t.admKpiProducts}
                value={formatNumber(data.products.value, lang)}
                sub={t.admLowStockCount.replace("{count}", formatNumber(data.products.lowStock, lang))}
                subTone={data.products.lowStock > 0 ? "warn" : undefined}
              />
            </div>

            <div className="adm-grid-2-1">
              <section className="adm-card">
                <div className="adm-card-head">
                  <h2 className="adm-card-title">{t.admSalesChartTitle}</h2>
                </div>
                <LineChart
                  data={salesData}
                  formatValue={formatChartVal}
                  ariaLabel={t.admSalesChartTitle}
                  valueHeader={t.admKpiRevenue}
                />
              </section>

              <section className="adm-card">
                <div className="adm-card-head">
                  <h2 className="adm-card-title">{t.admOrdersStatusTitle}</h2>
                </div>
                <DonutChart
                  segments={statusSegments}
                  centerLabel={t.admKpiOrders}
                  ariaLabel={t.admOrdersStatusTitle}
                />
              </section>
            </div>

            <div className="adm-grid-2">
              <section className="adm-card">
                <div className="adm-card-head">
                  <h2 className="adm-card-title">{t.admTopProductsTitle}</h2>
                </div>
                {topItems.length > 0 ? <BarList items={topItems} /> : <p className="adm-muted">{t.admNoResults}</p>}
              </section>

              <section className="adm-card">
                <div className="adm-card-head">
                  <h2 className="adm-card-title">{t.admLowStockTitle}</h2>
                  <Link to="/admin/products?stock=low" className="adm-link">{t.admManageStock}</Link>
                </div>
                {data.lowStock.length === 0 ? (
                  <p className="adm-muted">{t.admNoLowStock}</p>
                ) : (
                  <ul className="adm-stock-list">
                    {data.lowStock.map((p) => (
                      <li key={p.id} className="adm-stock-row">
                        <div className="adm-prod-cell">
                          {p.image && <img src={p.image} alt="" className="adm-thumb" />}
                          <span>{isAr ? p.nameAr || p.name : p.name}</span>
                        </div>
                        <StatusBadge status={p.stock === 0 ? "out" : "low"} label={`${p.stock}`} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <section className="adm-card">
              <div className="adm-card-head">
                <h2 className="adm-card-title">{t.admRecentOrdersTitle}</h2>
                <Link to="/admin/orders" className="adm-link">{t.viewAll}</Link>
              </div>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>{t.admOrderColId}</th>
                      <th>{t.admOrderColCustomer}</th>
                      <th>{t.admOrderColDate}</th>
                      <th>{t.admOrderColTotal}</th>
                      <th>{t.admOrderColStatus}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentOrders.map((order) => (
                      <tr key={order.id}>
                        <td><strong dir="ltr">{order.id}</strong></td>
                        <td>{order.customer.name}</td>
                        <td className="adm-muted">{formatDate(order.createdAt, lang)}</td>
                        <td><strong>{formatPrice(order.total, lang)}</strong></td>
                        <td><StatusBadge status={order.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="adm-card">
              <div className="adm-card-head">
                <h2 className="adm-card-title">{t.admUsersCardTitle}</h2>
                <Link to="/admin/users" className="adm-link">{t.viewAll}</Link>
              </div>
              <p className="adm-muted adm-users-summary">
                {t.admUsersCardSummary
                  .replace("{total}", formatNumber(data.users?.total ?? 0, lang))
                  .replace("{admins}", formatNumber(data.users?.admins ?? 0, lang))
                  .replace("{customers}", formatNumber(data.users?.customers ?? 0, lang))}
              </p>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>{t.admUsersColUser}</th>
                      <th>{t.admUsersColRole}</th>
                      <th>{t.admUsersColJoined}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.users?.newest ?? []).map((row) => (
                      <tr key={row.id}>
                        <td>
                          <div className="adm-cell-stack">
                            <strong>{row.name}</strong>
                            <small className="adm-muted" dir="ltr">{row.email}</small>
                          </div>
                        </td>
                        <td><RoleBadge role={row.role} /></td>
                        <td className="adm-muted">{formatDate(row.createdAt, lang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </AsyncState>
    </div>
  );
}
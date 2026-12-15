import React, { useState } from "react";
import { useSettings } from "../../context/SettingsContext";
import usePageTitle from "../../hooks/usePageTitle";
import { listOrders, updateOrderStatus } from "../../services/adminApi";
import { formatPrice } from "../../utils/format";
import { formatDate, formatDateTime } from "../adminFormat";
import { useAdminQuery, useUrlFilters } from "../hooks";
import { useToast } from "../toast";
import {
  AdminModal,
  AdminPageHeader,
  AsyncState,
  Pagination,
  SearchBox,
  StatusBadge
} from "../components/ui";
import { EyeIcon } from "../AdminIcons";

const DEFAULTS = { status: "all", q: "", page: "1" };
const PAGE_SIZE = 10;
const STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"];

export default function OrdersPage() {
  const { t, lang } = useSettings();
  const toast = useToast();
  usePageTitle(`${t.admOrdersTitle} — ${t.admPanel}`);

  const [filters, setFilters] = useUrlFilters(DEFAULTS);
  const [selected, setSelected] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);

  const params = {
    status: filters.status,
    q: filters.q,
    page: Number(filters.page) || 1,
    pageSize: PAGE_SIZE
  };
  const { data, loading, error, reload } = useAdminQuery(() => listOrders(params), JSON.stringify(params));
  const isAr = lang === "ar";

  const statusLabels = {
    all: t.admAll,
    pending: t.admStatusPending,
    processing: t.admStatusProcessing,
    shipped: t.admStatusShipped,
    delivered: t.admStatusDelivered,
    cancelled: t.admStatusCancelled
  };

  const handleStatusChange = async (orderId, nextStatus) => {
    setUpdatingId(orderId);
    try {
      const updated = await updateOrderStatus(orderId, nextStatus);
      if (selected?.id === orderId) setSelected({ ...updated });
      toast.success(t.admOrderStatusUpdated);
      reload();
    } catch {
      toast.error(t.admActionError);
    } finally {
      setUpdatingId(null);
    }
  };

  const payTone = (order) => (order.paymentStatus === "paid" || order.status === "delivered" ? "paid" : "unpaid");

  return (
    <div className="adm-page">
      <AdminPageHeader title={t.admOrdersTitle} desc={t.admOrdersDesc} />

      <div className="adm-toolbar">
        <div className="adm-chips" role="tablist">
          {["all", ...STATUSES].map((st) => (
            <button
              key={st}
              type="button"
              role="tab"
              aria-selected={filters.status === st}
              className={`filter-chip ${filters.status === st ? "active" : ""}`}
              onClick={() => setFilters({ status: st })}
            >
              {statusLabels[st]}
            </button>
          ))}
        </div>
        <SearchBox
          value={filters.q}
          onCommit={(q) => setFilters({ q })}
          placeholder={t.admOrdersSearch}
          label={t.admOrdersSearch}
        />
      </div>

      <AsyncState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        isEmpty={data?.items.length === 0}
        onRetry={reload}
        emptyText={t.admOrdersEmpty}
      >
        {data && (
          <div className="adm-card adm-card--table">
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>{t.admOrderColId}</th>
                    <th>{t.admOrderColCustomer}</th>
                    <th>{t.admOrderColDate}</th>
                    <th>{t.admOrderColItems}</th>
                    <th>{t.admOrderColTotal}</th>
                    <th>{t.admOrderColPayment}</th>
                    <th>{t.admOrderColStatus}</th>
                    <th>{t.admActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((order) => (
                    <tr key={order.id}>
                      <td><strong dir="ltr">{order.id}</strong></td>
                      <td>
                        <div className="adm-cell-stack">
                          <strong>{order.customer.name}</strong>
                          <small className="adm-muted" dir="ltr">{order.customer.email}</small>
                        </div>
                      </td>
                      <td className="adm-muted">{formatDate(order.createdAt, lang)}</td>
                      <td>{order.items.reduce((sum, i) => sum + i.quantity, 0)}</td>
                      <td><strong>{formatPrice(order.total, lang)}</strong></td>
                      <td>
                        <div className="adm-cell-stack">
                          <StatusBadge status={payTone(order)} />
                          <small className="adm-muted">{t.admOrderMethodCod}</small>
                        </div>
                      </td>
                      <td>
                        <select
                          className="adm-select-sm"
                          value={order.status}
                          disabled={updatingId === order.id}
                          aria-label={t.admOrderUpdateStatus}
                          onChange={(e) => handleStatusChange(order.id, e.target.value)}
                        >
                          {STATUSES.map((st) => (
                            <option key={st} value={st}>{statusLabels[st]}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="adm-icon-btn"
                          onClick={() => setSelected(order)}
                          aria-label={t.admView}
                          title={t.admView}
                        >
                          <EyeIcon size={17} />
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

      {selected && (
        <AdminModal title={`${t.admOrderDetails} — ${selected.id}`} onClose={() => setSelected(null)} wide>
          <div className="adm-order-meta">
            <div>
              <span className="adm-meta-label">{t.admOrderColCustomer}</span>
              <strong>{selected.customer.name}</strong>
              <p className="adm-muted" dir="ltr">{selected.customer.email}</p>
              <p className="adm-muted" dir="ltr">{selected.customer.phone}</p>
            </div>
            <div>
              <span className="adm-meta-label">{t.admOrderShipping}</span>
              <p>{selected.shipping.address}</p>
              <p className="adm-muted">{selected.shipping.city}</p>
              <p className="adm-muted">{formatDateTime(selected.createdAt, lang)}</p>
            </div>
            <div>
              <span className="adm-meta-label">{t.admOrderColPayment}</span>
              <p>{t.admOrderMethodCod}</p>
              <StatusBadge status={payTone(selected)} />
            </div>
            <div>
              <label htmlFor="adm-order-st" className="adm-meta-label">{t.admOrderUpdateStatus}</label>
              <select
                id="adm-order-st"
                className="auren-input"
                value={selected.status}
                disabled={updatingId === selected.id}
                onChange={(e) => handleStatusChange(selected.id, e.target.value)}
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>{statusLabels[st]}</option>
                ))}
              </select>
            </div>
          </div>

          <h3 className="adm-subhead">{t.admOrderItems}</h3>
          <ul className="adm-order-items">
            {selected.items.map((item) => (
              <li key={item.productId} className="adm-order-item">
                <div className="adm-prod-cell">
                  {item.image && <img src={item.image} alt="" className="adm-thumb" />}
                  <div>
                    <strong>{isAr ? item.nameAr || item.name : item.name}</strong>
                    <small className="adm-muted d-block">
                      {formatPrice(item.price, lang)} × {item.quantity}
                    </small>
                  </div>
                </div>
                <strong>{formatPrice(item.price * item.quantity, lang)}</strong>
              </li>
            ))}
          </ul>

          <div className="adm-order-total">
            <span>{t.admOrderColTotal}</span>
            <strong>{formatPrice(selected.total, lang)}</strong>
          </div>
        </AdminModal>
      )}
    </div>
  );
}
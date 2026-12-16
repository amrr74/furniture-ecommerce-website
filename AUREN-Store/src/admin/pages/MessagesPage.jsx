import React, { useState } from "react";
import { useSettings } from "../../context/SettingsContext";
import usePageTitle from "../../hooks/usePageTitle";
import { deleteMessage, listMessages, setMessageRead } from "../../services/adminApi";
import { formatDateTime } from "../adminFormat";
import { useAdminQuery, useUrlFilters } from "../hooks";
import { useToast } from "../toast";
import { AdminPageHeader, AsyncState, ConfirmDialog } from "../components/ui";
import { TrashIcon } from "../AdminIcons";

const DEFAULTS = { status: "all" };
const TOPIC_KEY = {
  order: "topicOrder",
  advice: "topicAdvice",
  returns: "topicReturns",
  other: "topicOther"
};

export default function MessagesPage() {
  const { t, lang } = useSettings();
  const toast = useToast();
  usePageTitle(`${t.admMessagesTitle} — ${t.admPanel}`);

  const [filters, setFilters] = useUrlFilters(DEFAULTS);
  const [busyId, setBusyId] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const params = { status: filters.status };
  const { data, loading, error, reload } = useAdminQuery(() => listMessages(params), JSON.stringify(params));

  const toggleRead = async (msg) => {
    setBusyId(msg.id);
    try {
      await setMessageRead(msg.id, !msg.read);
      reload();
    } catch {
      toast.error(t.admActionError);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!toDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteMessage(toDelete.id);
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
        title={t.admMessagesTitle}
        desc={t.admMessagesDesc}
        actions={
          data?.unread > 0 && (
            <span className="adm-badge adm-badge--warn">
              {t.admMsgUnreadCount.replace("{count}", data.unread)}
            </span>
          )
        }
      />

      <div className="adm-toolbar">
        <div className="adm-chips" role="tablist">
          {["all", "unread"].map((st) => (
            <button
              key={st}
              type="button"
              role="tab"
              aria-selected={filters.status === st}
              className={`filter-chip ${filters.status === st ? "active" : ""}`}
              onClick={() => setFilters({ status: st })}
            >
              {st === "all" ? t.admMsgFilterAll : t.admMsgFilterUnread}
            </button>
          ))}
        </div>
      </div>

      <AsyncState
        loading={loading}
        error={error}
        hasData={Boolean(data)}
        isEmpty={data?.items.length === 0}
        onRetry={reload}
        emptyText={t.admMessagesEmpty}
      >
        {data && (
          <div className="adm-msg-list">
            {data.items.map((msg) => (
              <article key={msg.id} className={`adm-card adm-msg ${msg.read ? "" : "is-unread"}`}>
                <div className="adm-msg-head">
                  <div>
                    <div className="adm-msg-sender">
                      {!msg.read && <span className="adm-unread-dot" aria-hidden="true" />}
                      <strong>{msg.name}</strong>
                      <span className="adm-badge adm-badge--muted">{t[TOPIC_KEY[msg.topic]] || msg.topic}</span>
                    </div>
                    <small className="adm-muted" dir="ltr">{msg.email}</small>
                  </div>
                  <span className="adm-muted adm-msg-date">{formatDateTime(msg.createdAt, lang)}</span>
                </div>

                <p className="adm-msg-body">{msg.message}</p>

                <div className="adm-msg-foot">
                  <button
                    type="button"
                    className="adm-btn adm-btn--ghost adm-btn--sm"
                    disabled={busyId === msg.id}
                    onClick={() => toggleRead(msg)}
                  >
                    {msg.read ? t.admMsgMarkUnread : t.admMsgMarkRead}
                  </button>
                  <button
                    type="button"
                    className="adm-icon-btn adm-icon-btn--danger"
                    onClick={() => setToDelete(msg)}
                    aria-label={t.admDelete}
                    title={t.admDelete}
                  >
                    <TrashIcon size={16} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </AsyncState>

      {toDelete && (
        <ConfirmDialog
          title={t.admConfirmDeleteTitle}
          message={t.admMsgDeleteMsg.replace("{name}", toDelete.name)}
          confirmLabel={t.admDelete}
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => !deleting && setToDelete(null)}
        />
      )}
    </div>
  );
}
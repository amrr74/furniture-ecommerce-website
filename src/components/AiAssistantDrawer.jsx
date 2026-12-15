/**
 * =========================================================
 * src/components/AiAssistantDrawer.jsx
 * Interactive AI Chat Shopping Advisor for AUREN.
 * =========================================================
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { askAiAssistant } from "../services/api";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import useDialog from "../hooks/useDialog";
import { formatPrice, pick } from "../utils/format";
import { CURRENCY, PLACEHOLDER_IMAGE } from "../config/store";
import { CloseIcon, CubeIcon, PlusIcon, SparkIcon } from "./Icons";
import "./AiAssistantDrawer.css";

const ROOMS = [
  { value: "All", labelKey: "all" },
  { value: "Living", labelKey: "roomLiving" },
  { value: "Bedroom", labelKey: "roomBedroom" },
  { value: "Dining", labelKey: "roomDining" },
  { value: "Lighting", labelKey: "roomLighting" }
];

const SUGGESTION_KEYS = ["aiSuggest1", "aiSuggest2", "aiSuggest3"];

function ExpandIcon({ expanded }) {
  return expanded ? (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="4 14 10 14 10 20" />
      <polyline points="20 10 14 10 14 4" />
      <line x1="14" y1="10" x2="21" y2="3" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  ) : (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

export default function AiAssistantDrawer({ isOpen, onClose, onOpen3D }) {
  const { addToCart } = useCart();
  const { lang, t } = useSettings();
  const isAr = lang === "ar";

  const [input, setInput] = useState("");
  const [room, setRoom] = useState("All");
  const [maxBudget, setMaxBudget] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([]);

  const inputRef = useRef(null);
  const bottomRef = useRef(null);
  const requestIdRef = useRef(0);

  useDialog(isOpen, onClose, inputRef);

  // Auto-grow textarea height as the user types so all text stays visible
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input, isOpen, isFullscreen]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, loading, isOpen]);

  const sendMessage = useCallback(
    async (overrideText) => {
      const text = (overrideText ?? input).trim();
      const budget = Number(maxBudget);
      const hasBudget = Number.isFinite(budget) && budget > 0;

      // Allow sending if user typed a message OR picked a room/budget filter
      if (!text && room === "All" && !hasBudget) return;
      if (loading) return;

      const userLabel =
        text ||
        (isAr
          ? `رشّح لي منتجات${room !== "All" ? ` (${room})` : ""}${hasBudget ? ` بحد أقصى ${budget} ${CURRENCY}` : ""}`
          : `Suggest products${room !== "All" ? ` (${room})` : ""}${hasBudget ? ` under ${budget} ${CURRENCY}` : ""}`);

      const userMsg = {
        id: `u-${Date.now()}`,
        role: "user",
        text: userLabel
      };

      const nextHistory = [
        ...messages.slice(-8).map((m) => ({ role: m.role, content: m.text })),
        { role: "user", content: userLabel }
      ];

      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      setLoading(true);

      const requestId = ++requestIdRef.current;

      try {
        const data = await askAiAssistant({
          query: text,
          room,
          maxBudget: hasBudget ? budget : undefined,
          lang,
          history: nextHistory
        });

        if (requestId !== requestIdRef.current) return;

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            text:
              data?.reply ||
              (isAr ? "إليك أفضل الترشيحات المناسبة لطلبك:" : "Here are the best matches for you:"),
            recommendations: Array.isArray(data?.recommendations) ? data.recommendations : [],
            isError: false
          }
        ]);
      } catch {
        if (requestId !== requestIdRef.current) return;
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            text: t.aiError,
            recommendations: [],
            isError: true
          }
        ]);
      } finally {
        if (requestId === requestIdRef.current) setLoading(false);
      }
    },
    [input, room, maxBudget, loading, messages, lang, isAr, t.aiError]
  );

  if (!isOpen) return null;

  const activeFiltersCount = (room !== "All" ? 1 : 0) + (Number(maxBudget) > 0 ? 1 : 0);
  const canSend = !loading && (Boolean(input.trim()) || activeFiltersCount > 0);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (canSend) sendMessage();
  };

  // Enter sends message; Shift+Enter adds a new line
  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (canSend) sendMessage();
    }
  };

  const handleReset = () => {
    requestIdRef.current += 1;
    setMessages([]);
    setLoading(false);
    setRoom("All");
    setMaxBudget("");
    setInput("");
    inputRef.current?.focus();
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className={`drawer-panel ai-chat-panel ${isFullscreen ? "is-fullscreen" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ---------- Header ---------- */}
        <div className="drawer-header">
          <div className="ai-chat-title-wrap">
            <span className="eyebrow eyebrow-left drawer-eyebrow">{t.aiEyebrow}</span>
            <h3 id="ai-title" className="font-serif drawer-title">
              {t.aiTitle}
            </h3>
          </div>

          <div className="ai-chat-header-actions">
            {messages.length > 0 && (
              <button
                type="button"
                className="ai-chat-reset-btn"
                onClick={handleReset}
              >
                {isAr ? "محادثة جديدة" : "New chat"}
              </button>
            )}

            <button
              type="button"
              className="drawer-close ai-chat-expand-btn"
              onClick={() => setIsFullscreen((v) => !v)}
              aria-label={
                isFullscreen
                  ? isAr ? "تصغير النافذة" : "Exit fullscreen"
                  : isAr ? "ملء الشاشة" : "Expand to fullscreen"
              }
              title={
                isFullscreen
                  ? isAr ? "نص الشاشة" : "Half screen"
                  : isAr ? "ملء الشاشة" : "Full screen"
              }
            >
              <ExpandIcon expanded={isFullscreen} />
            </button>

            <button type="button" className="drawer-close" onClick={onClose} aria-label={t.aClose}>
              <CloseIcon size={18} />
            </button>
          </div>
        </div>

        {/* ---------- Chat Messages ---------- */}
        <div className="ai-chat-messages" role="log" aria-live="polite">
          <div className="ai-chat-inner">
            {/* Welcome message from AI */}
            <div className="ai-msg-row is-assistant">
              <div className="ai-msg-bubble" dir="auto">
                {t.aiHint}
              </div>

              {messages.length === 0 && (
                <div className="ai-chat-suggestions">
                  {SUGGESTION_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      className="filter-chip"
                      onClick={() => sendMessage(t[key])}
                    >
                      {t[key]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Conversation thread */}
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`ai-msg-row ${msg.role === "user" ? "is-user" : "is-assistant"}`}
              >
                <div className={`ai-msg-bubble ${msg.isError ? "is-error" : ""}`} dir="auto">
                  {msg.text}
                </div>

                {msg.recommendations && msg.recommendations.length > 0 && (
                  <ul
                    className={`ai-chat-products ${
                      msg.recommendations.length > 1 ? "is-multi" : ""
                    }`}
                  >
                    {msg.recommendations.map((item) => {
                      const name = pick(item, "name", lang);
                      return (
                        <li key={item.id} className="ai-result">
                          <div className="ai-result-top">
                            <img
                              className="ai-result-thumb"
                              src={item.image || PLACEHOLDER_IMAGE}
                              alt=""
                              onError={(e) => {
                                e.currentTarget.src = PLACEHOLDER_IMAGE;
                              }}
                            />
                            <div className="ai-result-info">
                              <Link
                                to={`/product/${item.id}`}
                                className="font-serif ai-result-name"
                                onClick={onClose}
                              >
                                {name}
                              </Link>
                              <strong className="ai-result-price">
                                {formatPrice(item.price, lang)}
                              </strong>
                            </div>
                          </div>

                          <p className="ai-result-desc" dir="auto">
                            {pick(item, "description", lang)}
                          </p>

                          <div className="d-flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="btn-ghost-auren btn-sm-auren"
                              onClick={() => addToCart(item)}
                            >
                              <PlusIcon size={14} />
                              <span>{t.addToCart}</span>
                            </button>
                            <button
                              type="button"
                              className="btn-ghost-auren btn-sm-auren"
                              onClick={() => onOpen3D(item)}
                            >
                              <CubeIcon size={14} />
                              <span>{t.view3d}</span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}

            {/* Typing indicator */}
            {loading && (
              <div className="ai-msg-row is-assistant">
                <div className="ai-msg-bubble" aria-label={t.aiLoading}>
                  <span className="ai-typing-dots">
                    <span />
                    <span />
                    <span />
                  </span>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* ---------- Bottom Dock: Optional Filters + Auto-Growing Composer ---------- */}
        <div className="ai-chat-bottom">
          <div className="ai-chat-inner">
            <div className="ai-chat-filters-bar">
              <button
                type="button"
                className="ai-chat-filters-toggle"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
              >
                <span>
                  {isAr
                    ? showFilters
                      ? "إخفاء الفلاتر ▾"
                      : "تحديد الغرفة أو الميزانية (اختياري) ▸"
                    : showFilters
                      ? "Hide filters ▾"
                      : "Filter by room or budget (optional) ▸"}
                </span>
                {activeFiltersCount > 0 && (
                  <span className="ai-filter-badge">{activeFiltersCount}</span>
                )}
              </button>

              {showFilters && (
                <div className="ai-chat-filters-grid">
                  <select
                    aria-label={t.aiRoomLabel}
                    className="auren-input"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                  >
                    {ROOMS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {t[r.labelKey]}
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="10"
                    aria-label={t.aiBudgetLabel}
                    className="auren-input"
                    placeholder={`${t.aiBudgetLabel} (${CURRENCY})`}
                    value={maxBudget}
                    onChange={(e) => setMaxBudget(e.target.value)}
                  />
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="ai-chat-composer" noValidate>
              <div className="ai-chat-composer-box">
                <textarea
                  ref={inputRef}
                  rows={2}
                  dir="auto"
                  className="ai-chat-input"
                  placeholder={
                    isAr
                      ? "اكتب سؤالك بالتفصيل عن الأثاث أو الغرفة أو السعر أو اللون…"
                      : "Ask about furniture, room, style, price, or color…"
                  }
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  maxLength={300}
                  disabled={loading}
                />

                <div className="ai-chat-composer-footer">
                  <span className="ai-chat-hint">
                    {input.length > 0
                      ? `${input.length} / 300`
                      : isAr
                        ? "Enter للإرسال · Shift+Enter لسطر جديد"
                        : "Enter to send · Shift+Enter for new line"}
                  </span>

                  <button
                    type="submit"
                    className="btn-primary-auren ai-chat-send-btn"
                    disabled={!canSend}
                  >
                    <SparkIcon size={15} />
                    <span>{isAr ? "إرسال" : "Send"}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </aside>
    </div>
  );
}
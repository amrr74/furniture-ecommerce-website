/**
 * =========================================================
 * src/pages/ContactPage.jsx   (route: /contact)
 * Contact form + studio details + FAQ.
 *
 * TODO(backend): POST /api/v1/contact
 *   Request body:
 *     {
 *       name: string,
 *       email: string,
 *       topic: "order" | "advice" | "returns" | "other",   // code, NOT translated text
 *       message: string
 *     }
 *   Response: 200 { success: true }
 *   The server must validate every field again, limit the message length,
 *   rate-limit by IP (spam) and send the e-mail to support.
 *
 * Spam trap: the hidden field "website" is invisible to humans. If a bot fills
 * it, the form pretends to succeed but nothing is sent.
 * =========================================================
 */
import React, { useState } from "react";
import { submitContactForm } from "../services/api";
import { useSettings } from "../context/SettingsContext";
import usePageTitle from "../hooks/usePageTitle";
import { isValidEmail } from "../utils/validators";
import { CONTACT } from "../config/store";
import PageHeader from "../components/PageHeader";
import { ArrowIcon } from "../components/Icons";

const TOPICS = [
  { value: "order", labelKey: "topicOrder" },
  { value: "advice", labelKey: "topicAdvice" },
  { value: "returns", labelKey: "topicReturns" },
  { value: "other", labelKey: "topicOther" }
];
const FAQ_IDS = [1, 2, 3];
const EMPTY_FORM = { name: "", email: "", topic: "order", message: "", website: "" };

export default function ContactPage() {
  const { lang, t } = useSettings();
  usePageTitle(t.navContact);

  const [form, setForm] = useState(EMPTY_FORM);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState(null); // { type: "success" | "error", text }

  const update = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;

    // Bot filled the hidden field: pretend it worked, send nothing.
    if (form.website) {
      setStatus({ type: "success", text: t.contactSent });
      setForm(EMPTY_FORM);
      return;
    }

    if (!form.name.trim() || !form.message.trim()) {
      setStatus({ type: "error", text: t.contactFill });
      return;
    }
    if (!isValidEmail(form.email)) {
      setStatus({ type: "error", text: t.authErrEmail });
      return;
    }

    setSending(true);
    setStatus(null);
    try {
      await submitContactForm(
        {
          name: form.name.trim(),
          email: form.email.trim(),
          topic: form.topic,
          message: form.message.trim()
        },
        lang
      );
      setStatus({ type: "success", text: t.contactSent });
      setForm(EMPTY_FORM);
    } catch {
      setStatus({ type: "error", text: t.contactError });
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: t.navHome, to: "/" }, { label: t.navContact }]}
        title1={t.contactTitle1}
        title2={t.contactTitle2}
        desc={t.contactDesc}
      />

      <section className="section-pad">
        <div className="container">
          <div className="row g-4">
            {/* ---------- Form ---------- */}
            <div className="col-lg-7">
              <div className="auren-card">
                <form onSubmit={handleSubmit} className="form-stack" noValidate>
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label htmlFor="contact-name" className="field-label">
                        {t.contactName}
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        className="auren-input"
                        autoComplete="name"
                        maxLength={100}
                        value={form.name}
                        onChange={update("name")}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="contact-email" className="field-label">
                        {t.email}
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        className="auren-input"
                        autoComplete="email"
                        maxLength={120}
                        value={form.email}
                        onChange={update("email")}
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-topic" className="field-label">
                      {t.contactTopic}
                    </label>
                    <select
                      id="contact-topic"
                      className="auren-input"
                      value={form.topic}
                      onChange={update("topic")}
                    >
                      {TOPICS.map((topic) => (
                        <option key={topic.value} value={topic.value}>
                          {t[topic.labelKey]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="contact-message" className="field-label">
                      {t.contactMessage}
                    </label>
                    <textarea
                      id="contact-message"
                      rows="5"
                      className="auren-input"
                      maxLength={2000}
                      value={form.message}
                      onChange={update("message")}
                      required
                    />
                  </div>

                  {/* Spam trap: hidden from people and screen readers */}
                  <div className="honeypot" aria-hidden="true">
                    <label htmlFor="contact-website">Website</label>
                    <input
                      id="contact-website"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={form.website}
                      onChange={update("website")}
                    />
                  </div>

                  <div>
                    <button type="submit" className="btn-primary-auren" disabled={sending}>
                      <span>{sending ? t.contactSending : t.contactSend}</span>
                      <span className="btn-icon">
                        <ArrowIcon size={18} />
                      </span>
                    </button>
                  </div>

                  {status && (
                    <p
                      className={`form-status ${status.type === "error" ? "is-error" : "is-success"}`}
                      role={status.type === "error" ? "alert" : "status"}
                    >
                      {status.text}
                    </p>
                  )}
                </form>
              </div>
            </div>

            {/* ---------- Studio details ---------- */}
            <div className="col-lg-5">
              <div className="d-flex flex-column gap-4">
                <div className="auren-card">
                  <h3 className="font-serif card-title-brass">{t.studioTitle}</h3>
                  <p className="card-text-soft">
                    {t.footerAddress}
                    <br />
                    {t.studioHours}
                  </p>
                </div>

                <div className="auren-card">
                  <h3 className="font-serif card-title-brass">{t.contactEmailTitle}</h3>
                  <p className="card-text-soft">
                    <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
                  </p>
                </div>

                <div className="auren-card">
                  <h3 className="font-serif card-title-brass">{t.contactPhoneTitle}</h3>
                  <p className="card-text-soft">
                    <a href={`tel:${CONTACT.phone.replace(/\s/g, "")}`} dir="ltr">
                      {CONTACT.phone}
                    </a>
                    <br />
                    {t.phoneHours}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* ---------- FAQ ---------- */}
          <div className="faq-section" id="faq">
            <h2 className="sec-title mb-4">
              {t.faqTitle1} <em>{t.faqTitle2}</em>
            </h2>
            {FAQ_IDS.map((n) => (
              <details className="faq-item" key={n}>
                <summary>{t[`faq${n}Q`]}</summary>
                <p className="faq-answer">{t[`faq${n}A`]}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
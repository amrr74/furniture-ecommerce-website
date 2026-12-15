/**
 * src/pages/NotFoundPage.jsx   (route: * = any unknown URL)
 */
import React from "react";
import { Link } from "react-router-dom";
import { useSettings } from "../context/SettingsContext";
import usePageTitle from "../hooks/usePageTitle";
import { ArrowIcon } from "../components/Icons";

export default function NotFoundPage() {
  const { t } = useSettings();
  usePageTitle(t.notFoundTitle);

  return (
    <section className="section-pad page-offset">
      <div className="container text-center">
        <span className="eyebrow">404</span>
        <h1 className="sec-title">{t.notFoundTitle}</h1>
        <p className="sec-desc mx-auto mb-4">{t.notFoundDesc}</p>
        <Link to="/" className="btn-primary-auren">
          <span>{t.backHome}</span>
          <span className="btn-icon">
            <ArrowIcon size={18} />
          </span>
        </Link>
      </div>
    </section>
  );
}
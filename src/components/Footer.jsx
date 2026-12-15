import React from "react";
import { Link } from "react-router-dom";
import { useSettings } from "../context/SettingsContext";
import { CONTACT, SOCIAL_LINKS } from "../config/store";

export default function Footer() {
  const { t } = useSettings();

  return (
    <footer className="footer-auren">
      <div className="container">
        <div className="row g-5 footer-top">
          {/* Brand + social */}
          <div className="col-lg-4 col-md-12">
            <Link to="/" className="logo-auren d-inline-block mb-3">
              {t.brand}
            </Link>
            <p className="sec-desc footer-desc">{t.footerDesc}</p>

            <ul className="footer-social" aria-label={t.footerFollow}>
              {SOCIAL_LINKS.map((social) => (
                <li key={social.label}>
                  <a href={social.href} target="_blank" rel="noopener noreferrer">
                    {social.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Shop */}
          <div className="col-lg-2 col-md-4 col-6">
            <h4 className="footer-col-title">{t.footerShop}</h4>
            <ul className="footer-links">
              <li><Link to="/new-designs">{t.navNew}</Link></li>
              <li><Link to="/living">{t.navLiving}</Link></li>
              <li><Link to="/bedroom">{t.navBedroom}</Link></li>
              <li><Link to="/new-designs?category=Dining">{t.roomDining}</Link></li>
              <li><Link to="/new-designs?category=Lighting">{t.roomLighting}</Link></li>
            </ul>
          </div>

          {/* Company */}
          <div className="col-lg-2 col-md-4 col-6">
            <h4 className="footer-col-title">{t.footerCompany}</h4>
            <ul className="footer-links">
              <li><Link to="/">{t.navHome}</Link></li>
              <li><Link to="/about">{t.navAbout}</Link></li>
              <li><Link to="/contact">{t.navContact}</Link></li>
            </ul>
          </div>

          {/* Contact */}
          <div className="col-lg-4 col-md-4 col-12">
            <h4 className="footer-col-title">{t.footerSupport}</h4>
            <ul className="footer-links footer-contact">
              <li>{t.footerAddress}</li>
              <li>
                <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
              </li>
              <li>
                <a href={`tel:${CONTACT.phone.replace(/\s/g, "")}`} dir="ltr">
                  {CONTACT.phone}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <p>{t.rights}</p>

          <ul className="footer-pay" aria-label={t.footerPayments}>
            <li>{t.payCod}</li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
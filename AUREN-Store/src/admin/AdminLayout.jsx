/**
 * =========================================================
 * src/admin/AdminLayout.jsx
 * The admin frame: sidebar + top bar + page content.
 * =========================================================
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import useDialog from "../hooks/useDialog";
import { CloseIcon, CubeIcon, MenuIcon, MoonIcon, SunIcon } from "../components/Icons";
import { GridIcon, LogoutIcon, MailIcon, ReceiptIcon, StoreIcon, UsersIcon } from "./AdminIcons";

const MENU = [
  { to: "/admin", labelKey: "admNavDashboard", icon: GridIcon, end: true },
  { to: "/admin/orders", labelKey: "admNavOrders", icon: ReceiptIcon },
  { to: "/admin/products", labelKey: "admNavProducts", icon: CubeIcon },
  { to: "/admin/customers", labelKey: "admNavCustomers", icon: UsersIcon },
  { to: "/admin/users", labelKey: "admNavUsers", icon: UsersIcon },
  { to: "/admin/messages", labelKey: "admNavMessages", icon: MailIcon },
  { to: "/admin/subscribers", labelKey: "admNavSubscribers", icon: MailIcon }
];

export default function AdminLayout({ children }) {
  const { t, lang, theme, toggleLang, toggleTheme } = useSettings();
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const firstLinkRef = useRef(null);

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useDialog(menuOpen, closeMenu, firstLinkRef);

  useEffect(() => {
    closeMenu();
  }, [pathname, closeMenu]);

  useEffect(() => {
    const onResize = () => window.innerWidth >= 992 && closeMenu();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [closeMenu]);

  return (
    <div className="adm-shell">
      <a href="#admin-main" className="skip-link">{t.skipToContent}</a>

      {menuOpen && <div className="adm-overlay" onClick={closeMenu} aria-hidden="true" />}

      <aside className={`adm-sidebar ${menuOpen ? "open" : ""}`} aria-label={t.admPanel}>
        <div className="adm-sidebar-head">
          <Link to="/admin" className="adm-brand">
            <span className="adm-brand-name">{t.brand}</span>
            <span className="adm-brand-tag">{t.admPanel}</span>
          </Link>
          <button type="button" className="adm-icon-btn adm-sidebar-close" onClick={closeMenu} aria-label={t.admCloseMenu}>
            <CloseIcon size={18} />
          </button>
        </div>

        <nav className="adm-nav">
          {MENU.map((item, index) => (
            <NavLink key={item.to} to={item.to} end={item.end} ref={index === 0 ? firstLinkRef : undefined} className="adm-nav-link">
              <item.icon size={19} />
              <span>{t[item.labelKey]}</span>
            </NavLink>
          ))}
        </nav>

        <div className="adm-sidebar-foot">
          <Link to="/" className="adm-nav-link">
            <StoreIcon size={19} />
            <span>{t.admViewStore}</span>
          </Link>
        </div>
      </aside>

      <div className="adm-main">
        <header className="adm-topbar">
          <button type="button" className="adm-icon-btn adm-menu-btn" onClick={() => setMenuOpen(true)} aria-label={t.admMenu} aria-expanded={menuOpen}>
            <MenuIcon size={20} />
          </button>
          <span className="adm-topbar-title">{t.admPanel}</span>

          <div className="adm-topbar-actions">
            <div className="nav-toggle-group" role="group">
              <button type="button" className="nav-toggle-btn" onClick={toggleLang} aria-label={t.aLang}>
                {lang === "en" ? "Arabic" : "إنجليزي"}
              </button>
              <button type="button" className="nav-toggle-btn" onClick={toggleTheme} aria-label={t.aTheme}>
                {theme === "dark" ? <SunIcon size={18} /> : <MoonIcon size={18} />}
              </button>
            </div>
            <div className="adm-user">
              <span className="adm-user-avatar" aria-hidden="true">
                {user?.avatar ? (
                  <img src={user.avatar} alt="" className="adm-user-avatar-img" />
                ) : (
                  (user?.name || "A").charAt(0).toUpperCase()
                )}
              </span>
              <span className="adm-user-text">
                <strong>{user?.name}</strong>
                <small dir="ltr">{user?.email}</small>
              </span>
            </div>
            <button type="button" className="adm-icon-btn" onClick={logout} aria-label={t.navLogout} title={t.navLogout}>
              <LogoutIcon size={18} />
            </button>
          </div>
        </header>

        <main id="admin-main" className="adm-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
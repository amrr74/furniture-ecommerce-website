/**
 * =========================================================
 * src/components/Navbar.jsx
 * Site header = [Top promo bar] + [Navbar].
 * =========================================================
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import { useAuth } from "../context/AuthContext";
import useDialog from "../hooks/useDialog";
import { formatPrice } from "../utils/format";
import { AVATAR_ALLOWED_TYPES, processAvatarFile } from "../utils/validators";
import { FREE_SHIPPING_THRESHOLD } from "../config/store";
import {
  BagIcon,
  CloseIcon,
  MenuIcon,
  MoonIcon,
  SparkIcon,
  SunIcon,
  UserIcon
} from "./Icons";

const NAV_LINKS = [
  { to: "/", labelKey: "navHome", end: true },
  { to: "/new-designs", labelKey: "navNew" },
  { to: "/living", labelKey: "navLiving" },
  { to: "/bedroom", labelKey: "navBedroom" },
  { to: "/about", labelKey: "navAbout" },
  { to: "/contact", labelKey: "navContact" }
];

export default function Navbar({ onOpenAi }) {
  const { totalCount, setIsCartOpen } = useCart();
  const { theme, lang, toggleTheme, toggleLang, t } = useSettings();
  const { user, isAuthenticated, updateAvatar, logout } = useAuth();
  const { pathname } = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [scrolled, setScrolled] = useState(false);

  const menuCloseRef = useRef(null);
  const accountMenuRef = useRef(null);
  const avatarInputRef = useRef(null);

  const isAdmin = isAuthenticated && user?.role === "admin";

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeAccountMenu = useCallback(() => {
    setAccountOpen(false);
    setAvatarError("");
  }, []);

  useDialog(menuOpen, closeMenu, menuCloseRef);

  useEffect(() => {
    closeMenu();
    closeAccountMenu();
  }, [pathname, closeMenu, closeAccountMenu]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 992) closeMenu();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [closeMenu]);

  useEffect(() => {
    if (!accountOpen) return undefined;

    const onPointerDown = (event) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target)) {
        closeAccountMenu();
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeAccountMenu();
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen, closeAccountMenu]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || avatarBusy) return;

    setAvatarError("");
    setAvatarBusy(true);
    try {
      const resized = await processAvatarFile(file);
      await updateAvatar(resized);
    } catch (err) {
      const msg =
        err?.message === "tooLarge"
          ? t.avatarErrSize
          : err?.message === "invalidType"
            ? t.avatarErrType
            : t.avatarErrLoad;
      setAvatarError(msg);
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleAvatarRemove = async () => {
    if (avatarBusy) return;
    setAvatarError("");
    setAvatarBusy(true);
    try {
      await updateAvatar(null);
    } catch {
      setAvatarError(t.avatarErrLoad);
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleLogout = () => {
    closeAccountMenu();
    logout();
  };

  const firstName = user?.name ? user.name.trim().split(/\s+/)[0] : "";
  const userInitial = (firstName || user?.email || "").charAt(0).toUpperCase();
  const cartLabel = `${t.aCart}${totalCount > 0 ? ` (${totalCount})` : ""}`;

  return (
    <>
      <a href="#main" className="skip-link">
        {t.skipToContent}
      </a>

      <div className="site-header">
        {/* ---------- Top promo bar ---------- */}
        <div className="topbar-auren">
          <div className="container">
            <span>
              {t.topbarPromo} <strong>{formatPrice(FREE_SHIPPING_THRESHOLD, lang)}</strong>
            </span>
          </div>
        </div>

        {/* ---------- Main navbar ---------- */}
        <header className={`navbar-auren ${scrolled ? "is-scrolled" : ""}`}>
          <div className="container navbar-grid">
          {/* Zone 1: Brand */}
            <Link to="/" className="logo-auren" aria-label={t.brand}>
              <span className="logo-auren-emblem" aria-hidden="true">
                <svg
                  viewBox="0 0 120 120"
                  width="30"
                  height="30"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    className="nav-emblem-arch"
                    d="M22 102V54C22 33.0132 39.0132 16 60 16C80.9868 16 98 33.0132 98 54V102"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path
                    className="nav-emblem-letter"
                    d="M38 98L60 36L82 98"
                    stroke="currentColor"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    className="nav-emblem-bar"
                    d="M46 76H74"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <span>{t.brand}</span>
            </Link>

            {/* Zone 2: Desktop links */}
            <nav className="nav-main" aria-label={t.aMainNav}>
              <ul className="nav-links-list">
                {NAV_LINKS.map((link) => (
                  <li key={link.to}>
                    <NavLink to={link.to} end={link.end}>
                      {t[link.labelKey]}
                    </NavLink>
                  </li>
                ))}
                {isAdmin && (
                  <li>
                    <NavLink to="/admin">{t.admPanel}</NavLink>
                  </li>
                )}
              </ul>
            </nav>

            {/* Zone 3: Actions */}
            <div className="nav-actions">
              <div className="nav-toggle-group" role="group">
                <button
                  type="button"
                  className="nav-toggle-btn"
                  onClick={toggleLang}
                  aria-label={t.aLang}
                >
                  {lang === "en" ? "Arabic" : "إنجليزي"}
                </button>
                <button
                  type="button"
                  className="nav-toggle-btn"
                  onClick={toggleTheme}
                  aria-label={t.aTheme}
                >
                  {theme === "dark" ? <SunIcon size={18} /> : <MoonIcon size={18} />}
                </button>
              </div>

              {/* Account */}
              {isAuthenticated ? (
                <div className="nav-account-menu" ref={accountMenuRef}>
                  <button
                    type="button"
                    className={`nav-icon-btn nav-avatar-trigger ${accountOpen ? "is-open" : ""}`}
                    onClick={() => {
                      closeMenu();
                      setAccountOpen((open) => !open);
                      setAvatarError("");
                    }}
                    aria-label={t.aAccountMenu}
                    aria-expanded={accountOpen}
                    aria-haspopup="menu"
                  >
                    <span className="nav-avatar-circle" aria-hidden="true">
                      {user?.avatar ? (
                        <img src={user.avatar} alt="" className="nav-avatar-img" />
                      ) : userInitial ? (
                        <span className="nav-avatar-initial">{userInitial}</span>
                      ) : (
                        <UserIcon size={16} />
                      )}
                    </span>
                    <span className="nav-label nav-user-label">{firstName}</span>
                  </button>

                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept={AVATAR_ALLOWED_TYPES.join(",")}
                    onChange={handleAvatarUpload}
                    hidden
                  />

                  {accountOpen && (
                    <div className="nav-account-dropdown" role="menu">
                      <div className="nav-account-header">
                        <span className="nav-avatar-circle nav-account-avatar-lg" aria-hidden="true">
                          {user?.avatar ? (
                            <img src={user.avatar} alt="" className="nav-avatar-img" />
                          ) : userInitial ? (
                            <span className="nav-avatar-initial">{userInitial}</span>
                          ) : (
                            <UserIcon size={20} />
                          )}
                        </span>
                        <div className="nav-account-info">
                          <strong className="nav-account-name">{user?.name}</strong>
                          <span className="nav-account-email" dir="ltr">
                            {user?.email}
                          </span>
                        </div>
                      </div>

                      {avatarError && (
                        <p className="nav-account-error" role="alert">
                          {avatarError}
                        </p>
                      )}

                      <div className="nav-account-divider" />

                      {isAdmin && (
                        <>
                          <Link
                            to="/admin"
                            role="menuitem"
                            className="nav-account-item"
                            onClick={closeAccountMenu}
                          >
                            {t.admPanel}
                          </Link>
                          <div className="nav-account-divider" />
                        </>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        className="nav-account-item"
                        disabled={avatarBusy}
                        onClick={() => avatarInputRef.current?.click()}
                      >
                        {user?.avatar ? t.avatarChange : t.avatarAdd}
                      </button>

                      {user?.avatar && (
                        <button
                          type="button"
                          role="menuitem"
                          className="nav-account-item"
                          disabled={avatarBusy}
                          onClick={handleAvatarRemove}
                        >
                          {t.avatarRemove}
                        </button>
                      )}

                      <div className="nav-account-divider" />

                      <button
                        type="button"
                        role="menuitem"
                        className="nav-account-item is-danger"
                        onClick={handleLogout}
                      >
                        {t.navLogout}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <Link to="/login" className="nav-icon-btn">
                  <UserIcon size={18} />
                  <span className="nav-label">{t.navLogin}</span>
                </Link>
              )}

              {/* Cart */}
              <button
                type="button"
                className="nav-icon-btn"
                onClick={() => setIsCartOpen(true)}
                aria-label={cartLabel}
              >
                <BagIcon size={18} />
                <span className="nav-label">{t.navCart}</span>
                {totalCount > 0 && <span className="cart-badge">{totalCount}</span>}
              </button>

              {/* Mobile hamburger */}
              <button
                type="button"
                className="mobile-menu-btn"
                onClick={() => {
                  closeAccountMenu();
                  setMenuOpen((open) => !open);
                }}
                aria-label={t.aMenu}
                aria-expanded={menuOpen}
                aria-controls="mobile-menu"
              >
                {menuOpen ? <CloseIcon size={20} /> : <MenuIcon size={20} />}
              </button>
            </div>
          </div>
        </header>
      </div>

      {/* ---------- Mobile menu ---------- */}
      {menuOpen && <div className="mobile-backdrop" onClick={closeMenu} aria-hidden="true" />}
      <div id="mobile-menu" className={`mobile-drawer ${menuOpen ? "open" : ""}`}>
        <nav aria-label={t.aMobileNav}>
          {NAV_LINKS.map((link, index) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onClick={closeMenu}
              ref={index === 0 ? menuCloseRef : undefined}
            >
              {t[link.labelKey]}
            </NavLink>
          ))}
          {isAdmin && (
            <NavLink to="/admin" onClick={closeMenu}>
              {t.admPanel}
            </NavLink>
          )}
        </nav>

        <button
          type="button"
          className="btn-ghost-auren w-100 mt-3 justify-content-center"
          onClick={() => {
            closeMenu();
            onOpenAi();
          }}
        >
          <SparkIcon size={18} />
          <span>{t.askAiBtn}</span>
        </button>
      </div>
    </>
  );
}
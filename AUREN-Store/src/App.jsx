import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { useCart } from "./context/CartContext";
import { useSettings } from "./context/SettingsContext";

// Luxury animations & micro-interactions layer
import "./luxuryMotion.css";

// Layout, scroll helper and pop-ups
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import ScrollToTop from "./components/ScrollToTop";
import BrandIntro from "./components/BrandIntro";
import CartDrawer from "./components/CartDrawer";
import AiAssistantDrawer from "./components/AiAssistantDrawer";
import Product3DModal from "./components/Product3DModal";
import { ArrowUpIcon, SparkIcon } from "./components/Icons";

// Pages
import HomePage from "./pages/HomePage";
import NewDesignsPage from "./pages/NewDesignsPage";
import LivingPage from "./pages/LivingPage";
import BedroomPage from "./pages/BedroomPage";
import ProductPage from "./pages/ProductPage";
import AboutPage from "./pages/AboutPage";
import ContactPage from "./pages/ContactPage";
import LoginPage from "./pages/LoginPage";
import CheckoutPage from "./pages/CheckoutPage";
import NotFoundPage from "./pages/NotFoundPage";

// Admin Panel
const AdminApp = lazy(() => import("./admin/AdminApp"));

function CloseOverlaysOnNavigate({ onNavigate }) {
  const { pathname } = useLocation();
  const { setIsCartOpen } = useCart();

  useEffect(() => {
    setIsCartOpen(false);
    onNavigate();
  }, [pathname, setIsCartOpen, onNavigate]);

  return null;
}

/** Thin luxury gold bar at the very top of the viewport showing scroll progress. */
function ScrollProgressBar() {
  const barRef = useRef(null);

  useEffect(() => {
    const update = () => {
      const el = barRef.current;
      if (!el) return;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      el.style.transform = `scaleX(${ratio})`;
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return <div ref={barRef} className="auren-scroll-progress" aria-hidden="true" />;
}

/**
 * Automatically reveals sections, room cards, and product cards smoothly on scroll.
 */
function ScrollRevealObserver() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;

    const observed = new WeakSet();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: "0px 0px 40px 0px" }
    );

    const observeTargets = () => {
      const targets = document.querySelectorAll(
        "main section:not(:first-of-type), main .room-card, main .product-card, main .auren-card"
      );
      targets.forEach((el) => {
        if (observed.has(el) || el.classList.contains("is-revealed")) return;
        observed.add(el);
        el.classList.add("auren-reveal");
        io.observe(el);
      });
    };

    observeTargets();

    const mo = new MutationObserver(observeTargets);
    const mainEl = document.getElementById("main");
    if (mainEl) mo.observe(mainEl, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [pathname]);

  return null;
}

function StorefrontApp() {
  const { t } = useSettings();
  const { pathname } = useLocation();
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [selected3DProduct, setSelected3DProduct] = useState(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const openAi = useCallback(() => setIsAiOpen(true), []);
  const closeAi = useCallback(() => setIsAiOpen(false), []);
  const close3D = useCallback(() => setSelected3DProduct(null), []);
  const closeAllPopups = useCallback(() => {
    setIsAiOpen(false);
    setSelected3DProduct(null);
  }, []);

  const openFromAi = useCallback((product) => {
    setIsAiOpen(false);
    setSelected3DProduct(product);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const threshold = Math.min(window.innerHeight * 0.65, 520);
      setShowScrollTop(window.scrollY > threshold);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToTop = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <>
      <ScrollProgressBar />
      <CloseOverlaysOnNavigate onNavigate={closeAllPopups} />
      <ScrollRevealObserver />

      <Navbar onOpenAi={openAi} />

      <main id="main" tabIndex={-1}>
        <div key={pathname} className="page-transition-wrap">
          <Routes>
            <Route path="/" element={<HomePage onOpen3D={setSelected3DProduct} />} />
            <Route path="/new-designs" element={<NewDesignsPage onOpen3D={setSelected3DProduct} />} />
            <Route path="/living" element={<LivingPage onOpen3D={setSelected3DProduct} />} />
            <Route path="/bedroom" element={<BedroomPage onOpen3D={setSelected3DProduct} />} />
            <Route path="/product/:id" element={<ProductPage onOpen3D={setSelected3DProduct} />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </div>
      </main>

      <Footer />

      <div className="floating-actions">
        <button
          type="button"
          className={`scroll-top-fab ${showScrollTop ? "is-visible" : ""}`}
          onClick={scrollToTop}
          aria-label={t.backToTop}
          title={t.backToTop}
          tabIndex={showScrollTop ? 0 : -1}
          aria-hidden={!showScrollTop}
        >
          <ArrowUpIcon size={18} />
        </button>

        <button type="button" className="ai-fab" onClick={openAi}>
          <SparkIcon size={18} />
          <span>{t.askAiBtn}</span>
        </button>
      </div>

      <CartDrawer />
      <AiAssistantDrawer isOpen={isAiOpen} onClose={closeAi} onOpen3D={openFromAi} />
      <Product3DModal product={selected3DProduct} onClose={close3D} />
    </>
  );
}

export default function App() {
  const { t } = useSettings();

  return (
    <BrowserRouter>
      <BrandIntro />
      <ScrollToTop />
      <Routes>
        <Route
          path="/admin/*"
          element={
            <Suspense fallback={<div className="state-box"><p>{t.loading}</p></div>}>
              <AdminApp />
            </Suspense>
          }
        />
        <Route path="/*" element={<StorefrontApp />} />
      </Routes>
    </BrowserRouter>
  );
}
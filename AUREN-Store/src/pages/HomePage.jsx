/**
 * =========================================================
 * src/pages/HomePage.jsx   (route: /)
 * Sections: Hero (Parallax) -> Luxury Marquee -> Rooms (3D Tilt) ->
 *           Featured products -> 3D sofa -> Why us -> Newsletter.
 * =========================================================
 */
import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { subscribeNewsletter } from "../services/api";
import { useCart } from "../context/CartContext";
import { useSettings } from "../context/SettingsContext";
import useProducts from "../hooks/useProducts";
import usePageTitle from "../hooks/usePageTitle";
import { isValidEmail } from "../utils/validators";
import ProductGrid from "../components/ProductGrid";
import Sofa3DViewer from "../components/Sofa3DViewer";
import { ArrowIcon, CheckIcon } from "../components/Icons";

const HERO_IMAGE = "/images/background.jpeg";
const NORD_PRODUCT_ID = "prod-1";

const ROOMS = [
  {
    key: "living",
    to: "/living",
    labelKey: "roomLiving",
    category: "Living",
    image: "/images/rooms/living-room.jpeg",
    fallback: "linear-gradient(145deg, #3a342d, #1c1916)"
  },
  {
    key: "bedroom",
    to: "/bedroom",
    labelKey: "roomBedroom",
    category: "Bedroom",
    image: "/images/rooms/bedroom.jpeg",
    fallback: "linear-gradient(145deg, #34302b, #1c1916)"
  },
  {
    key: "dining",
    to: "/new-designs?category=Dining",
    labelKey: "roomDining",
    category: "Dining",
    image: "/images/rooms/dining-room.jpeg",
    fallback: "linear-gradient(145deg, #2a3430, #181c1a)"
  },
  {
    key: "lighting",
    to: "/new-designs?category=Lighting",
    labelKey: "roomLighting",
    category: "Lighting",
    image: "/images/rooms/lighting-room.jpeg",
    fallback: "linear-gradient(145deg, #3a2f28, #1a1613)"
  }
];

/** Interactive 3D Tilt + Gold Spotlight Room Card */
function RoomCard({ room, number, count, title, piecesLabel, tall = false }) {
  const cardRef = useRef(null);

  const handleMouseMove = (e) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const px = (x / rect.width) - 0.5;
    const py = (y / rect.height) - 0.5;

    el.style.setProperty("--rx", `${(-py * 9).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(px * 9).toFixed(2)}deg`);
    el.style.setProperty("--mx", `${x}px`);
    el.style.setProperty("--my", `${y}px`);
  };

  const handleMouseLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };

  return (
    <Link
      ref={cardRef}
      to={room.to}
      className={`room-card room-card-tilt ${tall ? "room-card-tall" : ""}`}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div
        className="room-img"
        style={{ "--room-image": `url("${room.image}")`, "--room-fallback": room.fallback }}
      />
      <div className="room-spotlight" aria-hidden="true" />
      <span className="room-num">{String(number).padStart(2, "0")}</span>
      <div className="room-info">
        <h3>{title}</h3>
        {count !== null && (
          <span className="room-count">
            {count} {piecesLabel}
          </span>
        )}
      </div>
    </Link>
  );
}

export default function HomePage({ onOpen3D }) {
  const { addToCart, setIsCartOpen } = useCart();
  const { lang, t } = useSettings();
  const isAr = lang === "ar";
  usePageTitle("");

  const heroBgRef = useRef(null);

  const { products, loading, error, retry } = useProducts("All");
  const featured = products.filter((p) => p.featured).slice(0, 8);

  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [newsStatus, setNewsStatus] = useState(null);

  // Smooth 60fps Parallax effect on Hero background
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const el = heroBgRef.current;
        if (!el) return;
        const y = Math.min(window.scrollY, window.innerHeight);
        el.style.transform = `translate3d(0, ${(y * 0.25).toFixed(1)}px, 0) scale(${(1.06 + y * 0.0001).toFixed(4)})`;
      });
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const countFor = (category) =>
    loading || error ? null : products.filter((p) => p.category === category).length;

  const handleSubscribe = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (!isValidEmail(email)) {
      setNewsStatus({ type: "error", text: t.authErrEmail });
      return;
    }
    setSending(true);
    setNewsStatus(null);
    try {
      await subscribeNewsletter(email.trim());
      setNewsStatus({ type: "success", text: t.newsSuccess });
      setEmail("");
    } catch {
      setNewsStatus({ type: "error", text: t.newsError });
    } finally {
      setSending(false);
    }
  };

  const handleAddNord = () => {
    const nord = products.find((p) => p.id === NORD_PRODUCT_ID);
    if (nord) {
      addToCart(nord);
      setIsCartOpen(true);
    }
  };

  const why = [
    { title: t.why1Title, text: t.why1Text },
    { title: t.why2Title, text: t.why2Text },
    { title: t.why3Title, text: t.why3Text },
    { title: t.why4Title, text: t.why4Text }
  ];

  const marqueeItems = isAr
    ? [
        "حرفية أورين الفاخرة",
        "معاينة ثلاثية الأبعاد 3D",
        "مساعد تسوق بالذكاء الاصطناعي",
        "أخشاب طبيعية مستدامة",
        "توصيل وتركيب احترافي",
        "ضمان ممتد على كل قطعة"
      ]
    : [
        "AUREN ARCHITECTURAL CRAFT",
        "INTERACTIVE 3D PREVIEW",
        "AI INTERIOR STYLIST",
        "SUSTAINABLE SOLID WOOD",
        "WHITE-GLOVE DELIVERY",
        "5-YEAR CRAFTSMANSHIP WARRANTY"
      ];

  return (
    <>
      {/* ================= HERO (WITH PARALLAX & SCROLL CUE) ================= */}
      <section className="hero-auren">
        <div
          ref={heroBgRef}
          className="hero-bg hero-bg-parallax"
          style={{ "--hero-image": `url("${HERO_IMAGE}")` }}
        />
        <div className="hero-overlay" />

        <div className="container">
          <div className="row justify-content-center">
            <div className="col-lg-9">
              <span className="eyebrow">{t.heroEyebrow}</span>
              <h1 className="hero-title">
                {t.heroTitle1}
                <em>{t.heroTitle2}</em>
              </h1>
              <p className="sec-desc mx-auto mb-5">{t.heroDesc}</p>

              <div className="d-flex flex-wrap justify-content-center gap-3">
                <Link to="/new-designs" className="btn-primary-auren">
                  <span>{t.shopCollection}</span>
                  <span className="btn-icon">
                    <ArrowIcon size={18} />
                  </span>
                </Link>
                <a href="#rooms" className="btn-ghost-auren">
                  {t.exploreRooms}
                </a>
              </div>

              <ul className="hero-trust">
                {[t.why2Title, t.why3Title, t.why4Title].map((label) => (
                  <li key={label}>
                    <CheckIcon size={16} />
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Animated scroll-down indicator */}
        <a
          href="#rooms"
          className="hero-scroll-cue"
          aria-label={isAr ? "انتقل للأسفل" : "Scroll down"}
        >
          <span className="hero-scroll-mouse">
            <span className="hero-scroll-wheel" />
          </span>
        </a>
      </section>

      {/* ================= LUXURY INFINITE MARQUEE ================= */}
      <div className="auren-marquee" dir="ltr" aria-hidden="true">
        <div className="auren-marquee-track">
          {[0, 1].map((dup) => (
            <div className="auren-marquee-group" key={dup}>
              {marqueeItems.map((item, idx) => (
                <span className="auren-marquee-item" key={`${dup}-${idx}`}>
                  <span className="auren-marquee-dot">✦</span>
                  <span>{item}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* ================= SHOP BY ROOM (3D TILT CARDS) ================= */}
      <section className="section-pad" id="rooms">
        <div className="container">
          <div className="mb-5">
            <span className="eyebrow eyebrow-left">{t.roomsEyebrow}</span>
            <h2 className="sec-title">
              {t.roomsTitle1} <em>{t.roomsTitle2}</em>
            </h2>
            <p className="sec-desc">{t.roomsDesc}</p>
          </div>

          <div className="row g-4">
            <div className="col-lg-5">
              <RoomCard
                room={ROOMS[0]}
                number={1}
                tall
                title={t[ROOMS[0].labelKey]}
                count={countFor(ROOMS[0].category)}
                piecesLabel={t.pieces}
              />
            </div>

            <div className="col-lg-7">
              <div className="row g-4">
                <div className="col-md-6">
                  <RoomCard
                    room={ROOMS[1]}
                    number={2}
                    title={t[ROOMS[1].labelKey]}
                    count={countFor(ROOMS[1].category)}
                    piecesLabel={t.pieces}
                  />
                </div>
                <div className="col-md-6">
                  <RoomCard
                    room={ROOMS[2]}
                    number={3}
                    title={t[ROOMS[2].labelKey]}
                    count={countFor(ROOMS[2].category)}
                    piecesLabel={t.pieces}
                  />
                </div>
                <div className="col-12">
                  <RoomCard
                    room={ROOMS[3]}
                    number={4}
                    title={t[ROOMS[3].labelKey]}
                    count={countFor(ROOMS[3].category)}
                    piecesLabel={t.pieces}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= FEATURED PRODUCTS ================= */}
      <section className="section-pad section-divider" id="featured">
        <div className="container">
          <div className="section-head-row">
            <div>
              <span className="eyebrow eyebrow-left">{t.featEyebrow}</span>
              <h2 className="sec-title">
                {t.featTitle1} <em>{t.featTitle2}</em>
              </h2>
              <p className="sec-desc">{t.featDesc}</p>
            </div>
            <Link to="/new-designs" className="btn-ghost-auren">
              <span>{t.viewAll}</span>
              <ArrowIcon size={16} />
            </Link>
          </div>

          <ProductGrid
            products={featured}
            loading={loading}
            error={error}
            onRetry={retry}
            onOpen3D={onOpen3D}
            skeletonCount={4}
          />
        </div>
      </section>

      {/* ================= 3D SOFA SHOWCASE ================= */}
      <Sofa3DViewer onAddNord={handleAddNord} />

      {/* ================= WHY CHOOSE US ================= */}
      <section className="section-pad section-divider">
        <div className="container">
          <div className="mb-5">
            <span className="eyebrow eyebrow-left">{t.whyEyebrow}</span>
            <h2 className="sec-title">
              {t.whyTitle1} <em>{t.whyTitle2}</em>
            </h2>
            <p className="sec-desc">{t.whyDesc}</p>
          </div>

          <div className="row g-4">
            {why.map((item) => (
              <div className="col-lg-3 col-md-6" key={item.title}>
                <div className="auren-card">
                  <h3 className="font-serif card-title-brass">{item.title}</h3>
                  <p className="card-text-soft">{item.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= NEWSLETTER ================= */}
      <section className="section-pad bg-elevated section-divider">
        <div className="container">
          <div className="auren-card newsletter-card">
            <span className="eyebrow">{t.newsEyebrow}</span>
            <h2 className="sec-title">
              {t.newsTitle1} <em>{t.newsTitle2}</em>
            </h2>
            <p className="sec-desc mx-auto mb-4">{t.newsDesc}</p>

            <form onSubmit={handleSubscribe} className="newsletter-form" noValidate>
              <label htmlFor="newsletter-email" className="visually-hidden">
                {t.email}
              </label>
              <input
                id="newsletter-email"
                type="email"
                className="auren-input newsletter-input"
                placeholder={t.emailPlaceholder}
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={newsStatus?.type === "error"}
              />
              <button type="submit" className="btn-primary-auren" disabled={sending}>
                <span>{t.subscribe}</span>
                <span className="btn-icon">
                  <ArrowIcon size={18} />
                </span>
              </button>
            </form>

            {newsStatus && (
              <p
                className={`form-status ${newsStatus.type === "error" ? "is-error" : "is-success"}`}
                role={newsStatus.type === "error" ? "alert" : "status"}
              >
                {newsStatus.text}
              </p>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
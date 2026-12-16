/**
 * src/pages/AboutPage.jsx   (route: /about)
 * Static brand page. All texts come from the translation files (keys about*, story*,
 * stat*, value*, team*). No API calls.
 * Team member names are proper names and are not translated; edit them in TEAM below.
 */
import React from "react";
import { Link } from "react-router-dom";
import { useSettings } from "../context/SettingsContext";
import usePageTitle from "../hooks/usePageTitle";
import PageHeader from "../components/PageHeader";
import { ArrowIcon } from "../components/Icons";

// Edit the team here. `roleKey` is a translation key.
const TEAM = [
  { initials: "AL", name: "Astrid Lund", roleKey: "team1Role" },
  { initials: "MH", name: "Mikkel Holm", roleKey: "team2Role" },
  { initials: "NS", name: "Nora Sand", roleKey: "team3Role" }
];

export default function AboutPage() {
  const { t } = useSettings();
  usePageTitle(t.navAbout);

  const stats = [1, 2, 3, 4].map((n) => ({ num: t[`stat${n}Num`], label: t[`stat${n}Label`] }));
  const values = [1, 2, 3].map((n) => ({ title: t[`value${n}Title`], text: t[`value${n}Text`] }));

  return (
    <>
      <PageHeader
        crumbs={[{ label: t.navHome, to: "/" }, { label: t.navAbout }]}
        title1={t.aboutTitle1}
        title2={t.aboutTitle2}
        desc={t.aboutDesc}
      />

      {/* Story + numbers */}
      <section className="section-pad">
        <div className="container">
          <div className="row align-items-center g-5">
            <div className="col-lg-6">
              <span className="eyebrow eyebrow-left">{t.storyEyebrow}</span>
              <h2 className="sec-title">
                {t.storyTitle1} <em>{t.storyTitle2}</em>
              </h2>
              <p className="sec-desc mb-3">{t.story1}</p>
              <p className="sec-desc">{t.story2}</p>
            </div>

            <div className="col-lg-6">
              <div className="row g-3">
                {stats.map((stat) => (
                  <div className="col-6" key={stat.label}>
                    <div className="auren-card stat-card">
                      <strong className="font-serif stat-number">{stat.num}</strong>
                      <span className="card-text-soft">{stat.label}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="section-pad section-divider bg-elevated">
        <div className="container">
          <div className="mb-5">
            <span className="eyebrow eyebrow-left">{t.valuesEyebrow}</span>
            <h2 className="sec-title">
              {t.valuesTitle1} <em>{t.valuesTitle2}</em>
            </h2>
          </div>

          <div className="row g-4">
            {values.map((value) => (
              <div className="col-lg-4" key={value.title}>
                <div className="auren-card">
                  <h3 className="font-serif card-title-brass">{value.title}</h3>
                  <p className="card-text-soft">{value.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="section-pad section-divider">
        <div className="container">
          <div className="mb-5">
            <span className="eyebrow eyebrow-left">{t.teamEyebrow}</span>
            <h2 className="sec-title">
              {t.teamTitle1} <em>{t.teamTitle2}</em>
            </h2>
          </div>

          <div className="row g-4 mb-5">
            {TEAM.map((member) => (
              <div className="col-lg-4" key={member.name}>
                <div className="auren-card">
                  <div className="avatar-circle" aria-hidden="true">
                    {member.initials}
                  </div>
                  <h3 className="font-serif team-name">{member.name}</h3>
                  <p className="card-text-soft">{t[member.roleKey]}</p>
                </div>
              </div>
            ))}
          </div>

          <Link to="/new-designs" className="btn-primary-auren">
            <span>{t.aboutCta}</span>
            <span className="btn-icon">
              <ArrowIcon size={18} />
            </span>
          </Link>
        </div>
      </section>
    </>
  );
}
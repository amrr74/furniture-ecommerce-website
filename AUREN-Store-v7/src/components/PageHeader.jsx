/**
 * =========================================================
 * src/components/PageHeader.jsx
 * Top banner used by inner pages: breadcrumb + title + description.
 *
 *   <PageHeader
 *     crumbs={[{ label: "Home", to: "/" }, { label: "About" }]}   // last item = current page
 *     title1="Designed in Copenhagen,"
 *     title2="built to last"        // shown in italic brass colour
 *     desc="..."
 *   />
 *
 * `Breadcrumb` is also exported for pages that need only the trail (product page).
 * =========================================================
 */
import React from "react";
import { Link } from "react-router-dom";

export function Breadcrumb({ items }) {
  return (
    <div className="breadcrumb-auren">
      {items.map((item, index) => (
        <React.Fragment key={`${item.label}-${index}`}>
          {index > 0 && " / "}
          {item.to ? (
            <Link to={item.to}>{item.label}</Link>
          ) : (
            <span aria-current="page">{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

export default function PageHeader({ crumbs, title1, title2, desc }) {
  return (
    <header className="page-header">
      <div className="container">
        <Breadcrumb items={crumbs} />
        <h1 className="sec-title">
          {title1} {title2 && <em>{title2}</em>}
        </h1>
        {desc && <p className="sec-desc">{desc}</p>}
      </div>
    </header>
  );
}
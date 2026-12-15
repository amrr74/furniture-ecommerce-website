/**
 * src/pages/NewDesignsPage.jsx   (route: /new-designs)
 * Shows every product and filters by room. The footer links use
 * /new-designs?category=Dining (or Lighting), which this page understands.
 * TODO(backend): GET /api/v1/products?category=All
 *   (Later you may add a server-side `isNew` / `?sort=newest` filter.)
 */
import React from "react";
import ProductListing from "../components/ProductListing";

// Values must match the `category` field sent by the API.
const CATEGORIES = ["All", "Living", "Bedroom", "Dining", "Lighting"];

export default function NewDesignsPage({ onOpen3D }) {
  return (
    <ProductListing
      apiCategory="All"
      filterField="category"
      filterOptions={CATEGORIES}
      crumbKey="navNew"
      titleKeys={["newTitle1", "newTitle2"]}
      descKey="newDesc"
      onOpen3D={onOpen3D}
    />
  );
}
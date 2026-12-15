/**
 * src/pages/LivingPage.jsx   (route: /living)
 * Thin wrapper: all the logic lives in components/ProductListing.jsx.
 * TODO(backend): GET /api/v1/products?category=Living
 */
import React from "react";
import ProductListing from "../components/ProductListing";

// Values must match the `subCategory` field sent by the API.
const SUB_CATEGORIES = ["All", "Sofas", "Chairs", "Tables", "Storage"];

export default function LivingPage({ onOpen3D }) {
  return (
    <ProductListing
      apiCategory="Living"
      filterField="subCategory"
      filterOptions={SUB_CATEGORIES}
      crumbKey="navLiving"
      titleKeys={["livingTitle1", "livingTitle2"]}
      descKey="livingDesc"
      onOpen3D={onOpen3D}
    />
  );
}
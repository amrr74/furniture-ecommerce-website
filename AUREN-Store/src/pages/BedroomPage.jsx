/**
 * src/pages/BedroomPage.jsx   (route: /bedroom)
 * Thin wrapper: all the logic lives in components/ProductListing.jsx.
 * TODO(backend): GET /api/v1/products?category=Bedroom
 */
import React from "react";
import ProductListing from "../components/ProductListing";

// Values must match the `subCategory` field sent by the API.
const SUB_CATEGORIES = ["All", "Beds", "Nightstands", "Storage"];

export default function BedroomPage({ onOpen3D }) {
  return (
    <ProductListing
      apiCategory="Bedroom"
      filterField="subCategory"
      filterOptions={SUB_CATEGORIES}
      crumbKey="navBedroom"
      titleKeys={["bedroomTitle1", "bedroomTitle2"]}
      descKey="bedroomDesc"
      onOpen3D={onOpen3D}
    />
  );
}
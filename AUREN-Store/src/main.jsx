/**
 * =========================================================
 * src/main.jsx  -  application entry point
 *
 * Provider order matters (outer -> inner):
 *   SettingsProvider  language + theme           (everything uses translations)
 *   AuthProvider      logged-in user             (needs nothing above it)
 *   CartProvider      shopping cart
 *   App               layout + routes
 *
 * CSS:
 *   1. Bootstrap GRID only (container / row / col / d-flex / gap ...). No Bootstrap colours.
 *   2. auren.css = the whole AUREN design system (colours, fonts, components, RTL, light mode).
 * =========================================================
 */
import React from "react";
import ReactDOM from "react-dom/client";

import "bootstrap/dist/css/bootstrap-grid.min.css";
import "./styles/auren.css";

import { cleanupLegacyStorage } from "./services/authStorage";
import { SettingsProvider } from "./context/SettingsContext";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import App from "./App.jsx";

// localStorage must hold ONE item only (currentUser): drop keys older builds wrote.
cleanupLegacyStorage();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <SettingsProvider>
      <AuthProvider>
        <CartProvider>
          <App />
        </CartProvider>
      </AuthProvider>
    </SettingsProvider>
  </React.StrictMode>
);

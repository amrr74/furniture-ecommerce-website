/**
 * =========================================================
 * src/admin/AdminApp.jsx (mounted by App.jsx at /admin/*)
 * Protected admin routes: only users with role === "admin" get in.
 * =========================================================
 */
import React from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import usePageTitle from "../hooks/usePageTitle";
import "../styles/admin.css";
import { ToastProvider } from "./toast";
import AdminLayout from "./AdminLayout";
import DashboardPage from "./pages/DashboardPage";
import OrdersPage from "./pages/OrdersPage";
import ProductsPage from "./pages/ProductsPage";
import CustomersPage from "./pages/CustomersPage";
import UsersPage from "./pages/UsersPage";
import MessagesPage from "./pages/MessagesPage";
import SubscribersPage from "./pages/SubscribersPage";

function Forbidden() {
  const { t } = useSettings();
  const { logout } = useAuth();
  usePageTitle(t.admForbiddenTitle);
  return (
    <section className="section-pad page-offset adm-forbidden">
      <div className="container">
        <div className="state-box" role="alert">
          <h1 className="font-serif adm-forbidden-title">{t.admForbiddenTitle}</h1>
          <p>{t.admForbiddenDesc}</p>
          <div className="d-flex flex-wrap justify-content-center gap-2">
            <Link to="/" className="btn-ghost-auren">{t.backHome}</Link>
            <button type="button" className="btn-ghost-auren" onClick={logout}>{t.navLogout}</button>
          </div>
        </div>
      </div>
    </section>
  );
}

function NotFound() {
  const { t } = useSettings();
  usePageTitle(t.notFoundTitle);
  return (
    <div className="state-box">
      <h1 className="font-serif adm-forbidden-title">{t.notFoundTitle}</h1>
      <p>{t.notFoundDesc}</p>
      <Link to="/admin" className="btn-ghost-auren">{t.admNavDashboard}</Link>
    </div>
  );
}

export default function AdminApp() {
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated) return <Navigate to="/login" state={{ from: "/admin" }} replace />;
  if (user?.role !== "admin") return <Forbidden />;

  return (
    <ToastProvider>
      <AdminLayout>
        <Routes>
          <Route index element={<DashboardPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="customers" element={<CustomersPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="messages" element={<MessagesPage />} />
          <Route path="subscribers" element={<SubscribersPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AdminLayout>
    </ToastProvider>
  );
}
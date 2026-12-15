/**
 * =========================================================
 * src/context/AuthContext.jsx
 * Login, register, profile avatar, admin role, and logout.
 * =========================================================
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { loginUserApi, registerUserApi, updateUserAvatarApi } from "../services/api";
import {
  AUTH_EXPIRED_EVENT,
  clearSession,
  getStoredUser,
  getToken,
  saveSession
} from "../services/authStorage";
import { normalizeEmail, normalizeName } from "../utils/validators";

const AuthContext = createContext(null);

function assertValidSession(response) {
  if (!response || !response.user || !response.token) {
    throw new Error("INVALID_AUTH_RESPONSE");
  }
  return response;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getStoredUser);

  const startSession = useCallback((response) => {
    const { token, user: apiUser } = assertValidSession(response);
    const safeUser = {
      id: apiUser.id,
      name: apiUser.name,
      email: apiUser.email,
      role: apiUser.role || "customer",
      avatar: apiUser.avatar || null
    };
    saveSession({ token, user: safeUser });
    setUser(safeUser);
  }, []);

  const login = useCallback(
    async (email, password) => {
      const response = await loginUserApi({ email: normalizeEmail(email), password });
      startSession(response);
      return response;
    },
    [startSession]
  );

  const register = useCallback(
    async (name, email, password, avatar = null) => {
      const response = await registerUserApi({
        name: normalizeName(name),
        email: normalizeEmail(email),
        password,
        avatar
      });
      startSession(response);
      return response;
    },
    [startSession]
  );

  const updateAvatar = useCallback(
    async (avatar) => {
      if (!user) return null;
      const response = await updateUserAvatarApi(avatar);
      const nextAvatar = response?.avatar ?? avatar ?? null;
      const updatedUser = { ...user, avatar: nextAvatar };
      const token = getToken();
      if (token) saveSession({ token, user: updatedUser });
      setUser(updatedUser);
      return updatedUser;
    },
    [user]
  );

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  useEffect(() => {
    window.addEventListener(AUTH_EXPIRED_EVENT, logout);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, logout);
  }, [logout]);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === "auren-user") setUser(getStoredUser());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === "admin",
      login,
      register,
      updateAvatar,
      logout
    }),
    [user, login, register, updateAvatar, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
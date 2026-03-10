import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { apiClient, clearAuthSession, getStoredToken, getStoredUser, setAuthSession } from "../api/client";
import { API_ENDPOINTS } from "../api/endpoints";
import { normalizeApiError } from "../api/helpers";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(getStoredToken());
  const [user, setUser] = useState(getStoredUser());
  const [loading, setLoading] = useState(false);

  const login = useCallback(async (credentials) => {
    setLoading(true);
    try {
      const response = await apiClient.post(API_ENDPOINTS.auth.login, credentials);
      const data = response?.data?.data || {};
      const nextToken = data.token || data.accessToken;
      if (!nextToken) {
        throw new Error("Token not found in login response.");
      }
      const nextUser = data.user || data.admin || null;
      setAuthSession(nextToken, nextUser);
      setToken(nextToken);
      setUser(nextUser);
      return { success: true };
    } catch (error) {
      return { success: false, message: normalizeApiError(error, "Unable to login") };
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    clearAuthSession();
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      isAuthenticated: Boolean(token),
      login,
      logout,
    }),
    [token, user, loading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}


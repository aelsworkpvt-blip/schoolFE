import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  apiClient,
  clearAuthSession,
  getStoredOnboarding,
  getStoredSubscription,
  getStoredToken,
  getStoredUser,
  setAuthSession,
} from "../api/client";
import { API_ENDPOINTS } from "../api/endpoints";
import { normalizeApiError } from "../api/helpers";

const AuthContext = createContext(null);

const AUTH_ERROR_MESSAGES = {
  EMAIL_ALREADY_EXISTS: "Email already registered",
  INVALID_CREDENTIALS: "Invalid email or password",
  GYM_INACTIVE: "This gym account is inactive. Please contact support.",
  INVALID_OR_EXPIRED_RESET_TOKEN: "Reset link is invalid or expired",
  EMAIL_NOT_CONFIGURED: "Password reset email is not configured. Please contact support.",
  EMAIL_SEND_FAILED: "Unable to send reset email right now. Please try again later.",
};

function resolveAuthPayload(response) {
  return response?.data?.data || {};
}

function sanitizeUser(source) {
  if (!source || typeof source !== "object") {
    return null;
  }
  const nextUser = { ...source };
  delete nextUser.subscription;
  delete nextUser.onboarding;
  delete nextUser.token;
  delete nextUser.accessToken;
  return nextUser;
}

function resolveSessionSnapshot(payload, tokenOverride = null) {
  const userSource = payload?.user || payload?.admin || payload || null;
  return {
    token: payload?.token || payload?.accessToken || tokenOverride || null,
    user: sanitizeUser(userSource),
    subscription: payload?.subscription ?? userSource?.subscription ?? null,
    onboarding: payload?.onboarding ?? userSource?.onboarding ?? null,
  };
}

function toFieldErrors(details) {
  if (!details || typeof details !== "object") {
    return {};
  }
  const fieldErrors = details.fieldErrors;
  if (!fieldErrors || typeof fieldErrors !== "object") {
    return {};
  }
  return Object.fromEntries(
    Object.entries(fieldErrors)
      .map(([key, value]) => [key, Array.isArray(value) ? value[0] : value])
      .filter(([, value]) => typeof value === "string" && value.trim())
  );
}

function buildAuthErrorResult(error, fallbackMessage) {
  const response = error?.response;
  const details = response?.data?.error?.details || null;
  const code = response?.data?.error?.code || "";
  const fieldErrors = toFieldErrors(details);

  if (!response) {
    const isNetworkError =
      error?.code === "ERR_NETWORK" ||
      error?.code === "ECONNABORTED" ||
      String(error?.message || "").toLowerCase() === "network error";
    return {
      success: false,
      code: isNetworkError ? "NETWORK_ERROR" : code,
      details: null,
      fieldErrors: {},
      message: isNetworkError
        ? "Unable to reach the server. Please try again."
        : normalizeApiError(error, fallbackMessage),
    };
  }

  return {
    success: false,
    code,
    details,
    fieldErrors: {
      ...fieldErrors,
      ...(code === "EMAIL_ALREADY_EXISTS" && !fieldErrors.email
        ? { email: AUTH_ERROR_MESSAGES.EMAIL_ALREADY_EXISTS }
        : {}),
    },
    message: AUTH_ERROR_MESSAGES[code] || normalizeApiError(error, fallbackMessage),
  };
}

export function AuthProvider({ children }) {
  const initialStoredTokenRef = useRef(getStoredToken());
  const [token, setToken] = useState(initialStoredTokenRef.current);
  const [user, setUser] = useState(getStoredUser());
  const [subscription, setSubscription] = useState(getStoredSubscription());
  const [onboarding, setOnboarding] = useState(getStoredOnboarding());
  const [loading, setLoading] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(Boolean(initialStoredTokenRef.current));

  const clearSessionState = useCallback(() => {
    clearAuthSession();
    setToken(null);
    setUser(null);
    setSubscription(null);
    setOnboarding(null);
  }, []);

  const applySessionState = useCallback((payload, tokenOverride = null) => {
    const session = resolveSessionSnapshot(payload, tokenOverride);
    if (!session.token) {
      throw new Error("Token not found in authentication response.");
    }
    setAuthSession(session.token, session.user, session.subscription, session.onboarding);
    setToken(session.token);
    setUser(session.user);
    setSubscription(session.subscription);
    setOnboarding(session.onboarding);
    return session;
  }, []);

  const refreshSession = useCallback(
    async (tokenOverride = token) => {
      if (!tokenOverride) {
        return { success: false };
      }
      try {
        const response = await apiClient.get(API_ENDPOINTS.auth.me);
        const session = applySessionState(resolveAuthPayload(response), tokenOverride);
        return { success: true, ...session };
      } catch (error) {
        if (error?.response?.status === 401) {
          clearSessionState();
        }
        return buildAuthErrorResult(error, "Unable to refresh session");
      }
    },
    [applySessionState, clearSessionState, token]
  );

  useEffect(() => {
    const restoreToken = initialStoredTokenRef.current;
    if (!restoreToken || token !== restoreToken) {
      setBootstrapping(false);
      return undefined;
    }

    let isCurrent = true;
    const restoreSession = async () => {
      setBootstrapping(true);
      try {
        const response = await apiClient.get(API_ENDPOINTS.auth.me);
        if (!isCurrent) {
          return;
        }
        applySessionState(resolveAuthPayload(response), restoreToken);
      } catch (error) {
        if (!isCurrent) {
          return;
        }
        if (error?.response?.status === 401) {
          clearSessionState();
        }
      } finally {
        if (isCurrent) {
          setBootstrapping(false);
          initialStoredTokenRef.current = null;
        }
      }
    };

    restoreSession();
    return () => {
      isCurrent = false;
    };
  }, [applySessionState, clearSessionState, token]);

  const login = useCallback(
    async (credentials) => {
      setLoading(true);
      try {
        const response = await apiClient.post(API_ENDPOINTS.auth.login, credentials);
        const session = applySessionState(resolveAuthPayload(response));
        return { success: true, ...session };
      } catch (error) {
        return buildAuthErrorResult(error, "Unable to login");
      } finally {
        setLoading(false);
      }
    },
    [applySessionState]
  );

  const register = useCallback(
    async (payload) => {
      setLoading(true);
      try {
        const response = await apiClient.post(API_ENDPOINTS.auth.register, payload);
        const session = applySessionState(resolveAuthPayload(response));
        return { success: true, ...session };
      } catch (error) {
        return buildAuthErrorResult(error, "Unable to complete registration");
      } finally {
        setLoading(false);
      }
    },
    [applySessionState]
  );

  const forgotPassword = useCallback(async (payload) => {
    setLoading(true);
    try {
      const response = await apiClient.post(API_ENDPOINTS.auth.forgotPassword, payload);
      return {
        success: true,
        message: "If that email exists, reset instructions were sent.",
        data: resolveAuthPayload(response),
      };
    } catch (error) {
      return buildAuthErrorResult(error, "Unable to submit password reset request");
    } finally {
      setLoading(false);
    }
  }, []);

  const resetPassword = useCallback(
    async (payload) => {
      setLoading(true);
      try {
        const response = await apiClient.post(API_ENDPOINTS.auth.resetPassword, payload);
        const session = applySessionState(resolveAuthPayload(response));
        return { success: true, ...session };
      } catch (error) {
        return buildAuthErrorResult(error, "Unable to reset password");
      } finally {
        setLoading(false);
      }
    },
    [applySessionState]
  );

  const logout = useCallback(() => {
    clearSessionState();
  }, [clearSessionState]);

  const value = useMemo(
    () => ({
      token,
      user,
      subscription,
      onboarding,
      loading,
      bootstrapping,
      isAuthenticated: Boolean(token),
      login,
      register,
      forgotPassword,
      resetPassword,
      refreshSession,
      logout,
    }),
    [
      token,
      user,
      subscription,
      onboarding,
      loading,
      bootstrapping,
      login,
      register,
      forgotPassword,
      resetPassword,
      refreshSession,
      logout,
    ]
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

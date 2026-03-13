import axios from "axios";

const TOKEN_KEY = "gym_admin_token";
const USER_KEY = "gym_admin_user";
const SUBSCRIPTION_KEY = "gym_admin_subscription";
const ONBOARDING_KEY = "gym_admin_onboarding";

const rawApiBaseUrl = String(import.meta.env.VITE_API_BASE_URL || "").trim();
const normalizedApiBaseUrl = rawApiBaseUrl
  ? rawApiBaseUrl.replace(/\/+$/, "").endsWith("/api/v1")
    ? rawApiBaseUrl.replace(/\/+$/, "")
    : `${rawApiBaseUrl.replace(/\/+$/, "")}/api/v1`
  : "";

const API_BASE_URL = normalizedApiBaseUrl || (import.meta.env.DEV ? "http://localhost:5000/api/v1" : "/api/v1");

if (!import.meta.env.DEV && !normalizedApiBaseUrl) {
  console.warn("[GymApp] Missing VITE_API_BASE_URL in production. Falling back to /api/v1 on current domain.");
}

export const storageKeys = {
  token: TOKEN_KEY,
  user: USER_KEY,
  subscription: SUBSCRIPTION_KEY,
  onboarding: ONBOARDING_KEY,
};

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

const PUBLIC_AUTH_PATHS = new Set([
  "/auth/register",
  "/auth/login",
  "/auth/forgot-password",
  "/auth/reset-password",
]);

function normalizeRequestPath(url = "") {
  if (!url) {
    return "";
  }

  if (/^https?:\/\//i.test(url)) {
    try {
      return new URL(url).pathname.replace(/\/+$/, "");
    } catch {
      return url.replace(/\/+$/, "");
    }
  }

  const sanitizedUrl = String(url).split("?")[0];
  const withoutApiPrefix = sanitizedUrl.replace(/^\/?api\/v1/, "");
  const normalizedPath = withoutApiPrefix.startsWith("/") ? withoutApiPrefix : `/${withoutApiPrefix}`;
  return normalizedPath.replace(/\/+$/, "");
}

function isPublicAuthRequest(config) {
  return PUBLIC_AUTH_PATHS.has(normalizeRequestPath(config?.url));
}

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token && !isPublicAuthRequest(config)) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401 && !isPublicAuthRequest(error?.config)) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(SUBSCRIPTION_KEY);
      localStorage.removeItem(ONBOARDING_KEY);
    }
    return Promise.reject(error);
  }
);

export function setAuthSession(token, user = null, subscription = null, onboarding = null) {
  localStorage.setItem(TOKEN_KEY, token);
  if (user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(USER_KEY);
  }
  if (subscription) {
    localStorage.setItem(SUBSCRIPTION_KEY, JSON.stringify(subscription));
  } else {
    localStorage.removeItem(SUBSCRIPTION_KEY);
  }
  if (onboarding) {
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(onboarding));
  } else {
    localStorage.removeItem(ONBOARDING_KEY);
  }
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(SUBSCRIPTION_KEY);
  localStorage.removeItem(ONBOARDING_KEY);
}

export function getStoredUser() {
  const user = localStorage.getItem(USER_KEY);
  if (!user) {
    return null;
  }
  try {
    return JSON.parse(user);
  } catch {
    return null;
  }
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredSubscription() {
  const subscription = localStorage.getItem(SUBSCRIPTION_KEY);
  if (!subscription) {
    return null;
  }
  try {
    return JSON.parse(subscription);
  } catch {
    return null;
  }
}

export function getStoredOnboarding() {
  const onboarding = localStorage.getItem(ONBOARDING_KEY);
  if (!onboarding) {
    return null;
  }
  try {
    return JSON.parse(onboarding);
  } catch {
    return null;
  }
}

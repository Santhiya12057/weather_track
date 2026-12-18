import axios from "axios";

function normalizeApiBaseUrl(raw) {
  const trimmed = (raw || "").trim().replace(/\/+$/, "");
  if (!trimmed) return "/api";
  if (trimmed === "/api" || trimmed.endsWith("/api")) return trimmed;
  return `${trimmed}/api`;
}

const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 65000,
  headers: {
    "Content-Type": "application/json",
  },
});

const TOKEN_STORAGE_KEY = "routewise_auth_token";

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    apiClient.defaults.headers.common.Authorization = `Token ${token}`;
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    delete apiClient.defaults.headers.common.Authorization;
  }
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

const initialToken = getStoredToken();
if (initialToken) {
  apiClient.defaults.headers.common.Authorization = `Token ${initialToken}`;
}

export function extractApiError(err) {
  if (err?.response?.data?.error) {
    const apiErr = err.response.data.error;
    return {
      code: apiErr.code || "api_error",
      message: apiErr.message || "Request failed.",
      details: apiErr.details || null,
      status: err.response.status,
    };
  }
  if (err?.code === "ECONNABORTED") {
    return {
      code: "timeout",
      message: "The request timed out while waiting for route and weather providers.",
      details: null,
      status: 504,
    };
  }
  if (!err?.response) {
    return {
      code: "network_error",
      message:
        "Unable to connect to the RouteWise backend server. Ensure Django is running and reachable.",
      details: null,
      status: 0,
    };
  }
  return {
    code: "unexpected_error",
    message: err.message || "An unexpected error occurred.",
    details: null,
    status: err.response?.status || 500,
  };
}

export async function fetchHealth() {
  const { data } = await apiClient.get("/health/");
  return data;
}

export async function fetchConfig() {
  const { data } = await apiClient.get("/config/");
  return data;
}

export async function searchLocations(query) {
  const { data } = await apiClient.get("/geocode/", { params: { q: query } });
  return data.results || [];
}

export async function fetchPointForecast(lat, lon, hours = 48) {
  const { data } = await apiClient.get("/forecast/", { params: { lat, lon, hours } });
  return data;
}

export async function analyzeRoutes(payload) {
  const { data } = await apiClient.post("/routes/analyze/", payload);
  return data;
}

export async function fetchForecastSlice(payload) {
  const { data } = await apiClient.post("/routes/forecast-slice/", payload);
  return data;
}

export async function loginUser(payload) {
  const { data } = await apiClient.post("/auth/login/", payload);
  return data;
}

export async function registerUser(payload) {
  const { data } = await apiClient.post("/auth/register/", payload);
  return data;
}

export async function fetchCurrentUser() {
  const { data } = await apiClient.get("/auth/me/");
  return data;
}

export async function logoutUser() {
  const { data } = await apiClient.post("/auth/logout/");
  return data;
}

export default apiClient;

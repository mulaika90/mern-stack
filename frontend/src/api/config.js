const apiUrl = import.meta.env.DEV
  ? import.meta.env.VITE_API_URL?.trim() || "http://localhost:3000/api"
  : __SAHULAT_API_URL__;
const normalizedApiUrl = apiUrl.replace(/\/+$/, "");

export const API_URL = normalizedApiUrl.endsWith("/api")
  ? normalizedApiUrl
  : `${normalizedApiUrl}/api`;

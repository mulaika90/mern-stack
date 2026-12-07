const configuredApiUrl =
  import.meta.env.VITE_API_URL?.trim() ||
  "/api";
const normalizedApiUrl = configuredApiUrl.replace(/\/+$/, "");

export const API_URL = normalizedApiUrl.endsWith("/api")
  ? normalizedApiUrl
  : `${normalizedApiUrl}/api`;

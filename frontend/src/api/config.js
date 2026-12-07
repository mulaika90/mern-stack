const configuredApiUrl =
  import.meta.env.VITE_API_URL?.trim() ||
  "https://final-hackathon-of-mern-stack-wark.vercel.app/api";
const normalizedApiUrl = configuredApiUrl.replace(/\/+$/, "");

export const API_URL = normalizedApiUrl.endsWith("/api")
  ? normalizedApiUrl
  : `${normalizedApiUrl}/api`;

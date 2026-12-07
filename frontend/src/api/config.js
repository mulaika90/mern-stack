const LOCAL_API_URL = "http://localhost:3000/api";
const DEPLOYED_API_URL = "https://final-hackathon-of-mern-stack-wark.vercel.app/api";
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();

function isProductionApiUrl(value) {
  try {
    const url = new URL(value);
    const isLoopback =
      url.hostname === "localhost" ||
      url.hostname.endsWith(".localhost") ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "[::1]" ||
      url.hostname === "0.0.0.0";
    return url.protocol === "https:" && !isLoopback;
  } catch {
    return false;
  }
}

if (import.meta.env.PROD && configuredApiUrl && !isProductionApiUrl(configuredApiUrl)) {
  console.warn("Ignoring non-production VITE_API_URL; using the deployed Sahulat API.");
}

const apiUrl = import.meta.env.PROD
  ? isProductionApiUrl(configuredApiUrl) ? configuredApiUrl : DEPLOYED_API_URL
  : configuredApiUrl || LOCAL_API_URL;
const normalizedApiUrl = apiUrl.replace(/\/+$/, "");

export const API_URL = normalizedApiUrl.endsWith("/api")
  ? normalizedApiUrl
  : `${normalizedApiUrl}/api`;

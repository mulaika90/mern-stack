import { defineConfig, loadEnv } from "vite";

const LOCAL_API_URL = "http://localhost:3000/api";
const DEPLOYED_API_URL = "https://final-hackathon-of-mern-stack-wark.vercel.app/api";

function isProductionApiUrl(value) {
  try {
    const url = new URL(value);
    const hostname = url.hostname.replace(/\.$/, "");
    const isLoopback =
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      /^127(?:\.\d{1,3}){3}$/.test(hostname) ||
      hostname === "[::1]" ||
      hostname === "::1" ||
      hostname === "0.0.0.0";
    return url.protocol === "https:" && !isLoopback;
  } catch {
    return false;
  }
}

export default defineConfig(({ command, mode }) => {
  const configuredApiUrl = loadEnv(mode, process.cwd(), "VITE_").VITE_API_URL?.trim();
  const isProductionBuild = command === "build";

  if (isProductionBuild && configuredApiUrl && !isProductionApiUrl(configuredApiUrl)) {
    console.warn("Ignoring invalid production VITE_API_URL; using the deployed Sahulat API.");
  }

  const apiUrl = isProductionBuild
    ? isProductionApiUrl(configuredApiUrl) ? configuredApiUrl : DEPLOYED_API_URL
    : configuredApiUrl || LOCAL_API_URL;

  return {
    define: {
      __SAHULAT_API_URL__: JSON.stringify(apiUrl)
    },
    esbuild: {
      jsx: "automatic"
    }
  };
});

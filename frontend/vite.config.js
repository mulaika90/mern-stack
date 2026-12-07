import { defineConfig, loadEnv } from "vite";

const LOCAL_API_URL = "http://localhost:3000/api";
const DEPLOYED_API_URL = "https://mern-stack-one-psi.vercel.app";

function isExpectedProductionApiUrl(value) {
  try {
    const url = new URL(value);
    const path = url.pathname.replace(/\/+$/, "");
    return url.origin === DEPLOYED_API_URL &&
      (path === "" || path === "/api") &&
      !url.search &&
      !url.hash;
  } catch {
    return false;
  }
}

export default defineConfig(({ command, mode }) => {
  const configuredApiUrl = loadEnv(mode, process.cwd(), "VITE_").VITE_API_URL?.trim();
  const isProductionBuild = command === "build";

  if (isProductionBuild && configuredApiUrl && !isExpectedProductionApiUrl(configuredApiUrl)) {
    console.warn("Ignoring invalid production VITE_API_URL; using the deployed Sahulat API.");
  }

  const apiUrl = isProductionBuild
    ? isExpectedProductionApiUrl(configuredApiUrl) ? configuredApiUrl : DEPLOYED_API_URL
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

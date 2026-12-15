import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { gasDevProxy } from "./vite.dev-proxy.ts";
import { spaFallback404 } from "./vite.spa-fallback.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const base = env.VITE_APP_BASE_PATH || "/g-style-app-project/";

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      ...(env.GAS_DEV_URL ? [gasDevProxy(env.GAS_DEV_URL)] : []),
      spaFallback404(base),
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: ["favicon.svg"],
        manifest: {
          name: "G-Style App",
          short_name: "G-Style",
          start_url: base,
          scope: base,
          display: "standalone",
          background_color: "#090d14",
          theme_color: "#090d14",
          icons: [
            {
              src: "favicon.svg",
              sizes: "any",
              type: "image/svg+xml",
              purpose: "any",
            },
          ],
        },
        workbox: {
          // Статика кэшируется, запросы к Apps Script — нет.
          globPatterns: ["**/*.{js,css,html,svg,png,ico,webmanifest}"],
        },
      }),
    ],
  };
});

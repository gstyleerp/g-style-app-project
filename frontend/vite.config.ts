import { defineConfig, loadEnv, type PreviewServer, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { gasDevProxy } from "./vite.dev-proxy.ts";
import { spaFallback404 } from "./vite.spa-fallback.ts";

function redirectBase(server: ViteDevServer | PreviewServer) {
  const { base } = server.config;
  if (base === "/") return;
  const withoutSlash = base.slice(0, -1);

  server.middlewares.use((req, res, next) => {
    const url = req.url ?? "";
    if (url !== withoutSlash && !url.startsWith(withoutSlash + "?")) return next();

    // Сохраняем исходную строку параметров, включая ключ входа.
    res.writeHead(307, {
      Location: base + url.slice(withoutSlash.length),
      "Cache-Control": "no-store",
    });
    res.end();
  });
}

function buildVersion(now: Date) {
  const two = (value: number) => String(value).padStart(2, "0");
  const date = [now.getFullYear() % 100, now.getMonth() + 1, now.getDate()].map(two);
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map(two);
  return `v${date.join(".")}-${time.join("")}`;
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, ".", "");
  const base = env.VITE_APP_BASE_PATH || "/g-style-app-project/";
  const version = command === "build" ? buildVersion(new Date()) : "dev";
  if (command === "build") console.log("G-Style:", version);

  return {
    base,
    define: { __APP_VERSION__: JSON.stringify(version) },
    plugins: [
      {
        name: "build-version",
        apply: "build",
        generateBundle() {
          this.emitFile({
            type: "asset",
            fileName: "version.json",
            source: JSON.stringify({ version }, null, 2) + "\n",
          });
        },
      },
      {
        name: "redirect-base-slash",
        configureServer: redirectBase,
        configurePreviewServer: redirectBase,
      },
      react(),
      tailwindcss(),
      ...(env.GAS_DEV_URL ? [gasDevProxy(env.GAS_DEV_URL)] : []),
      spaFallback404(base),
      VitePWA({
        registerType: "autoUpdate",
        includeManifestIcons: false,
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
              src: "icon-192.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "icon-512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any maskable",
            },
          ],
        },
        workbox: {
          // Статика кэшируется, запросы к Apps Script — нет.
          globPatterns: ["**/*.{js,css,html,svg,png,ico,webmanifest}"],
          // При открытии version.json напрямую нужен ответ сервера, а не SPA.
          navigateFallbackDenylist: [/\/version\.json(?:\?|$)/],
          globIgnores: ["icon-*.png", "version.json"],
        },
      }),
    ],
  };
});

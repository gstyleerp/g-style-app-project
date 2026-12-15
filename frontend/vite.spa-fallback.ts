import type { Plugin } from "vite";

// GitHub Pages не умеет SPA-fallback: 404.html перенаправляет на index.html с путём в query,
// а скрипт в index.html возвращает исходный URL через History API.
export function spaFallback404(base: string): Plugin {
  const segmentsToKeep = base.split("/").filter(Boolean).length;

  const html = `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <title>G-Style App</title>
    <script>
      var segmentsToKeep = ${segmentsToKeep};
      var l = window.location;
      l.replace(
        l.protocol + "//" + l.hostname + (l.port ? ":" + l.port : "") +
          l.pathname.split("/").slice(0, 1 + segmentsToKeep).join("/") + "/?/" +
          l.pathname.slice(1).split("/").slice(segmentsToKeep).join("/").replace(/&/g, "~and~") +
          (l.search ? "&" + l.search.slice(1).replace(/&/g, "~and~") : "") +
          l.hash
      );
    </script>
  </head>
  <body></body>
</html>
`;

  return {
    name: "spa-fallback-404",
    apply: "build",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "404.html", source: html });
    },
  };
}

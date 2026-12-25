// В установленном приложении после перезагрузки системные панели могут
// изменить видимую высоту уже после первой отрисовки.
export function setupStandaloneViewport() {
  if (!window.matchMedia("(display-mode: standalone)").matches) return;

  // Переходы между экранами управляют прокруткой самостоятельно.
  window.history.scrollRestoration = "manual";
  const viewport = window.visualViewport;
  const root = document.documentElement;
  const updateHeight = () => {
    // При масштабировании не перестраиваем страницу под увеличенный фрагмент.
    const visible = viewport?.scale === 1 ? viewport.height : window.innerHeight;
    const height = Math.floor(Math.min(visible, window.innerHeight, root.clientHeight));
    if (height > 0) root.style.setProperty("--app-height", `${height}px`);
  };

  updateHeight();
  window.addEventListener("pageshow", updateHeight);
  window.addEventListener("resize", updateHeight);
  viewport?.addEventListener("resize", updateHeight);
}

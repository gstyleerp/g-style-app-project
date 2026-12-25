import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { setupStandaloneViewport } from "./app/standaloneViewport";
import { useSessionStore } from "./store/useSessionStore";
import "./styles/index.css";

setupStandaloneViewport();

// До BrowserRouter и вне StrictMode: убираем ключ из URL и запускаем один запрос.
useSessionStore.getState().initialize();

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

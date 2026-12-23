import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Fonts are bundled with the site (no request to a font service)
import "@fontsource/grenze-gotisch/latin-700.css";
import "@fontsource/grenze-gotisch/latin-ext-700.css";
import "@fontsource/marcellus/latin-400.css";
import "@fontsource/marcellus/latin-ext-400.css";
import "@fontsource/fira-sans/latin-400.css";
import "@fontsource/fira-sans/latin-500.css";
import "@fontsource/fira-sans/latin-ext-400.css";
import "@fontsource/fira-sans/latin-ext-500.css";
import "./styles.css";
import { App } from "./App";
import { paintBrowser } from "./faction";
import { LangProvider } from "./i18n";
import { SiteProvider } from "./site";

paintBrowser();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LangProvider>
      <SiteProvider>
        <App />
      </SiteProvider>
    </LangProvider>
  </StrictMode>,
);

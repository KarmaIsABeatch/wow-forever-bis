import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The site is fully static: it only reads JSON files from web/public/data (written by `npm run sync`).
export default defineConfig({
  root: "web",
  base: "./", // relative paths, so it works on GitHub Pages (/repo-name/) and on a custom domain
  plugins: [react(), tailwindcss()],
  build: { outDir: "../dist", emptyOutDir: true },
});

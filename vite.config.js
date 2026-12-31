import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// `npm run build` -> normal static site in dist/ (host anywhere: GitHub Pages, Netlify, Vercel).
// `npm run build:single` -> one self-contained dist-single/index.html you can send or open directly.
// The single file has nothing next to it, so it can't point at icons.
const dropLinks = { name: "drop-links", transformIndexHtml: (html) => html.replace(/\s*<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, "") };
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "single" ? [react(), dropLinks, viteSingleFile()] : [react()],
  publicDir: mode === "single" ? false : "public",
  build: { outDir: mode === "single" ? "dist-single" : "dist" },
}));

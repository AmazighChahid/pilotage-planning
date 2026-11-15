import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { constantes } from "./vite.config.ts";

// Analyse planning : seconde page construite sur le même code que Master plan (lecture, modèle, moteur, mise en page, rendu, exports, interface).
const chemin = (relatif: string) => fileURLToPath(new URL(relatif, import.meta.url));
// L'icône de la page n'est pas mise en ligne par viteSingleFile : elle est écrite en URL de données avant le traitement de la page.
const icone = `data:image/svg+xml;base64,${readFileSync(new URL("src/analyse/icone.svg", import.meta.url)).toString("base64")}`;

// Un seul fichier HTML, scripts et styles en ligne : il s'ouvre par double-clic, sans serveur ni installation.
export default defineConfig({
  define: constantes,
  plugins: [react(), viteSingleFile(), { name: "icone-en-ligne", transformIndexHtml: { order: "pre", handler: (html) => html.replace('href="/src/analyse/icone.svg"', `href="${icone}"`) } }],
  build: { outDir: "dist-analyse", emptyOutDir: true, chunkSizeWarningLimit: 6000, rollupOptions: { input: chemin("./analyse.html") } },
});

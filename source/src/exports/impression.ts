// Impression (F38, F48) : chaque page de la scène sur sa feuille, à son format, en vectoriel, par l'impression du navigateur.
import type { Scene } from "../types";
import { svgDeCadre } from "./svg";

/** Document HTML à imprimer : une feuille par entrée de `scene.pages`, à sa taille (règle @page nommée), dessinée en SVG. */
export function documentImpression(scene: Scene): string {
  const formats = scene.pages.map((page, i) => `@page p${i} { size: ${page.l}px ${page.h}px; margin: 0 }`).join("\n");
  const feuilles = scene.pages.map((page, i) => `<div class="feuille" style="page: p${i}; width: ${page.l}px; height: ${page.h}px">${svgDeCadre(scene, page).replace(/^<\?xml[^>]*>\s*/, "")}</div>`).join("\n");
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Master plan</title><style>
${formats}
html, body { margin: 0; padding: 0; }
.feuille { overflow: hidden; break-after: page; }
.feuille:last-child { break-after: auto; }
.feuille svg { display: block; }
</style></head><body>
${feuilles}
</body></html>`;
}

/** Ouvre l'impression du navigateur sur les pages de la scène, depuis un cadre caché retiré après l'impression. */
export function imprimer(scene: Scene): void {
  // Un cadre dont la fin d'impression n'est jamais venue (navigateur sans fenêtre d'impression) part au plus tard à l'impression suivante.
  document.querySelectorAll("iframe[data-impression]").forEach((ancien) => ancien.remove());
  const cadre = document.createElement("iframe");
  cadre.dataset.impression = "";
  cadre.style.cssText = "position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0;";
  cadre.srcdoc = documentImpression(scene);
  cadre.onload = () => {
    const fenetre = cadre.contentWindow!;
    fenetre.addEventListener("afterprint", () => cadre.remove());
    fenetre.focus();
    fenetre.print();
  };
  document.body.append(cadre);
}

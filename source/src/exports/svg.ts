// Export SVG : la scène en un fichier SVG autonome, mêmes primitives que l'écran, sans lien au document HTML.
import { definitions, fondDeScene, noeudPrim, type Noeud, type OptionsDessin } from "../rendu/dessin";
import type { Boite, Scene } from "../types";

const echapperTexte = (texte: string) => texte.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const echapperAttribut = (texte: string) => echapperTexte(texte).replace(/"/g, "&quot;");

/** Une balise décrite, écrite en XML. */
function enXml(noeud: Noeud): string {
  const attrs = Object.entries(noeud.attrs).filter(([, valeur]) => valeur !== undefined).map(([nom, valeur]) => ` ${nom}="${echapperAttribut(String(valeur))}"`).join("");
  const contenu = (noeud.texte !== undefined ? echapperTexte(noeud.texte) : "") + (noeud.enfants ?? []).map(enXml).join("");
  return contenu ? `<${noeud.balise}${attrs}>${contenu}</${noeud.balise}>` : `<${noeud.balise}${attrs}/>`;
}

/** SVG de la scène vu par un cadre ; `pdf` : variante pour svg2pdf (halo en deux textes, graisse normale ou grasse). */
export function svgDeCadre(scene: Scene, cadre: Boite, pdf = false): string {
  const o: OptionsDessin = { prefixe: "mp", pdf };
  const defs = definitions(scene, o);
  const calques = scene.calques.map((calque) => enXml({ balise: "g", attrs: { "data-calque": calque.nom }, enfants: calque.prims.map((p) => noeudPrim(p, o)) })).join("");
  const tete = `<svg xmlns="http://www.w3.org/2000/svg" width="${cadre.l}" height="${cadre.h}" viewBox="${cadre.x} ${cadre.y} ${cadre.l} ${cadre.h}">`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n${tete}${defs.length ? enXml({ balise: "defs", attrs: {}, enfants: defs }) : ""}${enXml(fondDeScene(scene))}${calques}</svg>`;
}

/** SVG autonome de toute la scène. */
export const sceneEnSvg = (scene: Scene): string => svgDeCadre(scene, { x: 0, y: 0, l: scene.largeur, h: scene.hauteur });

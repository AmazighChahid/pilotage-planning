// Teintes de la colonne Couleur du classeur Excel : nom proposé dans la liste, teinte forte (réalisé, jalon), teinte claire (reste à faire).
import { COULEURS } from "../../modele";

export interface Teinte { nom: string; forte: string; claire: string }

// Canaux rouge, vert, bleu d'une couleur « #RRGGBB ».
const canaux = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Couleur mêlée de blanc, comme le reste à faire d'une barre sur la page. */
export function eclaircir(hex: string, part = 0.68): string {
  return "#" + canaux(hex).map((v) => Math.round(v + (255 - v) * part).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Couleur au format d'Excel : opacité puis « RRGGBB ». */
export const argb = (hex: string): string => "FF" + hex.slice(1).toUpperCase();

/** Teintes de l'outil, dans l'ordre de la liste déroulante. */
export const TEINTES: Teinte[] = ([
  ["Violet", COULEURS.violet],
  ["Violet foncé", COULEURS.violetFonce],
  ["Lavande", COULEURS.lavande],
  ["Orange", COULEURS.orange],
  ["Turquoise", COULEURS.turquoise],
  ["Corail", COULEURS.corail],
  ["Mauve", COULEURS.mauve],
  ["Gris", COULEURS.gris],
] as const).map(([nom, forte]) => ({ nom, forte, claire: eclaircir(forte) }));

/** Teinte de l'outil la plus proche d'une couleur de la page ; une couleur qui n'est pas en « #RRGGBB » donne la première. */
export function teinteProche(hex: string): Teinte {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return TEINTES[0];
  const cible = canaux(hex);
  const ecart = (t: Teinte) => canaux(t.forte).reduce((somme, v, i) => somme + (v - cible[i]) ** 2, 0);
  return TEINTES.reduce((meilleure, t) => (ecart(t) < ecart(meilleure) ? t : meilleure));
}

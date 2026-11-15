// Apparence de la page (couleurs et corps de texte de la maquette validée) et petits outils de couleur, de nombre et d'écriture des dates (les dates se calculent dans modele/dates.ts).
import { formater } from "../modele";

/** Couleurs de l'habillage de la page : bandeaux d'axe, couloirs, quadrillage, textes secondaires. */
export const C = {
  violet: "#4B2882",
  violetFonce: "#2A164A",
  lavande: "#CDBBDC",
  orange: "#FBAE40",
  turquoise: "#009CBC",
  corail: "#F26B43",
  gris: "#AEADBB",
  encre: "#3F3F3F",
  encre2: "#6F6A7A",
  encrePied: "#8D889A",
  encreLegende: "#5E596B",
  grille: "#EEECF2",
  grilleForte: "#D9D5E0",
  grilleFine: "#F4F2F7",
  blanc: "#FFFFFF",
  voile: "#FAF8FC",
  bande: "#F6F3FA",
  mois: "#E9E1F2",
  colonne: ["#F3EFF8", "#F7F4FA", "#FAF8FC"],
  accentColonne: ["#2A164A", "#4B2882", "#CDBBDC"],
  weekend: "#F3F1F6",
  separateurSombre: "rgba(255, 255, 255, 0.22)",
} as const;

/** Corps des textes de la page, en px. */
export const T = { titre: 21, sousTitre: 11.5, chiffre: 15, chiffreLibelle: 9.5, entete: 10.5, couloir: [12.5, 11, 10], stat: 9.5, majeur: 9.5, date: 9, legende: 10, pied: 9, etat: 9.5, colonne: 10 } as const;

/** Épaisseur du halo d'un texte (R-halo) : il déborde de la moitié autour des lettres. */
export const halo = (taille: number) => Math.max(2, 0.22 * taille);

/** Espace insécable entre un nombre et son unité. */
export const INSECABLE = " ";
/** 45 %. */
export const pourcent = (n: number) => `${Math.round(n)}${INSECABLE}%`;
/** +12 j, −3 j. */
export const texteEcart = (n: number) => `${n > 0 ? "+" : "−"}${Math.abs(Math.round(n))}${INSECABLE}j`;

const canaux = (hex: string) => { const n = Number.parseInt(hex.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const enHex = (c: number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase()}`;

/** 19/11/2026. */
export const dateLongue = (t: number) => formater(t, "JJ/MM/AAAA");
/** 19/11/26. */
export const dateCourte = (t: number) => formater(t, "JJ/MM/AA");
/** 19/11. */
export const jourMois = (t: number) => formater(t, "JJ/MM");

/** Luminance relative (WCAG). */
function luminance(hex: string): number {
  return canaux(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
}

/** Encre la plus lisible sur un fond : blanc ou violet foncé. */
export function lisible(fond: string): string {
  if (!fond.startsWith("#")) return C.violetFonce;
  const l = luminance(fond);
  return 1.05 / (l + 0.05) >= (l + 0.05) / (luminance(C.violetFonce) + 0.05) ? C.blanc : C.violetFonce;
}

/** Couleur mêlée de blanc : teinte du reste à faire quand le style n'en donne pas. */
export function eclaircir(hex: string, part = 0.68): string {
  if (!hex.startsWith("#")) return hex;
  return enHex(canaux(hex).map((v) => v + (255 - v) * part));
}

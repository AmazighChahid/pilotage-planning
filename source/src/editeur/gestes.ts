// Gestes du canevas en cours : ce qui est saisi, d'où, et où il en est ; poignées d'un objet et boîte étirée.
import type { Selection } from "../etat";
import type { Boite, Objet } from "../types";
import type { Guide } from "./aimantation";

export interface Point { x: number; y: number }
/** Poignée d'un objet choisi : huit autour d'une boîte, deux aux bouts d'un trait. */
export type Poignee = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "debut" | "fin";

/** Geste en cours, du pointeur enfoncé au pointeur relâché ; `bouge` : le pointeur a franchi le seuil de départ. */
export type Geste =
  | { sorte: "objets"; ids: string[]; principal: string; p0: Point; boite0: Boite; bouge: boolean; dx: number; dy: number; guides: Guide[] }
  | { sorte: "etirer"; id: string; poignee: Poignee; p0: Point; boite0: Boite; boite: Boite; bouge: boolean; guides: Guide[] }
  | { sorte: "element"; id: string; p0: Point; bouge: boolean; dy: number; cible: string | null; aPart: boolean }
  | { sorte: "libelle"; id: string; p0: Point; bouge: boolean; dx: number; dy: number }
  | { sorte: "couloir"; cle: string; p0: Point; bouge: boolean; dy: number; rang: number }
  | { sorte: "lasso"; p0: Point; p: Point; base: Selection; bouge: boolean }
  | { sorte: "trace"; type: Objet["type"]; p0: Point; p: Point; bouge: boolean; carre: boolean }
  | { sorte: "lien"; de: string; cote: "D" | "F"; p0: Point; p: Point; vers: string | null; coteVers: "D" | "F"; bouge: boolean };

/** Poignées d'une boîte, à leur place. */
export function poigneesDe(b: Boite, trait: boolean): { poignee: Poignee; x: number; y: number }[] {
  if (trait) return [{ poignee: "debut", x: b.x, y: b.y }, { poignee: "fin", x: b.x + b.l, y: b.y + b.h }];
  const xs = [b.x, b.x + b.l / 2, b.x + b.l], ys = [b.y, b.y + b.h / 2, b.y + b.h];
  return [
    { poignee: "nw", x: xs[0], y: ys[0] }, { poignee: "n", x: xs[1], y: ys[0] }, { poignee: "ne", x: xs[2], y: ys[0] }, { poignee: "e", x: xs[2], y: ys[1] },
    { poignee: "se", x: xs[2], y: ys[2] }, { poignee: "s", x: xs[1], y: ys[2] }, { poignee: "sw", x: xs[0], y: ys[2] }, { poignee: "w", x: xs[0], y: ys[1] },
  ];
}

/** Taille la plus petite d'un objet étiré, en px de page. */
export const TAILLE_MIN = 8;

/** Boîte étirée par une poignée amenée au point `p` ; un trait garde un bout fixe ; `rapport` garde les proportions (Maj sur un coin) ; `caler` aimante un bord mobile. */
export function etirer(b0: Boite, poignee: Poignee, p: Point, rapport: boolean, caler: (valeur: number, axe: "x" | "y") => number): Boite {
  if (poignee === "debut") return { x: p.x, y: p.y, l: b0.x + b0.l - p.x, h: b0.y + b0.h - p.y };
  if (poignee === "fin") return { ...b0, l: p.x - b0.x, h: p.y - b0.y };
  let gauche = b0.x, droite = b0.x + b0.l, haut = b0.y, bas = b0.y + b0.h;
  if (poignee.includes("w")) gauche = Math.min(caler(p.x, "x"), droite - TAILLE_MIN);
  if (poignee.includes("e")) droite = Math.max(caler(p.x, "x"), gauche + TAILLE_MIN);
  if (poignee.startsWith("n")) haut = Math.min(caler(p.y, "y"), bas - TAILLE_MIN);
  if (poignee.startsWith("s")) bas = Math.max(caler(p.y, "y"), haut + TAILLE_MIN);
  if (rapport && poignee.length === 2 && b0.l > 0 && b0.h > 0) {
    // Coin avec Maj : la plus grande des deux échelles l'emporte, le coin opposé reste en place.
    const k = Math.max((droite - gauche) / b0.l, (bas - haut) / b0.h);
    const l = b0.l * k, h = b0.h * k;
    if (poignee.includes("w")) gauche = droite - l; else droite = gauche + l;
    if (poignee.startsWith("n")) haut = bas - h; else bas = haut + h;
  }
  return { x: gauche, y: haut, l: droite - gauche, h: bas - haut };
}

/** Trait tracé avec Maj : l'angle se cale au multiple de 45° le plus proche. */
export function angleCale(p0: Point, p: Point): Point {
  const dx = p.x - p0.x, dy = p.y - p0.y, longueur = Math.hypot(dx, dy);
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return { x: p0.x + Math.cos(angle) * longueur, y: p0.y + Math.sin(angle) * longueur };
}

// Logique de la grille, sans interface : texte d'une cellule, recherche sans accents ni casse, filtre par pastilles, tri, export CSV ; fonctions pures, éprouvées sous Node.
import type { ReactNode } from "react";
import type { Ton } from "../../../ui";

export type ValeurCellule = string | number | boolean | null;

export interface ColonneGrille<L> {
  id: string;
  titre: string;
  /** Largeur en px ; une colonne `souple` prend en plus la place restante. */
  largeur: number;
  souple?: boolean;
  alignement?: "gauche" | "droite" | "centre";
  /** Valeur de la cellule : elle trie la colonne ; sans `texte`, elle est aussi ce qui se cherche, s'exporte et s'affiche. */
  valeur: (ligne: L) => ValeurCellule;
  /** Texte de la cellule quand la valeur ne se lit pas telle quelle (une date, un nombre avec son unité) : cherché, exporté, affiché sans `rendu`. */
  texte?: (ligne: L) => string;
  /** Affichage propre de la cellule (pastille, tendance, barre…). */
  rendu?: (ligne: L) => ReactNode;
  /** Faux : la colonne ne se trie pas. */
  triable?: boolean;
  /** Précision donnée au survol du titre. */
  aide?: string;
}

/** Pastille de filtre : les lignes gardées par au moins une pastille enfoncée restent affichées. */
export interface FiltreGrille<L> {
  id: string;
  libelle: string;
  ton?: Ton;
  garde: (ligne: L) => boolean;
}

export interface Tri { colonne: string; sens: "asc" | "desc" }

/** Texte d'une cellule : celui de la colonne, sinon sa valeur écrite à la française (virgule décimale, oui / non, vide pour null). */
export function texteCellule<L>(colonne: ColonneGrille<L>, ligne: L): string {
  if (colonne.texte) return colonne.texte(ligne);
  const valeur = colonne.valeur(ligne);
  if (valeur === null) return "";
  if (typeof valeur === "boolean") return valeur ? "oui" : "non";
  return typeof valeur === "number" ? String(valeur).replace(".", ",") : valeur;
}

/** Sans accents, en minuscules : « Études » se trouve en cherchant « etude ». */
export const aplatir = (texte: string): string => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Texte cherché de chaque ligne : ses cellules aplaties, mises bout à bout. */
export const indexRecherche = <L,>(lignes: L[], colonnes: ColonneGrille<L>[]): string[] => lignes.map((ligne) => aplatir(colonnes.map((c) => texteCellule(c, ligne)).join("\n")));

/** Rangs des lignes qui portent tous les mots de la recherche et qu'au moins une pastille enfoncée garde. */
export function filtrer<L>(lignes: L[], index: string[] | null, recherche: string, pastilles: FiltreGrille<L>[]): number[] {
  const mots = aplatir(recherche).split(/\s+/).filter(Boolean);
  const rangs: number[] = [];
  for (let i = 0; i < lignes.length; i++) {
    if (pastilles.length && !pastilles.some((p) => p.garde(lignes[i]))) continue;
    if (mots.length && index && !mots.every((mot) => index[i].includes(mot))) continue;
    rangs.push(i);
  }
  return rangs;
}

const collation = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });

/** Ordre de deux valeurs : nombres par grandeur, textes à la française (« Lot 2 » avant « Lot 10 »), vrai avant faux. */
function comparer(a: Exclude<ValeurCellule, null>, b: Exclude<ValeurCellule, null>): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(b) - Number(a);
  return collation.compare(String(a), String(b));
}

/** Rangs triés par la colonne ; les cellules vides vont à la fin dans les deux sens ; à valeur égale, l'ordre d'origine est gardé. */
export function trier<L>(lignes: L[], rangs: number[], colonne: ColonneGrille<L>, sens: Tri["sens"]): number[] {
  const cles = new Map(rangs.map((rang) => [rang, colonne.valeur(lignes[rang])]));
  const signe = sens === "asc" ? 1 : -1;
  return [...rangs].sort((x, y) => {
    const a = cles.get(x) ?? null, b = cles.get(y) ?? null;
    if (a === null || b === null) return a === b ? x - y : a === null ? 1 : -1;
    return signe * comparer(a, b) || x - y;
  });
}

/** Cellule CSV : entre guillemets quand elle contient le séparateur, un guillemet ou un saut de ligne. */
const celluleCsv = (texte: string): string => (/[;"\r\n]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte);

/** CSV des lignes données : séparateur « ; », BOM UTF-8 pour qu'Excel lise les accents, fins de ligne Windows. */
export function enCsv<L>(lignes: L[], colonnes: ColonneGrille<L>[]): string {
  const tableau = [colonnes.map((c) => c.titre), ...lignes.map((ligne) => colonnes.map((c) => texteCellule(c, ligne)))];
  return "﻿" + tableau.map((ligne) => ligne.map(celluleCsv).join(";")).join("\r\n") + "\r\n";
}

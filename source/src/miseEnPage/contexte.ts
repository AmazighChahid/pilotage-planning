// Contexte partagé par les étapes de la mise en page : document, vue, mesure, échelle du temps, calques en cours de remplissage.
import type { Boite, DocumentMP, Graphique, Instant, Mesure, NomCalque, Prim, Vue } from "../types";

export interface Contexte {
  doc: DocumentMP;
  g: Graphique;
  vue: Vue;
  mesure: Mesure;
  /** Police de la page : celle du style des barres. */
  police: string;
  /** Réduction de la hauteur des lignes pour tenir dans un format fixe : 1 = sans réduction. */
  facteur: number;
  /** Largeur de la page. */
  largeur: number;
  marge: number;
  /** Bornes de l'axe, et abscisses de la zone du temps. */
  t0: Instant;
  t1: Instant;
  x0: number;
  x1: number;
  pxJour: number;
  x: (t: Instant) => number;
  calques: Record<NomCalque, Prim[]>;
}

export interface StyleEcrit { gras?: boolean; /** Graisse précise (600 : demi-gras de la maquette) ; la mesure la compte comme du gras. */ graisse?: number; italique?: boolean; couleur?: string; ancre?: "debut" | "milieu" | "fin"; halo?: string; police?: string; clip?: Boite }

/** Largeur d'un texte dans la police de la page. */
export const largeurTexte = (ctx: Contexte, texte: string, taille: number, gras = false, italique = false, police = ctx.police) => ctx.mesure(texte, police, taille, gras, italique);

/** Primitive de texte mesurée ; `y` est la ligne de base. */
export function texte(ctx: Contexte, x: number, y: number, contenu: string, taille: number, s: StyleEcrit = {}): Prim {
  const police = s.police ?? ctx.police;
  const prim: Prim = { t: "texte", x, y, texte: contenu, largeur: ctx.mesure(contenu, police, taille, !!s.gras, !!s.italique), police, taille, couleur: s.couleur ?? "#3F3F3F" };
  if (s.gras) prim.gras = true;
  if (s.graisse) prim.graisse = s.graisse;
  if (s.italique) prim.italique = true;
  if (s.ancre && s.ancre !== "debut") prim.ancre = s.ancre;
  if (s.halo) prim.halo = s.halo;
  if (s.clip) prim.clip = s.clip;
  return prim;
}

/** Coupe un texte en lignes qui tiennent dans `largeur`, mot à mot ; un mot plus long que la ligne reste entier. */
export function couperLignes(ctx: Contexte, contenu: string, largeur: number, taille: number, gras = false, italique = false, police = ctx.police): string[] {
  const lignes: string[] = [];
  for (const paragraphe of contenu.split("\n")) {
    let ligne = "";
    for (const mot of paragraphe.split(" ")) {
      const essai = ligne ? `${ligne} ${mot}` : mot;
      if (ligne && ctx.mesure(essai, police, taille, gras, italique) > largeur) { lignes.push(ligne); ligne = mot; } else ligne = essai;
    }
    lignes.push(ligne);
  }
  return lignes;
}

/** Deux intervalles se touchent-ils, à `ecart` près ? */
export const chevauche = (a: [number, number], b: [number, number], ecart = 0) => a[0] < b[1] + ecart && b[0] < a[1] + ecart;

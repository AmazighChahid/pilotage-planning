// Mesure des textes de la page par un canevas du navigateur, avec mémoire : la mise en page mesure chaque libellé avant de le poser.
import { famille } from "../rendu/dessin";
import type { Mesure } from "../types";

const memoire = new Map<string, number>();
let contexte: CanvasRenderingContext2D | null = null;

export const mesureCanevas: Mesure = (texte, police, taille, gras, italique) => {
  // Même famille que le dessin : la police de la page, puis les polices de repli quand elle manque sur le poste.
  const fonte = `${italique ? "italic " : ""}${gras ? "700 " : "400 "}${taille}px ${famille(police)}`;
  const cle = `${fonte}|${texte}`;
  const connue = memoire.get(cle);
  if (connue !== undefined) return connue;
  contexte ??= document.createElement("canvas").getContext("2d");
  if (!contexte) throw new Error("Mesure des textes : le navigateur ne fournit pas de canevas 2D.");
  contexte.font = fonte;
  const largeur = contexte.measureText(texte).width;
  if (memoire.size > 20000) memoire.clear();
  memoire.set(cle, largeur);
  return largeur;
};

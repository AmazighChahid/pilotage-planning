// Mesure approchée d'un texte pour les essais sous Node : chasses d'Arial en millièmes de cadratin, lettres accentuées ramenées à leur lettre de base.
import type { Mesure } from "../types";

// Chasses des caractères 32 (espace) à 126 (~), dans l'ordre des codes.
const ASCII = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
  278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500,
  334, 260, 334, 584,
];
// Signes courants hors ASCII.
const AUTRES: Record<string, number> = { "—": 1000, "–": 556, "·": 278, "→": 1000, "…": 1000, "’": 222, "«": 556, "»": 556, "œ": 944, "Œ": 1000, " ": 278, " ": 200, "−": 584, "▲": 800, "▼": 800 };

/** Chasse d'un caractère, en millièmes de cadratin. */
function chasse(caractere: string): number {
  const autre = AUTRES[caractere];
  if (autre) return autre;
  const base = caractere.normalize("NFD").charCodeAt(0);
  return base >= 32 && base <= 126 ? ASCII[base - 32] : 556;
}

/** Largeur approchée en px : somme des chasses, élargie de 7 % en gras. */
export const mesureApprochee: Mesure = (texte, _police, taille, gras) => {
  let total = 0;
  for (const caractere of texte) total += chasse(caractere);
  return (total / 1000) * taille * (gras ? 1.07 : 1);
};

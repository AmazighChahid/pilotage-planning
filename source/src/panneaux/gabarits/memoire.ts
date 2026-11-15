// Gabarits de l'utilisateur gardés dans la mémoire du navigateur (localStorage) : liste lue au montage, réécrite à chaque changement.
import type { Gabarit } from "../../types";

// Hors du préfixe « master-plan. » des préférences : réinitialiser les préférences ne retire pas les gabarits.
const CLE = "master-plan:gabarits";

/** Gabarits enregistrés par l'utilisateur, dans l'ordre d'enregistrement. */
export function lireGabaritsUtilisateur(): Gabarit[] {
  const texte = localStorage.getItem(CLE);
  return texte ? (JSON.parse(texte) as Gabarit[]) : [];
}

/** Réécrit la liste des gabarits de l'utilisateur. */
export function ecrireGabaritsUtilisateur(gabarits: Gabarit[]): void {
  localStorage.setItem(CLE, JSON.stringify(gabarits));
}

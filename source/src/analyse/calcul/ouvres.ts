// Jours ouvrés (R-ouvres) : du lundi au vendredi, sans jours fériés ; les dates sont des instants flottants, comptés comme de l'UTC.
import { JOUR, type Instant } from "../../types";

const numeroJour = (instant: Instant): number => Math.floor(instant / JOUR);
// Le 1er janvier 1970 est un jeudi : 0 = lundi … 6 = dimanche.
const rangSemaine = (jour: number): number => (((jour + 3) % 7) + 7) % 7;

/** Vrai du lundi au vendredi. */
export const estOuvre = (instant: Instant): boolean => rangSemaine(numeroJour(instant)) < 5;

/** Jours ouvrés du jour 0 (exclu) au jour `n` (inclus), compté depuis un lundi d'origine. */
function ouvresJusque(jour: number): number {
  const semaines = Math.floor((jour + 3) / 7);
  return semaines * 5 + Math.min(rangSemaine(jour) + 1, 5);
}

/** Jours ouvrés franchis de `de` à `a` : positif si `a` est après `de`, 0 le même jour ; les heures ne comptent pas. Vendredi → lundi = 1, vendredi → samedi = 0. */
export function ecartOuvres(de: Instant, a: Instant): number {
  return ouvresJusque(numeroJour(a)) - ouvresJusque(numeroJour(de));
}

/** Instant décalé de `jours` ouvrés (négatif : vers le passé) ; la part décimale s'ajoute en fraction de jour ; un départ de week-end part du jour ouvré voisin dans le sens du décalage. */
export function ajouterOuvres(instant: Instant, jours: number): Instant {
  const entiers = Math.trunc(jours);
  const sens = entiers < 0 ? -1 : 1;
  let jour = numeroJour(instant);
  const heure = instant - jour * JOUR;
  for (let reste = Math.abs(entiers); reste > 0; ) {
    jour += sens;
    if (rangSemaine(jour) < 5) reste--;
  }
  return jour * JOUR + heure + (jours - entiers) * JOUR;
}

/** Durée en jours ouvrés d'une tâche, bornes comprises : du lundi au vendredi de la même semaine = 5 ; même jour = 1 ; 0 si la fin précède le début. */
export function dureeOuvres(debut: Instant, fin: Instant): number {
  if (fin < debut) return 0;
  return ecartOuvres(debut, fin) + (estOuvre(debut) ? 1 : 0);
}

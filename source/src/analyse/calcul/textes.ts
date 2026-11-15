// Textes des résultats : nombres et dates écrits à la française, de la même façon sur tous les postes (sans Intl, dont les séparateurs changent d'un poste à l'autre).
import { formater } from "../../modele/dates";
import type { Instant } from "../../types";

const INSECABLE = " ";

/** Nombre à virgule décimale, milliers séparés par une espace insécable : 1 234,5. */
export function nombre(valeur: number, decimales = 0): string {
  const arrondi = valeur.toFixed(decimales);
  const [entier, fraction] = arrondi.replace("-", "").split(".");
  // Un arrondi nul ne garde pas son signe : -0,04 s'écrit 0,0.
  const negatif = Number(arrondi) < 0;
  return `${negatif ? "-" : ""}${entier.replace(/\B(?=(\d{3})+(?!\d))/g, INSECABLE)}${fraction ? `,${fraction}` : ""}`;
}

/** Part écrite en pourcentage : 0,125 → « 12,5 % ». */
export const pourcent = (part: number, decimales = 1): string => `${nombre(part * 100, decimales)}${INSECABLE}%`;

/** Nombre précédé de son signe : « +3 », « -2,5 », « +0 ». */
export const signe = (valeur: number, decimales = 0): string => `${Number(valeur.toFixed(decimales)) < 0 ? "" : "+"}${nombre(valeur, decimales)}`;

/** Jours : « 12 j », « 2,5 j ». */
export const jours = (valeur: number, decimales = 0): string => `${nombre(valeur, decimales)}${INSECABLE}j`;

/** Date « 19/11/2026 ». */
export const date = (instant: Instant): string => formater(instant, "JJ/MM/AAAA");

/** Date et heure « 19/11/2026 17:00 ». */
export function dateHeure(instant: Instant): string {
  const d = new Date(instant);
  return `${date(instant)} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** Mois et année « nov. 2026 ». */
export const moisAnnee = (instant: Instant): string => formater(instant, "MMM AAAA");

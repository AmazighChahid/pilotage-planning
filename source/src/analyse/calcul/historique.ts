// Historique des analyses (A13, A14, R-historique) : une ligne par couple de versions consécutives de l'étude, dans l'ordre des dates d'état, calculée et jamais enregistrée ; tendance de chaque valeur par rapport au couple précédent.
import type { Instant } from "../../types";
import type { LigneHistorique, Parametres, VersionPlanning } from "../types";
import { comparer, type Comparaison, type Compteurs } from "./comparaison";
import { mesurer, type FormatIndicateur, type Indicateurs } from "./qualite";
import { noter, type Score } from "./score";
import { moisAnnee, signe } from "./textes";

/** Clé du score dans les valeurs d'une ligne ; les indicateurs y sont sous leur clé, les compteurs sous « compteur.<nom> ». */
export const CLE_SCORE = "score";
export const cleCompteur = (nom: keyof Compteurs): string => `compteur.${nom}`;

/** Période d'un couple de versions d'après leurs dates d'état : « oct. 2026 / nov. 2026 » ; le mois de M seul sans M-1 ; vide sans date d'état de M. */
export function periodeVersions(dateM1: Instant | null, dateM: Instant | null): string {
  if (dateM === null) return "";
  return dateM1 === null ? moisAnnee(dateM) : `${moisAnnee(dateM1)} / ${moisAnnee(dateM)}`;
}

/** Ligne d'historique du couple (M, M-1) : score, valeur de M de chaque indicateur (null : non mesuré), compteurs de la comparaison. */
export function ligneHistorique(m: VersionPlanning, m1: VersionPlanning | null, indicateurs: Indicateurs, score: Score, comparaison: Comparaison | null, calculee: Instant): LigneHistorique {
  const valeurs: Record<string, number | null> = { [CLE_SCORE]: score.valeur };
  for (const i of indicateurs) valeurs[i.cle] = i.m?.valeur ?? null;
  if (comparaison) for (const [nom, v] of Object.entries(comparaison.compteurs)) valeurs[cleCompteur(nom as keyof Compteurs)] = v;
  return { m: m.id, m1: m1?.id ?? null, periode: periodeVersions(m1?.dateEtat ?? null, m.dateEtat), calculee, valeurs };
}

/** Historique d'une étude (R-historique) : une ligne par couple de versions consécutives, de la plus ancienne à la plus récente par date d'état (à égalité, dans l'ordre d'ajout) ; une version sans date d'état n'a pas de rang et n'y figure pas. `calculee` : instant du calcul, porté par chaque ligne. */
export function historique(versions: VersionPlanning[], parametres: Parametres, calculee: Instant): LigneHistorique[] {
  const datees = versions.filter((v) => v.dateEtat !== null).sort((a, b) => a.dateEtat! - b.dateEtat! || a.ajoutee - b.ajoutee);
  return datees.slice(1).map((m, i) => {
    const m1 = datees[i];
    const indicateurs = mesurer(m.planning, m1.planning, { m: m.dateEtat, m1: m1.dateEtat }, parametres);
    return ligneHistorique(m, m1, indicateurs, noter(indicateurs, parametres), comparer(m.planning, m1.planning, parametres), calculee);
  });
}

/** Ligne du couple précédent : celle dont la version M est le M-1 de la ligne ; null sans M-1 ou sans ligne. */
export function lignePrecedente(lignes: LigneHistorique[], ligne: LigneHistorique): LigneHistorique | null {
  return lignes.find((l) => ligne.m1 !== null && l.m === ligne.m1) ?? null;
}

export interface Tendance {
  /** Valeur du couple précédent ; null : pas de couple précédent, ou valeur non mesurée. */
  precedent: number | null;
  /** Valeur de la ligne moins la précédente ; null si l'une des deux manque. */
  ecart: number | null;
  sens: "hausse" | "baisse" | "stable" | null;
  /** La variation va dans le bon sens ; null : stable, sans sens, ou sans écart. */
  favorable: boolean | null;
  /** « +2,5 pts », « -0,03 », « +1,0 j », « +12 » ; « — » sans écart. */
  texte: string;
}

/** Écart en clair : en points pour une part, dans son unité sinon. */
function texteEcart(ecart: number, format: FormatIndicateur | "points"): string {
  switch (format) {
    case "part": return `${signe(ecart * 100, 1)} pts`;
    case "ratio": return signe(ecart, 2);
    case "jours": return `${signe(ecart, 1)} j`;
    case "points": return `${signe(ecart, 1)} pts`;
    case "nombre": return signe(ecart);
  }
}

/** Tendance de chaque valeur de la ligne par rapport au couple précédent (R-historique) : le score, chaque indicateur, chaque compteur ; `indicateurs` donne la nature et le sens favorable de chaque valeur. */
export function tendances(lignes: LigneHistorique[], ligne: LigneHistorique, indicateurs: Indicateurs): Record<string, Tendance> {
  const precedente = lignePrecedente(lignes, ligne);
  const formats = new Map<string, { format: FormatIndicateur | "points"; favorable: "hausse" | "baisse" | null }>([[CLE_SCORE, { format: "points", favorable: "hausse" }]]);
  for (const i of indicateurs) formats.set(i.cle, { format: i.format, favorable: i.favorable });
  const resultat: Record<string, Tendance> = {};
  for (const [cle, v] of Object.entries(ligne.valeurs)) {
    const precedent = precedente?.valeurs[cle] ?? null;
    if (v === null || precedent === null) {
      resultat[cle] = { precedent, ecart: null, sens: null, favorable: null, texte: "—" };
      continue;
    }
    const ecart = v - precedent;
    const { format, favorable } = formats.get(cle) ?? { format: "nombre" as const, favorable: null };
    const sens = ecart > 0 ? "hausse" : ecart < 0 ? "baisse" : "stable";
    resultat[cle] = { precedent, ecart, sens, favorable: sens === "stable" || favorable === null ? null : sens === favorable, texte: texteEcart(ecart, format) };
  }
  return resultat;
}

// Score de qualité (A11, R-score) : 100 moins les pénalités des indicateurs de M hors seuil, plancher à 0 ; sa classe ; le détail des pénalités.
import type { Parametres } from "../types";
import { valeur } from "./parametres";
import type { CleIndicateur, Indicateurs } from "./qualite";
import { nombre } from "./textes";

export type ClasseScore = "bon" | "acceptable" | "insuffisant";
export const LIBELLES_CLASSE: Record<ClasseScore, string> = { bon: "Bon", acceptable: "Acceptable", insuffisant: "Insuffisant" };

export interface Penalite { cle: CleIndicateur; libelle: string; points: number }

export interface Score {
  /** 0 à 100. */
  valeur: number;
  classe: ClasseScore;
  /** Indicateurs hors seuil et leurs points, dans l'ordre des indicateurs. */
  penalites: Penalite[];
  /** Total des points que les indicateurs mesurés peuvent retirer. */
  maximum: number;
  /** Indicateurs notés d'ordinaire mais non mesurés ici : sans pénalité (R-indicateur). */
  nonMesures: CleIndicateur[];
  /** « 85,0 / 100 ». */
  texte: string;
  /** Classe et sa borne, tirée des paramètres : « Bon (≥ 80 / 100) ». */
  detail: string;
}

/** Note les indicateurs de M : un indicateur non mesuré ne retire rien. */
export function noter(indicateurs: Indicateurs, parametres: Parametres): Score {
  const bon = valeur(parametres, "ecarts.scoreBon");
  const acceptable = valeur(parametres, "ecarts.scoreAcceptable");
  const notes = indicateurs.filter((i) => i.penalite > 0);
  const penalites = notes.filter((i) => i.horsSeuil).map((i) => ({ cle: i.cle, libelle: i.libelle, points: i.penalite }));
  const total = Math.max(0, 100 - penalites.reduce((s, p) => s + p.points, 0));
  const classe: ClasseScore = total >= bon ? "bon" : total >= acceptable ? "acceptable" : "insuffisant";
  const borne = classe === "bon" ? `≥ ${nombre(bon)} / 100` : classe === "acceptable" ? `${nombre(acceptable)} à ${nombre(bon)} / 100` : `< ${nombre(acceptable)} / 100`;
  return {
    valeur: total,
    classe,
    penalites,
    maximum: notes.filter((i) => i.statut !== "nonMesure").reduce((s, i) => s + i.penalite, 0),
    nonMesures: notes.filter((i) => i.statut === "nonMesure").map((i) => i.cle),
    texte: `${nombre(total, 1)} / 100`,
    detail: `${LIBELLES_CLASSE[classe]} (${borne})`,
  };
}

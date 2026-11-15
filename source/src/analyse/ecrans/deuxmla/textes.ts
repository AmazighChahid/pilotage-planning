// Libellés et tons de l'écran 2MLA : périodes (couleurs de la trame ramenées aux tons de l'interface), réponses, criticités, voyants, avancement, filtres d'évolution ; taux écrit avec sa fraction ; infobulle d'une réponse, qui la justifie date par date en tableau ; infobulle du début et de la fin (date de la version précédente) ; valeur d'une colonne ajoutée.
import type { Instant } from "../../../types";
import type { Ton } from "../../../ui";
import { date, etatAvancement, jours, nombre, type ColonneRevue, type EtatAvancement, type LigneComparaison, type StatutEcart, type TauxSeance } from "../../calcul";
import type { Cause, CouleurVoyant, Criticite, DateJugee, JugementDate, LigneRevue, Periode, RealiseRevue, Reponse } from "../../types";
import type { TonLigne } from "../communs";

/** Périodes de la trame : or pour la période précédente, bleu pour celle qui l'enjambe, vert pour les 2 mois à venir. */
export const PERIODES: Record<Periode, { libelle: string; court: string; ton: TonLigne; marque: Ton; sens: string }> = {
  "1": { libelle: "Période 1", court: "P1", ton: "avertissement", marque: "avertissement", sens: "Période précédente : de la réunion précédente à la réunion" },
  "1,2": { libelle: "Période 1,2", court: "P1,2", ton: "info", marque: "info", sens: "Commence en période précédente, se termine dans les 2 mois" },
  "2": { libelle: "Période 2", court: "P2", ton: "favorable", marque: "favorable", sens: "Période +2 mois : de la réunion à l'horizon" },
};

export const REPONSES: Record<Reponse, { libelle: string; ton: Ton; touche: string }> = {
  oui: { libelle: "Oui", ton: "favorable", touche: "O" },
  non: { libelle: "Non", ton: "defavorable", touche: "N" },
  na: { libelle: "N/A", ton: "neutre", touche: "A" },
};

export const CRITICITES: Record<Criticite, { libelle: string; ton: Ton; touche: string }> = {
  critique: { libelle: "Critique", ton: "defavorable", touche: "C" },
  "sous-critique": { libelle: "Sous-critique", ton: "avertissement", touche: "S" },
  "pas-critique": { libelle: "Pas critique", ton: "neutre", touche: "P" },
};

export const COULEURS_VOYANT: Record<CouleurVoyant, { libelle: string; ton: Ton }> = {
  vert: { libelle: "Vert", ton: "favorable" },
  jaune: { libelle: "Jaune", ton: "avertissement" },
  rouge: { libelle: "Rouge", ton: "defavorable" },
};

/** Taux en pourcentage et sa fraction, comme la fiche : « 56 % (10/18) ». */
export const texteTaux = (t: TauxSeance): string => (t.taux === null ? "—" : `${Math.round(t.taux * 100)} % (${t.oui}/${t.comptees})`);


export const ETATS_AVANCEMENT: Record<EtatAvancement, { libelle: string; ton: Ton }> = {
  terminee: { libelle: "terminée", ton: "favorable" },
  enCours: { libelle: "en cours", ton: "info" },
  nonCommencee: { libelle: "non commencée", ton: "discret" },
};

/** Avancement écrit : « 100 % · terminée », « en cours » sans pourcentage connu. */
export const texteAvancement = (r: RealiseRevue): string => `${r.avancement === null ? "" : `${nombre(r.avancement)} % · `}${ETATS_AVANCEMENT[etatAvancement(r)].libelle}`;

/** Filtres d'évolution de la revue, au pluriel ; mêmes statuts que l'écran Écarts. */
export const FILTRES_EVOLUTION: Record<Exclude<StatutEcart, "supprimee">, string> = { nouvelle: "Nouvelles", glissee: "Glissées", avancee: "Avancées", avancement: "Avancement mis à jour", duree: "Durée modifiée", dates: "Dates modifiées", debut: "Début modifié", inchangee: "Inchangées" };

/** Libellés des deux versions d'une séance : la précédente (null : aucune) et la revue. */
export interface VersionsSeance { precedente: string | null; revue: string }

/** Date jugée, ligne du tableau de l'infobulle d'une réponse : D ou F, date prévue à la version précédente (`avant`), date réelle (adhérence) ou prévue (robustesse) de la version revue (`apres`), date réelle de la tâche en robustesse (`reel`), écart en jours ouvrés et son ton (rouge : non tenue). */
export interface LigneJugement { date: DateJugee; avant: string; apres: string; reel: string | null; ecart: string; ton: "favorable" | "avertissement" | "defavorable" | "neutre" }

/** Infobulle d'une réponse : titres des deux colonnes de dates (version, et ce que la date de la version revue mesure), tableau des dates jugées (vide pour une tâche nouvelle ou sans version précédente), puis ses notes : pourquoi rien n'est jugé, ce que l'outil proposait. */
export interface InfobulleReponse { precedente: string | null; revue: string; mesure: "réel" | "prévu"; lignes: LigneJugement[]; notes: string[] }

/** Ligne du tableau d'une date jugée : « OK » à la date, « +5 j » en retard ou en recul, « −3 j » en avance ; sans date réelle, ou sans référence, l'écart le dit. */
export function ligneJugement(j: JugementDate, reel: Instant | null): LigneJugement {
  const base = { date: j.date, avant: j.reference === null ? "—" : date(j.reference), apres: j.comparee === null ? "—" : date(j.comparee), reel: reel === null ? null : date(reel) };
  if (j.raison === "sansReel") return { ...base, ecart: "pas de réel", ton: "defavorable" };
  if (j.raison !== null || j.ecart === null) return { ...base, ecart: "à renseigner", ton: "neutre" };
  return { ...base, ecart: j.ecart === 0 ? "OK" : j.ecart > 0 ? `+${jours(j.ecart)}` : `−${jours(-j.ecart)}`, ton: !j.tenue ? "defavorable" : j.ecart > 0 ? "avertissement" : "favorable" };
}

/** Ce que l'outil proposait, quand la réponse s'en écarte (saisie autre, ou vidée) ; null quand elle le suit ou que rien n'est proposé. */
export function etatReponse(valeur: Reponse | null, propose: Reponse | null): string | null {
  if (propose === null || valeur === propose) return null;
  return `${valeur === null ? "À renseigner" : "Saisie"} ; l'outil proposait ${REPONSES[propose].libelle}`;
}

/** Infobulle d'une réponse : une ligne du tableau par date jugée ; une tâche nouvelle, ou sans version précédente, n'a qu'une note, qui la dit hors des taux (R-nouvelle-2mla) ; puis ce que l'outil proposait si la saisie s'en écarte. */
export function infobulleReponse(l: LigneRevue, champ: "adherence" | "robustesse", versions: VersionsSeance): InfobulleReponse {
  const etat = etatReponse(l[champ], l.propose[champ]);
  const titres = { precedente: versions.precedente, revue: versions.revue, mesure: champ === "adherence" ? "réel" as const : "prévu" as const };
  if (!l.jugements) return { ...titres, lignes: [], notes: etat === null ? [] : [etat] };
  const reel = (d: DateJugee): Instant | null => (champ === "robustesse" && l.realise ? (d === "debut" ? l.realise.debutReel : l.realise.finReel) : null);
  if (l.jugements[champ].some((j) => j.raison === "tacheAbsente")) {
    const absente = versions.precedente === null ? "Pas de version précédente : aucune date de référence, réponse à renseigner" : `Activité nouvelle, absente de ${versions.precedente} : aucune date de référence, réponse hors des taux`;
    return { ...titres, lignes: [], notes: etat === null ? [absente] : [absente, etat] };
  }
  return { ...titres, lignes: l.jugements[champ].map((j) => ligneJugement(j, reel(j.date))), notes: etat === null ? [] : [etat] };
}

/** A69 : infobulle du début ou de la fin d'une tâche de la revue : sa date dans la version précédente (`avant`, ligne de comparaison de la tâche), seule ; null sans date précédente (tâche nouvelle, pas de version précédente). */
export function infobulleDate(quelle: DateJugee, avant: LigneComparaison | undefined): string | null {
  const precedente = avant && avant.statut !== "nouvelle" ? (quelle === "debut" ? avant.debutM1 : avant.finM1) : null;
  return precedente === null ? null : date(precedente);
}

/** Valeur d'une colonne ajoutée écrite : date au jour, nombre à la française, Oui ou Non ; vide pour null (R-colonnes-2mla). */
export function texteColonne(valeur: string | number | boolean | null, type: ColonneRevue["type"]): string {
  if (valeur === null || valeur === "") return "";
  if (type === "date" && typeof valeur === "number") return date(valeur);
  if (typeof valeur === "boolean") return valeur ? "Oui" : "Non";
  return typeof valeur === "number" ? nombre(valeur) : valeur;
}

/** Cause écrite dans le bilan et le Pareto : une cause retirée de la liste de l'étude reste comptée, signalée « retirée ». */
export const libelleCause = (code: string, causes: Cause[]): string => (causes.some((c) => c.code === code) ? code : `${code} (retirée)`);

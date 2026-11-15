// Contenu du rapport A4 (A64) : identification, période déduite des dates d'état, six tuiles, dix-huit indicateurs, note et pied ; prêt à afficher, sans mise en page ni saisies.
import type { Instant, PlanningLu } from "../../types";
import type { Parametres, Projet } from "../types";
import type { Comparaison } from "./comparaison";
import { periodeVersions } from "./historique";
import { valeur } from "./parametres";
import { indicateur, LIBELLES_STATUT_INDICATEUR, type CleIndicateur, type DatesEtat, type Indicateurs, type StatutIndicateur } from "./qualite";
import type { ClasseScore, Score } from "./score";
import { analyser } from "./taches";
import { date, dateHeure, jours, nombre, signe } from "./textes";

export interface ChampRapport { libelle: string; valeur: string }

export interface TuileRapport {
  cle: "score" | "tendance" | "taches" | "nouvelles" | "supprimees" | "jalons";
  libelle: string;
  valeur: string;
  detail: string;
  /** Statut qui colore la tuile ; null : tuile neutre. */
  statut: StatutIndicateur | null;
}

export interface LigneRapport {
  cle: CleIndicateur;
  libelle: string;
  reference: string;
  /** Valeurs en clair ; « – » : pas de valeur pour M-1 ; « n/m » : non mesuré. */
  m1: string;
  m: string;
  seuil: string;
  statut: StatutIndicateur;
  /** « Conforme », « Vigilance », « Alerte », « n/m ». */
  texteStatut: string;
}

export interface ContenuRapport {
  titre: string;
  sousTitre: string;
  /** Projet, période, date d'état M-1, date d'état M, responsable planning, date du rapport. */
  identification: ChampRapport[];
  /** Score qualité, tendance, tâches (M), nouvelles tâches, tâches supprimées, jalons glissés. */
  tuiles: TuileRapport[];
  indicateurs: LigneRapport[];
  /** Rang de la première ligne de suivi : un trait la sépare des contrôles DCMA. */
  separation: number;
  note: string;
  pied: string[];
}

export interface EntreeRapport {
  projet: Projet;
  /** Version analysée. */
  m: PlanningLu;
  dates: DatesEtat;
  /** null sans version de comparaison. */
  comparaison: Comparaison | null;
  indicateurs: Indicateurs;
  score: Score;
  parametres: Parametres;
  /** Date portée par le rapport : le jour de son édition. */
  dateRapport: Instant;
}

// Les dix-huit indicateurs du rapport, dans son ordre, avec le libellé et la référence qu'il leur donne : quatorze contrôles DCMA puis quatre indicateurs de suivi.
const LIGNES: { cle: CleIndicateur; libelle: string; reference: string }[] = [
  { cle: "sansPredecesseur", libelle: "Activités sans prédécesseur", reference: "DCMA #1" },
  { cle: "sansSuccesseur", libelle: "Activités sans successeur", reference: "DCMA #1" },
  { cle: "leads", libelle: "Leads (avances)", reference: "DCMA #2" },
  { cle: "lags", libelle: "Lags (retards)", reference: "DCMA #3" },
  { cle: "liensFD", libelle: "Liens fin-début", reference: "DCMA #4" },
  { cle: "contraintesDures", libelle: "Contraintes dures", reference: "DCMA #5" },
  { cle: "margeElevee", libelle: "Marge totale élevée", reference: "DCMA #6" },
  { cle: "margeNegative", libelle: "Marge totale négative", reference: "DCMA #7" },
  { cle: "dureesLongues", libelle: "Durées excessives", reference: "DCMA #8" },
  { cle: "datesInvalides", libelle: "Dates invalides", reference: "DCMA #9" },
  { cle: "sansRessource", libelle: "Activités sans ressource", reference: "DCMA #10" },
  { cle: "duesNonAchevees", libelle: "Activités dues non achevées", reference: "DCMA #11" },
  { cle: "coherenceCritique", libelle: "Cohérence critique / marge", reference: "DCMA #12" },
  { cle: "bei", libelle: "BEI (référence planning M-1)", reference: "DCMA #14" },
  { cle: "robustesse", libelle: "Robustesse (fins sans glissement)", reference: "AACE" },
  { cle: "adherence", libelle: "Adhérence au planning", reference: "AACE" },
  { cle: "demarragesManquants", libelle: "Démarrages manquants", reference: "AACE" },
  { cle: "critiques", libelle: "Activités sur le chemin critique", reference: "Indicatif" },
];
const SEPARATION = 14;

const STATUT_CLASSE: Record<ClasseScore, StatutIndicateur> = { bon: "conforme", acceptable: "vigilance", insuffisant: "alerte" };
const ABSENT = "—";
const SANS_M1 = "Version de comparaison absente";
/** Statut qui colore une tuile : un indicateur non mesuré la laisse neutre. */
const couleur = (statut: StatutIndicateur): StatutIndicateur | null => (statut === "nonMesure" ? null : statut);

/** Les six tuiles de la synthèse ; sans version de comparaison, seules le score et les tâches de M sont renseignés. */
function tuiles(e: EntreeRapport): TuileRapport[] {
  const tachesM = analyser(e.m).taches.filter((t) => !t.recap).length;
  const score: TuileRapport = { cle: "score", libelle: "Score qualité", valeur: e.score.texte, detail: e.score.detail, statut: STATUT_CLASSE[e.score.classe] };
  if (!e.comparaison) {
    const vide = (cle: TuileRapport["cle"], libelle: string): TuileRapport => ({ cle, libelle, valeur: ABSENT, detail: SANS_M1, statut: null });
    return [score, vide("tendance", "Tendance"), { cle: "taches", libelle: "Activités (M)", valeur: nombre(tachesM), detail: SANS_M1, statut: null }, vide("nouvelles", "Nouvelles activités"), vide("supprimees", "Activités supprimées"), vide("jalons", "Jalons glissés")];
  }
  const c = e.comparaison.compteurs;
  const derive = c.glissees > c.avancees;
  const nouvelles = indicateur(e.indicateurs, "nouvelles");
  const supprimees = indicateur(e.indicateurs, "supprimees");
  const jalons = indicateur(e.indicateurs, "retardJalons");
  return [
    score,
    { cle: "tendance", libelle: "Tendance", valeur: derive ? "Dérive" : "Stable", detail: `${nombre(c.glissees)} glissées / ${nombre(c.avancees)} avancées (> ${jours(valeur(e.parametres, "aace.retard"))} ouvrés)`, statut: derive ? "vigilance" : "conforme" },
    { cle: "taches", libelle: "Activités (M)", valeur: nombre(c.tachesM), detail: `M-1 : ${nombre(c.tachesM1)} (écart ${signe(c.tachesM - c.tachesM1)})`, statut: null },
    { cle: "nouvelles", libelle: "Nouvelles activités", valeur: nombre(c.nouvelles), detail: nouvelles.m ? `${nouvelles.m.texte} du planning M (seuil ${nouvelles.seuil})` : nouvelles.motif!, statut: couleur(nouvelles.statut) },
    { cle: "supprimees", libelle: "Activités supprimées", valeur: nombre(c.supprimees), detail: supprimees.m ? `${supprimees.m.texte} du planning M-1 (seuil ${supprimees.seuil})` : supprimees.motif!, statut: couleur(supprimees.statut) },
    { cle: "jalons", libelle: "Jalons glissés", valeur: `${nombre(c.jalonsGlisses)} / ${nombre(c.jalons)}`, detail: c.jalonsGlisses ? `retard moyen ${jours(jalons.m!.valeur, 1)} ouvrés (seuil ${jalons.seuil})` : "aucun jalon glissé", statut: couleur(jalons.statut) },
  ];
}

/** Contenu du rapport d'un couple de versions. */
export function contenuRapport(e: EntreeRapport): ContenuRapport {
  return {
    titre: "Rapport mensuel d'analyse de planning",
    sousTitre: "Revue de mise à jour mensuelle M-1 / M (AACE 53R-06) avec contrôles qualité DCMA",
    identification: [
      { libelle: "Projet", valeur: e.projet.nom },
      { libelle: "Période", valeur: periodeVersions(e.dates.m1, e.dates.m) },
      { libelle: "Date d'état M-1", valeur: e.dates.m1 === null ? ABSENT : dateHeure(e.dates.m1) },
      { libelle: "Date d'état M", valeur: e.dates.m === null ? ABSENT : dateHeure(e.dates.m) },
      { libelle: "Responsable planning", valeur: e.projet.responsable },
      { libelle: "Date du rapport", valeur: date(e.dateRapport) },
    ],
    tuiles: tuiles(e),
    indicateurs: LIGNES.map((l) => {
      const i = indicateur(e.indicateurs, l.cle);
      return { ...l, m1: i.m1?.texte ?? "–", m: i.m?.texte ?? "n/m", seuil: i.seuil, statut: i.statut, texteStatut: i.statut === "nonMesure" ? "n/m" : LIBELLES_STATUT_INDICATEUR[i.statut] };
    }),
    separation: SEPARATION,
    note: "Valeurs, seuils et statuts repris de l'écran Qualité (règles de l'outil, sans certification DCMA). n/m : non mesuré, donnée absente. Non calculés : CPLI (DCMA #13), SPI.",
    pied: [
      "Méthode : revue de mise à jour mensuelle M-1 / M (schedule update review, AACE 53R-06) avec contrôles qualité DCMA partiels. Comparaison observationnelle : ne constitue ni une Time Impact Analysis (AACE 52R-06) ni une analyse forensique (AACE 29R-03). Score interne à pénalités, sans certification de conformité.",
      "Détail par activité (retards, catégories, causes possibles, écarts de durée, impact sur les jalons) : écran Écarts. Indicateurs complets et historique : écrans Qualité et Synthèse.",
    ],
  };
}

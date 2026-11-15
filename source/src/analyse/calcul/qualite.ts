// Indicateurs de qualité et d'exécution d'un planning (A16 à A20) : structure de M-1 et de M, exécution, évolution ; chacun avec sa valeur, son seuil tiré des paramètres (R-seuils), son statut (R-indicateur) et ses tâches en défaut.
import type { Instant, PlanningLu } from "../../types";
import type { Parametres } from "../types";
import { comparer, type Comparaison } from "./comparaison";
import { ecartOuvres } from "./ouvres";
import { valeur } from "./parametres";
import { analyser, type PlanningAnalyse, type TacheAnalyse } from "./taches";
import { jours, nombre, pourcent } from "./textes";

export type StatutIndicateur = "conforme" | "vigilance" | "alerte" | "nonMesure";
export type FamilleIndicateur = "logique" | "contraintes" | "marges" | "durees" | "dates" | "ressources" | "execution" | "evolution";
export type CleIndicateur =
  | "sansPredecesseur" | "sansSuccesseur" | "leads" | "lags" | "liensFD" | "contraintesDures" | "margeElevee" | "margeNegative" | "dureesLongues" | "datesInvalides" | "sansRessource"
  | "coherenceCritique" | "critiques" | "demarragesManquants" | "duesNonAchevees" | "cpli" | "bei" | "adherence" | "spi" | "robustesse" | "nouvelles" | "supprimees" | "retardJalons" | "variationTaches";

export const LIBELLES_FAMILLE: Record<FamilleIndicateur, string> = { logique: "Logique", contraintes: "Contraintes", marges: "Marges", durees: "Durées", dates: "Dates", ressources: "Ressources", execution: "Exécution", evolution: "Évolution" };
export const LIBELLES_STATUT_INDICATEUR: Record<StatutIndicateur, string> = { conforme: "Conforme", vigilance: "Vigilance", alerte: "Alerte", nonMesure: "Non mesuré" };

export type FormatIndicateur = "part" | "ratio" | "jours" | "nombre";

/** Dates d'état des deux versions, telles que l'étude les tient (lues, ou corrigées). */
export interface DatesEtat { m: Instant | null; m1: Instant | null }

/** Valeur d'un indicateur pour une version. */
export interface Mesure {
  /** Part entre 0 et 1, ratio, jours ou nombre, selon l'indicateur. */
  valeur: number;
  numerateur: number | null;
  denominateur: number | null;
  /** Valeur prête à afficher : « 12,5 % », « 0,92 », « 8,0 j (2 / 5 jalons) ». */
  texte: string;
}

export interface Indicateur {
  cle: CleIndicateur;
  libelle: string;
  famille: FamilleIndicateur;
  /** Référence normative : « DCMA #1 », « AACE 53R-06 »… */
  reference: string;
  /** Nature de la valeur : part entre 0 et 1 écrite en pourcentage, ratio, jours ouvrés, nombre. */
  format: FormatIndicateur;
  /** Valeur de M-1 ; null : non mesurée, ou indicateur sans valeur pour M-1 (exécution, évolution). */
  m1: Mesure | null;
  /** Valeur de M ; null : non mesurée. */
  m: Mesure | null;
  /** Seuil en clair, tiré des paramètres : « ≤ 5 % ». */
  seuil: string;
  /** Statut de M. */
  statut: StatutIndicateur;
  /** Raison pour laquelle M n'est pas mesuré ; null s'il l'est. */
  motif: string | null;
  commentaire: string;
  /** Clés des tâches de M en défaut, dans l'ordre du planning. */
  taches: string[];
  /** Points retirés au score quand M est hors seuil ; 0 : hors score. */
  penalite: number;
  /** M est mesuré et hors seuil : la pénalité s'applique (R-score). */
  horsSeuil: boolean;
  /** Sens favorable d'une variation de la valeur, pour la tendance ; null : sans sens. */
  favorable: "hausse" | "baisse" | null;
}

export type Indicateurs = Indicateur[];

const DEPASSEMENT = 1.5;
const TOLERANCE = 0.05;

/** Règle de statut d'un indicateur : le seuil vient toujours d'un paramètre. */
type Regle =
  | { genre: "max" | "tolerance" | "jalons" | "variation"; seuil: string }
  | { genre: "min"; seuil: string; part: number }
  | { genre: "fourchette"; min: string; max: string }
  | { genre: "aucune" };

interface Definition {
  cle: CleIndicateur;
  libelle: string;
  famille: FamilleIndicateur;
  reference: string;
  commentaire: string;
  penalite: number;
  regle: Regle;
  format: FormatIndicateur;
}

const DEFINITIONS_INDICATEURS: Definition[] = [
  { cle: "sansPredecesseur", libelle: "Activités sans prédécesseur", famille: "logique", reference: "DCMA #1", commentaire: "Hors première activité du réseau, à justifier.", penalite: 5, regle: { genre: "max", seuil: "dcma.logique" }, format: "part" },
  { cle: "sansSuccesseur", libelle: "Activités sans successeur", famille: "logique", reference: "DCMA #1", commentaire: "Successeurs déduits des prédécesseurs ; hors dernière activité du réseau, à justifier.", penalite: 5, regle: { genre: "max", seuil: "dcma.logique" }, format: "part" },
  { cle: "leads", libelle: "Leads (liens à décalage négatif)", famille: "logique", reference: "DCMA #2", commentaire: "Part des liens des activités non récapitulatives dont le décalage est négatif.", penalite: 5, regle: { genre: "max", seuil: "dcma.leads" }, format: "part" },
  { cle: "lags", libelle: "Lags (liens à décalage positif)", famille: "logique", reference: "DCMA #3", commentaire: "Part des liens dont le décalage dépasse le seuil de lag.", penalite: 5, regle: { genre: "max", seuil: "dcma.lags" }, format: "part" },
  { cle: "liensFD", libelle: "Liens fin-début", famille: "logique", reference: "DCMA #4", commentaire: "Part des liens de type fin-début.", penalite: 5, regle: { genre: "min", seuil: "dcma.liensFD", part: 0.9 }, format: "part" },
  { cle: "contraintesDures", libelle: "Contraintes dures", famille: "contraintes", reference: "DCMA #5", commentaire: "Doit commencer le, doit finir le, début ou fin impératifs : elles brisent la logique du réseau.", penalite: 5, regle: { genre: "max", seuil: "dcma.contraintesDures" }, format: "part" },
  { cle: "margeElevee", libelle: "Marge totale élevée", famille: "marges", reference: "DCMA #6", commentaire: "Marge totale au-delà du seuil : logique incomplète probable.", penalite: 5, regle: { genre: "max", seuil: "dcma.margeEleveePart" }, format: "part" },
  { cle: "margeNegative", libelle: "Marge totale négative", famille: "marges", reference: "DCMA #7", commentaire: "Une marge négative signale une date imposée que le réseau ne tient pas.", penalite: 10, regle: { genre: "tolerance", seuil: "dcma.margeNegative" }, format: "part" },
  { cle: "coherenceCritique", libelle: "Cohérence critique / marge", famille: "marges", reference: "DCMA #12", commentaire: "Activités non terminées dont l'indicateur critique contredit la marge totale.", penalite: 5, regle: { genre: "tolerance", seuil: "dcma.coherenceCritique" }, format: "part" },
  { cle: "critiques", libelle: "Activités critiques", famille: "marges", reference: "Indicatif", commentaire: "Sous la fourchette, le réseau est lâche ; au-dessus, il est trop rigide. Hors périmètre DCMA.", penalite: 5, regle: { genre: "fourchette", min: "dcma.critiquesMin", max: "dcma.critiquesMax" }, format: "part" },
  { cle: "dureesLongues", libelle: "Durées longues", famille: "durees", reference: "DCMA #8", commentaire: "Durée au-delà du seuil : manque de détail.", penalite: 5, regle: { genre: "max", seuil: "dcma.dureesLongues" }, format: "part" },
  { cle: "datesInvalides", libelle: "Dates invalides", famille: "dates", reference: "DCMA #9", commentaire: "Dates réelles après la date d'état, avancement sans début réel, activité à 100 % sans fin réelle, fin réelle avant 100 %, avancement supérieur à 100 %.", penalite: 5, regle: { genre: "tolerance", seuil: "dcma.datesInvalides" }, format: "part" },
  { cle: "demarragesManquants", libelle: "Démarrages manquants", famille: "dates", reference: "AACE 53R-06", commentaire: "Activités dont le début est passé à la date d'état, sans avancement ni début réel.", penalite: 5, regle: { genre: "max", seuil: "dcma.demarragesManquants" }, format: "part" },
  { cle: "sansRessource", libelle: "Activités sans ressource", famille: "ressources", reference: "DCMA #10", commentaire: "Prérequis de tout suivi de charge.", penalite: 5, regle: { genre: "tolerance", seuil: "dcma.sansRessource" }, format: "part" },
  { cle: "duesNonAchevees", libelle: "Activités dues non achevées", famille: "execution", reference: "DCMA #11", commentaire: "Activités que M-1 prévoyait finies à la date d'état de M et qui ne le sont pas ; une activité due supprimée compte comme non achevée. Hors score : complément du BEI.", penalite: 0, regle: { genre: "max", seuil: "dcma.duesNonAchevees" }, format: "part" },
  { cle: "cpli", libelle: "CPLI (Critical Path Length Index)", famille: "execution", reference: "DCMA #13", commentaire: "Formule et date de fin de référence à valider.", penalite: 0, regle: { genre: "aucune" }, format: "ratio" },
  { cle: "bei", libelle: "BEI (Baseline Execution Index, référence M-1)", famille: "execution", reference: "DCMA #14", commentaire: "Faute de référence enregistrée, la référence est le planning M-1.", penalite: 10, regle: { genre: "min", seuil: "aace.bei", part: 0.95 }, format: "ratio" },
  { cle: "adherence", libelle: "Adhérence au planning", famille: "execution", reference: "AACE 53R-06", commentaire: "Démarrages faits dans la fenêtre autour du début prévu par M-1, parmi ceux que M-1 prévoyait avant la date d'état de M.", penalite: 10, regle: { genre: "min", seuil: "aace.adherence", part: 0.9 }, format: "part" },
  { cle: "spi", libelle: "SPI (Schedule Performance Index)", famille: "execution", reference: "EVM", commentaire: "Données de valeur acquise requises.", penalite: 0, regle: { genre: "aucune" }, format: "ratio" },
  { cle: "robustesse", libelle: "Robustesse des fins", famille: "evolution", reference: "AACE 53R-06", commentaire: "Part des activités communes dont la fin n'a pas reculé ; une avance compte comme robuste.", penalite: 10, regle: { genre: "min", seuil: "aace.robustesse", part: 0.95 }, format: "part" },
  { cle: "nouvelles", libelle: "Nouvelles activités", famille: "evolution", reference: "AACE 53R-06", commentaire: "Au-delà du seuil : périmètre instable.", penalite: 5, regle: { genre: "max", seuil: "aace.nouvelles" }, format: "part" },
  { cle: "supprimees", libelle: "Activités supprimées", famille: "evolution", reference: "AACE 53R-06", commentaire: "Disparitions à justifier.", penalite: 5, regle: { genre: "max", seuil: "aace.supprimees" }, format: "part" },
  { cle: "retardJalons", libelle: "Retard moyen des jalons glissés", famille: "evolution", reference: "AACE 53R-06", commentaire: "Moyenne, en jours ouvrés, sur les seuls jalons dont la fin a reculé.", penalite: 10, regle: { genre: "jalons", seuil: "aace.jalons" }, format: "jours" },
  { cle: "variationTaches", libelle: "Nombre d'activités", famille: "evolution", reference: "—", commentaire: "Une variation au-delà du seuil alerte sur le périmètre.", penalite: 0, regle: { genre: "variation", seuil: "ecarts.variationTaches" }, format: "nombre" },
];

/** Valeur comparable d'un seuil : un pourcentage saisi en points devient une part. */
const part = (parametres: Parametres, cle: string): number => valeur(parametres, cle) / 100;
/** Seuil d'une règle, dans l'unité de la valeur de l'indicateur. */
const seuilDe = (cle: string, format: FormatIndicateur, parametres: Parametres): number => (format === "part" ? part(parametres, cle) : valeur(parametres, cle));
const ecrire = (v: number, format: FormatIndicateur): string => (format === "part" ? pourcent(v) : format === "ratio" ? nombre(v, 2) : format === "jours" ? jours(v, 1) : nombre(v));
/** Seuil en pourcentage, sans décimale inutile : « 5 % », « 2,5 % ». */
const ecrireSeuil = (v: number, format: FormatIndicateur): string => (format === "part" ? pourcent(v, Number.isInteger(Math.round(v * 1e6) / 1e4) ? 0 : 1) : format === "jours" ? jours(v, Number.isInteger(v) ? 0 : 1) : ecrire(v, format));

/** Seuil d'un indicateur en clair, tiré des paramètres (R-seuils). */
function texteSeuil(d: Definition, parametres: Parametres): string {
  const r = d.regle;
  switch (r.genre) {
    case "max":
    case "jalons": return `≤ ${ecrireSeuil(seuilDe(r.seuil, d.format, parametres), d.format)}`;
    case "tolerance": { const s = seuilDe(r.seuil, d.format, parametres); return `${s === 0 ? "=" : "≤"} ${ecrireSeuil(s, d.format)}`; }
    case "min": return `≥ ${ecrireSeuil(seuilDe(r.seuil, d.format, parametres), d.format)}`;
    case "fourchette": return `${ecrireSeuil(part(parametres, r.min), "part")} à ${ecrireSeuil(part(parametres, r.max), "part")}`;
    case "variation": return `stable à ± ${ecrireSeuil(part(parametres, r.seuil), "part")}`;
    case "aucune": return "—";
  }
}

/** Statut d'une valeur mesurée et dépassement de son seuil : les deux lisent le même paramètre (R-seuils). `v` : valeur de l'indicateur, ou variation relative pour la règle « variation ». */
function juger(d: Definition, v: number, parametres: Parametres): { statut: StatutIndicateur; horsSeuil: boolean } {
  const r = d.regle;
  switch (r.genre) {
    case "max": { const s = seuilDe(r.seuil, d.format, parametres); return { statut: v <= s ? "conforme" : v <= s * DEPASSEMENT ? "vigilance" : "alerte", horsSeuil: v > s }; }
    case "tolerance": { const s = seuilDe(r.seuil, d.format, parametres); return { statut: v <= s ? "conforme" : v <= s + TOLERANCE ? "vigilance" : "alerte", horsSeuil: v > s }; }
    case "min": { const s = seuilDe(r.seuil, d.format, parametres); return { statut: v >= s ? "conforme" : v >= s * r.part ? "vigilance" : "alerte", horsSeuil: v < s }; }
    case "fourchette": { const dedans = v >= part(parametres, r.min) && v <= part(parametres, r.max); return { statut: dedans ? "conforme" : "vigilance", horsSeuil: !dedans }; }
    // Jalons : aucun retard est conforme, un retard moyen jusqu'au seuil est en vigilance sans pénalité.
    case "jalons": { const s = seuilDe(r.seuil, d.format, parametres); return { statut: v === 0 ? "conforme" : v <= s ? "vigilance" : "alerte", horsSeuil: v > s }; }
    case "variation": { const dedans = Math.abs(v) <= part(parametres, r.seuil); return { statut: dedans ? "conforme" : "vigilance", horsSeuil: !dedans }; }
    case "aucune": return { statut: "nonMesure", horsSeuil: false };
  }
}

/** Mesure brute : numérateur, dénominateur, tâches en défaut ; ou la raison pour laquelle elle manque. */
type Brut = { numerateur: number; denominateur: number; taches: string[] } | string;

const SANS_TACHE = "Aucune activité non récapitulative.";
const SANS_LIEN = "Aucun lien entre les activités.";
const SANS_MARGE = "Marge totale absente du planning.";
const SANS_DATE_ETAT = "Date d'état absente.";
const SANS_M1 = "Version de comparaison absente.";

/** Part des tâches d'une population qui répondent au défaut ; `motif` si la population est vide. */
function compter(population: TacheAnalyse[], enDefaut: (t: TacheAnalyse) => boolean, motif: string): Brut {
  if (!population.length) return motif;
  const taches = population.filter(enDefaut);
  return { numerateur: taches.length, denominateur: population.length, taches: taches.map((t) => t.cle) };
}

/** Une tâche compte une fois, quel que soit le nombre de ses anomalies de date. */
function dateInvalide(t: TacheAnalyse, dateEtat: Instant): boolean {
  const avancement = t.avancement ?? 0;
  return (t.debutReel !== null && t.debutReel > dateEtat) || (t.finReel !== null && t.finReel > dateEtat) || (avancement > 0 && t.debutReel === null) || (avancement >= 100 && t.finReel === null) || (t.finReel !== null && avancement < 100) || avancement > 100;
}

type CleStructure = "sansPredecesseur" | "sansSuccesseur" | "leads" | "lags" | "liensFD" | "contraintesDures" | "margeElevee" | "margeNegative" | "coherenceCritique" | "critiques" | "dureesLongues" | "datesInvalides" | "demarragesManquants" | "sansRessource";

/** Indicateurs de structure d'une version, à sa date d'état (R-population : tâches non récapitulatives). */
function structure(pa: PlanningAnalyse, dateEtat: Instant | null, parametres: Parametres): Record<CleStructure, Brut> {
  const taches = pa.taches.filter((t) => !t.recap);
  const liens = taches.flatMap((t) => t.liens.map((l) => ({ tache: t.cle, lien: l })));
  /** Part des liens qui répondent au défaut ; les tâches en défaut sont celles qui les portent. */
  const compterLiens = (enDefaut: (decalage: number, type: string) => boolean): Brut => {
    if (!taches.length) return SANS_TACHE;
    if (!liens.length) return SANS_LIEN;
    const defauts = liens.filter(({ lien }) => enDefaut(lien.decalage, lien.type));
    return { numerateur: defauts.length, denominateur: liens.length, taches: [...new Set(defauts.map((d) => d.tache))] };
  };
  const lagJours = valeur(parametres, "dcma.lagJours");
  const margeElevee = valeur(parametres, "dcma.margeElevee");
  const dureeLongue = valeur(parametres, "dcma.dureeLongue");
  const avecMarge = taches.some((t) => t.margeTotale !== null);
  const marge = (enDefaut: (marge: number) => boolean): Brut => (avecMarge ? compter(taches, (t) => t.margeTotale !== null && enDefaut(t.margeTotale), SANS_TACHE) : taches.length ? SANS_MARGE : SANS_TACHE);
  // Cohérence : tâches non terminées dont le planning donne à la fois l'indicateur critique et la marge.
  const jugeables = taches.filter((t) => t.critiqueDonne && t.margeTotale !== null && (t.avancement ?? 0) < 100);
  const liensFD = compterLiens((_, type) => type !== "FD");
  return {
    // Un prédécesseur connu hors du planning relie la tâche.
    sansPredecesseur: compter(taches, (t) => t.liens.length === 0 && !t.liensExternes.length, SANS_TACHE),
    sansSuccesseur: compter(taches, (t) => t.successeurs.length === 0, SANS_TACHE),
    leads: compterLiens((decalage) => decalage < 0),
    lags: compterLiens((decalage) => decalage > lagJours),
    // La valeur est la part de liens fin-début ; les tâches en défaut portent un lien d'un autre type.
    liensFD: typeof liensFD === "string" ? liensFD : { ...liensFD, numerateur: liensFD.denominateur - liensFD.numerateur },
    contraintesDures: compter(taches, (t) => t.contrainteDure, SANS_TACHE),
    margeElevee: marge((m) => m > margeElevee),
    margeNegative: marge((m) => m < 0),
    coherenceCritique: !taches.length ? SANS_TACHE : !avecMarge ? SANS_MARGE : !taches.some((t) => t.critiqueDonne) ? "Le planning ne donne pas l'indicateur critique." : compter(jugeables, (t) => t.critique !== (t.margeTotale! <= 0), "Aucune activité non terminée à juger."),
    critiques: taches.some((t) => t.critique !== null) ? compter(taches, (t) => t.critique === true, SANS_TACHE) : taches.length ? "Le planning ne donne ni l'indicateur critique ni la marge totale." : SANS_TACHE,
    dureesLongues: compter(taches, (t) => t.duree !== null && t.duree > dureeLongue, SANS_TACHE),
    datesInvalides: dateEtat === null ? SANS_DATE_ETAT : compter(taches, (t) => dateInvalide(t, dateEtat), SANS_TACHE),
    demarragesManquants: dateEtat === null ? SANS_DATE_ETAT : compter(taches.filter((t) => t.debut !== null && t.debut <= dateEtat), (t) => (t.avancement ?? 0) === 0 && t.debutReel === null, "Aucune activité dont le début est passé à la date d'état."),
    sansRessource: compter(taches, (t) => t.ressources === null, SANS_TACHE),
  };
}

type CleSuivi = "duesNonAchevees" | "bei" | "adherence" | "robustesse" | "nouvelles" | "supprimees";

/** Indicateurs d'exécution et d'évolution, de M-1 à M ; la valeur du BEI et de la robustesse est la part des tâches sans défaut. */
function suivi(paM: PlanningAnalyse, paM1: PlanningAnalyse, comparaison: Comparaison, dateEtat: Instant | null, parametres: Parametres): Record<CleSuivi, Brut> {
  const fenetre = valeur(parametres, "aace.fenetre");
  const c = comparaison.compteurs;
  // Tâches que M-1 prévoyait finies à la date d'état de M ; achevées : présentes dans M, à 100 %.
  const dues = dateEtat === null ? [] : paM1.taches.filter((t) => !t.recap && t.fin !== null && t.fin <= dateEtat);
  const nonAchevees = dues.filter((t) => (paM.index.get(t.cle)?.avancement ?? 0) < 100);
  const execution = (numerateur: number): Brut => (dateEtat === null ? SANS_DATE_ETAT : !dues.length ? "Aucune activité due à la date d'état de M." : { numerateur, denominateur: dues.length, taches: nonAchevees.filter((t) => paM.index.has(t.cle)).map((t) => t.cle) });
  // Démarrages que M-1 prévoyait avant la date d'état de M ; conformes : début réel de M dans la fenêtre autour du début de M-1.
  const attendus = dateEtat === null ? [] : paM.taches.filter((t) => { const avant = paM1.index.get(t.cle); return !t.recap && avant !== undefined && avant.debut !== null && avant.debut <= dateEtat; });
  const horsFenetre = attendus.filter((t) => t.debutReel === null || Math.abs(ecartOuvres(paM1.index.get(t.cle)!.debut!, t.debutReel)) > fenetre);
  // Tâches communes, non récapitulatives des deux côtés, dont les deux fins sont datées.
  const communes = comparaison.lignes.filter((l) => !l.recap && l.retard !== null && paM1.index.get(l.cle)?.recap === false);
  const reculees = communes.filter((l) => l.retard! > 0);
  const nouvelles = comparaison.lignes.filter((l) => !l.recap && l.statut === "nouvelle");
  return {
    duesNonAchevees: execution(nonAchevees.length),
    bei: execution(dues.length - nonAchevees.length),
    adherence: dateEtat === null ? SANS_DATE_ETAT : !attendus.length ? "Aucun démarrage prévu par M-1 avant la date d'état de M." : { numerateur: attendus.length - horsFenetre.length, denominateur: attendus.length, taches: horsFenetre.map((t) => t.cle) },
    robustesse: !communes.length ? "Aucune activité commune aux deux versions avec une fin datée." : { numerateur: communes.length - reculees.length, denominateur: communes.length, taches: reculees.map((l) => l.cle) },
    nouvelles: c.tachesM ? { numerateur: c.nouvelles, denominateur: c.tachesM, taches: nouvelles.map((l) => l.cle) } : SANS_TACHE,
    // Les tâches supprimées ne sont plus dans M : aucune à montrer.
    supprimees: c.tachesM1 ? { numerateur: c.supprimees, denominateur: c.tachesM1, taches: [] } : "Aucune activité non récapitulative dans M-1.",
  };
}

const mesure = (b: Brut, format: FormatIndicateur): Mesure | null => (typeof b === "string" ? null : { valeur: b.numerateur / b.denominateur, numerateur: b.numerateur, denominateur: b.denominateur, texte: ecrire(b.numerateur / b.denominateur, format) });

/** Indicateurs de M, avec leur valeur dans M-1 quand ils en ont une ; sans M-1, l'exécution et l'évolution ne sont pas mesurées. */
export function mesurer(m: PlanningLu, m1: PlanningLu | null, dates: DatesEtat, parametres: Parametres): Indicateurs {
  const paM = analyser(m);
  const paM1 = m1 ? analyser(m1) : null;
  const comparaison = m1 ? comparer(m, m1, parametres) : null;
  const structureM = structure(paM, dates.m, parametres);
  const structureM1 = paM1 ? structure(paM1, dates.m1, parametres) : null;
  const suiviM = paM1 && comparaison ? suivi(paM, paM1, comparaison, dates.m, parametres) : null;

  return DEFINITIONS_INDICATEURS.map((d): Indicateur => {
    const commun = { cle: d.cle, libelle: d.libelle, famille: d.famille, reference: d.reference, format: d.format, seuil: texteSeuil(d, parametres), commentaire: d.commentaire, penalite: d.penalite };
    const sens = d.regle.genre === "min" ? "hausse" : d.regle.genre === "max" || d.regle.genre === "tolerance" || d.regle.genre === "jalons" ? "baisse" : null;
    const nonMesure = (motif: string, mesureM1: Mesure | null = null): Indicateur => ({ ...commun, m1: mesureM1, m: null, statut: "nonMesure", motif, taches: [], horsSeuil: false, favorable: sens });
    const mesureDe = (b: Brut, mesureM1: Mesure | null, valeurM = mesure(b, d.format)): Indicateur => (typeof b === "string" ? nonMesure(b, mesureM1) : { ...commun, m1: mesureM1, m: valeurM, ...juger(d, valeurM!.valeur, parametres), motif: null, taches: b.taches, favorable: sens });

    if (d.cle === "cpli") return nonMesure("Non calculé : méthode à valider.");
    if (d.cle === "spi") return nonMesure("Non calculé : données de valeur acquise requises.");
    if (d.cle in structureM) return mesureDe(structureM[d.cle as CleStructure], structureM1 ? mesure(structureM1[d.cle as CleStructure], d.format) : null);
    if (!suiviM || !comparaison) return nonMesure(SANS_M1);
    const c = comparaison.compteurs;
    if (d.cle === "retardJalons") {
      if (!c.jalons) return nonMesure("Aucun jalon commun aux deux versions.");
      const glisses = comparaison.lignes.filter((l) => !l.recap && l.statut !== "nouvelle" && l.impactJalon !== null);
      const moyenne = glisses.length ? glisses.reduce((s, l) => s + l.impactJalon!, 0) / glisses.length : 0;
      return { ...commun, m1: null, m: { valeur: moyenne, numerateur: c.jalonsGlisses, denominateur: c.jalons, texte: `${ecrire(moyenne, "jours")} (${nombre(c.jalonsGlisses)} / ${nombre(c.jalons)} jalons)` }, ...juger(d, moyenne, parametres), motif: null, taches: glisses.map((l) => l.cle), favorable: sens };
    }
    if (d.cle === "variationTaches") {
      const m1Mesure: Mesure = { valeur: c.tachesM1, numerateur: null, denominateur: null, texte: nombre(c.tachesM1) };
      if (!c.tachesM1) return nonMesure("Aucune activité non récapitulative dans M-1.", m1Mesure);
      return { ...commun, m1: m1Mesure, m: { valeur: c.tachesM, numerateur: c.tachesM - c.tachesM1, denominateur: c.tachesM1, texte: nombre(c.tachesM) }, ...juger(d, (c.tachesM - c.tachesM1) / c.tachesM1, parametres), motif: null, taches: [], favorable: sens };
    }
    return mesureDe(suiviM[d.cle as CleSuivi], null);
  });
}

/** Indicateur d'une liste par sa clé ; une clé absente est une erreur de code. */
export function indicateur(indicateurs: Indicateurs, cle: CleIndicateur): Indicateur {
  const trouve = indicateurs.find((i) => i.cle === cle);
  if (!trouve) throw new Error(`Indicateur absent de la liste : « ${cle} ».`);
  return trouve;
}

/** Indicateurs non mesurés de M, à signaler sans pénalité (A15). */
export const nonMesures = (indicateurs: Indicateurs): Indicateur[] => indicateurs.filter((i) => i.statut === "nonMesure");

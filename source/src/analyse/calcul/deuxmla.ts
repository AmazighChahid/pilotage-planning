// Revue 2MLA : fenêtre d'une séance et période des tâches (R-fenetre), lignes de la revue, réponses proposées et ce qui les fonde (R-adherence, R-robustesse), tâches nouvelles (R-nouvelle-2mla), avancement et évolution des tâches depuis la version précédente, reprise de la séance précédente et saisies gardées (R-saisie), bilan (R-taux-2mla, R-cause-serie), Pareto, suivi des taux, voyants, re-prévisions, colonnes ajoutées (R-colonnes-2mla), causes et fiche par défaut.
import { JOUR, type ChampSource, type Instant, type PlanningLu, type Valeur } from "../../types";
import type { Cause, CouleurVoyant, Criticite, DateJugee, FicheSynthese, JugementDate, JugementsRevue, LigneRevue, Parametres, Periode, RaisonJugement, RealiseRevue, Reponse, Seance2MLA, Voyant } from "../types";
import { comparer, type LigneComparaison } from "./comparaison";
import { ecartOuvres } from "./ouvres";
import { valeur } from "./parametres";
import { analyser, type PlanningAnalyse, type TacheAnalyse } from "./taches";

// ─────────────────────────────────────────────────────────────── Fenêtre et périodes

/** Fenêtre d'une séance et périmètre de sa revue : les champs de même nom d'une séance, qui peut donc être passée telle quelle. Le périmètre est la clé d'une récapitulative (sa branche du WBS) ou un champ écrit « champ=valeur » ; null : tout le planning. */
export type FenetreSeance = Pick<Seance2MLA, "date" | "precedente" | "horizon" | "perimetre">;

const jour = (instant: Instant): number => Math.floor(instant / JOUR);
// Vrai si la date tombe du jour `de` au jour `a`, bornes comprises.
const dans = (date: Instant | null, de: Instant, a: Instant): boolean => date !== null && jour(date) >= jour(de) && jour(date) <= jour(a);

// Même quantième `mois` plus tard ; le dernier jour du mois si le quantième n'y existe pas.
function ajouterMois(instant: Instant, mois: number): Instant {
  const d = new Date(instant);
  const dernier = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + mois + 1, 0)).getUTCDate();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + mois, Math.min(d.getUTCDate(), dernier), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
}

/** R-fenetre : fenêtre d'une séance d'après la date de la réunion ; la période 1 part de la réunion précédente, 15 jours avant à défaut (H7) ; la période 2 finit 2 mois après la réunion. */
export function fenetreSeance(date: Instant, precedente: Instant | null, parametres: Parametres, perimetre: string | null = null): FenetreSeance {
  return { date, precedente: precedente ?? date - valeur(parametres, "2mla.periodePrecedente") * JOUR, horizon: ajouterMois(date, valeur(parametres, "2mla.horizon")), perimetre };
}

/** R-fenetre : période d'une tâche, qui entre dans la fenêtre par son début ou par sa fin ; null hors fenêtre. */
export function periodeTache(debut: Instant | null, fin: Instant | null, dates: FenetreSeance): Periode | null {
  const p1 = dans(debut, dates.precedente, dates.date) || dans(fin, dates.precedente, dates.date);
  const p2 = dans(debut, dates.date, dates.horizon) || dans(fin, dates.date, dates.horizon);
  return p1 && p2 ? "1,2" : p2 ? "2" : p1 ? "1" : null;
}

// ─────────────────────────────────────────────────────────────── Lignes de la revue

const ORDRE_PERIODES: Periode[] = ["1", "1,2", "2"];
const enPeriode1 = (l: LigneRevue): boolean => l.periode !== "2";
const enPeriode2 = (l: LigneRevue): boolean => l.periode !== "1";

/** Lignes triées par période (1, puis 1,2, puis 2), WBS, début. */
export function trierRevue(lignes: LigneRevue[]): LigneRevue[] {
  return [...lignes].sort((a, b) => ORDRE_PERIODES.indexOf(a.periode) - ORDRE_PERIODES.indexOf(b.periode) || a.wbs.localeCompare(b.wbs, "fr", { numeric: true }) || (a.debut ?? Infinity) - (b.debut ?? Infinity));
}

// A63 : tâches d'un périmètre, branche du WBS ou valeur d'un champ.
function dansPerimetre(pa: PlanningAnalyse, perimetre: string | null): (t: TacheAnalyse) => boolean {
  if (perimetre === null) return () => true;
  if (pa.index.has(perimetre)) {
    return (t) => {
      for (let p = t.parent; p !== null; p = pa.index.get(p)?.parent ?? null) if (p === perimetre) return true;
      return false;
    };
  }
  const coupe = perimetre.indexOf("=");
  if (coupe < 0) throw new Error(`Périmètre « ${perimetre} » : ni la clé d'une activité du planning « ${pa.planning.fichier} », ni un champ écrit « champ=valeur ».`);
  const champ = perimetre.slice(0, coupe);
  const attendue = perimetre.slice(coupe + 1);
  return (t) => String(t.source.champs[champ] ?? "") === attendue;
}

// Réponse d'après le jugement de chaque date de la période ; null si aucune date n'y tombe ou si l'une ne peut pas être jugée.
function reponse(jugements: (boolean | null)[]): Reponse | null {
  if (!jugements.length || jugements.includes(null)) return null;
  return jugements.every(Boolean) ? "oui" : "non";
}

// Jugement d'une date contre sa référence : une raison l'emporte sur la comparaison, « sansReel » rend la date non tenue, les autres la laissent sans jugement.
function jugement(date: DateJugee, reference: Instant | null, comparee: Instant | null, tolerance: number, raison: RaisonJugement | null): JugementDate {
  const ecart = reference === null || comparee === null ? null : ecartOuvres(reference, comparee);
  return { date, reference, comparee, ecart, tenue: raison === "sansReel" ? false : raison !== null || ecart === null ? null : ecart <= tolerance, raison };
}

// R-adherence : chaque date de la période 1 est tenue si sa date réelle ne dépasse pas, tolérance comprise, la date prévue à la version précédente ; une date sans réel n'est pas tenue. R-robustesse : chaque date de la période 2 est maintenue si elle n'a pas reculé de plus que la tolérance.
function juger(t: TacheAnalyse, avant: TacheAnalyse | undefined, dates: FenetreSeance, tolerance: number, reelles: boolean): JugementsRevue {
  const couples = [{ date: "debut" as const, prevue: t.debut, reelle: t.debutReel, reference: avant?.debut ?? null }, { date: "fin" as const, prevue: t.fin, reelle: t.finReel, reference: avant?.fin ?? null }];
  // Sans référence, rien à juger : la tâche manque à la version précédente, ou seulement cette date.
  const sansReference: RaisonJugement = avant ? "dateAbsente" : "tacheAbsente";
  const adherence = couples.filter((c) => dans(c.prevue, dates.precedente, dates.date)).map((c) => jugement(c.date, c.reference, c.reelle, tolerance, c.reference === null ? sansReference : !reelles ? "sansReelles" : c.reelle === null ? "sansReel" : null));
  const robustesse = couples.filter((c) => dans(c.prevue, dates.date, dates.horizon)).map((c) => jugement(c.date, c.reference, c.prevue, tolerance, c.reference === null ? sansReference : null));
  return { tolerance, adherence, robustesse };
}

export type EtatAvancement = "terminee" | "enCours" | "nonCommencee";

/** État d'avancement d'une tâche de la revue : terminée à 100 % ou avec une fin réelle (comme l'écran Écarts), en cours si elle a commencé, non commencée sinon. */
export function etatAvancement(r: RealiseRevue): EtatAvancement {
  if ((r.avancement ?? 0) >= 100 || r.finReel !== null) return "terminee";
  return r.debutReel !== null || (r.avancement ?? 0) > 0 ? "enCours" : "nonCommencee";
}

/** A53, A54, A56, A68 : lignes de la revue d'une séance. Tâches actives et non récapitulatives de `m` dans la fenêtre et le périmètre ; réponses proposées d'après `m1`, la version de la séance précédente (aucune sans elle) ; une tâche absente de `m1` est nouvelle, sans proposition (R-nouvelle-2mla) ; re-prévisions et commentaire repris de la séance précédente par clé, signalés dans `repris`. */
export function seance(m: PlanningLu, m1: PlanningLu | null, dates: FenetreSeance, precedente: Seance2MLA | null, parametres: Parametres): LigneRevue[] {
  const pa = analyser(m);
  const avant = m1 ? analyser(m1) : null;
  const tolerance = valeur(parametres, "2mla.tolerance");
  const retenue = dansPerimetre(pa, dates.perimetre);
  // Un planning sans date réelle (tableau Excel) ne permet pas de juger l'adhérence.
  const reelles = m.champs.some((c) => c.id === "debutReel" || c.id === "finReel");
  const anciennes = new Map((precedente?.lignes ?? []).map((l) => [l.cle, l]));
  const lignes: LigneRevue[] = [];
  for (const t of pa.taches) {
    const p = t.recap || t.inactive || !retenue(t) ? null : periodeTache(t.debut, t.fin, dates);
    if (p === null) continue;
    const jugements = juger(t, avant?.index.get(t.cle), dates, tolerance, reelles);
    const propose = { adherence: reponse(jugements.adherence.map((j) => j.tenue)), robustesse: reponse(jugements.robustesse.map((j) => j.tenue)) };
    const ancienne = anciennes.get(t.cle);
    const reprise = { reprevisionDebut: ancienne?.reprevisionDebut ?? null, reprevisionFin: ancienne?.reprevisionFin ?? null, commentaire: ancienne?.commentaire || null };
    const wbs = t.parent === null ? "" : pa.index.get(t.parent)?.nom ?? "";
    const realise = { avancement: t.avancement, debutReel: t.debutReel, finReel: t.finReel };
    // R-nouvelle-2mla : le champ n'est posé que sur une tâche nouvelle ; sans version précédente, aucune ne l'est.
    const nouvelle = avant !== null && !avant.index.has(t.cle) ? { nouvelle: true } : {};
    lignes.push({ cle: t.cle, periode: p, nom: t.nom, wbs, debut: t.debut, fin: t.fin, propose, adherence: propose.adherence, robustesse: propose.robustesse, cause: null, reprevisionDebut: reprise.reprevisionDebut, reprevisionFin: reprise.reprevisionFin, commentaire: "", commentairePrecedent: reprise.commentaire ?? "", repris: Object.entries(reprise).filter(([, v]) => v !== null).map(([champ]) => champ), criticite: null, revue: false, jugements, realise, ...nouvelle });
  }
  return trierRevue(lignes);
}

/** Évolution des tâches de la revue depuis la version précédente, lue dans la comparaison de l'écran Écarts (A23, A24). */
export interface EvolutionSeance {
  /** Ligne de comparaison de chaque tâche de M, par clé. */
  parCle: Map<string, LigneComparaison>;
  /** Tâches de `m1` absentes de `m`, actives et non récapitulatives, qui tombaient dans la fenêtre et le périmètre par leurs dates d'avant : hors de la revue et des taux. */
  supprimees: { ligne: LigneComparaison; periode: Periode }[];
}

/** Évolution des tâches d'une séance : `m` la version revue, `m1` la version précédente. */
export function evolutionSeance(m: PlanningLu, m1: PlanningLu, dates: FenetreSeance, parametres: Parametres): EvolutionSeance {
  const comparaison = comparer(m, m1, parametres);
  const avant = analyser(m1);
  // Une branche du WBS née dans M n'a aucune tâche supprimée.
  const retenue = dates.perimetre !== null && !dates.perimetre.includes("=") && !avant.index.has(dates.perimetre) ? () => false : dansPerimetre(avant, dates.perimetre);
  const supprimees = comparaison.lignes.filter((l) => l.statut === "supprimee" && !l.recap && !l.inactive && retenue(avant.index.get(l.cle)!)).flatMap((ligne) => {
    const periode = periodeTache(ligne.debutM1, ligne.finM1, dates);
    return periode === null ? [] : [{ ligne, periode }];
  });
  return { parCle: new Map(comparaison.lignes.filter((l) => l.statut !== "supprimee").map((l) => [l.cle, l])), supprimees };
}

// ─────────────────────────────────────────────────────────────── Saisies (R-saisie)

type ChampReponse = "adherence" | "robustesse";
type ChampReprevision = "reprevisionDebut" | "reprevisionFin";
/** Ce qui se saisit sur une ligne de la revue ; `fait: undefined` retire la déclaration du titulaire. */
export type SaisieRevue = Partial<Pick<LigneRevue, ChampReponse | ChampReprevision | "cause" | "commentaire" | "criticite" | "revue" | "fait">>;

// « Fait » posé sur une ligne : le champ n'existe que s'il est déclaré.
function avecFait(ligne: LigneRevue, fait: boolean | undefined): LigneRevue {
  const { fait: _fait, ...sans } = ligne;
  return fait === undefined ? sans : { ...sans, fait };
}

/** R-saisie : pose une saisie sur une ligne ; une re-prévision saisie cesse d'être « reprise ». */
export function saisirRevue(ligne: LigneRevue, saisie: SaisieRevue): LigneRevue {
  const posee = { ...ligne, ...saisie, repris: ligne.repris.filter((champ) => champ === "commentaire" || !(champ in saisie)) };
  return "fait" in saisie ? avecFait(posee, saisie.fait) : posee;
}

// Une réponse est saisie si la ligne a été revue en réunion ou si elle s'écarte de la proposition.
const reponseSaisie = (l: LigneRevue, champ: ChampReponse): boolean => l.revue || l[champ] !== l.propose[champ];
const reprevisionSaisie = (l: LigneRevue, champ: ChampReprevision): boolean => l[champ] !== null && !l.repris.includes(champ);
const porteSaisie = (l: LigneRevue): boolean => reponseSaisie(l, "adherence") || reponseSaisie(l, "robustesse") || reprevisionSaisie(l, "reprevisionDebut") || reprevisionSaisie(l, "reprevisionFin") || l.cause !== null || l.criticite !== null || l.commentaire !== "" || l.fait !== undefined;

function garderSaisies(recalculee: LigneRevue, saisie: LigneRevue): LigneRevue {
  const reponseGardee = (champ: ChampReponse): Reponse | null => (reponseSaisie(saisie, champ) ? saisie[champ] : recalculee[champ]);
  const reprevisionGardee = (champ: ChampReprevision): Instant | null => (saisie.repris.includes(champ) ? recalculee[champ] : saisie[champ]);
  return avecFait({ ...recalculee, adherence: reponseGardee("adherence"), robustesse: reponseGardee("robustesse"), reprevisionDebut: reprevisionGardee("reprevisionDebut"), reprevisionFin: reprevisionGardee("reprevisionFin"), cause: saisie.cause, commentaire: saisie.commentaire, criticite: saisie.criticite, revue: saisie.revue, repris: recalculee.repris.filter((champ) => champ === "commentaire" || saisie.repris.includes(champ)) }, saisie.fait);
}

/** R-saisie : après un recalcul (`recalculees`, rendues par `seance`), rien de ce qui est saisi dans `saisies` n'est perdu. Une réponse saisie reste, une réponse restée à la proposition suit la nouvelle proposition ; cause, commentaire, criticité, revue, « fait » et re-prévisions saisies restent ; une ligne sortie de la fenêtre reste si elle porte une saisie ; « nouvelle » suit le recalcul. */
export function reprendreSaisies(recalculees: LigneRevue[], saisies: LigneRevue[]): LigneRevue[] {
  const avant = new Map(saisies.map((l) => [l.cle, l]));
  const presentes = new Set(recalculees.map((l) => l.cle));
  const fusionnees = recalculees.map((l) => {
    const saisie = avant.get(l.cle);
    return saisie ? garderSaisies(l, saisie) : l;
  });
  return trierRevue([...fusionnees, ...saisies.filter((l) => !presentes.has(l.cle) && porteSaisie(l))]);
}

// ─────────────────────────────────────────────────────────────── Bilan

/** Taux d'adhérence ou de robustesse et sa fraction (R-taux-2mla). */
export interface TauxSeance {
  /** Tâches de la période. */
  taches: number;
  oui: number;
  non: number;
  na: number;
  aRenseigner: number;
  /** Dénominateur : tâches de la période − « N/A ». */
  comptees: number;
  /** oui / comptees ; null : rien à compter. */
  taux: number | null;
}

export interface NonParCause { cause: string; adherence: number; robustesse: number; occurrence: number }
export interface NonParCriticite { criticite: Criticite | null; adherence: number; robustesse: number }

export interface BilanSeance {
  adherence: TauxSeance;
  robustesse: TauxSeance;
  /** Causes des « non », par occurrence décroissante. */
  causes: NonParCause[];
  /** « Non » sans cause : ils comptent dans les taux, leur cause reste à donner. */
  sansCause: number;
  /** Critique, sous-critique, pas critique, puis sans criticité. */
  criticites: NonParCriticite[];
  /** Tâches nouvelles écartées des taux, des causes et des criticités (R-nouvelle-2mla). */
  nouvelles: number;
}

function taux(lignes: LigneRevue[], champ: ChampReponse): TauxSeance {
  const nombre = (r: Reponse | null): number => lignes.filter((l) => l[champ] === r).length;
  const comptees = lignes.length - nombre("na");
  return { taches: lignes.length, oui: nombre("oui"), non: nombre("non"), na: nombre("na"), aRenseigner: nombre(null), comptees, taux: comptees ? nombre("oui") / comptees : null };
}

const CRITICITES: (Criticite | null)[] = ["critique", "sous-critique", "pas-critique", null];

/** A58, A68 : bilan d'une séance. R-taux-2mla : taux = « oui » / (tâches de la période − « N/A »), tout « non » compte ; R-cause-serie : seuls les « non » portent une cause, les suivantes d'une série sont « N/A » ; R-nouvelle-2mla : une tâche nouvelle ne compte nulle part, même avec une réponse saisie. */
export function bilanSeance(s: Seance2MLA): BilanSeance {
  const comptees = s.lignes.filter((l) => !l.nouvelle);
  const periode1 = comptees.filter(enPeriode1);
  const periode2 = comptees.filter(enPeriode2);
  const nonAdherence = periode1.filter((l) => l.adherence === "non");
  const nonRobustesse = periode2.filter((l) => l.robustesse === "non");
  const nons = [...nonAdherence, ...nonRobustesse];
  const codes = [...new Set(nons.map((l) => l.cause).filter((c): c is string => c !== null))];
  const causes = codes.map((cause) => {
    const adherence = nonAdherence.filter((l) => l.cause === cause).length;
    const robustesse = nonRobustesse.filter((l) => l.cause === cause).length;
    return { cause, adherence, robustesse, occurrence: adherence + robustesse };
  });
  causes.sort((a, b) => b.occurrence - a.occurrence || a.cause.localeCompare(b.cause, "fr"));
  return { adherence: taux(periode1, "adherence"), robustesse: taux(periode2, "robustesse"), causes, sansCause: nons.filter((l) => l.cause === null).length, criticites: CRITICITES.map((criticite) => ({ criticite, adherence: nonAdherence.filter((l) => l.criticite === criticite).length, robustesse: nonRobustesse.filter((l) => l.criticite === criticite).length })), nouvelles: s.lignes.length - comptees.length };
}

// ─────────────────────────────────────────────────────────────── Pareto et suivi

export interface Pareto {
  /** Séances cumulées, dans l'ordre du temps. */
  seances: { id: string; date: Instant }[];
  /** Par occurrence décroissante ; `parSeance` suit l'ordre des séances, `cumul` est la part cumulée de 0 à 1, `depasse` dit que l'occurrence dépasse la jauge. */
  causes: { cause: string; parSeance: number[]; occurrence: number; cumul: number; depasse: boolean }[];
  total: number;
  jauge: number;
}

/** A59 : Pareto des causes sur les séances, avec la jauge ; `nombre` ne garde que les séances les plus récentes. */
export function pareto(seances: Seance2MLA[], jauge: number, nombre = seances.length): Pareto {
  const gardees = [...seances].sort((a, b) => a.date - b.date).slice(-nombre);
  const bilans = gardees.map(bilanSeance);
  const codes = [...new Set(bilans.flatMap((b) => b.causes.map((c) => c.cause)))];
  const lignes = codes.map((cause) => {
    const parSeance = bilans.map((b) => b.causes.find((c) => c.cause === cause)?.occurrence ?? 0);
    return { cause, parSeance, occurrence: parSeance.reduce((a, b) => a + b, 0) };
  });
  lignes.sort((a, b) => b.occurrence - a.occurrence || a.cause.localeCompare(b.cause, "fr"));
  const total = lignes.reduce((somme, l) => somme + l.occurrence, 0);
  let cumul = 0;
  return { seances: gardees.map((s) => ({ id: s.id, date: s.date })), causes: lignes.map((l) => ({ ...l, cumul: (cumul += l.occurrence) / total, depasse: l.occurrence > jauge })), total, jauge };
}

export interface PointSuivi { id: string; date: Instant; adherence: TauxSeance; robustesse: TauxSeance }

/** A61 : taux d'adhérence et de robustesse de chaque séance, dans l'ordre du temps. */
export function suiviTaux(seances: Seance2MLA[]): PointSuivi[] {
  return [...seances].sort((a, b) => a.date - b.date).map((s) => {
    const bilan = bilanSeance(s);
    return { id: s.id, date: s.date, adherence: bilan.adherence, robustesse: bilan.robustesse };
  });
}

// ─────────────────────────────────────────────────────────────── Voyants, re-prévisions

export const REGLES_VOYANTS: Record<Voyant, { libelle: string; vert: string; jaune: string; rouge: string }> = {
  donnees: { libelle: "Qualité données planning", vert: "Mise à jour de 1 mois au plus, périmètre complet, détail de rang 3", jaune: "Mise à jour entre 1 et 2 mois, ou détail manquant sur plusieurs sujets", rouge: "Mise à jour de plus de 2 mois, ou périmètre incomplet, ou détail insuffisant" },
  preparation: { libelle: "Préparation", vert: "Support transmis 3 jours avant ou plus, retour préparé avant la réunion", jaune: "Support transmis 1 à 2 jours avant, retour partiel", rouge: "Support transmis le jour même, peu ou pas de préparation" },
  participation: { libelle: "Participation", vert: "Représentants techniques du titulaire et du projet, chef de projet", jaune: "Représentants techniques ou projet manquants", rouge: "Ni représentant technique ni représentant projet" },
  revue: { libelle: "Revue de 100 % des activités", vert: "95 % des activités revues ou plus", jaune: "70 à 95 % des activités revues", rouge: "Moins de 70 % des activités revues" },
  compteRendu: { libelle: "Compte rendu transmis", vert: "À J+2", jaune: "De J+3 à J+4", rouge: "Après J+4" },
};

/** Voyant « Qualité données planning » d'après l'âge de la date d'état à la réunion : vert jusqu'à 1 mois, jaune jusqu'à 2 mois, rouge au-delà ; null sans date d'état. */
export function voyantDonnees(dateEtat: Instant | null, reunion: Instant): CouleurVoyant | null {
  if (dateEtat === null) return null;
  return jour(reunion) <= jour(ajouterMois(dateEtat, 1)) ? "vert" : jour(reunion) <= jour(ajouterMois(dateEtat, 2)) ? "jaune" : "rouge";
}

const parSeuils = (mesure: number, vert: number, jaune: number): CouleurVoyant => (mesure >= vert ? "vert" : mesure >= jaune ? "jaune" : "rouge");

/** Couleur de chaque voyant d'une séance : celle posée à la main l'emporte (R-saisie) ; sinon l'outil déduit Qualité données, Préparation, Revue et Compte rendu, chacun sans couleur quand sa donnée manque ; Participation reste à la saisie ; `dateEtat` est celle de la version revue. */
export function voyantsSeance(s: Seance2MLA, dateEtat: Instant | null): Record<Voyant, CouleurVoyant | null> {
  const { voyants, supportTransmis, compteRenduTransmis } = s.fiche;
  const revues = s.lignes.filter((l) => l.revue).length;
  return {
    donnees: voyants.donnees ?? voyantDonnees(dateEtat, s.date),
    // Support transmis 3 jours avant la réunion ou plus : vert ; 1 à 2 jours : jaune ; le jour même ou après : rouge.
    preparation: voyants.preparation ?? (supportTransmis === null ? null : parSeuils(jour(s.date) - jour(supportTransmis), 3, 1)),
    participation: voyants.participation,
    // 95 % des lignes revues ou plus : vert ; 70 % ou plus : jaune ; moins : rouge ; aucune ligne revue : pas de couleur.
    revue: voyants.revue ?? (revues ? parSeuils(revues / s.lignes.length, 0.95, 0.7) : null),
    // Compte rendu transmis à J+2 au plus : vert ; à J+3 ou J+4 : jaune ; au-delà : rouge.
    compteRendu: voyants.compteRendu ?? (compteRenduTransmis === null ? null : parSeuils(jour(s.date) - jour(compteRenduTransmis), -2, -4)),
  };
}

export interface Reprevision {
  cle: string;
  nom: string;
  wbs: string;
  debut: Instant | null;
  fin: Instant | null;
  /** null : pas de re-prévision de cette date, ou la même que le planning. */
  reprevisionDebut: Instant | null;
  reprevisionFin: Instant | null;
  /** Jours ouvrés du planning à la re-prévision. */
  ecartDebut: number | null;
  ecartFin: number | null;
}

/** A62 : re-prévisions de la séance qui diffèrent du planning, à y reporter, dans l'ordre de la revue. */
export function reprevisions(s: Seance2MLA): Reprevision[] {
  const aReporter = (reprevision: Instant | null, planning: Instant | null): Instant | null => (reprevision !== null && (planning === null || jour(reprevision) !== jour(planning)) ? reprevision : null);
  const ecart = (planning: Instant | null, reprevision: Instant | null): number | null => (planning === null || reprevision === null ? null : ecartOuvres(planning, reprevision));
  return s.lignes.flatMap((l) => {
    const reprevisionDebut = aReporter(l.reprevisionDebut, l.debut);
    const reprevisionFin = aReporter(l.reprevisionFin, l.fin);
    if (reprevisionDebut === null && reprevisionFin === null) return [];
    return [{ cle: l.cle, nom: l.nom, wbs: l.wbs, debut: l.debut, fin: l.fin, reprevisionDebut, reprevisionFin, ecartDebut: ecart(l.debut, reprevisionDebut), ecartFin: ecart(l.fin, reprevisionFin) }];
  });
}

// ─────────────────────────────────────────────────────────────── Colonnes ajoutées (R-colonnes-2mla)

/** Colonne ajoutable à la revue et au fichier de préparation : un champ calculé, ou « champ:<id> » pour un champ du planning. */
export interface ColonneRevue { id: string; libelle: string; type: "texte" | "nombre" | "date" | "oui-non" }

/** Colonnes ajoutées d'une étude qui n'en a pas choisi (H17). */
export const COLONNES_DEFAUT_2MLA: string[] = ["avancement", "terminee"];

const PREFIXE_CHAMP = "champ:";

// Champs calculés pour chaque tâche, dans l'ordre de la liste offerte.
const COLONNES_CALCULEES: (ColonneRevue & { lire: (t: TacheAnalyse) => Valeur })[] = [
  { id: "avancement", libelle: "Avancement", type: "nombre", lire: (t) => t.avancement },
  // H17 : terminée = fin réelle ou 100 %, comme l'état d'avancement de la revue.
  { id: "terminee", libelle: "Terminée", type: "oui-non", lire: (t) => etatAvancement(t) === "terminee" },
  { id: "debutReel", libelle: "Début réel", type: "date", lire: (t) => t.debutReel },
  { id: "finReel", libelle: "Fin réelle", type: "date", lire: (t) => t.finReel },
  { id: "duree", libelle: "Durée (j ouvrés)", type: "nombre", lire: (t) => t.duree },
  { id: "margeTotale", libelle: "Marge totale (j ouvrés)", type: "nombre", lire: (t) => t.margeTotale },
  { id: "critique", libelle: "Critique", type: "oui-non", lire: (t) => t.critique },
  { id: "ressources", libelle: "Ressources", type: "texte", lire: (t) => t.ressources },
];

const TYPES_CHAMP: Record<ChampSource["type"], ColonneRevue["type"]> = { texte: "texte", nombre: "nombre", duree: "nombre", date: "date", indicateur: "oui-non" };

/** A70 : colonnes offertes pour la revue : les champs calculés, puis chaque champ du planning qu'ils ne reprennent pas déjà. */
export function colonnesDisponibles(planning: PlanningLu): ColonneRevue[] {
  const calculees = COLONNES_CALCULEES.map(({ id, libelle, type }) => ({ id, libelle, type }));
  const champs = planning.champs.filter((c) => !calculees.some((x) => x.id === c.id)).map((c) => ({ id: `${PREFIXE_CHAMP}${c.id}`, libelle: c.titre, type: TYPES_CHAMP[c.type] }));
  return [...calculees, ...champs];
}

/** A70, R-colonnes-2mla : valeurs des colonnes pour chaque tâche du planning (récapitulatives comprises), par clé, dans l'ordre de `colonnes` ; une date est un Instant ; un champ absent du planning est vide ; un identifiant inconnu est une erreur qui le nomme. */
export function valeursColonnes(planning: PlanningLu, colonnes: string[]): Map<string, (string | number | boolean | null)[]> {
  const lecteurs = colonnes.map((id): ((t: TacheAnalyse) => Valeur) => {
    if (id.startsWith(PREFIXE_CHAMP)) return (t) => t.source.champs[id.slice(PREFIXE_CHAMP.length)] ?? null;
    const calculee = COLONNES_CALCULEES.find((c) => c.id === id);
    if (!calculee) throw new Error(`Colonne 2MLA « ${id} » inconnue : ni un champ calculé (${COLONNES_CALCULEES.map((c) => c.id).join(", ")}), ni « ${PREFIXE_CHAMP}<champ du planning> ».`);
    return calculee.lire;
  });
  return new Map(analyser(planning).taches.map((t) => [t.cle, lecteurs.map((lire) => lire(t))]));
}

// ─────────────────────────────────────────────────────────────── Valeurs par défaut d'une étude

export const CAUSES_DEFAUT: Cause[] = [
  { code: "Priorité/Stratégie", description: "Changement de stratégie ou de priorité (problème de charge, criticité)" },
  { code: "Ressources", description: "Non disponibilité des ressources (études, montage etc.) prévues" },
  { code: "Qualité", description: "Problème de qualité, FNC" },
  { code: "Aléa Technique Etudes", description: "Aléa technique, problème de faisabilité, point dur" },
  { code: "Convergence Technique", description: "Convergence sur une solution technique (ex : entre le donneur d'ordre et le titulaire)" },
  { code: "Contractuel", description: "Convergence commerciale" },
  { code: "Données d'entrée", description: "Retard de transmission des données d'entrée ou changement d'exigence technique" },
  { code: "Interfaces", description: "Manque d'interfaces internes ou externes" },
  { code: "Validation", description: "Retard de validation/traitement de dossiers, prise en compte de commentaires, etc." },
  { code: "Qualification", description: "" },
  { code: "Aléa Technique Appro/Fab", description: "Problèmes de fabrication, préfabrication, etc." },
  { code: "Logistique", description: "Non disponibilité de zones de stockage, transport, non disponibilité de matériel/composants" },
  { code: "Aléa Technique Montage", description: "" },
  { code: "Dispo site", description: "Non disponibilité des systèmes support, des zones, co-activité" },
  { code: "Essais", description: "Reprise d'essais, etc." },
  { code: "Planning", description: "Erreur de planification et consolidation des données (manque de retour sous-traitant, etc.)" },
  { code: "Cause non définie", description: "Retard sans pouvoir déterminer clairement la cause" },
  { code: "Autorité", description: "Retard de validation par l'organisme habilité ou l'autorité de contrôle, présence aux points d'arrêt, …" },
  { code: "Force Majeure", description: "Force majeure (COVID, …)" },
];

/** Fiche synthèse d'une nouvelle séance : tout est à saisir. */
export function ficheVide(): FicheSynthese {
  return { perimetre: "", participants: "", priorites: "", difficultes: "", succes: "", jalonsCles: "", voyants: { donnees: null, preparation: null, participation: null, revue: null, compteRendu: null }, supportTransmis: null, compteRenduTransmis: null };
}

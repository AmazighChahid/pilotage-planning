// Évolution du chemin d'une cible entre M-1 et M (onglet « ecart M_M-1 ») : verdict et point de divergence, comparaison de chaque tâche, type d'écart principal et deltas (R-ecart-chemin), bilan chiffré, suivi de l'ancien chemin dans M.
import type { Instant, LienLu } from "../../types";
import type { Chemin } from "./chemins";
import { ecart, lienAmont } from "./liens";
import { valeur } from "./parametres";
import { analyser, type PlanningAnalyse, type TacheAnalyse } from "./taches";

/** Type d'écart principal d'une tâche du chemin, dans l'ordre des priorités du classeur. */
export type TypeEcart = "ajout-lien" | "nouvelle" | "suppression-lien" | "constante" | "duree" | "pilotant" | "contrainte" | "calendrier" | "decalage";
export type VerdictEvolution = "inchange" | "evolue" | "cible-absente-m" | "cible-absente-m1" | "sans-m1";
export interface RefTache { cle: string; nom: string }

/** Une tâche du chemin de M comparée à elle-même dans M-1 ; les écarts sont en jours ouvrés, positifs pour un recul ou un allongement. */
export interface LigneEvolution {
  cle: string;
  nom: string;
  /** Absente de M-1. */
  nouvelle: boolean;
  debutM: Instant | null;
  finM: Instant | null;
  debutM1: Instant | null;
  finM1: Instant | null;
  dureeM: number | null;
  dureeM1: number | null;
  liensM: LienLu[];
  liensM1: LienLu[];
  contrainteM: Instant | null;
  contrainteM1: Instant | null;
  /** Prédécesseur que suit le chemin en M, et celui que suivait la même tâche en M-1 (nom de M-1). */
  pilotantM: RefTache | null;
  pilotantM1: RefTache | null;
  /** Décalage du lien pilotant. */
  decalageM: number | null;
  decalageM1: number | null;
  pilotantChange: boolean;
  /** Le pilotant de M n'était pas un prédécesseur de la tâche en M-1. */
  lienAjoute: boolean;
  /** Le pilotant de M-1 n'est plus un prédécesseur de la tâche en M. */
  lienSupprime: boolean;
  type: TypeEcart;
  /** Variation de la durée ; pour une tâche nouvelle, sa durée. */
  deltaDuree: number;
  /** Variation du décalage du lien pilotant ; 0 si un des deux manque. */
  deltaDecalage: number;
  /** Ce que ni la durée ni le décalage n'expliquent : variation de l'étendue de la tâche et de son écart au pilotant, au-delà de la tolérance ; 0 si le pilotant change. */
  deltaCalendrier: number;
  contrainte: "inchangee" | "nouvelle" | "supprimee" | "decalee";
  deltaContrainte: number;
  /** Déplacement du début quand le pilotant change ; null sinon. */
  deltaDebutPilotant: number | null;
  deltaDebut: number | null;
  deltaFin: number | null;
}

export interface Divergence {
  /** Rang, dans les deux chemins, de la première tâche qui diffère (0 : la cible). */
  rang: number;
  /** Dernière tâche commune : celle dont le pilotant change. */
  tache: RefTache;
  pilotantM: RefTache | null;
  pilotantM1: RefTache | null;
}

/** Quantification des écarts, de la cible jusqu'à la tâche qui change de pilotant (tout le chemin sans évolution). */
export interface BilanEvolution {
  /** Tâches comptées. */
  taches: number;
  duree: number;
  decalage: number;
  calendrier: number;
  contrainte: number;
  /** Déplacement du début de la tâche qui change de pilotant ; 0 sans évolution. */
  debutPilotant: number;
  /** Écart expliqué : somme des cinq. */
  total: number;
  /** Glissement de la fin de la cible, à rapprocher du total. */
  glissementFin: number | null;
}

/** Tâche de l'ancien chemin, à partir de la divergence, suivie dans M. */
export interface TacheAncienChemin {
  cle: string;
  nom: string;
  debutM1: Instant | null;
  finM1: Instant | null;
  dureeM1: number | null;
  /** Faux : la tâche n'existe plus dans M. */
  presenteM: boolean;
  /** Son pilotant dans M. */
  pilotantM: RefTache | null;
  debutM: Instant | null;
  finM: Instant | null;
  deltaFin: number | null;
}

export interface EvolutionChemin {
  verdict: VerdictEvolution;
  divergence: Divergence | null;
  /** Une ligne par tâche du chemin de M ; vide sans M-1. */
  lignes: LigneEvolution[];
  /** null si la cible manque à l'une des deux versions. */
  bilan: BilanEvolution | null;
  /** Vide sans évolution. */
  ancienChemin: TacheAncienChemin[];
}

const ref = (t: TacheAnalyse): RefTache => ({ cle: t.cle, nom: t.nom });

function contrainte(t: TacheAnalyse, t1: TacheAnalyse): Pick<LigneEvolution, "contrainte" | "deltaContrainte"> {
  const jours = ecart(t1.dateContrainte, t.dateContrainte);
  if (jours !== null) return { contrainte: jours === 0 ? "inchangee" : "decalee", deltaContrainte: jours };
  return { contrainte: t.dateContrainte !== null ? "nouvelle" : t1.dateContrainte !== null ? "supprimee" : "inchangee", deltaContrainte: 0 };
}

function comparer(paM: PlanningAnalyse, paM1: PlanningAnalyse, t: TacheAnalyse, tolerance: number): LigneEvolution {
  const t1 = paM1.index.get(t.cle) ?? null;
  const lM = lienAmont(paM, t);
  const lM1 = t1 ? lienAmont(paM1, t1) : null;
  const pM = lM ? paM.index.get(lM.de)! : null;
  const pM1 = lM1 ? paM1.index.get(lM1.de)! : null;
  const pilotantChange = lM?.de !== lM1?.de;
  const commun = { cle: t.cle, nom: t.nom, debutM: t.debut, finM: t.fin, dureeM: t.duree, liensM: t.liens, contrainteM: t.dateContrainte, pilotantM: pM && ref(pM), decalageM: lM?.decalage ?? null, pilotantChange, lienAjoute: pilotantChange && lM !== null && !t1?.liens.some((l) => l.de === lM.de) };
  // Tâche nouvelle : sa durée s'ajoute au chemin ; un jalon nouveau y ajoute son écart au pilotant.
  if (!t1) return { ...commun, nouvelle: true, debutM1: null, finM1: null, dureeM1: null, liensM1: [], contrainteM1: null, pilotantM1: null, decalageM1: null, lienSupprime: false, type: "nouvelle", deltaDuree: t.duree ?? 0, deltaDecalage: 0, deltaCalendrier: t.duree === 0 && pM ? ecart(pM.fin, t.debut) ?? 0 : 0, contrainte: "inchangee", deltaContrainte: 0, deltaDebutPilotant: null, deltaDebut: null, deltaFin: null };

  const lienSupprime = pilotantChange && lM1 !== null && !t.liens.some((l) => l.de === lM1.de);
  const variationDuree = (t.duree ?? 0) - (t1.duree ?? 0);
  const deltaDecalage = lM && lM1 ? lM.decalage - lM1.decalage : 0;
  const deltaDebut = ecart(t1.debut, t.debut);
  const c = contrainte(t, t1);
  const sousTolerance = (jours: number): number => (Math.abs(jours) < tolerance ? 0 : jours);
  // Dans la tâche : variation de son étendue que sa durée n'explique pas.
  const dans = (ecart(t.debut, t.fin) ?? 0) - (ecart(t1.debut, t1.fin) ?? 0) - variationDuree;
  // Avant la tâche : variation de son écart au pilotant que le décalage n'explique pas ; à une origine, déplacement du début que la date de contrainte n'explique pas.
  const avant = pM && pM1 ? (ecart(pM.fin, t.debut) ?? 0) - (ecart(pM1.fin, t1.debut) ?? 0) - deltaDecalage : (deltaDebut ?? 0) - c.deltaContrainte;
  const deltaCalendrier = pilotantChange ? 0 : sousTolerance(dans) + sousTolerance(avant);

  // R-ecart-chemin : premier cas vrai, dans l'ordre du classeur.
  let type: TypeEcart = "decalage";
  if (pilotantChange && !lienSupprime && commun.lienAjoute) type = "ajout-lien";
  else if (lienSupprime) type = "suppression-lien";
  else if (c.contrainte === "inchangee" && deltaDecalage === 0 && deltaCalendrier === 0 && variationDuree === 0 && !pilotantChange) type = "constante";
  else if (variationDuree !== 0) type = "duree";
  else if (pilotantChange) type = "pilotant";
  else if (c.contrainte !== "inchangee") type = "contrainte";
  else if (deltaCalendrier !== 0) type = "calendrier";

  return { ...commun, nouvelle: false, debutM1: t1.debut, finM1: t1.fin, dureeM1: t1.duree, liensM1: t1.liens, contrainteM1: t1.dateContrainte, pilotantM1: pM1 && ref(pM1), decalageM1: lM1?.decalage ?? null, lienSupprime, type, deltaDuree: variationDuree, deltaDecalage, deltaCalendrier, ...c, deltaDebutPilotant: pilotantChange ? deltaDebut : null, deltaDebut, deltaFin: ecart(t1.fin, t.fin) };
}

/** A34 : évolution du chemin de la cible, de M-1 (`m1`) à M (`m`) ; la tolérance de calendrier est celle des paramètres de `m`. Sans M-1, ou cible absente d'une version : le verdict le dit. */
export function evolutionChemin(m: Chemin, m1: Chemin | null): EvolutionChemin {
  const sans = (verdict: VerdictEvolution, lignes: LigneEvolution[] = []): EvolutionChemin => ({ verdict, divergence: null, lignes, bilan: null, ancienChemin: [] });
  if (!m.trouvee) return sans("cible-absente-m");
  if (!m1) return sans("sans-m1");
  const paM = analyser(m.planning);
  const paM1 = analyser(m1.planning);
  const tolerance = valeur(m.parametres, "chemins.calendrier");
  const lignes = m.taches.map((t) => comparer(paM, paM1, paM.index.get(t.cle)!, tolerance));
  if (!m1.trouvee) return sans("cible-absente-m1", lignes);

  // Les deux chemins partent de la cible : la première différence est au rang 1 ou plus loin.
  let rang = 0;
  while (rang < Math.max(m.taches.length, m1.taches.length) && m.taches[rang]?.cle === m1.taches[rang]?.cle) rang++;
  const evolue = rang < Math.max(m.taches.length, m1.taches.length);
  const refChemin = (t: { cle: string; nom: string } | undefined): RefTache | null => (t ? { cle: t.cle, nom: t.nom } : null);
  const divergence: Divergence | null = evolue ? { rang, tache: refChemin(m.taches[rang - 1])!, pilotantM: refChemin(m.taches[rang]), pilotantM1: refChemin(m1.taches[rang]) } : null;

  const comptees = lignes.slice(0, evolue ? rang : lignes.length);
  const somme = (valeurDe: (l: LigneEvolution) => number): number => comptees.reduce((total, l) => total + valeurDe(l), 0);
  const parts = { duree: somme((l) => l.deltaDuree), decalage: somme((l) => l.deltaDecalage), calendrier: somme((l) => l.deltaCalendrier), contrainte: somme((l) => l.deltaContrainte), debutPilotant: somme((l) => l.deltaDebutPilotant ?? 0) };
  const bilan: BilanEvolution = { taches: comptees.length, ...parts, total: parts.duree + parts.decalage + parts.calendrier + parts.contrainte + parts.debutPilotant, glissementFin: lignes[0].deltaFin };

  const ancienChemin: TacheAncienChemin[] = evolue ? m1.taches.slice(rang).map((a) => {
    const t = paM.index.get(a.cle);
    const pilotant = t ? lienAmont(paM, t) : null;
    return { cle: a.cle, nom: a.nom, debutM1: a.debut, finM1: a.fin, dureeM1: a.duree, presenteM: t !== undefined, pilotantM: pilotant ? ref(paM.index.get(pilotant.de)!) : null, debutM: t?.debut ?? null, finM: t?.fin ?? null, deltaFin: t ? ecart(a.fin, t.fin) : null };
  }) : [];

  return { verdict: evolue ? "evolue" : "inchange", divergence, lignes, bilan, ancienChemin };
}

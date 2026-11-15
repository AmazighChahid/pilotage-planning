// Liens d'un planning : date d'entraînement (R-entrainement), prédécesseur pilotant et marge libre des autres liens (R-pilotant), chaîne pilotante jusqu'à l'origine (R-origine), détail des prédécesseurs d'une tâche (A30).
import { JOUR, type Instant, type LienLu, type PlanningLu, type TypeLien } from "../../types";
import { ajouterOuvres, ecartOuvres } from "./ouvres";
import { analyser, type PlanningAnalyse, type TacheAnalyse } from "./taches";

/** Lien d'une tâche vers un prédécesseur, avec ce que le calcul en tire. */
export interface LienAnalyse {
  /** Clé du prédécesseur. */
  de: string;
  type: TypeLien;
  /** Jours ouvrés (H5). */
  decalage: number;
  /** Nom du prédécesseur ; null : il n'est pas dans le planning. */
  nom: string | null;
  /** Date que le lien impose au début de la tâche ; null : prédécesseur absent du planning, inactif ou sans date. */
  entrainement: Instant | null;
  pilotant: boolean;
  /** Jours ouvrés de sa date d'entraînement à celle du pilotant : 0 pour le pilotant ; null sans date d'entraînement. */
  margeLibre: number | null;
}

/** Tâche d'une chaîne pilotante. */
export interface Maillon {
  cle: string;
  nom: string;
  debut: Instant | null;
  fin: Instant | null;
  dateContrainte: Instant | null;
  /** Le début est la date de contrainte : signalement, qui n'arrête pas la chaîne (R-origine). */
  enDateContrainte: boolean;
}

/** Prédécesseur d'une tâche et sa chaîne pilotante amont, lui compris en tête ; chaîne vide s'il n'est pas dans le planning. */
export interface DetailPredecesseur extends LienAnalyse { chaine: Maillon[] }

const memeJour = (a: Instant, b: Instant): boolean => Math.floor(a / JOUR) === Math.floor(b / JOUR);

/** Jours ouvrés de `de` à `a` ; null si une date manque. */
export const ecart = (de: Instant | null, a: Instant | null): number | null => (de === null || a === null ? null : ecartOuvres(de, a));

/** Tâche d'un planning par sa clé ; une clé absente est une erreur, dite avec le planning lu. */
export function tacheDe(pa: PlanningAnalyse, cle: string): TacheAnalyse {
  const t = pa.index.get(cle);
  if (!t) throw new Error(`Activité « ${cle} » absente du planning « ${pa.planning.fichier} » (${pa.taches.length} activités).`);
  return t;
}

/** R-entrainement : FD fin du prédécesseur + décalage ; DD début + décalage ; FF fin + décalage − durée de la tâche ; DF début + décalage − durée de la tâche ; le décalage et la durée se comptent en jours ouvrés. */
export function dateEntrainement(lien: LienLu, tache: TacheAnalyse, predecesseur: TacheAnalyse): Instant | null {
  const depart = lien.type === "FD" || lien.type === "FF" ? predecesseur.fin : predecesseur.debut;
  // Une tâche inactive ne pilote jamais.
  if (depart === null || predecesseur.inactive) return null;
  return ajouterOuvres(depart, lien.type === "FD" || lien.type === "DD" ? lien.decalage : lien.decalage - (tache.duree ?? 0));
}

const memo = new WeakMap<PlanningAnalyse, Map<string, LienAnalyse[]>>();

/** R-pilotant : liens d'une tâche dans l'ordre du planning ; le pilotant est celui dont la date d'entraînement est la plus tardive, le premier à égalité. */
export function liensDe(pa: PlanningAnalyse, tache: TacheAnalyse): LienAnalyse[] {
  const connus = memo.get(pa) ?? new Map<string, LienAnalyse[]>();
  memo.set(pa, connus);
  const deja = connus.get(tache.cle);
  if (deja) return deja;
  const liens: LienAnalyse[] = tache.liens.map((l) => {
    const p = pa.index.get(l.de);
    return { de: l.de, type: l.type, decalage: l.decalage, nom: p?.nom ?? null, entrainement: p ? dateEntrainement(l, tache, p) : null, pilotant: false, margeLibre: null };
  });
  let pilote: LienAnalyse | null = null;
  for (const l of liens) if (l.entrainement !== null && (pilote === null || l.entrainement > pilote.entrainement!)) pilote = l;
  if (pilote) {
    pilote.pilotant = true;
    for (const l of liens) l.margeLibre = ecart(l.entrainement, pilote.entrainement);
  }
  connus.set(tache.cle, liens);
  return liens;
}

/** Vrai si la tâche commence à sa date de contrainte. */
export const enDateContrainte = (t: TacheAnalyse): boolean => t.debut !== null && t.dateContrainte !== null && memeJour(t.debut, t.dateContrainte);

/** R-origine : lien que le chemin suit en amont de la tâche, son pilotant ; null à l'origine, une tâche sans prédécesseur daté. */
export function lienAmont(pa: PlanningAnalyse, tache: TacheAnalyse): LienAnalyse | null {
  return liensDe(pa, tache).find((l) => l.pilotant) ?? null;
}

/** R-origine : chaîne pilotante d'une tâche, elle comprise en tête, jusqu'à une tâche sans prédécesseur ; un début à la date de contrainte ne l'arrête pas ; aucune limite de longueur. */
export function chainePilotante(pa: PlanningAnalyse, depart: TacheAnalyse): TacheAnalyse[] {
  const chaine = [depart];
  const vues = new Set([depart.cle]);
  for (let lien = lienAmont(pa, depart); lien; ) {
    const t = tacheDe(pa, lien.de);
    if (vues.has(t.cle)) throw new Error(`Liens en boucle dans « ${pa.planning.fichier} » : la chaîne pilotante de « ${depart.nom} » (${depart.cle}) repasse par « ${t.nom} » (${t.cle}).`);
    vues.add(t.cle);
    chaine.push(t);
    lien = lienAmont(pa, t);
  }
  return chaine;
}

export const estJalon = (t: TacheAnalyse): boolean => t.jalon || t.duree === 0;

export const maillon = (t: TacheAnalyse): Maillon => ({ cle: t.cle, nom: t.nom, debut: t.debut, fin: t.fin, dateContrainte: t.dateContrainte, enDateContrainte: enDateContrainte(t) });

/** A30 : prédécesseurs d'une tâche, le pilotant d'abord puis par marge libre croissante (sans date d'entraînement : à la fin), chacun avec sa chaîne pilotante amont. */
export function detailPredecesseurs(planning: PlanningLu, cle: string): DetailPredecesseur[] {
  const pa = analyser(planning);
  const liens = liensDe(pa, tacheDe(pa, cle));
  const rang = (l: LienAnalyse): number => (l.pilotant ? -1 : l.margeLibre ?? Infinity);
  return [...liens].sort((a, b) => rang(a) - rang(b)).map((l) => {
    const p = pa.index.get(l.de);
    return { ...l, chaine: p ? chainePilotante(pa, p).map(maillon) : [] };
  });
}

// Prédécesseurs complets : fermeture amont d'une ou plusieurs tâches par tous leurs liens (A35), matrice des liens entre cibles, données du logigramme d'une tâche (A36, H13).
import type { Instant, PlanningLu, TypeLien } from "../../types";
import { estJalon, liensDe, tacheDe } from "./liens";
import { analyser, type PlanningAnalyse, type TacheAnalyse } from "./taches";

export interface PredecesseurAmont {
  cle: string;
  nom: string;
  debut: Instant | null;
  fin: Instant | null;
  /** Nombre de liens jusqu'à la cible, par le plus court. */
  rang: number;
}

export interface Predecesseurs {
  /** Dans l'ordre demandé ; les prédécesseurs sont rangés du plus proche au plus lointain, la cible n'y figure pas. */
  cibles: { cle: string; nom: string; debut: Instant | null; fin: Instant | null; predecesseurs: PredecesseurAmont[] }[];
  /** matrice[i][j] : la cible j est un prédécesseur, direct ou non, de la cible i. */
  matrice: boolean[][];
}

export interface NoeudLogigramme extends PredecesseurAmont {
  jalon: boolean;
  /** Nom de sa récapitulative directe. */
  recap: string | null;
}

export interface AreteLogigramme { de: string; vers: string; type: TypeLien; decalage: number; pilotant: boolean }

export interface Logigramme {
  /** La tâche (rang 0), puis ses prédécesseurs du plus proche au plus lointain. */
  noeuds: NoeudLogigramme[];
  /** Tous les liens entre deux nœuds. */
  aretes: AreteLogigramme[];
  /** Clés des nœuds par rang : rangs[0] ne porte que la tâche. */
  rangs: string[][];
}

// Parcours en largeur de tous les liens amont : la tâche de départ au rang 0, chaque tâche une fois, à son rang le plus court ; un lien vers une tâche absente du planning est ignoré.
function fermetureAmont(pa: PlanningAnalyse, depart: TacheAnalyse): { tache: TacheAnalyse; rang: number }[] {
  const file = [{ tache: depart, rang: 0 }];
  const vues = new Set([depart.cle]);
  for (let i = 0; i < file.length; i++) {
    for (const l of file[i].tache.liens) {
      const p = pa.index.get(l.de);
      if (!p || vues.has(p.cle)) continue;
      vues.add(p.cle);
      file.push({ tache: p, rang: file[i].rang + 1 });
    }
  }
  return file;
}

const amont = (x: { tache: TacheAnalyse; rang: number }): PredecesseurAmont => ({ cle: x.tache.cle, nom: x.tache.nom, debut: x.tache.debut, fin: x.tache.fin, rang: x.rang });

/** A35 : tous les prédécesseurs, directs et indirects, de chaque tâche de la liste, et la matrice des liens entre ces tâches ; une clé absente du planning est une erreur. */
export function predecesseursComplets(planning: PlanningLu, cles: string[]): Predecesseurs {
  const pa = analyser(planning);
  const cibles = cles.map((cle) => {
    const [depart, ...suite] = fermetureAmont(pa, tacheDe(pa, cle));
    return { cle, nom: depart.tache.nom, debut: depart.tache.debut, fin: depart.tache.fin, predecesseurs: suite.map(amont) };
  });
  return { cibles, matrice: cibles.map((c) => cles.map((cle) => c.predecesseurs.some((p) => p.cle === cle))) };
}

/** A36 : la tâche et ses prédécesseurs rangés par rang d'éloignement, avec les liens qui les relient. */
export function logigramme(planning: PlanningLu, cle: string): Logigramme {
  const pa = analyser(planning);
  const fermeture = fermetureAmont(pa, tacheDe(pa, cle));
  const presents = new Set(fermeture.map((x) => x.tache.cle));
  const noeuds = fermeture.map((x) => ({ ...amont(x), jalon: estJalon(x.tache), recap: x.tache.parent === null ? null : pa.index.get(x.tache.parent)?.nom ?? null }));
  const aretes = fermeture.flatMap((x) => liensDe(pa, x.tache).filter((l) => presents.has(l.de)).map((l) => ({ de: l.de, vers: x.tache.cle, type: l.type, decalage: l.decalage, pilotant: l.pilotant })));
  const rangs: string[][] = [];
  for (const n of noeuds) (rangs[n.rang] ??= []).push(n.cle);
  return { noeuds, aretes, rangs };
}

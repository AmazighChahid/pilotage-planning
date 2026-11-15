// Résultats dérivés de l'étude, partagés entre écrans : une entrée par clé, recalculée seulement si M, M-1, les paramètres ou les dépendances changent ; fonction pure, éprouvée sous Node.
import type { Parametres, VersionPlanning } from "../types";
import type { ContexteCalcul } from "./contrat";

export interface Entree {
  m: VersionPlanning | null;
  m1: VersionPlanning | null;
  parametres: Parametres;
  dependances: readonly unknown[];
  valeur: unknown;
  /** Durée du dernier calcul, en millisecondes, tant qu'elle n'est pas portée au journal ; null ensuite. */
  duree: number | null;
}

export type CacheResultats = Map<string, Entree>;

const memes = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

/** Résultat de la clé : celui du cache si rien de ce dont il dépend n'a changé, sinon recalculé et gardé. Une même clé désigne toujours le même calcul. */
export function resultat<T>(cache: CacheResultats, cle: string, contexte: ContexteCalcul, calcul: (contexte: ContexteCalcul) => T, dependances: readonly unknown[] = []): T {
  const connue = cache.get(cle);
  // Le cache range des résultats de tous types : la clé garantit celui-ci.
  if (connue && connue.m === contexte.m && connue.m1 === contexte.m1 && connue.parametres === contexte.parametres && memes(connue.dependances, dependances)) return connue.valeur as T;
  const depart = performance.now();
  const valeur = calcul(contexte);
  cache.set(cle, { m: contexte.m, m1: contexte.m1, parametres: contexte.parametres, dependances, valeur, duree: performance.now() - depart });
  return valeur;
}

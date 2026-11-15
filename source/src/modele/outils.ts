// Outils communs du modèle : identifiant libre, recherche par identifiant, index des tâches, planning figé, nettoyage des éléments supprimés.
import type { DocumentMP, Graphique, PlanningFige, PlanningLu, TacheLue } from "../types";

/** Premier identifiant libre de la forme <prefixe><n>, n à partir de 1. */
export function nouvelId(prefixe: string, existants: Iterable<string>): string {
  const pris = new Set(existants);
  let n = 1;
  while (pris.has(`${prefixe}${n}`)) n++;
  return `${prefixe}${n}`;
}

/** L'entrée d'identifiant `id` ; introuvable : erreur qui nomme ce qui manque. */
export function trouver<T extends { id: string }>(liste: T[], id: string, quoi: string): T {
  const trouve = liste.find((x) => x.id === id);
  if (!trouve) throw new Error(`${quoi} introuvable : ${id}`);
  return trouve;
}

/** Tâches par clé. */
export function indexer(taches: TacheLue[]): Map<string, TacheLue> {
  return new Map(taches.map((t) => [t.cle, t]));
}

/** Photo d'un planning lu, pour un instantané. */
export function figer(planning: PlanningLu): PlanningFige {
  return { dateEtat: planning.dateEtat, taches: planning.taches, champs: planning.champs };
}

/** Planning d'une source à un instantané (le courant par défaut) ; null s'il n'y figure pas. */
export function planningDe(doc: DocumentMP, source: string, instantane = doc.courant): PlanningFige | null {
  return doc.instantanes.find((i) => i.id === instantane)?.plannings[source] ?? null;
}

/** Retire du graphique en cours de modification les éléments et ce qui tient à eux : retouches, liens tracés, objets rattachés. */
export function oublierElements(g: Graphique, ids: Set<string>): void {
  g.elements = g.elements.filter((e) => !ids.has(e.id));
  for (const id of ids) delete g.retouches[id];
  g.liens = g.liens.filter((l) => !ids.has(l.de) && !ids.has(l.vers));
  g.objets = g.objets.filter((o) => o.ancre.type !== "element" || !ids.has(o.ancre.element));
}

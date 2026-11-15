// Sélection des tâches (F09, R-selection) : tâches retenues selon le mode, éléments automatiques créés ou retirés ; un élément lié à la main n'est jamais retiré.
import { produce } from "immer";
import type { DocumentMP, Element, Instant, PlanningFige, Selection, TacheLue } from "../types";
import { estVrai, fiche, repond } from "./champs";
import { natureProposee } from "./gabarits";
import { indexer, nouvelId } from "./outils";

/** Tâches retenues, dans l'ordre du planning ; `source` : nom de la source (champ `source` des conditions). */
export function retenues(planning: PlanningFige, selection: Selection, source: string, dateEtat: Instant | null): TacheLue[] {
  const index = indexer(planning.taches);
  const ficheDe = (t: TacheLue) => fiche(t, { source, index });
  // Mode niveau : les récapitulatives du niveau, plus tous les jalons s'ils sont demandés.
  if (selection.mode === "niveau") return planning.taches.filter((t) => (t.recap && t.niveau === selection.niveau) || (t.jalon && selection.jalons));
  const champ = selection.champ;
  const filtre = selection.filtre;
  const choisies =
    selection.mode === "toutes" ? planning.taches
    : selection.mode === "indicateur" ? planning.taches.filter((t) => champ !== null && estVrai(ficheDe(t)[champ] ?? null))
    : selection.mode === "filtre" ? planning.taches.filter((t) => filtre === null || repond(filtre, ficheDe(t), dateEtat))
    : [];
  // Les jalons ne deviennent des éléments que si la sélection le demande.
  return choisies.filter((t) => !t.jalon || selection.jalons);
}

/** Applique la sélection de la source au planning de l'instantané courant : crée les éléments automatiques manquants, retire les automatiques qui ne répondent plus. */
export function appliquerSelection(doc: DocumentMP, source: string): DocumentMP {
  const src = doc.sources.find((s) => s.id === source);
  const inst = doc.instantanes.find((i) => i.id === doc.courant);
  const planning = inst?.plannings[source];
  if (!src || !inst || !planning) return doc;
  const gardees = new Set(retenues(planning, src.selection, src.nom, inst.date).map((t) => t.cle));
  const elements = doc.graphique.elements.filter((e) => e.source !== source || !e.auto || e.cles.some((c) => gardees.has(c)));
  // Une tâche déjà liée à un élément de sa source, automatique ou non, ou dont l'élément automatique a été supprimé à la main, n'en reçoit pas d'autre.
  const liees = new Set([...elements.filter((e) => e.source === source).flatMap((e) => e.cles), ...src.retirees]);
  const ids = new Set(elements.map((e) => e.id));
  const nouveaux: Element[] = [];
  for (const t of planning.taches) {
    if (!gardees.has(t.cle) || liees.has(t.cle)) continue;
    // Identifiant stable « source:clé » : les retouches d'une tâche qui revient la retrouvent.
    const base = `${source}:${t.cle}`;
    const id = ids.has(base) ? nouvelId(`${base}-`, ids) : base;
    ids.add(id);
    nouveaux.push({ id, source, genre: t.jalon ? "jalon" : "tache", cles: [t.cle], nom: null, court: null, auto: true, nature: natureProposee(t.nom, doc.graphique.natures) });
  }
  if (nouveaux.length === 0 && elements.length === doc.graphique.elements.length) return doc;
  return produce(doc, (d) => {
    d.graphique.elements = [...elements, ...nouveaux];
  });
}

// Document Master plan (F08) : création depuis un gabarit, plannings ajoutés, retirés, renommés, sélection changée.
import { produce } from "immer";
import type { CorrespondanceTableau, DocumentMP, Gabarit, Instant, PlanningLu, Selection } from "../types";
import { formater } from "./dates";
import { appliquerSelection } from "./selection";
import { figer, nouvelId, oublierElements, trouver } from "./outils";

/** Document vide, réglé par le gabarit ; le titre de la page est celui du document. */
export function creerDocument(titre: string, gabarit: Gabarit): DocumentMP {
  const maintenant = Date.now();
  const reglages = structuredClone(gabarit.graphique);
  return {
    version: 1,
    id: crypto.randomUUID(),
    titre,
    cree: maintenant,
    modifie: maintenant,
    sources: [],
    instantanes: [],
    courant: "",
    graphique: { ...reglages, titre: { ...reglages.titre, texte: titre }, elements: [], retouches: {}, nomsCouloirs: {}, objets: [], liens: [] },
  };
}

/** Ajoute un planning : il complète l'instantané courant, ou crée le premier à la date donnée ; puis la sélection crée ses éléments. */
export function ajouterSource(doc: DocumentMP, planning: PlanningLu, options: { nom: string; selection: Selection; correspondance: CorrespondanceTableau | null; date: Instant }): DocumentMP {
  const id = nouvelId("s", doc.sources.map((s) => s.id));
  const suite = produce(doc, (d) => {
    d.sources.push({ id, nom: options.nom, fichier: planning.fichier, format: planning.format, selection: options.selection, retirees: [], correspondance: options.correspondance });
    const courant = d.instantanes.find((i) => i.id === d.courant);
    if (courant) {
      courant.plannings[id] = figer(planning);
      return;
    }
    const inst = nouvelId("i", d.instantanes.map((i) => i.id));
    d.instantanes.push({ id: inst, libelle: formater(options.date, "JJ/MM/AAAA"), date: options.date, importe: Date.now(), plannings: { [id]: figer(planning) } });
    d.courant = inst;
  });
  return appliquerSelection(suite, id);
}

/** Retire un planning : ses éléments (avec retouches, liens tracés, objets rattachés) et ses photos dans tous les instantanés. */
export function retirerSource(doc: DocumentMP, source: string): DocumentMP {
  trouver(doc.sources, source, "Sous-projet");
  return produce(doc, (d) => {
    d.sources = d.sources.filter((s) => s.id !== source);
    for (const i of d.instantanes) delete i.plannings[source];
    oublierElements(d.graphique, new Set(d.graphique.elements.filter((e) => e.source === source).map((e) => e.id)));
  });
}

/** Renomme un planning (nom de son couloir par défaut). */
export function renommerSource(doc: DocumentMP, source: string, nom: string): DocumentMP {
  return produce(doc, (d) => {
    trouver(d.sources, source, "Sous-projet").nom = nom;
  });
}

/** Range les sources dans l'ordre donné ; celles qui n'y figurent pas suivent, dans leur ordre actuel. */
export function ordonnerSources(doc: DocumentMP, ids: string[]): DocumentMP {
  return { ...doc, sources: [...ids.flatMap((id) => doc.sources.filter((s) => s.id === id)), ...doc.sources.filter((s) => !ids.includes(s.id))] };
}

/** Change la sélection des tâches d'un planning et l'applique aussitôt (R-selection) ; un autre mode oublie les éléments retirés à la main. */
export function changerSelection(doc: DocumentMP, source: string, selection: Selection): DocumentMP {
  const suite = produce(doc, (d) => {
    const s = trouver(d.sources, source, "Sous-projet");
    if (s.selection.mode !== selection.mode) s.retirees = [];
    s.selection = selection;
  });
  return appliquerSelection(suite, source);
}

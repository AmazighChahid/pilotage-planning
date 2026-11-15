// Affectation des tâches (F10) : phases créées et liées à la main à leurs tâches par leur clé ; couverture des tâches (R-couverture) ; phases et jalons saisis (F54, R-element-saisi).
import { produce } from "immer";
import type { DocumentMP, Element, Instantane, TacheLue, ValeursSaisies } from "../types";
import { natureProposee } from "./gabarits";
import { appliquerSelection } from "./selection";
import { indexer, nouvelId, oublierElements, planningDe, trouver } from "./outils";

/** Nouvelle phase (ou nouveau jalon, selon `genre`) de la source, liée à aucune tâche, nature proposée d'après son nom ; avec `valeurs`, phase ou jalon saisi, valeurs posées dans toutes les mises à jour (R-saisie-par-mise-a-jour). Son identifiant est celui du dernier élément du document rendu. */
export function creerPhase(doc: DocumentMP, source: string, nom: string, genre: Element["genre"] = "tache", valeurs?: ValeursSaisies): DocumentMP {
  return produce(doc, (d) => {
    const id = nouvelId("p", d.graphique.elements.map((e) => e.id));
    d.graphique.elements.push({ id, source, genre, cles: [], nom, court: null, auto: false, nature: natureProposee(nom, d.graphique.natures), ...(valeurs ? { saisi: true } : {}) });
    if (valeurs) for (const i of d.instantanes) i.saisies = { ...i.saisies, [id]: valeurs };
  });
}

/** Change les valeurs d'une phase ou d'un jalon saisi à la mise à jour affichée seulement (R-saisie-par-mise-a-jour). */
export function saisirValeurs(doc: DocumentMP, element: string, valeurs: ValeursSaisies): DocumentMP {
  return produce(doc, (d) => {
    const i = trouver(d.instantanes, d.courant, "Mise à jour");
    i.saisies = { ...i.saisies, [element]: valeurs };
  });
}

/** Tâches d'un élément à une mise à jour, prises dans l'index de ses tâches ; un élément saisi a une seule tâche, dans aucun planning, faite de ses valeurs (R-element-saisi), ou aucune si la mise à jour ne les a pas. */
export function tachesElement(e: Element, inst: Instantane, index: Map<string, TacheLue>): TacheLue[] {
  if (!e.saisi) return e.cles.flatMap((k) => index.get(k) ?? []);
  const v = inst.saisies?.[e.id];
  return v ? [{ cle: "", numero: null, rang: Number.MAX_SAFE_INTEGER, nom: e.genre === "jalon" ? "Jalon saisi" : "Phase saisie", niveau: 1, parent: null, recap: false, jalon: e.genre === "jalon", debut: v.debut, fin: v.fin, avancement: v.avancement, champs: {}, liens: [] }] : [];
}

/** Change la nature d'un élément (R-nature) ; null = sans nature. */
export function changerNature(doc: DocumentMP, element: string, nature: string | null): DocumentMP {
  return produce(doc, (d) => {
    trouver(d.graphique.elements, element, "Phase ou jalon").nature = nature;
  });
}

/** Lie une tâche à un élément, qui devient lié à la main ; la barre automatique de cette seule tâche cède sa place à la phase. */
export function lier(doc: DocumentMP, element: string, cle: string): DocumentMP {
  return produce(doc, (d) => {
    const e = trouver(d.graphique.elements, element, "Phase ou jalon");
    if (!e.cles.includes(cle)) e.cles.push(cle);
    e.auto = false;
    if (e.genre !== "tache") return;
    d.graphique.elements = d.graphique.elements.filter((x) => !(x.auto && x.genre === "tache" && x.source === e.source && x.cles.length === 1 && x.cles[0] === cle));
  });
}

/** Délie une tâche d'un élément, puis réapplique la sélection de sa source (la tâche peut retrouver sa barre automatique). */
export function delier(doc: DocumentMP, element: string, cle: string): DocumentMP {
  const source = trouver(doc.graphique.elements, element, "Phase ou jalon").source;
  const suite = produce(doc, (d) => {
    const e = trouver(d.graphique.elements, element, "Phase ou jalon");
    e.cles = e.cles.filter((c) => c !== cle);
    e.auto = false;
  });
  return appliquerSelection(suite, source);
}

/** Renomme un élément ; null rend le nom de sa première tâche. `court` : libellé écrit dans la barre, laissé tel quel s'il n'est pas donné. */
export function renommerElement(doc: DocumentMP, element: string, nom: string | null, court?: string | null): DocumentMP {
  return produce(doc, (d) => {
    const e = trouver(d.graphique.elements, element, "Phase ou jalon");
    e.nom = nom;
    if (court !== undefined) e.court = court;
  });
}

/** Supprime un élément avec ses retouches, ses liens tracés et les objets qui lui sont rattachés ; un automatique note ses clés dans `retirees` de sa source, la sélection ne le recrée plus. */
export function supprimerElement(doc: DocumentMP, element: string): DocumentMP {
  const e = trouver(doc.graphique.elements, element, "Phase ou jalon");
  return produce(doc, (d) => {
    oublierElements(d.graphique, new Set([element]));
    if (!e.auto) return;
    const s = trouver(d.sources, e.source, "Sous-projet");
    s.retirees = [...new Set([...s.retirees, ...e.cles])];
  });
}

/** Rétablit l'élément automatique d'une tâche supprimé à la main : la clé quitte `retirees`, puis la sélection de la source s'applique. */
export function retablirElement(doc: DocumentMP, source: string, cle: string): DocumentMP {
  const suite = produce(doc, (d) => {
    const s = trouver(d.sources, source, "Sous-projet");
    s.retirees = s.retirees.filter((c) => c !== cle);
  });
  return appliquerSelection(suite, source);
}

/** Libellé court déduit d'un nom : l'abréviation entre parenthèses, sinon un nom long coupé avant « et ». */
export function libelleCourt(nom: string): string {
  const parentheses = /\(([^)]+)\)/.exec(nom);
  if (parentheses) return parentheses[1];
  const i = nom.indexOf(" et ");
  return nom.length > 18 && i > 0 ? nom.slice(0, i) : nom;
}

/** Éléments liés à chaque clé de tâche, les barres avant les jalons. */
export function liaisons(elements: Element[]): Map<string, Element[]> {
  const parCle = new Map<string, Element[]>();
  for (const e of [...elements.filter((x) => x.genre === "tache"), ...elements.filter((x) => x.genre === "jalon")]) {
    for (const cle of e.cles) parCle.set(cle, [...(parCle.get(cle) ?? []), e]);
  }
  return parCle;
}

/** Élément qui couvre une tâche (R-couverture) : lié à elle, sinon à sa plus proche récapitulative ; null = non couverte. */
export function proprietaire(cle: string, liees: Map<string, Element[]>, index: Map<string, TacheLue>): Element | null {
  for (let k: string | null = cle; k !== null; k = index.get(k)?.parent ?? null) {
    const e = liees.get(k)?.[0];
    if (e) return e;
  }
  return null;
}

/** Par clé de tâche du planning de la source à l'instantané courant, l'identifiant de l'élément qui la couvre ; null = non couverte. */
export function couverture(doc: DocumentMP, source: string): Record<string, string | null> {
  const taches = planningDe(doc, source)?.taches ?? [];
  const index = indexer(taches);
  const liees = liaisons(doc.graphique.elements.filter((e) => e.source === source));
  return Object.fromEntries(taches.map((t) => [t.cle, proprietaire(t.cle, liees, index)?.id ?? null]));
}

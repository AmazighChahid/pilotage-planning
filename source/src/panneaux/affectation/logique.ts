// Logique du panneau d'affectation, sans interface : rattachement de chaque tâche (R-couverture), arbre et numéros WBS, repli, filtre du tableau, noms des éléments, phases créées d'un geste, correspondance exportée (F11).
import { creerPhase, formater, indexer, libelleCourt, liaisons, lier, planningDe, proprietaire, tachesElement } from "../../modele";
import type { DocumentMP, Element, TacheLue, ValeursSaisies } from "../../types";

/** Rattachement d'une tâche : liée à une ou plusieurs phases, héritée de sa récapitulative, couverte par un jalon seulement, ou rien. */
export type Rattachement =
  | { genre: "directe"; elements: Element[] }
  | { genre: "heritee"; element: Element }
  | { genre: "jalon"; element: Element }
  | { genre: "aucun" };

/** Une ligne du tableau des tâches ; `orpheline` : non récapitulative et couverte par aucun élément (bilan des non rattachées). */
export interface LigneTache { tache: TacheLue; rattachement: Rattachement; orpheline: boolean }

/** Rattachement de chaque tâche, dans l'ordre du planning : les phases (barres) d'abord, directes puis héritées ; un jalon seul ne vient qu'ensuite. */
export function lignesTaches(taches: TacheLue[], elements: Element[]): LigneTache[] {
  const index = indexer(taches);
  const barres = liaisons(elements.filter((e) => e.genre === "tache"));
  const tous = liaisons(elements);
  return taches.map((tache) => {
    const directes = barres.get(tache.cle) ?? [];
    const heritee = directes.length ? null : proprietaire(tache.cle, barres, index);
    const jalon = directes.length || heritee ? null : proprietaire(tache.cle, tous, index);
    const rattachement: Rattachement = directes.length ? { genre: "directe", elements: directes } : heritee ? { genre: "heritee", element: heritee } : jalon ? { genre: "jalon", element: jalon } : { genre: "aucun" };
    return { tache, rattachement, orpheline: !tache.recap && rattachement.genre === "aucun" };
  });
}

const sansAccents = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Lignes qui répondent au filtre : un nombre cherche le début du N° unique (ou de la clé) ; un numéro à points (« 1.2 ») la tâche de ce numéro WBS et ses sous-tâches ; un texte le nom ou la clé ; `orphelinesSeules` ne garde que les non rattachées. */
export function filtrerLignes(lignes: LigneTache[], texte: string, orphelinesSeules: boolean, wbs?: Map<string, string>): LigneTache[] {
  const q = sansAccents(texte.trim());
  const numero = /^\d+$/.test(q);
  const hierarchique = wbs && /^\d+(\.\d+)*\.?$/.test(q) && q.includes(".") ? q.replace(/\.$/, "") : null;
  return lignes.filter(({ tache, orpheline }) => {
    if (orphelinesSeules && !orpheline) return false;
    if (!q) return true;
    if (hierarchique) { const w = wbs!.get(tache.cle) ?? ""; return w === hierarchique || w.startsWith(`${hierarchique}.`); }
    const cle = sansAccents(String(tache.numero ?? tache.cle));
    return numero ? cle.startsWith(q) : sansAccents(tache.nom).includes(q) || cle.startsWith(q);
  });
}

/** Structure d'un planning : ordre, parent, profondeur (1 = premier niveau), enfants directs, nombre de descendants, numéro WBS ; profondeur la plus grande. */
export interface Arbre {
  ordre: string[];
  parent: Map<string, string | null>;
  profondeur: Map<string, number>;
  enfants: Map<string, string[]>;
  descendants: Map<string, number>;
  wbs: Map<string, string>;
  profondeurMax: number;
}

/** Arbre des tâches d'après leur parent : le numéro WBS est le rang parmi les tâches de même parent, dans l'ordre du planning ; un parent absent du planning fait de la tâche une tâche de premier niveau. */
export function arbreTaches(taches: TacheLue[]): Arbre {
  const cles = new Set(taches.map((t) => t.cle));
  const parent = new Map(taches.map((t) => [t.cle, t.parent !== null && cles.has(t.parent) ? t.parent : null]));
  const enfants = new Map<string, string[]>();
  for (const t of taches) {
    const p = parent.get(t.cle) ?? "";
    enfants.set(p, [...(enfants.get(p) ?? []), t.cle]);
  }
  const profondeur = new Map<string, number>(), wbs = new Map<string, string>(), descendants = new Map<string, number>();
  // Parcours en profondeur depuis la racine : numéro et profondeur de chaque enfant, puis nombre de ses descendants.
  const visiter = (cle: string, numero: string, niveau: number): number => {
    profondeur.set(cle, niveau);
    wbs.set(cle, numero);
    const sous = (enfants.get(cle) ?? []).reduce((n, c, i) => n + 1 + visiter(c, `${numero}.${i + 1}`, niveau + 1), 0);
    descendants.set(cle, sous);
    return sous;
  };
  (enfants.get("") ?? []).forEach((c, i) => visiter(c, String(i + 1), 1));
  enfants.delete("");
  return { ordre: taches.map((t) => t.cle), parent, profondeur, enfants, descendants, wbs, profondeurMax: Math.max(0, ...profondeur.values()) };
}

/** Tâches repliées pour n'afficher que les niveaux 1 à `niveau` : celles de ce niveau ou plus profondes qui ont des sous-tâches ; null = tout déplier. */
export function replisDuNiveau(arbre: Arbre, niveau: number | null): Set<string> {
  if (niveau === null) return new Set();
  return new Set([...arbre.enfants.keys()].filter((c) => (arbre.profondeur.get(c) ?? 0) >= niveau));
}

/** Clés à afficher, dans l'ordre du planning : toutes celles dont aucun ancêtre n'est replié. */
export function lignesVisibles(arbre: Arbre, repliees: Set<string>): string[] {
  const cachee = new Map<string, boolean>();
  const estCachee = (cle: string): boolean => {
    const connu = cachee.get(cle);
    if (connu !== undefined) return connu;
    const p = arbre.parent.get(cle) ?? null;
    const r = p !== null && (repliees.has(p) || estCachee(p));
    cachee.set(cle, r);
    return r;
  };
  return arbre.ordre.filter((c) => !estCachee(c));
}

/** Clés à afficher sous un filtre : celles qui y répondent et tous leurs ancêtres (numéro et contexte), dans l'ordre du planning, quel que soit le repli. */
export function avecAncetres(arbre: Arbre, retenues: Iterable<string>): string[] {
  const garder = new Set<string>();
  for (const cle of retenues) for (let k: string | null = cle; k !== null && !garder.has(k); k = arbre.parent.get(k) ?? null) garder.add(k);
  return arbre.ordre.filter((c) => garder.has(c));
}

/** Par tâche, le nombre de non rattachées parmi ses descendants : une ligne repliée le signale. */
export function orphelinesDessous(arbre: Arbre, orphelines: Iterable<string>): Map<string, number> {
  const compte = new Map<string, number>();
  for (const cle of orphelines) for (let k = arbre.parent.get(cle) ?? null; k !== null; k = arbre.parent.get(k) ?? null) compte.set(k, (compte.get(k) ?? 0) + 1);
  return compte;
}

/** Nom affiché d'un élément : le sien, sinon celui de sa première tâche. */
export function nomElement(e: Element, index: Map<string, TacheLue>): string {
  return e.nom ?? index.get(e.cles[0] ?? "")?.nom ?? (e.genre === "jalon" ? "Jalon sans tâche" : "Phase sans tâche");
}

/** Libellé court d'un élément : le sien, sinon déduit de son nom. */
export const courtElement = (e: Element, index: Map<string, TacheLue>): string => e.court ?? libelleCourt(nomElement(e, index));

/** N° affiché d'une tâche : son N° unique, sinon sa clé. */
export const numeroTache = (t: TacheLue): string => String(t.numero ?? t.cle);

/** Crée un élément de la source, nature proposée d'après le nom, lié aux tâches données ; `genre` « jalon » : un jalon ; avec `valeurs` : saisi (R-element-saisi). Rend le document et l'identifiant créé. */
export function nouvelElement(doc: DocumentMP, source: string, nom: string, genre: Element["genre"], cles: string[], valeurs?: ValeursSaisies): { doc: DocumentMP; id: string } {
  let suite = creerPhase(doc, source, nom, genre, valeurs);
  const id = suite.graphique.elements[suite.graphique.elements.length - 1].id;
  for (const cle of cles) suite = lier(suite, id, cle);
  return { doc: suite, id };
}

/** Une phase par sous-tâche directe d'une récapitulative, nommée et liée comme elle. */
export function phaseParSousTache(doc: DocumentMP, source: string, recap: string): DocumentMP {
  const taches = planningDe(doc, source)?.taches ?? [];
  return taches.filter((t) => t.parent === recap).reduce((d, t) => nouvelElement(d, source, t.nom, t.jalon ? "jalon" : "tache", [t.cle]).doc, doc);
}

// Cellule CSV : entre guillemets quand elle contient le séparateur, un guillemet ou un saut de ligne.
const cellule = (valeur: string) => (/[;"\r\n]/.test(valeur) ? `"${valeur.replace(/"/g, '""')}"` : valeur);

/** Correspondance des activités (F11), CSV « ; » avec BOM : par sous-projet, chaque élément, ses N° uniques liés, les noms de ses tâches, son début et sa fin à l'instantané affiché ; un élément saisi, sans tâche, porte ses valeurs (R-element-saisi). */
export function correspondanceCsv(doc: DocumentMP): string {
  const lignes = [["Sous-projet", "Phase", "Genre", "N° uniques liés", "Tâches liées", "Début", "Fin"]];
  const affichee = doc.instantanes.find((i) => i.id === doc.courant);
  for (const source of doc.sources) {
    const index = indexer(planningDe(doc, source.id)?.taches ?? []);
    const rang = (e: Element) => Math.min(...e.cles.map((c) => index.get(c)?.rang ?? Infinity));
    for (const e of doc.graphique.elements.filter((x) => x.source === source.id).sort((a, b) => rang(a) - rang(b))) {
      const taches = e.cles.flatMap((c) => index.get(c) ?? []);
      const datees = e.saisi && affichee ? tachesElement(e, affichee, index) : taches;
      const debuts = datees.flatMap((t) => (t.debut ?? t.fin) ?? []), fins = datees.flatMap((t) => (t.fin ?? t.debut) ?? []);
      const date = (dates: number[], plus: boolean) => (dates.length ? formater(plus ? Math.max(...dates) : Math.min(...dates), "JJ/MM/AAAA") : "");
      lignes.push([source.nom, nomElement(e, index), `${e.genre === "jalon" ? "Jalon" : "Phase"}${e.saisi ? (e.genre === "jalon" ? " saisi" : " saisie") : ""}`, e.cles.map((c) => (index.has(c) ? numeroTache(index.get(c)!) : c)).join(", "), taches.map((t) => t.nom).join(" / "), date(debuts, false), date(fins, true)]);
    }
  }
  return "\uFEFF" + lignes.map((l) => l.map(cellule).join(";")).join("\r\n") + "\r\n";
}

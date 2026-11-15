// Export groupé de plusieurs Gantt : leurs scènes empilées en une seule, une page chacun, pour que le PowerPoint de Master plan en fasse une diapositive par Gantt. Pur, sans DOM.
import { lireChemin } from "../../../exports/chemins";
import type { Boite, Prim, Scene } from "../../../types";

const n = (valeur: number): number => Math.round(valeur * 100) / 100;

/** Tracé SVG descendu de `dy` px : ses segments, relus en coordonnées absolues, sont réécrits plus bas. */
export function descendreTrace(d: string, dy: number): string {
  return lireChemin(d).map((s) => (s.t === "Z" ? "Z" : s.t === "C" ? `C${n(s.x1)},${n(s.y1 + dy)} ${n(s.x2)},${n(s.y2 + dy)} ${n(s.x)},${n(s.y + dy)}` : s.t === "Q" ? `Q${n(s.x1)},${n(s.y1 + dy)} ${n(s.x)},${n(s.y + dy)}` : `${s.t}${n(s.x)},${n(s.y + dy)}`)).join("");
}

const boite = <B extends Boite>(b: B, dy: number): B => ({ ...b, y: b.y + dy });

/** Primitive descendue de `dy` px, groupes, clips et boîtes compris. */
export function descendre(p: Prim, dy: number): Prim {
  switch (p.t) {
    case "rect": return { ...p, y: p.y + dy, ...(p.clip ? { clip: boite(p.clip, dy) } : {}) };
    case "image": return { ...p, y: p.y + dy };
    case "ellipse": return { ...p, cy: p.cy + dy };
    case "ligne": return { ...p, y1: p.y1 + dy, y2: p.y2 + dy };
    case "texte": return { ...p, y: p.y + dy, ...(p.clip ? { clip: boite(p.clip, dy) } : {}) };
    case "chemin": return { ...p, d: descendreTrace(p.d, dy), ...(p.boite ? { boite: boite(p.boite, dy) } : {}) };
    case "groupe": return { ...p, boite: boite(p.boite, dy), enfants: p.enfants.map((e) => descendre(e, dy)) };
  }
}

/** Scène qui porte une page par scène donnée, l'une sous l'autre, toutes à la taille de la plus grande ; chaque page garde le fond de son Gantt. */
export function empiler(scenes: Scene[]): Scene {
  if (!scenes.length) throw new Error("Export groupé : aucun Gantt à empiler.");
  const largeur = Math.max(...scenes.map((s) => s.largeur)), hauteur = Math.max(...scenes.map((s) => s.hauteur));
  const calques = scenes[0].calques.map((modele) => ({
    nom: modele.nom,
    prims: scenes.flatMap((s, i): Prim[] => [
      ...(modele.nom === "fond" ? [{ t: "rect", x: 0, y: i * hauteur, l: largeur, h: hauteur, fond: s.fond } as const] : []),
      ...(s.calques.find((c) => c.nom === modele.nom)?.prims ?? []).map((p) => descendre(p, i * hauteur)),
    ]),
  }));
  return { largeur, hauteur: hauteur * scenes.length, fond: scenes[0].fond, calques, geo: scenes[0].geo, pages: scenes.map((_, i) => ({ x: 0, y: i * hauteur, l: largeur, h: hauteur })) };
}

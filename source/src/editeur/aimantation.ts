// Aimantation d'un objet qu'on déplace ou qu'on étire : bords et centres des voisins (objets, barres, page, zone du temps) à quelques px près ; guides à tracer.
import type { Boite } from "../types";

/** Guide d'alignement : trait vertical (`axe` x) ou horizontal (`axe` y) à `position`, de `debut` à `fin`. */
export interface Guide { axe: "x" | "y"; position: number; debut: number; fin: number }

/** Repères d'une boîte sur un axe : bord de début, centre, bord de fin. */
export const reperes = (r: Boite, axe: "x" | "y") => (axe === "x" ? [r.x, r.x + r.l / 2, r.x + r.l] : [r.y, r.y + r.h / 2, r.y + r.h]);
/** Repères de toutes les boîtes voisines sur un axe. */
export const ciblesDe = (voisins: Boite[], axe: "x" | "y") => voisins.flatMap((q) => reperes(q, axe));

/** Guides des repères de `r` qui tombent sur ceux des voisins (à 0,5 px près) ; un guide par position, étendu à tous les voisins alignés. */
export function guidesDe(r: Boite, voisins: Boite[]): Guide[] {
  const guides: Guide[] = [];
  for (const axe of ["x", "y"] as const) {
    const travers = axe === "x" ? (q: Boite) => [q.y, q.y + q.h] : (q: Boite) => [q.x, q.x + q.l];
    for (const q of voisins) for (const position of reperes(r, axe)) {
      if (!reperes(q, axe).some((p) => Math.abs(p - position) < 0.5)) continue;
      const bornes = [...travers(r), ...travers(q)], debut = Math.min(...bornes), fin = Math.max(...bornes);
      const meme = guides.find((g) => g.axe === axe && Math.abs(g.position - position) < 0.5);
      if (meme) Object.assign(meme, { debut: Math.min(meme.debut, debut), fin: Math.max(meme.fin, fin) });
      else guides.push({ axe, position, debut, fin });
    }
  }
  return guides;
}

/** Décalage qui amène un des repères de `r` sur le repère voisin le plus proche, à `seuil` près ; null sinon. */
function accroche(r: Boite, cibles: number[], axe: "x" | "y", seuil: number): number | null {
  let meilleur: number | null = null;
  for (const cible of cibles) for (const repere of reperes(r, axe)) {
    const d = cible - repere;
    if (Math.abs(d) <= seuil && (meilleur === null || Math.abs(d) < Math.abs(meilleur))) meilleur = d;
  }
  return meilleur;
}

/** Position aimantée d'une boîte déplacée : chaque axe se cale sur le repère voisin le plus proche à `seuil` près, sinon il garde la position du pointeur. */
export function aimanter(r: Boite, voisins: Boite[], seuil: number): { x: number; y: number; guides: Guide[] } {
  const dx = accroche(r, ciblesDe(voisins, "x"), "x", seuil), dy = accroche(r, ciblesDe(voisins, "y"), "y", seuil);
  const x = dx === null ? r.x : r.x + dx, y = dy === null ? r.y : r.y + dy;
  return { x, y, guides: guidesDe({ ...r, x, y }, voisins) };
}

/** Bord qu'on étire : calé sur le repère voisin le plus proche à `seuil` près, sinon tel quel. */
export function aimanterBord(valeur: number, cibles: number[], seuil: number): number {
  let meilleur = valeur, ecart = seuil;
  for (const c of cibles) if (Math.abs(c - valeur) <= ecart) { meilleur = c; ecart = Math.abs(c - valeur); }
  return meilleur;
}

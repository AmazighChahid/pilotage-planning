// Liens entre éléments : prédécesseurs des données et liens tracés à la main, à angles droits selon leur type, flèche au bout, sans traverser le libellé de l'élément visé quand c'est évitable.
import type { ItemVue, Prim, TypeLien } from "../types";
import { C } from "./apparence";
import { chevauche, type Contexte } from "./contexte";
import type { Accroche } from "./elements";

type Point = [number, number];
/** Longueur du trait qui sort d'un élément ou y entre, avant le coude. */
const ECART = 6;

/** Le tracé passe-t-il sur une boîte de texte ? */
function traverse(points: Point[], boite: Accroche["texte"]): boolean {
  if (!boite) return false;
  const [bx1, by1, bx2, by2] = boite;
  return points.slice(1).some(([x, y], i) => {
    const [px, py] = points[i];
    return chevauche([Math.min(px, x), Math.max(px, x)], [bx1, bx2]) && chevauche([Math.min(py, y), Math.max(py, y)], [by1, by2]);
  });
}

/** Points du tracé d'un lien : sortie du bout de départ, coude, entrée par le bout d'arrivée ; détour entre les lignes si le coude est impossible. */
export function traceLien(de: Accroche, vers: Accroche, type: TypeLien): Point[] {
  // Sens de sortie (+1 : vers la droite, par la fin) et sens d'entrée (+1 : par la gauche, au début).
  const ds = type === "FD" || type === "FF" ? 1 : -1, dt = type === "FD" || type === "DD" ? 1 : -1;
  const xs = ds > 0 ? de.x2 : de.x1, ys = de.yc, xt = dt > 0 ? vers.x1 : vers.x2, yt = vers.yc;
  const bas = ds > 0 ? xs + ECART : -Infinity, haut = ds > 0 ? Infinity : xs - ECART;
  const min = Math.max(bas, dt > 0 ? -Infinity : xt + ECART), max = Math.min(haut, dt > 0 ? xt - ECART : Infinity);
  if (min <= max) {
    if (ys === yt) return [[xs, ys], [xt, yt]];
    const xm = dt > 0 ? max : min;
    const coude: Point[] = [[xs, ys], [xm, ys], [xm, yt], [xt, yt]];
    if (!traverse(coude, vers.texte)) return coude;
    // Le coude passerait sur le libellé visé : arrivée verticale sur le bord de la barre.
    const xv = dt > 0 ? vers.x1 + 4 : vers.x2 - 4;
    if (ds * (xv - xs) >= ECART) return [[xs, ys], [xv, ys], [xv, ys < yt ? vers.haut : vers.bas]];
    return coude;
  }
  // Détour : sortir, passer entre les lignes, revenir au bout d'arrivée.
  const yd = yt > ys ? vers.ligneHaut : yt < ys ? vers.ligneBas : de.ligneBas;
  const xa = xs + ds * ECART, xb = xt - dt * ECART;
  return [[xs, ys], [xa, ys], [xa, yd], [xb, yd], [xb, yt], [xt, yt]];
}

/** Tracé et pointe de flèche d'un lien. */
function primsLien(points: Point[], couleur: string): Prim[] {
  const [xa, ya] = points[points.length - 2], [xb, yb] = points[points.length - 1];
  const l = Math.hypot(xb - xa, yb - ya) || 1, ux = (xb - xa) / l, uy = (yb - ya) / l;
  const pointe = `M${xb},${yb}L${xb - ux * 5 - uy * 3},${yb - uy * 5 + ux * 3}L${xb - ux * 5 + uy * 3},${yb - uy * 5 - ux * 3}Z`;
  const fin: Point = [xb - ux * 4, yb - uy * 4];
  const d = [...points.slice(0, -1), fin].map(([x, y], i) => `${i ? "L" : "M"}${Math.round(x * 100) / 100},${Math.round(y * 100) / 100}`).join("");
  return [{ t: "chemin", d, trait: couleur, ep: 1, fond: "none" }, { t: "chemin", d: pointe, fond: couleur }];
}

/** Dessine les liens des données (si `afficher.liens`) et les liens tracés à la main. */
export function dessinerLiens(ctx: Contexte, visibles: ItemVue[], accroches: Map<string, Accroche>) {
  const liens: { de: string; vers: string; type: TypeLien; couleur: string; id: string }[] = [];
  // La vue range aussi les liens tracés parmi les prédécesseurs : ils ne se dessinent qu'une fois, comme liens tracés (leur identifiant), les autres sont des liens lus (« lien:<de>><vers> »).
  const traces = new Set(ctx.g.liens.map((l) => `${l.de}>${l.vers}`));
  if (ctx.g.afficher.liens) for (const i of visibles) for (const l of i.liens) if (!traces.has(`${l.de}>${i.id}`)) liens.push({ de: l.de, vers: i.id, type: l.type, couleur: C.encrePied, id: `lien:${l.de}>${i.id}` });
  for (const l of ctx.g.liens) liens.push({ de: l.de, vers: l.vers, type: l.type, couleur: l.couleur, id: l.id });
  for (const l of liens) {
    const de = accroches.get(l.de), vers = accroches.get(l.vers);
    if (!de || !vers) continue;
    const points = traceLien(de, vers, l.type);
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    ctx.calques.liens.push({ t: "groupe", id: l.id, role: "lien", boite: { x: Math.min(...xs) - 3, y: Math.min(...ys) - 3, l: Math.max(...xs) - Math.min(...xs) + 6, h: Math.max(...ys) - Math.min(...ys) + 6 }, enfants: primsLien(points, l.couleur) });
  }
}

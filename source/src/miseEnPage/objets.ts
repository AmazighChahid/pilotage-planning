// Objets ajoutés sur la page : période ombrée, texte, rectangle, ellipse, trait, flèche, image, encadré ; position selon leur rattachement (R-ancre).
import type { Boite, Geo, Objet, Prim } from "../types";
import { C } from "./apparence";
import { couperLignes, largeurTexte, texte, type Contexte } from "./contexte";

/** Objets de l'instantané affiché (ou de tous les instantanés). */
export const objetsAffiches = (ctx: Contexte) => ctx.g.objets.filter((o) => (o.instantane === null || o.instantane === ctx.vue.instantane) && (o.ancre.type !== "periode" || (o.ancre.fin >= ctx.t0 && o.ancre.debut <= ctx.t1)));

/** Boîte d'un objet d'après son rattachement ; null si l'élément qui le porte n'est pas dessiné. */
export function boiteObjet(ctx: Contexte, o: Objet, geo: Geo): Boite | null {
  const a = o.ancre;
  if (o.type === "bande" && a.type === "periode") return { x: ctx.x(a.debut), y: geo.haut, l: Math.max(ctx.x(a.fin) - ctx.x(a.debut), 4), h: geo.bas - geo.haut };
  let x: number, y: number, l = o.l;
  if (a.type === "page") { x = a.x; y = a.y; }
  else if (a.type === "periode") { x = ctx.x(a.debut); y = a.y; if (o.type !== "texte" && o.type !== "encadre") l = Math.max(ctx.x(a.fin) - x, 8); }
  else {
    const porteur = geo.items[a.element];
    if (!porteur) return null;
    x = porteur.x1 + a.dj * ctx.pxJour;
    y = porteur.y + a.dy;
  }
  return { x, y, l, h: o.h };
}

/** Lignes d'un texte d'objet, coupées à la largeur de sa boîte. */
const lignesObjet = (ctx: Contexte, o: Objet, l: number) => couperLignes(ctx, o.texte, l - 14, o.styleTexte.taille, o.styleTexte.gras, o.styleTexte.italique, o.styleTexte.police);

/** Texte d'un objet, aligné dans sa boîte, à partir de `y0`. */
function textesObjet(ctx: Contexte, o: Objet, b: Boite, lignes: string[], y0: number): Prim[] {
  const s = o.styleTexte;
  const x = s.alignement === "centre" ? b.x + b.l / 2 : s.alignement === "droite" ? b.x + b.l - 7 : b.x + 7;
  const ancre = s.alignement === "centre" ? "milieu" : s.alignement === "droite" ? "fin" : "debut";
  return lignes.map((ligne, i) => texte(ctx, x, y0 + s.taille + i * s.taille * 1.3, ligne, s.taille, { gras: s.gras, italique: s.italique, couleur: s.couleur, police: s.police, ancre }));
}

/** Dessine les objets : périodes dans le calque des bandes (étiquette sous les lignes, à `yEtiquettes`), les autres au-dessus de tout. */
export function dessinerObjets(ctx: Contexte, geo: Geo, yEtiquettes: number) {
  for (const o of objetsAffiches(ctx)) {
    const b = boiteObjet(ctx, o, geo);
    if (!b) continue;
    const enfants: Prim[] = [];
    const s = o.styleTexte, trait = o.contour ?? undefined, tirets = o.tirets ? "4 3" : undefined;
    if (o.type === "bande") {
      const fond = o.fond ?? C.orange;
      enfants.push({ t: "rect", x: b.x, y: b.y, l: b.l, h: b.h, fond, opacite: o.opacite }, { t: "ligne", x1: b.x, y1: b.y, x2: b.x, y2: b.y + b.h, trait: fond, ep: 1 }, { t: "ligne", x1: b.x + b.l, y1: b.y, x2: b.x + b.l, y2: b.y + b.h, trait: fond, ep: 1 });
      if (o.texte) {
        const l = largeurTexte(ctx, o.texte, s.taille, s.gras, s.italique, s.police);
        enfants.push({ t: "rect", x: b.x + b.l / 2 - l / 2 - 6, y: yEtiquettes + 2, l: l + 12, h: 14, rx: 3, fond, opacite: 0.35 }, texte(ctx, b.x + b.l / 2, yEtiquettes + 9 + s.taille * 0.35, o.texte, s.taille, { gras: s.gras, italique: s.italique, couleur: s.couleur, police: s.police, ancre: "milieu" }));
      }
      ctx.calques.bandes.push({ t: "groupe", id: o.id, role: "objet", boite: { ...b, h: b.h + (o.texte ? 18 : 0) }, enfants });
      continue;
    }
    if (o.type === "texte" || o.type === "encadre") {
      const lignes = lignesObjet(ctx, o, b.l);
      b.h = Math.max(b.h, lignes.length * s.taille * 1.3 + 10);
      // Encadré rattaché à un élément : un trait de rappel de son bord jusqu'au milieu de la barre.
      const porteur = o.ancre.type === "element" ? geo.items[o.ancre.element] : null;
      if (o.type === "encadre" && porteur) {
        const couleur = o.contour ?? C.encre2;
        const cx = Math.max(porteur.x1, Math.min(b.x + b.l / 2, porteur.x2)), cy = porteur.yb + porteur.hb / 2;
        const dedansY = cy >= b.y && cy <= b.y + b.h;
        const by = cy < b.y ? b.y : cy > b.y + b.h ? b.y + b.h : cy;
        const bx = dedansY ? (cx < b.x ? b.x : b.x + b.l) : Math.max(b.x + 8, Math.min(cx, b.x + b.l - 8));
        enfants.push({ t: "ligne", x1: bx, y1: by, x2: cx, y2: cy, trait: couleur, ep: 1 }, { t: "ellipse", cx, cy, rx: 2.2, ry: 2.2, fond: couleur });
      }
      enfants.push({ t: "rect", x: b.x, y: b.y, l: b.l, h: b.h, rx: 5, fond: o.fond ?? undefined, trait, ep: o.epaisseur, tirets, opacite: o.opacite }, ...textesObjet(ctx, o, b, lignes, b.y + 5));
    } else if (o.type === "rect" || o.type === "ellipse") {
      enfants.push(o.type === "rect" ? { t: "rect", x: b.x, y: b.y, l: b.l, h: b.h, rx: 3, fond: o.fond ?? undefined, trait, ep: o.epaisseur, tirets, opacite: o.opacite } : { t: "ellipse", cx: b.x + b.l / 2, cy: b.y + b.h / 2, rx: b.l / 2, ry: b.h / 2, fond: o.fond ?? undefined, trait, ep: o.epaisseur, tirets, opacite: o.opacite });
      if (o.texte) { const lignes = lignesObjet(ctx, o, b.l); enfants.push(...textesObjet(ctx, o, b, lignes, b.y + (b.h - lignes.length * s.taille * 1.3) / 2 - 1)); }
    } else if (o.type === "ligne" || o.type === "fleche") {
      enfants.push({ t: "ligne", x1: b.x, y1: b.y, x2: b.x + b.l, y2: b.y + b.h, trait: o.contour ?? C.encre, ep: o.epaisseur, tirets, fleche: o.type === "fleche" ? "fin" : undefined });
    } else if (o.image) {
      enfants.push({ t: "image", x: b.x, y: b.y, l: b.l, h: b.h, href: o.image, opacite: o.opacite });
    }
    const boite = o.type === "ligne" || o.type === "fleche" ? { x: Math.min(b.x, b.x + b.l), y: Math.min(b.y, b.y + b.h), l: Math.abs(b.l), h: Math.abs(b.h) } : b;
    ctx.calques.objets.push({ t: "groupe", id: o.id, role: "objet", boite, enfants });
  }
}

// Dessin des éléments rangés : barres (formes, motifs, réalisé, libellé en deux couleurs), décorations (référence, échéance, critique, ancienne position) et jalons.
import type { Geo, Info, ItemVue, Prim, Symbole } from "../types";
import { C, dateLongue, eclaircir, halo, lisible, pourcent, T, texteEcart } from "./apparence";
import { texte, type Contexte } from "./contexte";
import { cheminSymbole, decouper, enChemin, geometrieBarre } from "./formes";
import type { Entite, LigneMP } from "./rangement";

/** Où accrocher un lien sur un élément dessiné. */
export interface Accroche { x1: number; x2: number; yc: number; haut: number; bas: number; ligneHaut: number; ligneBas: number; texte: [number, number, number, number] | null }

/** Infobulle d'un élément : nom, source, dates, avancement, glissement, tâches liées (ou valeurs saisies). */
export function infoItem(ctx: Contexte, item: ItemVue): Info {
  const source = ctx.doc.sources.find((s) => s.id === item.source)?.nom ?? item.source;
  const rangs: [string, string][] = [["Sous-projet", source]];
  if (item.genre === "jalon") rangs.push(["Date", dateLongue(item.fin)], ["État", item.atteint ? "Atteint" : "À venir"]);
  else rangs.push(["Début", dateLongue(item.debut)], ["Fin", dateLongue(item.fin)], ["Avancement", pourcent(item.avancement)]);
  if (item.precedent) rangs.push(["Glissement", item.precedent.glissement ? texteEcart(item.precedent.glissement) : "aucun"]);
  if (item.reference) rangs.push(["Fin de référence", dateLongue(item.reference.fin)]);
  if (item.echeance) rangs.push(["Échéance", dateLongue(item.echeance)]);
  if (item.critique) rangs.push(["Critique", "oui"]);
  // Un élément saisi n'a pas de tâche : ses valeurs viennent du panneau de rattachement (R-element-saisi).
  if (ctx.doc.graphique.elements.find((e) => e.id === item.id)?.saisi) rangs.push(["Valeurs", "saisies, sans tâche"]);
  else rangs.push([item.segments.length > 1 ? "Tâches rattachées" : "Tâche rattachée", item.segments.map((s) => s.cle).join(", ")]);
  return { titre: item.nom, rangs };
}

/** Ce que dessine le chemin d'un symbole, pour les exports qui ont une forme native : le symbole et sa boîte. */
export const natif = (symbole: Symbole, cx: number, cy: number, r: number) => ({ symbole, boite: { x: cx - r, y: cy - r, l: 2 * r, h: 2 * r } });

/** Symbole d'un jalon : halo de la couleur de la page, puis plein s'il est atteint, évidé sinon. */
export function symboleJalon(ctx: Contexte, item: ItemVue, cx: number, cy: number, taille = item.style.tailleSymbole): Prim[] {
  const st = item.style, r = taille / 2;
  const opacite = st.opacite < 1 ? { opacite: st.opacite } : {};
  return [
    { t: "chemin", d: cheminSymbole(st.symbole, cx, cy, r + 2), fond: ctx.g.page.fond, ...natif(st.symbole, cx, cy, r + 2) },
    item.atteint ? { t: "chemin", d: cheminSymbole(st.symbole, cx, cy, r), fond: st.couleur, ...opacite, ...natif(st.symbole, cx, cy, r) } : { t: "chemin", d: cheminSymbole(st.symbole, cx, cy, r - 1), fond: ctx.g.page.fond, trait: st.couleur, ep: 2, ...opacite, ...natif(st.symbole, cx, cy, r - 1) },
  ];
}

/** Ancienne position d'un jalon : son symbole en pointillés. */
const fantomeJalon = (item: ItemVue, cx: number, cy: number): Prim => ({ t: "chemin", d: cheminSymbole(item.style.symbole, cx, cy, item.style.tailleSymbole / 2), trait: C.encrePied, ep: 1, tirets: "3 2", fond: "none", ...natif(item.style.symbole, cx, cy, item.style.tailleSymbole / 2) });

/** Textes hors barre d'une entité (libellé puis écart), posés dans le calque des textes, au-dessus de la date d'état ; rend leur boîte. */
function textesHors(ctx: Contexte, e: Entite, ligne: LigneMP, yb: number): [number, number, number, number] | null {
  if (!e.place || !e.lext) return null;
  const st = e.item.style, decalage = ctx.g.retouches[e.item.id]?.libelle ?? { dx: 0, dy: 0 };
  const yBase = e.place === "dessus" ? ligne.y + ligne.haut - 0.5 - 0.22 * st.taille - halo(st.taille) / 2 - e.etage * ligne.pas : e.place === "dessous" ? ligne.y + ligne.haut + ligne.slot + ligne.ref + st.taille + 0.5 + e.etage * ligne.pas : yb + e.hb / 2 + st.taille * 0.35;
  const x = e.xt + decalage.dx, y = yBase + decalage.dy;
  const prims: Prim[] = [];
  let xe = x;
  if (!e.dedans && e.l > 0) {
    prims.push(texte(ctx, x, y, e.libelle, st.taille, { gras: st.gras, graisse: st.gras ? 600 : undefined, italique: st.italique, couleur: st.couleurTexte, halo: ctx.g.page.fond, police: st.police }));
    xe = x + e.l + 5;
  }
  if (e.ecart) prims.push(texte(ctx, xe, y, e.ecart.texte, T.majeur, { gras: true, couleur: e.ecart.couleur, halo: ctx.g.page.fond }));
  ctx.calques.textes.push(...prims);
  return [x, y - st.taille, x + e.lext, y + 3];
}

/** Barre d'une entité, segment par segment (R-element-segments), avec décorations et textes. */
function dessinerBarre(ctx: Contexte, e: Entite, yb: number): { prims: Prim[]; boite: [number, number, number, number] } {
  const { item } = e, st = item.style, a = ctx.g.afficher, hb = e.hb;
  const prims: Prim[] = [];
  const opacite = st.opacite < 1 ? { opacite: st.opacite } : {};
  const reste = st.motif === "contour" ? ctx.g.page.fond : (st.couleurReste ?? eclaircir(st.couleur));
  // Ancienne position, en pointillés derrière la barre.
  if (a.glissements && item.precedent && (item.precedent.debut !== item.debut || item.precedent.fin !== item.fin)) {
    const xp = ctx.x(item.precedent.debut);
    prims.push({ t: "rect", x: xp, y: yb - 2, l: Math.max(ctx.x(item.precedent.fin) - xp, 3), h: hb + 4, rx: 4, trait: C.encrePied, ep: 1, tirets: "3 2" });
  }
  // Référence : barre fine sous la barre.
  if (a.reference && item.reference) {
    const xr = ctx.x(item.reference.debut);
    prims.push({ t: "rect", x: xr, y: yb + hb + 1, l: Math.max(ctx.x(item.reference.fin) - xr, 2), h: 3, rx: 1.5, fond: C.gris });
  }
  for (const seg of item.segments) {
    const xs = ctx.x(seg.debut), ls = Math.max(ctx.x(seg.fin) - xs - 1.5, 2.5);
    const geo = geometrieBarre(st.forme, xs, yb, ls, hb);
    const fait = a.avancement ? (ls * Math.max(0, Math.min(100, seg.avancement))) / 100 : ls;
    const contour = st.motif === "contour" ? { trait: st.couleur, ep: 1.2 } : {};
    if (geo.genre === "rect") {
      const forme = { x: geo.x, y: geo.y, l: geo.l, h: geo.h, rx: geo.rx };
      prims.push({ t: "rect", ...forme, fond: reste, ...contour, ...opacite });
      if (st.motif === "hachures" || st.motif === "points") prims.push({ t: "rect", ...forme, fond: st.couleur, motif: st.motif, ...opacite });
      if (fait > 0) prims.push({ t: "rect", x: geo.x, y: geo.y, l: fait, h: geo.h, fond: st.couleur, clip: forme, ...opacite });
      if (st.bordure) prims.push({ t: "rect", ...forme, trait: st.bordure, ep: 1 });
      if (a.critique && item.critique) prims.push({ t: "rect", x: geo.x - 1.5, y: geo.y - 1.5, l: geo.l + 3, h: geo.h + 3, rx: geo.rx + 1.5, trait: C.corail, ep: 1.5 });
    } else {
      // Forme et boîte : le PowerPoint en fait une forme native ; la part réalisée reste un tracé libre.
      const d = enChemin(geo.polygones), forme = { forme: st.forme, boite: { x: xs, y: yb, l: ls, h: hb } };
      prims.push({ t: "chemin", d, fond: reste, ...contour, ...opacite, ...forme });
      if (st.motif === "hachures" || st.motif === "points") prims.push({ t: "chemin", d, fond: st.couleur, motif: st.motif, ...opacite, ...forme });
      if (fait > 0) prims.push({ t: "chemin", d: enChemin(decouper(geo.polygones, xs + fait)), fond: st.couleur, ...opacite });
      if (st.bordure) prims.push({ t: "chemin", d, trait: st.bordure, ep: 1, ...forme });
      if (a.critique && item.critique) prims.push({ t: "chemin", d, trait: C.corail, ep: 1.5, ...forme });
    }
    // Libellé dans la barre, écrit deux fois : l'encre lisible sur le réalisé, puis sur le reste à faire.
    if (e.dedans && e.dedans.seg === seg) {
      const decalage = ctx.g.retouches[item.id]?.libelle ?? { dx: 0, dy: 0 };
      const x = e.dedans.x + decalage.dx, y = yb + hb / 2 + st.taille * 0.35 + decalage.dy;
      const ecrit = { gras: st.gras, graisse: st.gras ? 600 : undefined, italique: st.italique, police: st.police };
      if (fait > 0) prims.push(texte(ctx, x, y, e.libelle, st.taille, { ...ecrit, couleur: lisible(st.couleur), clip: fait < ls ? { x: xs, y: yb, l: fait, h: hb } : undefined }));
      if (fait < ls) prims.push(texte(ctx, x, y, e.libelle, st.taille, { ...ecrit, couleur: lisible(reste), clip: fait > 0 ? { x: xs + fait, y: yb, l: ls - fait, h: hb } : undefined }));
    }
  }
  // Échéance : un trait et une pointe au-dessus de la barre.
  if (a.echeance && item.echeance) {
    const xe = ctx.x(item.echeance);
    prims.push({ t: "ligne", x1: xe, y1: yb - 2, x2: xe, y2: yb + hb + 2, trait: C.corail, ep: 1.5 }, { t: "chemin", d: `M${xe - 3.5},${yb - 6}L${xe + 3.5},${yb - 6}L${xe},${yb - 1.5}Z`, fond: C.corail });
  }
  return { prims, boite: [e.xa, yb - 2, e.xb, yb + hb + 2] };
}

type Rect = [number, number, number, number];
/** Boîte d'un groupe : sa forme et son texte hors barre. */
const enBoite = (b: Rect, t: Rect | null) => { const u = t ? [Math.min(b[0], t[0]), Math.min(b[1], t[1]), Math.max(b[2], t[2]), Math.max(b[3], t[3])] : b; return { x: u[0], y: u[1], l: u[2] - u[0], h: u[3] - u[1] }; };

/** Dessine les éléments d'une ligne dans les calques et remplit la géométrie ; rend les accroches des liens. */
export function dessinerLigne(ctx: Contexte, ligne: LigneMP, geo: Geo, accroches: Map<string, Accroche>) {
  const a = ctx.g.afficher;
  const accroche = (id: string, x1: number, x2: number, yc: number, h: number, boiteTexte: Accroche["texte"]) => accroches.set(id, { x1, x2, yc, haut: yc - h / 2, bas: yc + h / 2, ligneHaut: ligne.y, ligneBas: ligne.y + ligne.h, texte: boiteTexte });
  for (const e of ligne.entites) {
    const yb = ligne.y + ligne.haut + (ligne.slot - e.hb) / 2, yc = yb + e.hb / 2;
    if (e.symbole) {
      const xj = (e.x1 + e.x2) / 2, r = e.item.style.tailleSymbole / 2;
      const prims: Prim[] = [];
      if (a.glissements && e.item.precedent && e.item.precedent.fin !== e.date) prims.push(fantomeJalon(e.item, ctx.x(e.item.precedent.fin), yc));
      prims.push(...symboleJalon(ctx, e.item, xj, yc));
      const hors = textesHors(ctx, e, ligne, yb);
      ctx.calques.jalons.push({ t: "groupe", id: e.item.id, role: "jalon", boite: enBoite([e.xa, yb, e.xb, yb + e.hb], hors), enfants: prims, info: infoItem(ctx, e.item) });
      geo.items[e.item.id] = { x1: xj - r, x2: xj + r, y: ligne.y, yb: yc - r, hb: 2 * r, ligne: ligne.cle };
      accroche(e.item.id, xj - r, xj + r, yc, 2 * r, hors);
    } else {
      const { prims, boite } = dessinerBarre(ctx, e, yb);
      const hors = textesHors(ctx, e, ligne, yb);
      ctx.calques.barres.push({ t: "groupe", id: e.item.id, role: "item", boite: enBoite(boite, hors), enfants: prims, info: infoItem(ctx, e.item) });
      geo.items[e.item.id] = { x1: e.x1, x2: e.x2, y: ligne.y, yb, hb: e.hb, ligne: ligne.cle };
      accroche(e.item.id, e.x1, e.x2, yc, e.hb, hors);
    }
    // Jalons portés : sur la barre de leur porteur, à leur date.
    e.porte.forEach((j, i) => {
      const xj = e.jx[i], r = j.style.tailleSymbole / 2;
      const prims: Prim[] = [];
      if (a.glissements && j.precedent && j.precedent.fin !== j.fin) prims.push(fantomeJalon(j, ctx.x(j.precedent.fin), yc));
      prims.push(...symboleJalon(ctx, j, xj, yc));
      ctx.calques.jalons.push({ t: "groupe", id: j.id, role: "jalon", boite: { x: xj - r - 2, y: yc - r - 2, l: 2 * r + 4, h: 2 * r + 4 }, enfants: prims, info: infoItem(ctx, j) });
      geo.items[j.id] = { x1: xj - r, x2: xj + r, y: ligne.y, yb: yc - r, hb: 2 * r, ligne: ligne.cle };
      accroche(j.id, xj - r, xj + r, yc, 2 * r, null);
    });
  }
  // Dates sous la ligne.
  const yDates = ligne.y + ligne.haut + ligne.slot + ligne.ref + T.date + 0.5;
  for (const d of ligne.dates) ctx.calques.textes.push(texte(ctx, d.x, yDates, d.texte, T.date, { couleur: C.encre2, ancre: "milieu", halo: ctx.g.page.fond }));
}

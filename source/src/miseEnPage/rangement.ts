// Rangement des éléments : arbre des couloirs, lignes en frise (R-frise) ou en gantt, place des libellés (R-libelle), dates sous les barres, hauteurs et positions.
import { ecartJours } from "../modele";
import type { ItemVue, SegmentVue } from "../types";
import { C, dateCourte, halo, jourMois, pourcent, T, texteEcart } from "./apparence";
import { chevauche, couperLignes, largeurTexte, type Contexte } from "./contexte";
import { geometrieBarre } from "./formes";

export type Place = "droite" | "gauche" | "dessus" | "dessous";
type Intervalle = [number, number];

/** Un élément posé dans une ligne : barre ou jalon à sa propre place, avec ses jalons portés et ses textes. */
export interface Entite {
  item: ItemVue;
  /** Dessiné en symbole (jalon, ou barre retouchée en jalon) à la date `date`. */
  symbole: boolean;
  date: number;
  x1: number;
  x2: number;
  /** Emprise sur la bande des barres : barre et ancienne position. */
  xa: number;
  xb: number;
  /** Hauteur de la barre, ou du symbole avec son halo. */
  hb: number;
  libelle: string;
  l: number;
  /** Libellé écrit dans la barre : abscisse de départ et segment qui le porte. */
  dedans: { x: number; seg: SegmentVue } | null;
  /** Glissement écrit après le libellé. */
  ecart: { texte: string; l: number; couleur: string } | null;
  /** Largeur du texte hors barre : libellé s'il n'est pas dedans, puis écart. */
  lext: number;
  place: Place | null;
  /** Place décidée en seconde passe : à droite si la place est libre, sinon au-dessus (ou à gauche en gantt). */
  auto: boolean;
  /** Abscisse du texte hors barre. */
  xt: number;
  /** Rang du texte posé au-dessus ou au-dessous : 0 au ras de la barre, puis un rang de plus par voisin qui gêne. */
  etage: number;
  /** Jalons posés sur la barre (R-jalon-porteur), et leurs abscisses. */
  porte: ItemVue[];
  jx: number[];
}
export interface DatePosee { x: number; texte: string; ancre: "debut" | "milieu" | "fin" }
export interface LigneMP {
  cle: string;
  couloirs: string[];
  entites: Entite[];
  /** Ligne imposée par une retouche ou par `lignePar`. */
  impose: boolean;
  /** Emprises sur la bande des barres, avec l'entité qui les occupe. */
  barres: { iv: Intervalle; e: Entite }[];
  /** Textes au-dessus et au-dessous, par rang (0 au ras de la barre). */
  dessus: { iv: Intervalle; e: Entite }[][];
  dessous: { iv: Intervalle; e: Entite }[][];
  /** Hauteur d'un rang de texte au-dessus ou au-dessous : corps et halo (R-halo). */
  pas: number;
  dates: DatePosee[];
  /** Hauteurs : textes au-dessus, place des barres, barre de référence, textes au-dessous ; puis haut et hauteur totale. */
  haut: number;
  slot: number;
  ref: number;
  bas: number;
  y: number;
  h: number;
}
export interface Couloir {
  cle: string;
  /** 0 pour le plus large ; -1 pour la racine. */
  niveau: number;
  libelle: string;
  lignesNom: string[];
  enfants: Couloir[];
  items: ItemVue[];
  lignes: LigneMP[];
  y: number;
  h: number;
  /** Hauteur que demande son bloc de libellé. */
  minimum: number;
}

const ecartLibre = (liste: Intervalle[], iv: Intervalle, ecart: number) => !liste.some((o) => chevauche(o, iv, ecart));
const proche = (liste: number[], x: number) => liste.some((v) => Math.abs(v - x) < 9);
/** Intervalles d'un rang de textes, sans ceux de l'entité `e`. */
const rangSans = (rangs: { iv: Intervalle; e: Entite }[][], k: number, e: Entite | null) => (rangs[k] ?? []).filter((o) => o.e !== e).map((o) => o.iv);

// ─────────────────────────────────────────────────────────────── Couloirs

/** Arbre des couloirs : un niveau par regroupement, dans l'ordre de leur tri ; les éléments sont aux feuilles. */
export function arbreCouloirs(ctx: Contexte, items: ItemVue[]): Couloir {
  const niveaux = ctx.g.couloirs.slice(0, 3);
  const nouveau = (cle: string, niveau: number): Couloir => ({ cle, niveau, libelle: ctx.g.nomsCouloirs[cle] ?? ctx.vue.nomsCouloirs[cle] ?? cle, lignesNom: [], enfants: [], items: [], lignes: [], y: 0, h: 0, minimum: 0 });
  const racine = nouveau("", -1);
  for (const item of items) {
    let noeud = racine;
    niveaux.forEach((_, k) => {
      const cle = item.couloirs[k] ?? "";
      let enfant = noeud.enfants.find((c) => c.cle === cle);
      if (!enfant) { enfant = nouveau(cle, k); noeud.enfants.push(enfant); }
      noeud = enfant;
    });
    noeud.items.push(item);
  }
  const trier = (c: Couloir) => {
    const tri = niveaux[c.niveau + 1]?.tri;
    if (tri && tri !== "source") c.enfants.sort((a, b) => a.libelle.localeCompare(b.libelle, "fr", { numeric: true }) * (tri === "croissant" ? 1 : -1));
    c.enfants.forEach(trier);
  };
  trier(racine);
  return racine;
}

/** Tous les éléments d'un couloir et de ses sous-couloirs. */
export const itemsDe = (c: Couloir): ItemVue[] => [...c.items, ...c.enfants.flatMap(itemsDe)];
/** Couloirs d'un niveau donné. */
export const couloirsDuNiveau = (c: Couloir, niveau: number): Couloir[] => (c.niveau === niveau ? [c] : c.enfants.flatMap((e) => couloirsDuNiveau(e, niveau)));
/** Feuilles de l'arbre, de haut en bas. */
export const feuilles = (c: Couloir): Couloir[] => (c.enfants.length ? c.enfants.flatMap(feuilles) : [c]);

/** Avancement d'un ensemble de barres, pondéré par les durées. */
export function avancementPondere(items: ItemVue[]): number {
  const barres = items.filter((i) => i.genre === "tache");
  const duree = barres.reduce((s, i) => s + (i.fin - i.debut), 0);
  return duree ? barres.reduce((s, i) => s + i.avancement * (i.fin - i.debut), 0) / duree : barres.length ? barres.reduce((s, i) => s + i.avancement, 0) / barres.length : 0;
}

/** Ligne de chiffres d'un couloir : nombre de phases et avancement. */
export function statCouloir(c: Couloir): string {
  const items = itemsDe(c);
  const n = items.filter((i) => i.genre === "tache").length;
  return `${n} phase${n > 1 ? "s" : ""} · ${pourcent(avancementPondere(items))}`;
}

/** Largeurs permises des colonnes de libellés, par niveau de couloir. */
const LARGEUR_MIN = [138, 96, 84];
const LARGEUR_MAX = [210, 170, 150];
/** Largeur de la colonne de libellés de chaque niveau de couloir (0 si le libellé n'est pas affiché) ; coupe les noms et fixe la hauteur minimale de chaque couloir. */
export function largeursColonnes(ctx: Contexte, racine: Couloir): number[] {
  return ctx.g.couloirs.slice(0, 3).map((reg, k) => {
    const couloirs = couloirsDuNiveau(racine, k);
    if (!reg.afficherLibelle) return 0;
    const taille = T.couloir[k];
    const besoin = Math.max(...couloirs.map((c) => Math.max(largeurTexte(ctx, c.libelle, taille, true), k < 2 ? largeurTexte(ctx, statCouloir(c), T.stat) : 0)));
    const largeur = Math.ceil(Math.min(LARGEUR_MAX[k], Math.max(LARGEUR_MIN[k], besoin + 24)));
    for (const c of couloirs) {
      c.lignesNom = couperLignes(ctx, c.libelle, largeur - 20, taille, true);
      // Bloc : nom, ligne de chiffres (niveaux 1 et 2), barre d'avancement (niveau 1), marges.
      const nom = 8 + taille + (c.lignesNom.length - 1) * (taille + 2.5);
      c.minimum = k === 0 ? nom + 14 + 7 + 3 + 11.5 : k === 1 ? nom + 12 + 8 : nom + 8;
    }
    return largeur;
  });
}

// ─────────────────────────────────────────────────────────────── Entités

/** Entité d'un élément : emprise, libellé, place du libellé dans la barre si elle tient. */
export function creerEntite(ctx: Contexte, item: ItemVue, porte: ItemVue[], frise: boolean): Entite {
  const st = item.style, a = ctx.g.afficher;
  const representation = ctx.g.retouches[item.id]?.representation;
  const symbole = item.genre === "jalon" || representation === "jalonDebut" || representation === "jalonFin";
  const date = representation === "jalonDebut" ? item.debut : item.fin;
  const rayon = st.tailleSymbole / 2 + 2;
  const x1 = symbole ? ctx.x(date) - rayon : ctx.x(item.debut);
  const x2 = symbole ? ctx.x(date) + rayon : Math.max(ctx.x(item.fin), x1 + 3);
  const hb = symbole ? st.tailleSymbole + 4 : Math.max(6, Math.round(st.hauteur * ctx.facteur));
  let xa = x1, xb = x2;
  if (a.glissements && item.precedent) {
    xa = Math.min(xa, symbole ? ctx.x(item.precedent.fin) - rayon : ctx.x(item.precedent.debut));
    xb = Math.max(xb, symbole ? ctx.x(item.precedent.fin) + rayon : ctx.x(item.precedent.fin));
  }
  // Libellé : court en frise, nom complet en gantt, avec ses dates ; pourcentage au besoin.
  let libelle = frise ? item.court || item.nom : item.nom;
  if (!frise && !symbole && a.dates === "debutFin") libelle += ` · ${jourMois(item.debut)} → ${dateCourte(item.fin)}`;
  if (!frise && !symbole && a.dates === "fin") libelle += ` · ${dateCourte(item.fin)}`;
  if (!frise && symbole && a.datesJalons) libelle += ` · ${dateCourte(date)}`;
  if (a.pourcentage && !symbole) libelle += ` · ${pourcent(item.avancement)}`;
  const l = st.libelle === "aucune" ? 0 : largeurTexte(ctx, libelle, st.taille, st.gras, st.italique, st.police);
  const glissement = item.precedent ? Math.round(item.precedent.glissement) : 0;
  const ecart = a.glissements && a.ecarts !== false && glissement !== 0 ? { texte: texteEcart(glissement), l: largeurTexte(ctx, texteEcart(glissement), T.majeur, true), couleur: glissement > 0 ? C.corail : C.turquoise } : null;
  const jx = porte.map((j) => ctx.x(j.fin));
  // R-libelle : dans la barre si le libellé tient, sur l'un de ses segments, à distance des jalons portés.
  let dedans: Entite["dedans"] = null;
  if (!symbole && l > 0 && (st.libelle === "auto" || st.libelle === "dedans")) {
    for (const seg of item.segments) {
      const xs = ctx.x(seg.debut), ls = Math.max(ctx.x(seg.fin) - xs - 1.5, 2.5);
      const geo = geometrieBarre(st.forme, xs, 0, ls, hb);
      const hauteur = geo.genre === "rect" ? geo.h : hb, retrait = geo.genre === "rect" ? 0 : geo.retrait;
      const gauche = (proche(jx, xs) ? 11 : 5) + retrait, droite = (proche(jx, xs + ls) ? 11 : 5) + retrait;
      if (hauteur >= st.taille + 2 && ls - gauche - droite >= l) { dedans = { x: xs + gauche, seg }; break; }
    }
  }
  const lext = (dedans || l === 0 ? 0 : l) + (ecart ? (dedans || l === 0 ? 0 : 5) + ecart.l : 0);
  const fixe = !dedans && l > 0 && st.libelle !== "auto" && st.libelle !== "dedans" && st.libelle !== "aucune";
  // Libellé imposé à gauche ou à droite qui sortirait de la zone du temps (sur la colonne des couloirs, hors de la page) : il passe de l'autre côté.
  let place: Place | null = fixe ? (st.libelle as Place) : null;
  if (place === "gauche" && x1 - 12 - lext < ctx.x0) place = "droite";
  else if (place === "droite" && x2 + 6 + lext > ctx.x1 && x1 - 12 - lext >= ctx.x0) place = "gauche";
  return { item, symbole, date, x1, x2, xa, xb, hb, libelle, l, dedans, ecart, lext, place, auto: lext > 0 && !fixe, xt: 0, etage: 0, porte, jx };
}

/** Marge entre la fin de la barre et le texte posé à sa droite. */
const margeDroite = (e: Entite) => (e.symbole ? 4 : proche(e.jx, e.x2) ? 13 : 6);
/** Abscisse d'un texte posé au-dessus ou au-dessous, ramenée dans la zone du temps. */
const xDessus = (ctx: Contexte, e: Entite) => Math.max(ctx.x0 + 2, Math.min(e.x1, ctx.x1 - 2 - e.lext));

/** Ce qu'une entité occupe dans une ligne, son texte hors barre compris. */
function emprise(ctx: Contexte, e: Entite, place: Place | "reserve" | null) {
  const barres: Intervalle = [e.xa, e.xb];
  if (place === "droite") barres[1] = Math.max(e.x2, e.xb) + margeDroite(e) + e.lext + 4;
  if (place === "gauche") barres[0] = e.x1 - 8 - e.lext - 4;
  const texte: Intervalle = [xDessus(ctx, e), xDessus(ctx, e) + e.lext + 6];
  return { barres, dessus: place === "dessus" || place === "reserve" ? texte : null, dessous: place === "dessous" ? texte : null };
}

/** Une emprise tient-elle dans la ligne : barres qui peuvent se toucher, textes séparés ? */
function tient(ligne: LigneMP, r: ReturnType<typeof emprise>): boolean {
  return ecartLibre(ligne.barres.map((o) => o.iv), r.barres, -0.5) && (!r.dessus || ecartLibre(rangSans(ligne.dessus, 0, null), r.dessus, 0)) && (!r.dessous || ecartLibre(rangSans(ligne.dessous, 0, null), r.dessous, 0));
}

/** Pose une entité dans une ligne et y réserve son emprise. */
function poser(ligne: LigneMP, e: Entite, r: ReturnType<typeof emprise>) {
  ligne.entites.push(e);
  ligne.barres.push({ iv: r.barres, e });
  if (r.dessus) ligne.dessus[0].push({ iv: r.dessus, e });
  if (r.dessous) ligne.dessous[0].push({ iv: r.dessous, e });
}

/** Valeur de tri d'un élément : propriété directe ou champ de sa première tâche. */
function valeurTri(item: ItemVue, champ: string): string | number | null {
  const directe = (item as unknown as Record<string, unknown>)[champ];
  const v = typeof directe === "number" || typeof directe === "string" ? directe : item.champs[champ];
  return typeof v === "boolean" ? Number(v) : (v ?? null);
}

/** Range les éléments d'une feuille en lignes, place leurs textes, puis calcule la hauteur de chaque ligne. */
export function rangerFeuille(ctx: Contexte, feuille: Couloir, chemin: string[], portes: Map<string, ItemVue[]>) {
  const frise = ctx.g.disposition === "frise";
  const items = [...feuille.items];
  const tri = ctx.g.tri;
  if (tri) items.sort((a, b) => {
    const va = valeurTri(a, tri.champ), vb = valeurTri(b, tri.champ);
    if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1;
    const ordre = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "fr", { numeric: true });
    return tri.sens === "croissant" ? ordre : -ordre;
  });
  else if (frise) items.sort((a, b) => a.debut - b.debut || a.fin - b.fin);
  const lignes: LigneMP[] = [];
  const nouvelle = (cle: string, impose: boolean): LigneMP => {
    const ligne: LigneMP = { cle, couloirs: chemin, entites: [], impose, barres: [], dessus: [[]], dessous: [[]], pas: 0, dates: [], haut: 0, slot: 0, ref: 0, bas: 0, y: 0, h: 0 };
    lignes.push(ligne);
    return ligne;
  };
  const base = chemin.join("|");
  // Première passe : la ligne de chaque élément ; en frise, la première où barre et texte réservé au-dessus ne touchent rien (R-frise).
  for (const item of items) {
    const e = creerEntite(ctx, item, portes.get(item.id) ?? [], frise);
    const r = emprise(ctx, e, e.auto && frise ? "reserve" : e.place);
    let ligne = item.ligne ? lignes.find((l) => l.impose && l.cle === item.ligne) : frise ? lignes.find((l) => !l.impose && tient(l, r)) : undefined;
    ligne ??= item.ligne ? nouvelle(item.ligne, true) : nouvelle(frise ? `${base}#${lignes.length + 1}` : `${base}#${item.id}`, false);
    poser(ligne, e, r);
  }
  // Seconde passe, pour toute ligne, qu'elle porte un élément ou plusieurs (retouche de ligne, « ligne par champ ») : chaque texte se place sans toucher les autres.
  for (const ligne of lignes) {
    for (const e of [...ligne.entites].sort((a, b) => a.x1 - b.x1)) placerTexte(ctx, ligne, e, frise);
    poserDates(ctx, ligne, frise);
    mesurerLigne(ctx, ligne);
  }
  feuille.lignes = lignes;
}

/** Texte d'une entité (R-libelle) : dans la barre si aucune autre barre n'y passe, sinon à droite si la place est libre, sinon à gauche (gantt), sinon au-dessus ou au-dessous au premier rang libre. */
function placerTexte(ctx: Contexte, ligne: LigneMP, e: Entite, frise: boolean) {
  const autres = () => ligne.barres.filter((o) => o.e !== e).map((o) => o.iv);
  // Une autre barre de la ligne passe sous le libellé écrit dans la barre : il sort.
  if (e.dedans && !ecartLibre(ligne.entites.filter((o) => o !== e).map((o): Intervalle => [o.xa, o.xb]), [e.dedans.x, e.dedans.x + e.l], 2)) {
    e.dedans = null;
    e.lext = e.l + (e.ecart ? 5 + e.ecart.l : 0);
    e.auto = true;
  }
  const debut = Math.max(e.x2, e.xb) + margeDroite(e);
  const droite: Intervalle = [debut, debut + e.lext], gauche: Intervalle = [e.x1 - 8 - e.lext, e.x1 - 8];
  // Place imposée à droite ou à gauche : gardée si elle est libre, sinon le texte se place comme un libellé automatique.
  if (e.place === "droite" || e.place === "gauche") {
    if (ecartLibre(autres(), e.place === "droite" ? droite : gauche, 3)) { e.xt = e.place === "droite" ? debut : gauche[0]; return; }
    e.place = null;
    e.auto = true;
  }
  if (e.place === "dessus" || e.place === "dessous") { poserEtage(ctx, ligne, e, [e.place]); return; }
  if (!e.auto) return;
  if (droite[1] <= ctx.x1 - 2 && ecartLibre(autres(), droite, 3)) { e.place = "droite"; e.xt = debut; ligne.barres.push({ iv: [droite[0], droite[1] + 4], e }); }
  else if (!frise && gauche[0] >= ctx.x0 + 2 && ecartLibre(autres(), gauche, 3)) { e.place = "gauche"; e.xt = gauche[0]; ligne.barres.push({ iv: [gauche[0] - 4, gauche[1]], e }); }
  else poserEtage(ctx, ligne, e, ["dessus", "dessous"]);
}

/** Pose un texte au-dessus ou au-dessous, au premier rang où il ne touche aucun autre texte : la ligne grandit d'un rang au besoin. */
function poserEtage(ctx: Contexte, ligne: LigneMP, e: Entite, cotes: ("dessus" | "dessous")[]) {
  const xt = xDessus(ctx, e), iv: Intervalle = [xt, xt + e.lext + 6];
  for (let k = 0; ; k++) for (const cote of cotes) {
    const rangs = cote === "dessus" ? ligne.dessus : ligne.dessous;
    if (!ecartLibre(rangSans(rangs, k, e), iv, 0)) continue;
    (rangs[k] ??= []).push({ iv, e });
    e.place = cote;
    e.etage = k;
    e.xt = xt;
    return;
  }
}

/** Dates sous la ligne (frise) : jalons et barres ; une date qui toucherait la précédente n'est pas écrite. */
function poserDates(ctx: Contexte, ligne: LigneMP, frise: boolean) {
  if (!frise) return;
  const a = ctx.g.afficher;
  const candidates: (DatePosee & { l: number })[] = [];
  const ajouter = (x: number, contenu: string, ancre: DatePosee["ancre"]) => candidates.push({ x, texte: contenu, ancre, l: largeurTexte(ctx, contenu, T.date) });
  for (const e of ligne.entites) {
    if (e.symbole && a.datesJalons) ajouter((e.x1 + e.x2) / 2, jourMois(e.date), "milieu");
    if (a.datesJalons) e.porte.forEach((j, i) => ajouter(e.jx[i], jourMois(j.fin), "milieu"));
    if (e.symbole || a.dates === "aucune") continue;
    const fin = jourMois(e.item.fin), debut = jourMois(e.item.debut);
    if (a.dates === "debutFin" && e.x2 - e.x1 >= largeurTexte(ctx, fin, T.date) + largeurTexte(ctx, debut, T.date) + 8) ajouter(e.x1, debut, "debut");
    if (!e.porte.some((j) => ecartJours(j.fin, e.item.fin) === 0)) ajouter(e.x2, fin, "fin");
  }
  const gauche = (d: { x: number; l: number; ancre: DatePosee["ancre"] }) => (d.ancre === "debut" ? d.x : d.ancre === "fin" ? d.x - d.l : d.x - d.l / 2);
  let dernier = -Infinity;
  for (const d of candidates.sort((p, q) => gauche(p) - gauche(q))) {
    const g0 = Math.max(ctx.x0, Math.min(gauche(d), ctx.x1 - d.l));
    if (g0 <= dernier + 3 || !ecartLibre(rangSans(ligne.dessous, 0, null), [g0, g0 + d.l], 2)) continue;
    ligne.dates.push({ x: g0 + d.l / 2, texte: d.texte, ancre: "milieu" });
    dernier = g0 + d.l;
  }
}

/** Hauteurs d'une ligne : textes au-dessus, place des barres et symboles, référence, textes au-dessous, interligne. */
function mesurerLigne(ctx: Contexte, ligne: LigneMP) {
  const a = ctx.g.afficher;
  const textes = (place: Place) => ligne.entites.filter((e) => e.place === place);
  const dessus = textes("dessus"), dessous = textes("dessous");
  // Un rang de texte : le corps du libellé et son halo (R-halo) ; au-dessus, le premier rang s'arrête au ras de la barre.
  ligne.pas = Math.ceil(Math.max(0, ...[...dessus, ...dessous].map((e) => e.item.style.taille + halo(e.item.style.taille) + 0.5)));
  const rangs = (liste: Entite[]) => (liste.length ? 1 + Math.max(...liste.map((e) => e.etage)) : 0);
  ligne.haut = rangs(dessus) * ligne.pas;
  ligne.slot = Math.max(...ligne.entites.flatMap((e) => [e.hb, ...e.porte.map((j) => j.style.tailleSymbole + 4)]));
  ligne.ref = a.reference && ligne.entites.some((e) => !e.symbole && e.item.reference) ? 4 : 0;
  ligne.bas = Math.max(ligne.dates.length ? 11 : 0, dessous.length ? (rangs(dessous) - 1) * ligne.pas + Math.ceil(Math.max(...dessous.map((e) => e.item.style.taille)) + 3) : 0);
  // Interligne : ce que la hauteur de ligne laisse autour de la place des barres, au moins 4 px.
  ligne.h = ligne.haut + ligne.slot + ligne.ref + ligne.bas + Math.max(4, ctx.g.hauteurLigne * ctx.facteur - ligne.slot);
}

// ─────────────────────────────────────────────────────────────── Hauteurs et positions

/** Hauteur de chaque couloir, de bas en haut : ses lignes, au moins son bloc de libellé ; un parent trop court allonge son dernier enfant. */
export function mesurerCouloir(ctx: Contexte, c: Couloir): number {
  if (!c.enfants.length) {
    const haut = Math.max(4, Math.round(8 * ctx.facteur));
    c.h = Math.max(haut + c.lignes.reduce((s, l) => s + l.h, 0) + 2, c.minimum);
    return c.h;
  }
  c.h = c.enfants.reduce((s, e) => s + mesurerCouloir(ctx, e), 0);
  if (c.h < c.minimum) allonger(c.enfants[c.enfants.length - 1], c.minimum - c.h);
  c.h = Math.max(c.h, c.minimum);
  return c.h;
}
const allonger = (c: Couloir, d: number) => { c.h += d; if (c.enfants.length) allonger(c.enfants[c.enfants.length - 1], d); };

/** Place les couloirs et leurs lignes à partir de `y`. */
export function placerCouloir(ctx: Contexte, c: Couloir, y: number) {
  c.y = y;
  if (!c.enfants.length) {
    let yl = y + Math.max(4, Math.round(8 * ctx.facteur));
    for (const l of c.lignes) { l.y = yl; yl += l.h; }
    return;
  }
  let ye = y;
  for (const e of c.enfants) { placerCouloir(ctx, e, ye); ye += e.h; }
}

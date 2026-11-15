// Habillage de la page : en-tête, titre et chiffres clés, axe du temps, fonds et libellés des couloirs, colonnes de texte, jalons majeurs, date d'état, pied.
import { ajouterJours, debutPeriode, formater, tranches } from "../modele";
import { type Geo, type ItemVue, type Prim, type Valeur } from "../types";
import { C, dateCourte, dateLongue, pourcent, T } from "./apparence";
import { largeurTexte, texte, type Contexte } from "./contexte";
import { infoItem, symboleJalon } from "./elements";
import { avancementPondere, couloirsDuNiveau, feuilles, itemsDe, statCouloir, type Couloir, type LigneMP } from "./rangement";

// ─────────────────────────────────────────────────────────────── En-tête, titre, pied

/** Textes d'en-tête ou de pied : gauche, centre, droite, sur une ligne de base. */
function troisTextes(ctx: Contexte, y: number, textes: { gauche: string; centre: string; droite: string }, couleur: string): Prim[] {
  const prims: Prim[] = [];
  if (textes.gauche) prims.push(texte(ctx, ctx.marge, y, textes.gauche, T.pied, { couleur }));
  if (textes.centre) prims.push(texte(ctx, ctx.largeur / 2, y, textes.centre, T.pied, { couleur, ancre: "milieu" }));
  if (textes.droite) prims.push(texte(ctx, ctx.largeur - ctx.marge, y, textes.droite, T.pied, { couleur, ancre: "fin" }));
  return prims;
}

/** Ligne d'en-tête, si elle a un texte ; rend la hauteur prise. */
export function dessinerEntete(ctx: Contexte): number {
  const e = ctx.g.entete;
  if (!e.gauche && !e.centre && !e.droite) return 0;
  ctx.calques.habillage.push(...troisTextes(ctx, 14, e, C.encre2));
  return 16;
}

/** Pied de page, ligne de base à `y`. */
export function dessinerPied(ctx: Contexte, y: number) {
  ctx.calques.habillage.push(...troisTextes(ctx, y, ctx.g.pied, C.encrePied));
}

/** Titre, sous-titre, chiffres clés et logo ; rend la hauteur prise. */
export function dessinerTitre(ctx: Contexte, y: number, visibles: ItemVue[]): number {
  const g = ctx.g, M = ctx.marge, droite = ctx.largeur - M;
  if (!g.titre.afficher) return g.afficher.dateEtat ? 22 : 8;
  const barres = visibles.filter((i) => i.genre === "tache"), jalons = visibles.filter((i) => i.genre === "jalon");
  const sources = new Set(visibles.map((i) => i.source)).size;
  const etat = ctx.vue.dateEtat;
  const sousTitre = g.titre.sousTitre || [`${sources} sous-projet${sources > 1 ? "s" : ""}`, `${barres.length} phase${barres.length > 1 ? "s" : ""}`, etat !== null ? `état au ${dateLongue(etat)}` : ""].filter(Boolean).join(" · ");
  const enfants: Prim[] = [
    { t: "rect", x: M, y: y + 16, l: 5, h: 40, rx: 2, fond: C.orange },
    texte(ctx, M + 16, y + 36, g.titre.texte || ctx.doc.titre, T.titre, { gras: true, couleur: C.violetFonce }),
    texte(ctx, M + 16, y + 53, sousTitre, T.sousTitre, { couleur: C.encre2 }),
  ];
  const finTitre = M + 16 + Math.max(largeurTexte(ctx, g.titre.texte || ctx.doc.titre, T.titre, true), largeurTexte(ctx, sousTitre, T.sousTitre));
  let xd = droite;
  if (g.logo) { enfants.push({ t: "image", x: xd - 120, y: y + 16, l: 120, h: 40, href: g.logo }); xd -= 132; }
  if (g.titre.chiffres) {
    const chiffres: [string, string][] = [["Sous-projets", String(sources)], ["Phases", String(barres.length)], ["Jalons atteints", `${jalons.filter((j) => j.atteint).length} / ${jalons.length}`], ["Avancement", pourcent(avancementPondere(barres))]];
    // De droite à gauche : chaque case prend la largeur de son texte, et s'arrête avant le titre.
    for (const [libelle, valeur] of chiffres.reverse()) {
      const l = Math.max(104, Math.ceil(Math.max(largeurTexte(ctx, libelle, T.chiffreLibelle), largeurTexte(ctx, valeur, T.chiffre, true)) + 20));
      if (xd - l < finTitre + 24) break;
      enfants.push({ t: "rect", x: xd - l, y: y + 16, l, h: 40, rx: 6, fond: C.bande }, texte(ctx, xd - l + 10, y + 31, libelle, T.chiffreLibelle, { couleur: C.encre2 }), texte(ctx, xd - l + 10, y + 49, valeur, T.chiffre, { gras: true, graisse: 600, couleur: C.violetFonce }));
      xd -= l + 8;
    }
  }
  ctx.calques.habillage.push({ t: "groupe", id: "titre", role: "titre", boite: { x: M, y: y + 10, l: droite - M, h: 52 }, enfants });
  return 78;
}

// ─────────────────────────────────────────────────────────────── Axe du temps

/** Variantes d'un modèle de libellé, de la plus longue à la plus courte : la première qui tient dans sa cellule est écrite. */
function variantesModele(modele: string): string[] {
  return [...new Set([modele, modele.replace("MMMM", "MMM"), modele.replace(/MMMM|MMM/, "M"), modele.replace("AAAA", "AA"), modele.replace("JJJ ", "")])];
}

const RANGS_AXE = [
  { h: 18, fond: C.violetFonce, taille: 11.5, gras: true, graisse: undefined, couleur: C.blanc },
  { h: 15, fond: C.violet, taille: 10, gras: true, graisse: 600, couleur: C.blanc },
  { h: 13, fond: C.mois, taille: 9, gras: false, graisse: undefined, couleur: C.violet },
];

/** Hauteur de l'axe : un rang par niveau affiché. */
export const hauteurAxe = (ctx: Contexte) => ctx.g.axe.niveaux.filter((n) => n.afficher).reduce((s, _, i) => s + RANGS_AXE[i].h, 0);

/** Titre d'une colonne de regroupement. */
export function titreChamp(ctx: Contexte, champ: string): string {
  if (champ === "source") return "Sous-projets";
  const ancetre = /^ancetre(\d)$/.exec(champ);
  if (ancetre) return `Niveau ${ancetre[1]}`;
  const instantane = ctx.doc.instantanes.find((i) => i.id === ctx.vue.instantane);
  for (const p of Object.values(instantane?.plannings ?? {})) { const c = p.champs.find((x) => x.id === champ); if (c) return c.titre; }
  const nom = champ.replace(/^(col|udf|code):/, "");
  return nom.charAt(0).toUpperCase() + nom.slice(1);
}

/** Axe du temps à `y` : bandeaux des niveaux affichés, libellé écrit s'il tient ; en bas, le niveau le plus fin en haut. Le bloc de gauche porte les titres des colonnes. */
export function dessinerAxe(ctx: Contexte, y: number, colonnes: { x: number; l: number; titre: string }[], enBas: boolean): number {
  const axe = ctx.g.axe;
  const niveaux = axe.niveaux.filter((n) => n.afficher);
  const ordre = enBas ? [...niveaux.keys()].reverse() : [...niveaux.keys()];
  const h = hauteurAxe(ctx);
  let yr = y;
  for (const k of ordre) {
    const n = niveaux[k], rang = RANGS_AXE[k];
    for (const tr of tranches(ctx.t0, ctx.t1, n.unite, axe.exercice)) {
      const xa = ctx.x(tr.debut), xb = ctx.x(tr.fin);
      const enfants: Prim[] = [{ t: "rect", x: xa, y: yr, l: Math.max(xb - xa - 1, 0.5), h: rang.h - 1, fond: rang.fond }];
      const libelle = variantesModele(n.format).map((m) => formater(tr.debut, m, axe.exercice)).find((s) => largeurTexte(ctx, s, rang.taille, rang.gras) + 4 < xb - xa);
      if (libelle) enfants.push(texte(ctx, (xa + xb) / 2, yr + rang.h / 2 + rang.taille * 0.33, libelle, rang.taille, { gras: rang.gras, graisse: rang.graisse, couleur: rang.couleur, ancre: "milieu" }));
      ctx.calques.fond.push({ t: "groupe", id: `axe:${enBas ? "bas" : "haut"}:${k}:${tr.debut}`, role: "celluleAxe", boite: { x: xa, y: yr, l: xb - xa, h: rang.h }, enfants });
    }
    yr += rang.h;
  }
  // Bloc de gauche, sombre, avec les titres de colonnes qui tiennent.
  if (ctx.x0 > ctx.marge + 1 && h > 0) {
    ctx.calques.fond.push({ t: "rect", x: ctx.marge, y, l: ctx.x0 - ctx.marge - 1, h: h - 1, fond: C.violetFonce });
    colonnes.forEach((c, i) => {
      if (i > 0) ctx.calques.fond.push({ t: "ligne", x1: c.x - 0.5, y1: y + 4, x2: c.x - 0.5, y2: y + h - 5, trait: C.separateurSombre, ep: 1 });
      if (largeurTexte(ctx, c.titre, T.entete, true) <= c.l - 16) ctx.calques.fond.push({ t: "groupe", id: `colonne:${i}`, role: "colonne", boite: { x: c.x, y, l: c.l, h }, enfants: [texte(ctx, c.x + 12, y + h / 2 + 4, c.titre, T.entete, { gras: true, graisse: 600, couleur: C.blanc })] });
    });
  }
  return h;
}

// ─────────────────────────────────────────────────────────────── Couloirs et lignes

/** Valeur d'une colonne de texte pour un élément : propriété directe (nom, debut, fin, avancement) ou champ de sa première tâche ; dates en JJ/MM/AA. */
export function valeurColonne(item: ItemVue, champ: string): string {
  const directe = (item as unknown as Record<string, unknown>)[champ];
  const v: Valeur = typeof directe === "string" || typeof directe === "number" || typeof directe === "boolean" ? directe : (item.champs[champ] ?? null);
  if (v === null) return "";
  if (typeof v === "boolean") return v ? "oui" : "non";
  if (typeof v === "number" && /^(debut|fin|date|echeance)/i.test(champ)) return dateCourte(v);
  if (typeof v === "number") return String(Math.round(v * 100) / 100).replace(".", ",");
  return v;
}


/** Fonds des lignes : zébrage, week-ends, quadrillage, séparations des couloirs ; puis colonnes de libellés des couloirs et colonnes de texte (gantt). */
export function dessinerCouloirs(ctx: Contexte, racine: Couloir, haut: number, bas: number, largeurs: number[], colonnesTexte: { x: number; l: number; champ: string }[]) {
  const g = ctx.g, M = ctx.marge, f = ctx.calques.fond;
  const niveau0 = racine.enfants.length && racine.niveau === -1 && g.couloirs.length ? racine.enfants : [];
  const lignes = feuilles(racine).flatMap((c) => c.lignes);
  // Zébrage : un couloir du premier niveau sur deux, ou une ligne sur deux sans couloirs.
  if (g.page.zebre) {
    if (niveau0.length) niveau0.forEach((c, i) => { if (i % 2) f.push({ t: "rect", x: M, y: c.y, l: ctx.x1 - M, h: c.h, fond: C.voile }); });
    else lignes.forEach((l, i) => { if (i % 2) f.push({ t: "rect", x: M, y: l.y, l: ctx.x1 - M, h: l.h, fond: C.voile }); });
  }
  // Week-ends ombrés si un jour fait au moins 3 px.
  if (g.axe.weekends && ctx.pxJour >= 3) for (let samedi = ajouterJours(debutPeriode(ctx.t0, "semaine"), 5); samedi < ctx.t1; samedi = ajouterJours(samedi, 7)) {
    const debut = Math.max(samedi, ctx.t0), fin = Math.min(ajouterJours(samedi, 2), ctx.t1);
    if (fin > debut) f.push({ t: "rect", x: ctx.x(debut), y: haut, l: ctx.x(fin) - ctx.x(debut), h: bas - haut, fond: C.weekend });
  }
  // Quadrillage : traits forts aux bornes du premier niveau, fins à celles du deuxième, très fins à celles du troisième.
  const niveaux = g.axe.niveaux.filter((n) => n.afficher);
  const profondeur = g.axe.quadrillage === "aucun" ? 0 : g.axe.quadrillage === "niveau2" ? 2 : 3;
  [C.grilleForte, C.grille, C.grilleFine].slice(0, Math.min(profondeur, niveaux.length)).forEach((trait, k) => {
    for (const tr of tranches(ctx.t0, ctx.t1, niveaux[k].unite, g.axe.exercice).slice(1)) f.push({ t: "ligne", x1: ctx.x(tr.debut), y1: haut, x2: ctx.x(tr.debut), y2: bas, trait, ep: 1 });
  });
  // Lignes : groupes de dépôt pour l'éditeur.
  for (const l of lignes) f.push({ t: "groupe", id: l.cle, role: "ligne", boite: { x: ctx.x0, y: l.y, l: ctx.x1 - ctx.x0, h: l.h }, enfants: [] });
  // Séparations entre couloirs : fortes au premier niveau, fines aux suivants, depuis leur colonne.
  const xColonne = (k: number) => M + largeurs.slice(0, k).reduce((s, l) => s + l, 0);
  g.couloirs.slice(0, 3).forEach((_, k) => couloirsDuNiveau(racine, k).forEach((c, i) => { if (i > 0 || k > 0) f.push({ t: "ligne", x1: k === 0 ? M : xColonne(k), y1: c.y, x2: ctx.x1, y2: c.y, trait: k === 0 ? C.grilleForte : C.grille, ep: 1 }); }));
  f.push({ t: "ligne", x1: ctx.x0, y1: haut, x2: ctx.x0, y2: bas, trait: C.grilleForte, ep: 1 }, { t: "ligne", x1: M, y1: bas, x2: ctx.x1, y2: bas, trait: C.grilleForte, ep: 1 });
  // Colonnes de libellés : fond, filet d'accent, nom (coupé en lignes), chiffres, barre d'avancement.
  g.couloirs.slice(0, 3).forEach((_, k) => {
    const largeur = largeurs[k];
    if (!largeur) return;
    const xc = xColonne(k), taille = T.couloir[k];
    for (const c of couloirsDuNiveau(racine, k)) {
      const enfants: Prim[] = [{ t: "rect", x: xc, y: c.y + 1, l: largeur, h: c.h - 1, fond: C.colonne[k] }, { t: "rect", x: xc, y: c.y + 1, l: 4 - k, h: c.h - 1, fond: C.accentColonne[k] }];
      let yt = c.y + 8 + taille;
      c.lignesNom.forEach((ligne, i) => { enfants.push(texte(ctx, xc + 12, yt, ligne, taille, { gras: true, couleur: [C.violetFonce, C.violet, C.encre][k] })); if (i < c.lignesNom.length - 1) yt += taille + 2.5; });
      if (k < 2) { yt += k === 0 ? 14 : 12; enfants.push(texte(ctx, xc + 12, yt, statCouloir(c), T.stat, { couleur: C.encre2 })); }
      if (k === 0) {
        const lb = Math.min(96, largeur - 24), av = avancementPondere(itemsDe(c));
        enfants.push({ t: "rect", x: xc + 12, y: yt + 7, l: lb, h: 3, rx: 1.5, fond: C.lavande }, { t: "rect", x: xc + 12, y: yt + 7, l: (lb * av) / 100, h: 3, rx: 1.5, fond: C.violet });
      }
      f.push({ t: "groupe", id: c.cle, role: "couloir", boite: { x: xc, y: c.y, l: largeur, h: c.h }, enfants });
    }
  });
  // Colonnes de texte du gantt : la valeur de l'élément de chaque ligne (la colonne a été élargie pour la plus longue).
  for (const col of colonnesTexte) {
    f.push({ t: "ligne", x1: col.x + col.l, y1: haut, x2: col.x + col.l, y2: bas, trait: C.grille, ep: 1 });
    for (const l of lignes) {
      const valeur = l.entites[0] ? valeurColonne(l.entites[0].item, col.champ) : "";
      if (valeur) ctx.calques.textes.push(texte(ctx, col.x + 6, centreLigne(l) + 3.5, valeur, T.colonne, { couleur: C.encre }));
    }
  }
}

/** Centre vertical de la place des barres d'une ligne. */
const centreLigne = (l: LigneMP) => l.y + l.haut + l.slot / 2;

// ─────────────────────────────────────────────────────────────── Jalons majeurs

interface PlaceMajeur { item: ItemVue; x: number; nom: string; detail: string; l: number; cote: "haut" | "bas" | null; rang: number; xl: number }

/** Place des libellés des jalons majeurs : au-dessus ou au-dessous du fil, en alternance, sur deux rangs au plus ; rend les places et la hauteur de la ligne. */
export function placerMajeurs(ctx: Contexte, majeurs: ItemVue[]): { places: PlaceMajeur[]; h: number; fil: number } {
  const plusieurs = new Set(majeurs.map((m) => m.source)).size > 1;
  // Repère court de la source : son nom sans le début commun à toutes (« Sous-projet A » → « A »).
  const noms = ctx.doc.sources.map((s) => s.nom);
  let commun = noms.length > 1 ? noms.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); }) : "";
  commun = commun.slice(0, commun.lastIndexOf(" ") + 1);
  const occupe: Record<string, [number, number][]> = {};
  const places = [...majeurs].sort((a, b) => a.fin - b.fin).map((item, i): PlaceMajeur => {
    const source = ctx.doc.sources.find((s) => s.id === item.source)?.nom ?? "";
    const nom = plusieurs ? `${source.slice(commun.length) || source} · ${item.nom}` : item.nom, detail = dateCourte(item.fin);
    const l = Math.max(largeurTexte(ctx, nom, T.majeur, true), largeurTexte(ctx, detail, T.date));
    const x = ctx.x(item.fin), borne = (v: number) => Math.max(ctx.x0 + 4, Math.min(v, ctx.x1 - l - 4));
    const preference: ("haut" | "bas")[] = i % 2 ? ["bas", "haut"] : ["haut", "bas"];
    for (const rang of [0, 1]) for (const cote of preference) {
      const pris = (occupe[`${cote}${rang}`] ??= []);
      // Centré sur le symbole, sinon poussé contre un voisin, tant que le libellé reste au-dessus de son symbole.
      const essais = [x - l / 2, ...pris.flatMap(([a, b]) => [b + 8, a - 8 - l])].map(borne).filter((xl) => xl <= x && x <= xl + l);
      const xl = essais.find((v) => !pris.some(([a, b]) => v < b + 8 && a < v + l + 8));
      if (xl === undefined) continue;
      pris.push([xl, xl + l]);
      return { item, x, nom, detail, l, cote, rang, xl };
    }
    return { item, x, nom, detail, l, cote: null, rang: 0, xl: borne(x - l / 2) };
  });
  const rangs = (cote: string) => (occupe[`${cote}1`]?.length ? 2 : 1);
  const dessus = Math.max(34, 10 + rangs("haut") * 24), dessous = Math.max(34, 10 + rangs("bas") * 24);
  return { places, h: dessus + dessous, fil: dessus };
}

/** Ligne des jalons majeurs à `y` : fond, titre, fil, symboles, nom et date. */
export function dessinerMajeurs(ctx: Contexte, y: number, placement: ReturnType<typeof placerMajeurs>, dejaDessines: Set<string>, geo: Geo) {
  const { places, h, fil } = placement, yf = y + fil;
  ctx.calques.fond.push({ t: "rect", x: ctx.marge, y, l: ctx.x1 - ctx.marge, h, fond: C.bande });
  if (ctx.x0 - ctx.marge >= 110) ctx.calques.textes.push(texte(ctx, ctx.marge + 12, yf + 4, "Jalons majeurs", T.couloir[0], { gras: true, couleur: C.violetFonce }));
  ctx.calques.fond.push({ t: "ligne", x1: ctx.x0 + 6, y1: yf, x2: ctx.x1 - 6, y2: yf, trait: C.gris, ep: 1 });
  for (const p of places) {
    const taille = p.item.style.tailleSymbole + 1;
    const enfants: Prim[] = symboleJalon(ctx, p.item, p.x, yf, taille);
    if (p.cote) {
      const yn = p.cote === "haut" ? yf - 22 - p.rang * 24 : yf + 20 + p.rang * 24;
      enfants.push(texte(ctx, p.xl + p.l / 2, yn, p.nom, T.majeur, { gras: true, graisse: 600, couleur: C.encre, ancre: "milieu", halo: C.bande }), texte(ctx, p.xl + p.l / 2, yn + 10, p.detail, T.date, { couleur: C.encre2, ancre: "milieu", halo: C.bande }));
    }
    const id = dejaDessines.has(p.item.id) ? `majeur:${p.item.id}` : p.item.id;
    ctx.calques.jalons.push({ t: "groupe", id, role: "jalon", boite: { x: p.x - taille / 2 - 2, y: yf - taille / 2 - 2, l: taille + 4, h: taille + 4 }, enfants, info: infoItem(ctx, p.item) });
    if (!dejaDessines.has(p.item.id)) geo.items[p.item.id] = { x1: p.x - taille / 2, x2: p.x + taille / 2, y, yb: yf - taille / 2, hb: taille, ligne: "majeurs" };
  }
}

// ─────────────────────────────────────────────────────────────── Date d'état

/** Date d'état : trait vertical de l'axe au bas des lignes, étiquette au-dessus de l'axe. */
export function dessinerDateEtat(ctx: Contexte, yAxe: number, bas: number) {
  const etat = ctx.vue.dateEtat;
  if (!ctx.g.afficher.dateEtat || etat === null || etat < ctx.t0 || etat > ctx.t1) return;
  const xe = ctx.x(etat), libelle = `État ${dateLongue(etat)}`, l = largeurTexte(ctx, libelle, T.etat, true) + 12;
  const xg = Math.max(ctx.x0, Math.min(xe - l / 2, ctx.x1 - l));
  ctx.calques.liens.push({ t: "ligne", x1: xe, y1: yAxe - 2, x2: xe, y2: bas, trait: C.turquoise, ep: 2 }, { t: "rect", x: xg, y: yAxe - 16, l, h: 15, rx: 3, fond: C.turquoise });
  ctx.calques.textes.push(texte(ctx, xg + l / 2, yAxe - 5, libelle, T.etat, { gras: true, couleur: C.blanc, ancre: "milieu" }));
}

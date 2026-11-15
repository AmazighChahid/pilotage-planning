// Essais de la mise en page : une règle par essai (R-frise, R-libelle, R-ancre), invariants de la scène du jeu d'essai, formats de page, découpage, dates de l'axe.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JOUR, type Boite, type DocumentMP, type ItemVue, type Prim, type Scene, type Symbole, type Vue } from "../types";
import { documentExemple } from "../exemple";
import { modifierGraphique, retoucher } from "../modele";
import { calculerVue } from "../moteur";
import { cheminSymbole } from "./formes";
import { mesureApprochee, mettreEnPage } from "./index";
import { graphiqueFrise, jeuEssai, versGantt, type JsonMpxj } from "./jeuEssai";

const json = JSON.parse(readFileSync(join(process.env.MPLAN_PROJET ?? "", "essais", "jeu-essai", "Test.mpxj.json"), "utf8")) as JsonMpxj;
const scene = (doc: DocumentMP, vue: Vue) => mettreEnPage(doc, vue, mesureApprochee);

/** Toutes les primitives, groupes dépliés, avec le groupe qui les porte. */
function aplatir(s: Scene): { p: Prim; groupe: string | null; calque: string }[] {
  const sortie: { p: Prim; groupe: string | null; calque: string }[] = [];
  const parcourir = (p: Prim, groupe: string | null, calque: string) => { if (p.t === "groupe") p.enfants.forEach((e) => parcourir(e, p.id, calque)); else sortie.push({ p, groupe, calque }); };
  for (const c of s.calques) c.prims.forEach((p) => parcourir(p, null, c.nom));
  return sortie;
}
/** Boîte d'un texte : de la ligne de base moins le corps à la ligne de base plus les jambages, halo compris. */
function boiteTexte(p: Extract<Prim, { t: "texte" }>): Boite {
  const x = p.ancre === "milieu" ? p.x - p.largeur / 2 : p.ancre === "fin" ? p.x - p.largeur : p.x;
  // R-halo : le halo déborde de la moitié de son épaisseur, max(2, 0,22 × taille).
  const h = p.halo ? Math.max(2, 0.22 * p.taille) / 2 : 0;
  return { x: x - h, y: p.y - p.taille * 0.78 - h, l: p.largeur + 2 * h, h: p.taille + 2 * h };
}
const touche = (a: Boite, b: Boite) => a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;
const groupes = (s: Scene) => s.calques.flatMap((c) => c.prims.filter((p): p is Extract<Prim, { t: "groupe" }> => p.t === "groupe"));
/** Libellés d'éléments hors barre : les textes avec un halo. */
const libellesHors = (s: Scene) => aplatir(s).map((x) => x.p).filter((p): p is Extract<Prim, { t: "texte" }> => p.t === "texte" && !!p.halo);

/** Vue minimale d'une seule source, pour isoler une règle. */
function petiteVue(barres: { id: string; debut: string; fin: string; court?: string; ligne?: string }[]): { doc: DocumentMP; vue: Vue } {
  const base = jeuEssai(json);
  const modele = base.vue.items.find((i) => i.genre === "tache")!;
  const items: ItemVue[] = barres.map((b) => {
    const debut = Date.parse(`${b.debut}T00:00Z`), fin = Date.parse(`${b.fin}T00:00Z`);
    return { ...modele, id: b.id, source: "A", nom: b.court ?? b.id, court: b.court ?? b.id, segments: [{ cle: b.id, nom: b.id, debut, fin, avancement: 50 }], debut, fin, avancement: 50, precedent: null, couloirs: ["A"], ligne: b.ligne ?? null, liens: [] };
  });
  const doc = { ...base.doc, graphique: { ...base.doc.graphique, objets: [], axe: { ...base.doc.graphique.axe, auto: false, debut: Date.UTC(2026, 0, 1), fin: Date.UTC(2027, 0, 1) } } };
  return { doc, vue: { ...base.vue, items } };
}

describe("règles", () => {
  it("R-frise : deux éléments partagent une ligne si leurs barres ne se chevauchent pas et si leurs libellés hors barre ne se touchent pas", () => {
    const { doc, vue } = petiteVue([{ id: "a", debut: "2026-01-05", fin: "2026-03-01" }, { id: "b", debut: "2026-03-02", fin: "2026-05-01" }, { id: "c", debut: "2026-02-01", fin: "2026-04-01" }]);
    const s = scene(doc, vue);
    expect(s.geo.items.a.ligne).toBe(s.geo.items.b.ligne);
    expect(s.geo.items.c.ligne).not.toBe(s.geo.items.a.ligne);
    // Libellé long hors barre : il réserve sa place, l'élément suivant va sur une autre ligne.
    const long = petiteVue([{ id: "a", debut: "2026-01-05", fin: "2026-01-20", court: "Libellé bien trop long pour la barre" }, { id: "b", debut: "2026-01-25", fin: "2026-02-10" }]);
    const s2 = scene(long.doc, long.vue);
    const textes = libellesHors(s2).map(boiteTexte);
    for (const id of ["a", "b"]) { const g = s2.geo.items[id]; for (const t of textes) if (t.y < g.yb + g.hb && g.yb < t.y + t.h) expect(t.x >= g.x2 || t.x + t.l <= g.x1).toBe(true); }
  });

  it("libellé imposé à gauche d'une barre au bord de la zone du temps : il passe à droite, jamais sur la colonne des couloirs", () => {
    const { doc, vue } = petiteVue([{ id: "bord", debut: "2026-01-05", fin: "2026-02-01", court: "Libellé à gauche" }, { id: "loin", debut: "2026-07-01", fin: "2026-08-01", court: "Bien à gauche" }]);
    for (const i of vue.items) i.style = { ...i.style, libelle: "gauche" };
    const s = scene(doc, vue);
    const texte = (contenu: string) => aplatir(s).map((x) => x.p).find((p): p is Extract<Prim, { t: "texte" }> => p.t === "texte" && p.texte === contenu)!;
    expect(texte("Libellé à gauche").x).toBeGreaterThan(s.geo.items.bord.x2);
    expect(texte("Bien à gauche").x + texte("Bien à gauche").largeur).toBeLessThan(s.geo.items.loin.x1);
    expect(texte("Bien à gauche").x).toBeGreaterThan(s.geo.x0);
  });

  it("R-libelle : dans la barre si le libellé tient, sinon à droite si la place est libre, sinon au-dessus", () => {
    const { doc, vue } = petiteVue([{ id: "long", debut: "2026-01-05", fin: "2026-06-01", court: "Dedans" }, { id: "court", debut: "2026-07-01", fin: "2026-07-10", court: "Libre à droite" }, { id: "serre", debut: "2026-09-01", fin: "2026-09-10", court: "Coincé" }, { id: "voisin", debut: "2026-09-11", fin: "2026-12-01", court: "V" }]);
    const s = scene(doc, vue);
    const textes = aplatir(s).filter((x) => x.p.t === "texte") as { p: Extract<Prim, { t: "texte" }>; groupe: string | null }[];
    const de = (contenu: string) => textes.filter((x) => x.p.texte === contenu);
    const dedans = de("Dedans"), g = s.geo.items;
    expect(dedans.length).toBeGreaterThan(0);
    for (const t of dedans) { expect(t.groupe).toBe("long"); expect(t.p.x).toBeGreaterThan(g.long.x1); expect(t.p.x + t.p.largeur).toBeLessThan(g.long.x2); }
    const droite = de("Libre à droite")[0].p;
    expect(droite.x).toBeGreaterThan(g.court.x2);
    const coince = de("Coincé")[0].p;
    expect(coince.y).toBeLessThan(g.serre.yb);
  });

  it("R-ancre : un objet rattaché à un élément garde son décalage en jours et en px ; rattaché à une période, il garde ses dates", () => {
    const { doc, vue } = jeuEssai(json);
    const s = scene(doc, vue);
    const encadre = groupes(s).find((g) => g.id === "o2")!;
    const porteur = s.geo.items["A-6"];
    const pxJour = (s.geo.x1 - s.geo.x0) / ((s.geo.t1 - s.geo.t0) / JOUR);
    const cadre = encadre.enfants.find((p) => p.t === "rect") as Extract<Prim, { t: "rect" }>;
    expect(cadre.x).toBeCloseTo(porteur.x1 + 40 * pxJour, 5);
    expect(cadre.y).toBeCloseTo(porteur.y + 40, 5);
    // L'élément glisse de 30 jours : l'encadré le suit.
    const glisse = jeuEssai(json, { maj: true });
    const s2 = scene(glisse.doc, glisse.vue);
    const cadre2 = groupes(s2).find((g) => g.id === "o2")!.enfants.find((p) => p.t === "rect") as Extract<Prim, { t: "rect" }>;
    expect(cadre2.x).toBeCloseTo(s2.geo.items["A-6"].x1 + 40 * ((s2.geo.x1 - s2.geo.x0) / ((s2.geo.t1 - s2.geo.t0) / JOUR)), 5);
    // Période : bornes aux dates de l'objet.
    const bande = groupes(s).find((g) => g.id === "o1")!.enfants[0] as Extract<Prim, { t: "rect" }>;
    const x = (t: number) => s.geo.x0 + ((t - s.geo.t0) / (s.geo.t1 - s.geo.t0)) * (s.geo.x1 - s.geo.x0);
    expect(bande.x).toBeCloseTo(x(Date.UTC(2026, 7, 3)), 5);
    expect(bande.x + bande.l).toBeCloseTo(x(Date.UTC(2026, 7, 29)), 5);
  });
});

/** Invariants d'une scène : textes dans la page, libellés sans chevauchement, barres dans l'axe, géométrie cohérente. */
function verifierInvariants(s: Scene) {
  const tout = aplatir(s);
  for (const { p } of tout) if (p.t === "texte") {
    const b = boiteTexte(p);
    expect(b.x, p.texte).toBeGreaterThanOrEqual(0);
    expect(b.x + b.l, p.texte).toBeLessThanOrEqual(s.largeur);
    expect(b.y, p.texte).toBeGreaterThanOrEqual(0);
    expect(b.y + b.h, p.texte).toBeLessThanOrEqual(s.hauteur);
  }
  // Libellés hors barre et dates des lignes : deux à deux sans se toucher, et jamais sur une barre.
  const textes = [...libellesHors(s), ...tout.filter((x) => x.calque === "textes" && x.p.t === "texte" && !x.p.halo && x.p.y > s.geo.haut && x.p.y < s.geo.bas && x.p.taille === 9).map((x) => x.p as Extract<Prim, { t: "texte" }>)].map((p) => ({ p, b: boiteTexte(p), g: tout.find((x) => x.p === p)!.groupe }));
  // Deux lignes d'un même libellé (nom et date d'un jalon majeur) partagent leur halo : seules les paires de groupes différents comptent.
  textes.forEach((a, i) => textes.slice(i + 1).forEach((b) => { if (!a.g || a.g !== b.g) expect(touche(a.b, b.b), `${a.p.texte} / ${b.p.texte}`).toBe(false); }));
  const barres = groupes(s).filter((g) => g.role === "item");
  for (const t of textes) for (const g of barres) { const i = s.geo.items[g.id]; expect(touche(t.b, { x: i.x1, y: i.yb, l: i.x2 - i.x1, h: i.hb }), `${t.p.texte} sur ${g.id}`).toBe(false); }
  // Toute barre dans les bornes de l'axe.
  for (const g of barres) { const i = s.geo.items[g.id]; expect(i.x1).toBeGreaterThanOrEqual(s.geo.x0 - 0.01); expect(i.x2).toBeLessThanOrEqual(s.geo.x1 + 0.01); }
  // Géométrie : chaque élément dessiné a sa place, dans sa ligne, et son groupe le contient.
  const lignes = new Map(s.geo.lignes.map((l) => [l.cle, l]));
  for (const g of groupes(s).filter((x) => x.role === "item" || x.role === "jalon")) {
    const i = s.geo.items[g.id.replace(/^majeur:/, "")];
    expect(i, g.id).toBeDefined();
    if (i.ligne !== "majeurs") { const l = lignes.get(i.ligne)!; expect(i.yb).toBeGreaterThanOrEqual(l.y); expect(i.yb + i.hb).toBeLessThanOrEqual(l.y + l.h + 0.01); }
    if (!g.id.startsWith("majeur:")) { expect(g.boite.x).toBeLessThanOrEqual(i.x1 + 0.01); expect(g.boite.x + g.boite.l).toBeGreaterThanOrEqual(i.x2 - 0.01); }
  }
  // Lignes empilées sans se recouvrir.
  const triees = [...s.geo.lignes].sort((a, b) => a.y - b.y);
  triees.slice(1).forEach((l, i) => expect(l.y).toBeGreaterThanOrEqual(triees[i].y + triees[i].h - 0.01));
}

describe("scène du jeu d'essai", () => {
  it("frise par sous-projet : invariants, quatre couloirs, jalons majeurs, légende", () => {
    const { doc, vue } = jeuEssai(json);
    const s = scene(doc, vue);
    verifierInvariants(s);
    expect(s.geo.couloirs.map((c) => c.libelle)).toEqual(["Sous-projet A", "Sous-projet B", "Sous-projet C", "Sous-projet D"]);
    expect(groupes(s).filter((g) => g.role === "legende").length).toBeGreaterThanOrEqual(8);
    expect(groupes(s).some((g) => g.id.startsWith("majeur:"))).toBe(true);
    expect(s.pages).toEqual([{ x: 0, y: 0, l: 1080, h: s.hauteur }]);
    // Compacte : les 23 phases tiennent sur peu de lignes.
    expect(s.geo.lignes.length).toBeLessThanOrEqual(10);
  });

  it("frise après mise à jour : anciennes positions et écarts sans chevauchement", () => {
    const { doc, vue } = jeuEssai(json, { maj: true });
    const s = scene(doc, vue);
    verifierInvariants(s);
    expect(aplatir(s).some(({ p }) => p.t === "rect" && p.tirets === "3 2")).toBe(true);
    expect(aplatir(s).some(({ p }) => p.t === "texte" && p.texte === "+30 j")).toBe(true);
  });

  it("gantt : un élément par ligne, colonnes de texte, liens", () => {
    const base = jeuEssai(json);
    const { doc, vue } = jeuEssai(json, { graphique: versGantt(base.doc.graphique) });
    const s = scene(doc, vue);
    verifierInvariants(s);
    const barres = groupes(s).filter((g) => g.role === "item");
    expect(new Set(barres.map((g) => s.geo.items[g.id].ligne)).size).toBe(barres.length);
    expect(groupes(s).filter((g) => g.role === "lien").length).toBeGreaterThan(10);
  });

  it("toutes les options de dessin : invariants tenus", () => {
    const base = graphiqueFrise();
    const g = { ...base, axe: { ...base.axe, bas: true, weekends: true, quadrillage: "niveau3" as const }, entete: { gauche: "Programme", centre: "Diffusion restreinte", droite: "Rang 0" }, afficher: { ...base.afficher, reference: true, echeance: true, critique: true, pourcentage: true, dates: "fin" as const, liens: true }, couloirs: [{ champ: "source", tri: "decroissant" as const, afficherLibelle: true }, { champ: "nature", tri: "croissant" as const, afficherLibelle: true }], legende: { ...base.legende, titre: "Légende" } };
    const { doc, vue } = jeuEssai(json, { graphique: g });
    for (const i of vue.items) i.couloirs = [i.source, String(i.champs.nature ?? "Jalons")];
    const s = scene(doc, vue);
    verifierInvariants(s);
    expect(s.geo.couloirs.filter((c) => c.niveau === 0).map((c) => c.libelle)[0]).toBe("Sous-projet D");
  });

  it("jalons à leur propre place, légende en haut puis à droite, échéances : invariants tenus", () => {
    for (const position of ["haut", "droite"] as const) {
      const g = graphiqueFrise();
      const { doc, vue } = jeuEssai(json, { graphique: { ...g, legende: { ...g.legende, position }, afficher: { ...g.afficher, jalonsSurLignes: false, echeance: true } } });
      for (const i of vue.items) if (i.champs.nature === "Travaux") i.echeance = i.fin - 20 * JOUR;
      const s = scene(doc, vue);
      verifierInvariants(s);
      expect(groupes(s).filter((x) => x.role === "jalon" && !x.id.startsWith("majeur:")).length).toBe(vue.items.filter((i) => i.genre === "jalon").length);
      if (position === "droite") expect(groupes(s).filter((x) => x.role === "legende").every((x) => x.boite.x > s.geo.x1)).toBe(true);
      expect(aplatir(s).filter(({ p }) => p.t === "ligne" && p.trait === "#F26B43").length).toBeGreaterThanOrEqual(4);
    }
  });

  it("bornes saisies : une barre à cheval sur une borne est coupée au bord, un élément ou une période hors de la fenêtre ne se dessine pas", () => {
    const g = graphiqueFrise();
    const debut = Date.UTC(2026, 6, 1), fin = Date.UTC(2026, 9, 1);
    const { doc, vue } = jeuEssai(json, { graphique: { ...g, axe: { ...g.axe, auto: false, debut, fin } } });
    // Deux périodes ombrées : l'une dans la fenêtre, l'autre après elle.
    const bande = documentExemple().graphique.objets.find((o) => o.type === "bande")!;
    doc.graphique.objets = [{ ...bande, id: "o1", ancre: { type: "periode", debut: Date.UTC(2026, 7, 3), fin: Date.UTC(2026, 7, 29), y: 0 } }, { ...bande, id: "o2", ancre: { type: "periode", debut: Date.UTC(2027, 7, 3), fin: Date.UTC(2027, 7, 29), y: 0 } }];
    const s = scene(doc, vue);
    expect(groupes(s).filter((x) => x.role === "objet").map((x) => x.id)).toEqual(["o1"]);
    const barres = vue.items.filter((i) => i.genre === "tache" && !i.masque);
    const dedans = barres.filter((i) => i.fin >= debut && i.debut <= fin), dehors = barres.filter((i) => i.fin < debut || i.debut > fin);
    expect(dehors.length).toBeGreaterThan(0);
    expect(dedans.some((i) => i.debut < debut || i.fin > fin)).toBe(true);
    for (const i of dehors) expect(s.geo.items[i.id]).toBeUndefined();
    for (const i of dedans) {
      const b = s.geo.items[i.id];
      expect(b.x1).toBeGreaterThanOrEqual(s.geo.x0 - 0.01);
      expect(b.x2).toBeLessThanOrEqual(s.geo.x1 + 0.01);
    }
    // Les chiffres clés comptent les éléments de la fenêtre, pas ceux qu'elle laisse dehors.
    const titre = groupes(s).find((x) => x.role === "titre")!;
    const textes = titre.enfants.flatMap((p) => (p.t === "texte" ? [p.texte] : []));
    expect(textes[textes.indexOf("Phases") + 1]).toBe(String(dedans.length));
  });

  it("week-ends ombrés quand un jour fait au moins 3 px", () => {
    const g = graphiqueFrise();
    const court = { ...g, axe: { ...g.axe, auto: false, debut: Date.UTC(2026, 6, 1), fin: Date.UTC(2026, 9, 1), weekends: true } };
    const { doc, vue } = jeuEssai(json, { graphique: court });
    vue.items = vue.items.filter((i) => i.debut >= Date.UTC(2026, 6, 1) && i.fin <= Date.UTC(2026, 9, 1));
    const s = scene(doc, vue);
    expect(aplatir(s).filter(({ p }) => p.t === "rect" && p.fond === "#F3F1F6").length).toBe(13);
    const large = scene(jeuEssai(json, { graphique: { ...g, axe: { ...g.axe, weekends: true } } }).doc, jeuEssai(json).vue);
    expect(aplatir(large).some(({ p }) => p.t === "rect" && p.fond === "#F3F1F6")).toBe(false);
  });

  it("primitives pour les exports : symbole et forme natifs avec leur boîte, motifs sur chemin, pointillés, demi-gras, reste de légende", () => {
    const g = graphiqueFrise();
    const { doc, vue } = jeuEssai(json, { maj: true, graphique: { ...g, barre: { ...g.barre, forme: "chevron", motif: "hachures" } } });
    for (const i of vue.items) if (i.genre === "tache") i.style = { ...i.style, forme: "chevron", motif: "hachures" };
    vue.legende[0].couleurReste = "#123456";
    const tout = aplatir(scene(doc, vue)).map((x) => x.p);
    const chemins = tout.filter((p): p is Extract<Prim, { t: "chemin" }> => p.t === "chemin");
    const symboles = chemins.filter((p) => p.symbole);
    expect(symboles.length).toBeGreaterThan(30);
    for (const p of symboles) expect(p.boite!.l).toBeCloseTo(p.boite!.h, 5);
    expect(chemins.some((p) => p.forme === "chevron" && p.boite && p.motif === "hachures")).toBe(true);
    expect(chemins.some((p) => p.symbole && p.tirets === "3 2")).toBe(true);
    expect(tout.some((p) => p.t === "texte" && p.texte === "APS" && p.graisse === 600)).toBe(true);
    expect(tout.some((p) => p.t === "rect" && p.fond === "#123456")).toBe(true);
  });

  it("les douze symboles et les six formes de barre se dessinent", () => {
    const symboles: Symbole[] = ["losange", "triangle", "triangleBas", "rond", "carre", "etoile", "drapeau", "hexagone", "croix", "coche", "fleche", "goutte"];
    for (const sy of symboles) expect(cheminSymbole(sy, 10, 10, 5)).toMatch(/^M[-\d.,LAaZ ]+Z$/);
    for (const forme of ["arrondie", "rectangle", "chevron", "fleche", "fine", "crochets"] as const) {
      const g = graphiqueFrise();
      const { doc, vue } = jeuEssai(json, { graphique: { ...g, barre: { ...g.barre, forme } } });
      for (const i of vue.items) i.style.forme = forme;
      const s = scene(doc, vue);
      expect(aplatir(s).every(({ p }) => !JSON.stringify(p).includes("NaN")), forme).toBe(true);
    }
  });
});

describe("format de page et découpage", () => {
  it("16:9 : la page garde sa hauteur, les lignes se réduisent pour tenir", () => {
    const g = graphiqueFrise();
    const { doc, vue } = jeuEssai(json, { graphique: { ...g, page: { ...g.page, format: "16:9" } } });
    const s = scene(doc, vue);
    verifierInvariants(s);
    expect(s.hauteur).toBe(608);
    expect(s.pages).toHaveLength(1);
  });

  it("F38 : trop long pour le format, la scène se découpe en pages sans couper une ligne ni un couloir de dernier niveau", () => {
    const g = graphiqueFrise();
    const { doc, vue } = jeuEssai(json, { graphique: { ...g, disposition: "gantt", page: { ...g.page, format: "A4" } } });
    // Seize sous-projets : quatre copies de chacun.
    const items = [1, 2, 3, 4].flatMap((n) => vue.items.map((i) => ({ ...i, id: `${i.id}~${n}`, porteur: i.porteur ? `${i.porteur}~${n}` : null, couloirs: [`${i.source}${n}`], liens: [] })));
    const s = scene(doc, { ...vue, items, nomsCouloirs: Object.fromEntries(items.map((i) => [i.couloirs[0], `Sous-projet ${i.couloirs[0]}`])) });
    expect(s.pages.length).toBeGreaterThan(1);
    for (const p of s.pages) expect(p.h).toBe(Math.round((1080 * 210) / 297));
    for (const p of s.pages.slice(1)) {
      for (const l of s.geo.lignes) expect(p.y <= l.y || p.y >= l.y + l.h - 0.01, `coupure ${p.y} dans la ligne ${l.cle}`).toBe(true);
      for (const c of s.geo.couloirs) expect(p.y <= c.y || p.y >= c.y + c.h - 0.01 || c.h > p.h, `coupure ${p.y} dans le couloir ${c.cle}`).toBe(true);
    }
    expect(s.hauteur).toBeGreaterThanOrEqual(s.pages[s.pages.length - 1].y + s.pages[0].h);
  });
});

describe("vraie vue", () => {
  it("documentExemple → calculerVue → mettreEnPage : invariants ; avec les remèdes proposés au modèle, la même page que le jeu d'essai", () => {
    const doc = documentExemple();
    const vue = calculerVue(doc);
    verifierInvariants(scene(doc, vue));
    // Remèdes proposés au lot 2 (rapport, « Suite ») : jalons majeurs de la maquette, jalon sans phase non dessiné.
    for (const i of vue.items) { if (/^(Fin de projet|Bon pour exécution)/.test(i.nom)) i.majeur = true; if (i.genre === "jalon" && !i.porteur) i.masque = true; }
    const s = scene(doc, vue);
    verifierInvariants(s);
    const essai = jeuEssai(json);
    const r = scene(essai.doc, essai.vue);
    const compte = (x: Scene, role: string) => groupes(x).filter((g) => g.role === role).length;
    expect(s.geo.couloirs.map((c) => c.libelle)).toEqual(r.geo.couloirs.map((c) => c.libelle));
    for (const role of ["item", "jalon", "legende", "objet"]) expect(compte(s, role), role).toBe(compte(r, role));
    expect(s.geo.lignes.map((l) => l.h)).toEqual(r.geo.lignes.map((l) => l.h));
    expect(s.hauteur).toBe(r.hauteur);
  });
});

/** Exemple en gantt, comme le gabarit « Gantt simple » : barres fines, nom et dates à droite. */
function exempleGantt(): DocumentMP {
  const doc = documentExemple();
  const g = doc.graphique;
  return modifierGraphique(doc, { disposition: "gantt", hauteurLigne: 20, barre: { ...g.barre, hauteur: 12, gras: false }, afficher: { ...g.afficher, dates: "debutFin" } });
}

describe("D12 : ligne partagée", () => {
  /** Aucune boîte de libellé ne recouvre un autre libellé ni une barre ; un libellé écrit dans sa barre ne passe sur aucune autre barre. */
  function sansRecouvrement(s: Scene) {
    verifierInvariants(s);
    const barres = groupes(s).filter((g) => g.role === "item");
    for (const g of barres) for (const { p } of aplatir({ ...s, calques: [{ nom: "barres", prims: [g] }] })) {
      if (p.t !== "texte") continue;
      for (const autre of barres) if (autre.id !== g.id) { const i = s.geo.items[autre.id]; expect(touche(boiteTexte(p), { x: i.x1, y: i.yb, l: i.x2 - i.x1, h: i.hb }), `${p.texte} sur ${autre.id}`).toBe(false); }
    }
  }

  it("gantt : barres déposées sur une même ligne (retouche `ligne`) : libellés sans recouvrement, la ligne grandit d'autant de rangs qu'il faut", () => {
    const base = exempleGantt();
    // Comme la recette (capture 11-33) : les phases du sous-projet A sont toutes déposées sur une ligne ; « Approvisionnement » et « Réalisation » se chevauchent dans le temps.
    const phases = calculerVue(base).items.filter((i) => i.source === "s1" && i.genre === "tache").map((i) => i.id);
    const doc = phases.reduce((d, id) => retoucher(d, id, { ligne: "partagee" }), base);
    const s = scene(doc, calculerVue(doc));
    sansRecouvrement(s);
    for (const id of phases) expect(s.geo.items[id].ligne, id).toBe("partagee");
    // Chaque libellé reste écrit, en entier.
    for (const nom of ["Avant-projet sommaire", "Avant-projet détaillé", "Dossier de consultation", "Études d'exécution", "Approvisionnement", "Réalisation", "Essais et mise en service", "Réception"]) expect(aplatir(s).some(({ p }) => p.t === "texte" && p.texte.startsWith(nom)), nom).toBe(true);
    expect(s.geo.lignes.find((l) => l.cle === "partagee")!.h).toBeGreaterThan(40);
  });

  it("gantt et frise : « ligne par champ » range plusieurs éléments par ligne, libellés sans recouvrement", () => {
    for (const disposition of ["gantt", "frise"] as const) {
      const doc = modifierGraphique(exempleGantt(), { disposition, lignePar: "source" });
      const vue = calculerVue(doc);
      const s = scene(doc, vue);
      sansRecouvrement(s);
      expect(s.geo.lignes.length, disposition).toBeLessThan(vue.items.filter((i) => i.genre === "tache").length);
    }
  });
});


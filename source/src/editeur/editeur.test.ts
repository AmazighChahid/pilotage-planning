// Essais de l'éditeur sans DOM : rattachement des objets (R-ancre) et leur tenue à la mise à jour, aimantation, dépôt d'un élément sur une ligne, ordre des couloirs, plans, ce que touche le pointeur, liens tracés et lus.
import { describe, expect, it } from "vitest";
import { dateEtatExemple, documentExemple, miseAJourExemple } from "../exemple";
import { mettreEnPage, mesureApprochee } from "../miseEnPage";
import { ajouterJours, ajouterLien, ajouterObjet, COULEURS, mettreAJour, modifierGraphique, ordonnerCouloirs, POLICE } from "../modele";
import { calculerVue } from "../moteur";
import { JOUR, type DocumentMP, type Prim, type Scene } from "../types";
import { aimanter, aimanterBord, guidesDe } from "./aimantation";
import { ancrer, auJour, boiteDe, deplacer, elementSous, indexer, pxParJour, tDe, toucher, xDe } from "./geometrie";
import { changerPlan, changerTypeLien, deposerSurLigne, deplacerObjets, dupliquerObjets, lignesPossibles, objetNeuf, placePeriode, rattacher } from "./operations";

const dessiner = (doc: DocumentMP) => { const vue = calculerVue(doc); return { vue, scene: mettreEnPage(doc, vue, mesureApprochee) }; };
/** Boîte du groupe d'identifiant donné dans la scène. */
const groupe = (scene: Scene, id: string) => {
  for (const c of scene.calques) for (const p of c.prims) if (p.t === "groupe" && p.id === id) return p as Extract<Prim, { t: "groupe" }>;
  throw new Error(`groupe ${id} absent`);
};
const PHASE = "s1:27";
/** Document dont le planning C donne à la tâche 32 (Essais) la tâche 17 (Études d'exécution) pour prédécesseur : un lien lu entre deux éléments. */
const avecLienLu = (doc: DocumentMP): DocumentMP => ({ ...doc, instantanes: doc.instantanes.map((i) => (i.id !== doc.courant ? i : { ...i, plannings: { ...i.plannings, s3: { ...i.plannings.s3, taches: i.plannings.s3.taches.map((t) => (t.cle === "32" ? { ...t, liens: [{ de: "17", type: "FD" as const, decalage: 0 }] } : t)) } } })) });

describe("R-ancre : position ↔ rattachement", () => {
  const doc = documentExemple();
  const { scene } = dessiner(doc);
  const geo = scene.geo;
  const boite = { x: 512.5, y: 300.25, l: 140, h: 36 };

  it("R-ancre : page, position fixe aller-retour", () => {
    const place = ancrer({ type: "texte" }, boite, { type: "page" }, geo);
    expect(place.ancre).toEqual({ type: "page", x: 512.5, y: 300.25 });
    expect(boiteDe({ type: "texte", ...place }, geo)).toEqual(boite);
  });

  it("R-ancre : période, dates au jour près, la forme s'étend sur la période, le texte garde sa largeur", () => {
    const place = ancrer({ type: "rect" }, boite, { type: "periode" }, geo);
    if (place.ancre.type !== "periode") throw new Error("période attendue");
    expect(place.ancre.debut % JOUR).toBe(0);
    expect(place.ancre.fin % JOUR).toBe(0);
    const retour = boiteDe({ type: "rect", ...place }, geo)!;
    expect(Math.abs(retour.x - boite.x)).toBeLessThanOrEqual(pxParJour(geo) / 2 + 1e-9);
    expect(Math.abs(retour.l - boite.l)).toBeLessThanOrEqual(pxParJour(geo) + 1e-9);
    expect(retour.y).toBe(boite.y);
    const texte = boiteDe({ type: "texte", ...ancrer({ type: "texte" }, boite, { type: "periode" }, geo) }, geo)!;
    expect(texte.l).toBe(140);
    expect(auJour(tDe(geo, xDe(geo, Date.UTC(2026, 5, 3, 13)))) ).toBe(Date.UTC(2026, 5, 4));
  });

  it("R-ancre : élément, décalage en jours depuis son début et en px depuis le haut de sa ligne", () => {
    const place = ancrer({ type: "texte" }, boite, { type: "element", element: PHASE }, geo);
    if (place.ancre.type !== "element") throw new Error("élément attendu");
    const porteur = geo.items[PHASE];
    expect(place.ancre.dj).toBeCloseTo((boite.x - porteur.x1) / pxParJour(geo), 9);
    expect(place.ancre.dy).toBeCloseTo(boite.y - porteur.y, 9);
    const retour = boiteDe({ type: "texte", ...place }, geo)!;
    expect(retour.x).toBeCloseTo(boite.x, 9);
    expect(retour.y).toBeCloseTo(boite.y, 9);
  });

  it("R-ancre : la boîte calculée par l'éditeur est celle que dessine la mise en page", () => {
    for (const o of doc.graphique.objets) {
      const b = boiteDe(o, geo)!, g = groupe(scene, o.id);
      expect(g.boite.x).toBeCloseTo(b.x, 6);
      expect(g.boite.y).toBeCloseTo(b.y, 6);
      expect(g.boite.l).toBeCloseTo(b.l, 6);
    }
  });

  it("R-ancre : un déplacement garde le rattachement", () => {
    const encadre = doc.graphique.objets.find((o) => o.type === "encadre")!;
    const place = deplacer(encadre, geo, 30, -12)!;
    expect(place.ancre.type).toBe("element");
    if (place.ancre.type !== "element" || encadre.ancre.type !== "element") return;
    expect(place.ancre.element).toBe(encadre.ancre.element);
    expect(place.ancre.dj).toBeCloseTo(encadre.ancre.dj + 30 / pxParJour(geo), 9);
    expect(place.ancre.dy).toBeCloseTo(encadre.ancre.dy - 12, 9);
    const bande = doc.graphique.objets.find((o) => o.type === "bande")!;
    const glissee = deplacer(bande, geo, 10 * pxParJour(geo), 80)!;
    if (glissee.ancre.type !== "periode" || bande.ancre.type !== "periode") throw new Error("période attendue");
    expect(glissee.ancre.debut).toBe(ajouterJours(bande.ancre.debut, 10));
    expect(glissee.ancre.fin).toBe(ajouterJours(bande.ancre.fin, 10));
    expect(glissee.ancre.y).toBe(bande.ancre.y);
  });

  it("R-ancre : à la pose, l'objet se rattache à l'élément sous lui, sinon à la page", () => {
    const g = geo.items[PHASE];
    expect(elementSous(geo, (g.x1 + g.x2) / 2, g.yb + g.hb / 2)).toBe(PHASE);
    expect(elementSous(geo, geo.x0 + 1, geo.haut - 40)).toBeNull();
  });
});

describe("R-ancre : tenue à la mise à jour du planning", () => {
  it("R-ancre : un objet posé sur une phase la suit ; sur une période, il garde ses dates ; sur la page, sa place", () => {
    let doc = documentExemple();
    const { scene } = dessiner(doc);
    const g = scene.geo.items[PHASE];
    const surPhase = ancrer({ type: "texte" }, { x: g.x1 + 20, y: g.y - 4, l: 120, h: 24 }, { type: "element", element: elementSous(scene.geo, g.x1 + 20, g.yb + 2)! }, scene.geo);
    doc = ajouterObjet(doc, objetNeuf("texte", surPhase, POLICE));
    doc = ajouterObjet(doc, objetNeuf("rect", ancrer({ type: "rect" }, { x: 600, y: 200, l: 80, h: 30 }, { type: "periode" }, scene.geo), POLICE));
    doc = ajouterObjet(doc, objetNeuf("ellipse", { ancre: { type: "page", x: 40, y: 500 }, l: 50, h: 30 }, POLICE));
    const [texte, forme, rond] = doc.graphique.objets.slice(-3);
    const avant = dessiner(doc).scene;

    const apres = mettreAJour(doc, miseAJourExemple(), { mode: "nouveau", date: ajouterJours(dateEtatExemple(), 30), libelle: "Essai" });
    expect(apres.graphique.objets).toEqual(doc.graphique.objets);
    const s2 = dessiner(apres).scene, geo2 = s2.geo;
    // La phase a glissé de 30 jours : l'objet garde son écart en jours depuis son début.
    const debutAvant = tDe(avant.geo, avant.geo.items[PHASE].x1), debutApres = tDe(geo2, geo2.items[PHASE].x1);
    expect(Math.round((debutApres - debutAvant) / JOUR)).toBe(30);
    const bt = groupe(s2, texte.id).boite;
    expect(bt.x).toBeCloseTo(geo2.items[PHASE].x1 + 20 * (pxParJour(geo2) / pxParJour(avant.geo)), 6);
    expect(bt.y).toBeCloseTo(geo2.items[PHASE].y - 4, 6);
    expect(tDe(geo2, bt.x) - tDe(avant.geo, groupe(avant, texte.id).boite.x)).toBeCloseTo(30 * JOUR, -3);
    // La forme sur une période reste sur ses dates ; l'ellipse sur la page ne bouge pas.
    if (forme.ancre.type !== "periode") throw new Error("période attendue");
    expect(groupe(s2, forme.id).boite.x).toBeCloseTo(xDe(geo2, forme.ancre.debut), 6);
    expect(groupe(s2, rond.id).boite).toMatchObject({ x: 40, y: 500 });
  });
});

describe("Aimantation", () => {
  const voisins = [{ x: 100, y: 100, l: 50, h: 20 }];
  it("cale un bord sur le repère voisin à seuil près, et trace le guide", () => {
    const r = aimanter({ x: 147, y: 160, l: 30, h: 10 }, voisins, 6);
    expect(r.x).toBe(150);
    expect(r.y).toBe(160);
    expect(r.guides).toContainEqual({ axe: "x", position: 150, debut: 100, fin: 170 });
  });
  it("cale le centre sur le centre voisin", () => {
    expect(aimanter({ x: 113, y: 300, l: 20, h: 10 }, voisins, 6).x).toBe(115);
  });
  it("laisse la position au-delà du seuil", () => {
    expect(aimanter({ x: 160, y: 300, l: 30, h: 10 }, voisins, 6)).toEqual({ x: 160, y: 300, guides: [] });
  });
  it("cale un bord étiré, et les guides relèvent les alignements exacts", () => {
    expect(aimanterBord(97, [100, 125, 150], 6)).toBe(100);
    expect(aimanterBord(90, [100], 6)).toBe(90);
    expect(guidesDe({ x: 100, y: 200, l: 10, h: 10 }, voisins).map((g) => g.axe)).toEqual(["x"]);
  });
});

describe("Gestes sur le document", () => {
  it("F21 : un élément déposé sur une autre ligne de son couloir la rejoint (retouche ligne) ; à part, il a sa ligne", () => {
    const doc = documentExemple();
    const { scene, vue } = dessiner(doc);
    const lignes = lignesPossibles(scene.geo, vue, PHASE);
    expect(lignes.length).toBeGreaterThan(1);
    const cible = lignes.find((l) => l.cle !== scene.geo.items[PHASE].ligne)!;
    const voisin = Object.entries(scene.geo.items).find(([, g]) => g.ligne === cible.cle)![0];
    const apres = deposerSurLigne(doc, scene.geo, vue, PHASE, cible.cle, false);
    expect(apres.graphique.retouches[PHASE].ligne).toBe(apres.graphique.retouches[voisin].ligne);
    const s2 = dessiner(apres).scene;
    expect(s2.geo.items[PHASE].ligne).toBe(s2.geo.items[voisin].ligne);
    const aPart = deposerSurLigne(apres, s2.geo, calculerVue(apres), PHASE, s2.geo.items[PHASE].ligne, true);
    const s3 = dessiner(aPart).scene;
    expect(Object.values(s3.geo.items).filter((g) => g.ligne === s3.geo.items[PHASE].ligne)).toHaveLength(1);
  });

  it("F18 : glisser un couloir change l'ordre des sources", () => {
    const doc = documentExemple();
    const ordre = dessiner(doc).scene.geo.couloirs.filter((c) => c.niveau === 0).map((c) => c.cle);
    const inverse = [...ordre].reverse();
    const apres = ordonnerCouloirs(doc, 0, inverse);
    expect(apres.sources.map((s) => s.id)).toEqual(["s4", "s3", "s2", "s1"]);
    expect(dessiner(apres).scene.geo.couloirs.filter((c) => c.niveau === 0).map((c) => c.cle)).toEqual(inverse);
  });

  it("F33 : déplacer, rattacher, dupliquer, changer de plan, poser une période", () => {
    const doc = documentExemple();
    const geo = dessiner(doc).scene.geo;
    const [bande, encadre] = doc.graphique.objets;
    const deplace = deplacerObjets(doc, geo, [encadre.id], 10, 5);
    expect(boiteDe(deplace.graphique.objets[1], geo)!.x).toBeCloseTo(boiteDe(encadre, geo)!.x + 10, 9);
    const surPage = rattacher(doc, geo, encadre.id, { type: "page" });
    expect(surPage.graphique.objets[1].ancre.type).toBe("page");
    expect(boiteDe(surPage.graphique.objets[1], geo)).toEqual(boiteDe(encadre, geo));
    const { doc: double, copies } = dupliquerObjets(doc, geo, [encadre.id]);
    expect(copies).toEqual(["o3"]);
    expect(double.graphique.objets[2].ancre).toMatchObject({ type: "element", element: PHASE });
    expect(changerPlan(doc, [bande.id], "avancer").graphique.objets.map((o) => o.id)).toEqual([encadre.id, bande.id]);
    expect(changerPlan(doc, [encadre.id], "dernier").graphique.objets.map((o) => o.id)).toEqual([encadre.id, bande.id]);
    expect(changerPlan(doc, [encadre.id], "premier")).toBe(doc);
    const periode = placePeriode(geo, 700, 650);
    if (periode.ancre.type !== "periode") throw new Error("période attendue");
    expect(periode.ancre.fin).toBeGreaterThan(periode.ancre.debut);
    expect(periode.ancre.debut % JOUR).toBe(0);
  });

  it("le pointeur touche une barre, son libellé, un objet, un couloir, le titre ou le fond", () => {
    const doc = documentExemple();
    const { scene } = dessiner(doc);
    const index = indexer(scene), geo = scene.geo, objets = doc.graphique.objets;
    const g = geo.items[PHASE];
    expect(toucher(index, geo, objets, (g.x1 + g.x2) / 2, g.yb + g.hb / 2, 4)).toEqual({ sorte: "element", id: PHASE, partie: "barre" });
    const encadre = boiteDe(objets[1], geo)!;
    expect(toucher(index, geo, objets, encadre.x + 10, encadre.y + 10, 4)).toEqual({ sorte: "objet", id: objets[1].id });
    const couloir = geo.couloirs[0];
    expect(toucher(index, geo, objets, 30, couloir.y + 10, 4)).toEqual({ sorte: "couloir", cle: couloir.cle });
    expect(toucher(index, geo, objets, 200, groupe(scene, "titre").boite.y + 20, 4)).toEqual({ sorte: "titre", partie: "titre" });
    // La période ne se prend que par ses bords ou son étiquette : son intérieur laisse le fond.
    const bande = boiteDe(objets[0], geo)!;
    expect(toucher(index, geo, objets, bande.x + bande.l / 2, geo.haut + 3, 4).sorte).not.toBe("objet");
    expect(toucher(index, geo, objets, bande.x + 1, geo.haut + 3, 4)).toEqual({ sorte: "objet", id: objets[0].id });
    const libelle = [...index.libelles.entries()][0];
    expect(toucher(index, geo, objets, libelle[1].boite.x + 2, libelle[1].boite.y + libelle[1].boite.h / 2, 4)).toEqual({ sorte: "element", id: libelle[0], partie: "libelle" });
  });

  it("F32 : un lien se prend sur son tracé ; tracé à la main, il change de type ; lu dans le planning, il garde son identifiant « lien: »", () => {
    let doc = ajouterLien(documentExemple(), { de: "s1:22", vers: "s1:32", type: "FD", couleur: COULEURS.encre });
    doc = modifierGraphique(doc, { afficher: { ...doc.graphique.afficher, liens: true } });
    const { scene } = dessiner(doc);
    const index = indexer(scene);
    const points = index.liens.get("l1")!;
    expect(points.length).toBeGreaterThan(1);
    // Le lien tracé n'est dessiné qu'une fois, sous son identifiant ; un prédécesseur lu entre deux éléments est un « lien: ».
    expect([...index.liens.keys()].filter((id) => id === "l1" || id === "lien:s1:22>s1:32")).toEqual(["l1"]);
    expect(indexer(dessiner(avecLienLu(doc)).scene).liens.has("lien:s3:17>s3:32")).toBe(true);
    // Points du tracé pris de 3 en 3 px : hors des barres et des libellés (qui restent au-dessus), le pointeur y touche le lien.
    const echantillons = points.slice(1).flatMap(([xb, yb], i) => { const [xa, ya] = points[i], n = Math.max(1, Math.ceil(Math.hypot(xb - xa, yb - ya) / 3)); return Array.from({ length: n }, (_, k) => [xa + ((xb - xa) * k) / n, ya + ((yb - ya) * k) / n] as const); });
    const touches = echantillons.map(([x, y]) => toucher(index, scene.geo, doc.graphique.objets, x, y, 4));
    expect(touches.filter((t) => t.sorte === "lien").length).toBeGreaterThan(0);
    expect(touches.every((t) => t.sorte === "lien" ? t.id === "l1" : t.sorte === "element" || t.sorte === "objet")).toBe(true);
    const dd = changerTypeLien(doc, "l1", "DD");
    expect(dd.graphique.liens[0].type).toBe("DD");
    expect(changerTypeLien(dd, "l1", "DD")).toBe(dd);
    expect(changerTypeLien(dd, "lien:s1:22>s1:32", "FF")).toBe(dd);
  });
});

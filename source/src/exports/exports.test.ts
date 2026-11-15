// Essais des exports sans navigateur : SVG (XML bien formé, une marque par primitive, attributs), PowerPoint (formes natives des symboles et formes déclarés), lecture des chemins, CSV.
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { documentEssai, FORMES, sceneCouverture, sceneDecoupee, sceneDense, sceneSymboles, SYMBOLES, vueEssai } from "../rendu/essai-scene";
import type { Prim, Scene } from "../types";
import { formeNative, lireChemin } from "./chemins";
import { vueEnCsv } from "./csv";
import { sceneEnPptx } from "./pptx";
import { sceneEnSvg, svgDeCadre } from "./svg";

/** Vérifie qu'un XML est bien formé (balises équilibrées, attributs entre guillemets, « & » et « < » échappés) ; rend les balises ouvertes, dans l'ordre. */
function balises(xml: string): string[] {
  const corps = xml.replace(/^<\?xml[^?]*\?>\s*/, "");
  const jeton = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>|([^<]+)|(<)/g;
  const pile: string[] = [];
  const ouvertes: string[] = [];
  for (const m of corps.matchAll(jeton)) {
    if (m[6]) throw new Error(`« < » isolé à la position ${m.index}`);
    const brut = m[5] ?? m[3] ?? "";
    if (/&(?!amp;|lt;|gt;|quot;)/.test(brut)) throw new Error(`« & » non échappé : ${brut.slice(0, 60)}`);
    if (m[5] !== undefined) continue;
    if (m[1]) {
      if (pile.pop() !== m[2]) throw new Error(`fermeture </${m[2]}> inattendue`);
    } else {
      ouvertes.push(m[2]);
      if (!m[4]) pile.push(m[2]);
    }
  }
  if (pile.length) throw new Error(`balises non fermées : ${pile.join(", ")}`);
  return ouvertes;
}

/** Nombre de primitives de chaque sorte dans la scène, groupes compris. */
function compter(scene: Scene): Record<string, number> {
  const compte: Record<string, number> = {};
  const parcourir = (p: Prim) => {
    compte[p.t] = (compte[p.t] ?? 0) + 1;
    if (p.t === "groupe") p.enfants.forEach(parcourir);
  };
  scene.calques.forEach((calque) => calque.prims.forEach(parcourir));
  return compte;
}

describe("sceneEnSvg", () => {
  const scene = sceneCouverture();
  const svg = sceneEnSvg(scene);

  it("écrit un XML bien formé, autonome", () => {
    expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">')).toBe(true);
    expect(() => balises(svg)).not.toThrow();
    expect(svg).not.toMatch(/var\(--|class=/);
  });

  it("dessine une marque par primitive, hors définitions", () => {
    const compte = compter(scene);
    const dessin = balises(svg.slice(svg.indexOf("</defs>") + 7, svg.lastIndexOf("</svg>")));
    const nombre = (balise: string) => dessin.filter((b) => b === balise).length;
    // Le fond de page ajoute un rectangle, chaque calque un groupe.
    expect(nombre("rect")).toBe(compte.rect + 1);
    expect(nombre("g")).toBe(compte.groupe + scene.calques.length);
    expect(nombre("text")).toBe(compte.texte);
    expect(nombre("ellipse")).toBe(compte.ellipse);
    expect(nombre("line")).toBe(compte.ligne);
    expect(nombre("path")).toBe(compte.chemin);
    expect(nombre("image")).toBe(compte.image);
  });

  it("porte les attributs attendus : groupes, clips, motifs, flèches, halo, rotation, tirets, opacité, polices de repli", () => {
    expect(svg).toContain('<g data-id="e1" data-role="item">');
    expect(svg).toContain('<g data-calque="barres">');
    expect(svg).toMatch(/<pattern id="mpmh[^"]+" width="6" height="6" patternUnits="userSpaceOnUse">/);
    expect(svg).toMatch(/<pattern id="mpmp[^"]+" width="5" height="5"/);
    expect(svg).toMatch(/<marker id="mpf[^"]+"[^>]*orient="auto-start-reverse"/);
    expect(svg).toMatch(/<line [^>]*marker-start="url\(#mpf[^"]+\)" marker-end="url\(#mpf[^"]+\)"/);
    expect(svg).toMatch(/<text [^>]*stroke="#FFFFFF" stroke-width="2\.42" stroke-linejoin="round" paint-order="stroke">/);
    expect(svg).toMatch(/<text [^>]*transform="rotate\(-90 44 230\)"/);
    expect(svg).toContain('stroke-dasharray="4 3"');
    expect(svg).toContain('opacity="0.85"');
    expect(svg).toContain(`font-family="Aptos, 'Segoe UI', Arial, sans-serif"`);
    expect(svg).toContain('font-weight="700"');
    expect(svg).toContain('font-style="italic"');
    expect(svg).toContain('text-anchor="middle"');
    expect(svg).toContain('href="data:image/png;base64,');
    expect(svg).toContain("police &amp; « guillemets »");
    // Motif « contour » : forme vide, bord dans la couleur du fond.
    expect(svg).toMatch(/<rect [^>]*fill="none" stroke="#4B2882" stroke-width="2"/);
  });

  it("définit chaque clip, motif et flèche référencé, une seule fois", () => {
    const references = new Set([...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]));
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of references) expect(ids).toContain(id);
    expect(references.size).toBeGreaterThan(5);
  });

  it("cadre d'une page et variante PDF : viewBox de la page, halo en deux textes", () => {
    const page = sceneDecoupee().pages[1];
    const pdf = svgDeCadre(scene, page, true);
    expect(pdf).toContain('width="1280" height="360" viewBox="0 360 1280 360"');
    expect(pdf).not.toContain("paint-order");
    expect(() => balises(pdf)).not.toThrow();
    // Chaque texte à halo devient deux textes.
    const halos = [...svg.matchAll(/paint-order/g)].length;
    expect(halos).toBe(4);
    expect(balises(pdf).filter((b) => b === "text").length).toBe(compter(scene).texte + halos);
  });

  it("scène dense : 2 000 groupes en moins d'une demi-seconde", () => {
    const debut = performance.now();
    const dense = sceneEnSvg(sceneDense(2000));
    expect(performance.now() - debut).toBeLessThan(500);
    expect([...dense.matchAll(/data-role="item"/g)].length).toBe(2000);
  });
});

describe("scène des symboles et des formes", () => {
  const scene = sceneSymboles();

  it("SVG : une marque par primitive ; motifs, tirets et graisses écrits", () => {
    const svg = sceneEnSvg(scene);
    const dessin = balises(svg.slice(svg.indexOf("</defs>") + 7, svg.lastIndexOf("</svg>")));
    expect(dessin.filter((b) => b === "path").length).toBe(compter(scene).chemin);
    expect(dessin.filter((b) => b === "text").length).toBe(compter(scene).texte);
    expect(svg).toMatch(/<path [^>]*fill="url\(#mpmh_23009CBC\)" stroke="#009CBC"/);
    expect(svg).toMatch(/<path [^>]*fill="url\(#mpmp_23FBAE40\)" stroke="#2A164A" stroke-width="1" stroke-dasharray="3 2"/);
    expect(svg).toMatch(/<path [^>]*fill="none" stroke="#F26B43" stroke-width="2"/);
    expect(svg).toContain('font-weight="600"');
    expect(svgDeCadre(scene, scene.pages[0], true)).not.toContain('font-weight="600"');
  });

  it("PowerPoint : symboles et formes déclarés posés en formes natives, les autres en formes libres ; demi-gras en gras", async () => {
    const pptx = unzipSync(new Uint8Array(await (await sceneEnPptx(scene, "Symboles")).arrayBuffer()));
    const xml = strFromU8(pptx["ppt/slides/slide1.xml"]);
    const geometries = [...xml.matchAll(/<a:prstGeom prst="(\w+)"/g)].map((m) => m[1]);
    // Les zones de texte sont aussi des rectangles : on les retire du compte.
    const zones = [...xml.matchAll(/txBox="1"/g)].length;
    const nombre = (nom: string) => geometries.filter((g) => g === nom).length - (nom === "rect" ? zones : 0);
    // Quatre apparences de chaque symbole et de chaque forme.
    for (const [nom, attendu] of [["star5", 4], ["hexagon", 4], ["mathMultiply", 4], ["downArrow", 4], ["diamond", 4], ["triangle", 8], ["ellipse", 4], ["chevron", 4], ["rightArrow", 4], ["roundRect", 4], ["rect", 12]] as const) expect(nombre(nom), nom).toBe(attendu);
    // Coche, drapeau, goutte, crochets : formes libres.
    expect([...xml.matchAll(/<a:custGeom>/g)].length).toBe(4 * 4);
    expect(SYMBOLES.length + FORMES.length).toBe(18);
    // Hexagone tourné d'un quart de tour, triangle pointe en bas retourné.
    expect(xml).toMatch(/<a:xfrm rot="5400000"/);
    expect(xml).toMatch(/<a:xfrm flipV="1"/);
    // Tirets d'un chemin, contour sans remplissage.
    expect(xml).toContain('<a:prstDash val="dash"/>');
    // Textes de graisse 600 et plus : titre, huit libellés de rangée, six de la rangée des graisses.
    expect([...xml.matchAll(/<a:rPr [^>]*b="1"/g)].length).toBe(15);
  });
});

describe("lireChemin, formeNative", () => {
  it("rend des segments absolus : relatifs, H, V, S, Q, T, Z", () => {
    expect(lireChemin("M10,10 h-4 v8 h4 M20 10 l5 5 z")).toEqual([{ t: "M", x: 10, y: 10 }, { t: "L", x: 6, y: 10 }, { t: "L", x: 6, y: 18 }, { t: "L", x: 10, y: 18 }, { t: "M", x: 20, y: 10 }, { t: "L", x: 25, y: 15 }, { t: "Z" }]);
    expect(lireChemin("M0 0 C 0 10 10 10 10 0 S 20 -10 20 0")[2]).toEqual({ t: "C", x1: 10, y1: -10, x2: 20, y2: -10, x: 20, y: 0 });
    expect(lireChemin("M0 0 Q5 10 10 0 T20 0")[2]).toEqual({ t: "Q", x1: 15, y1: -10, x: 20, y: 0 });
    expect(lireChemin("M0,0 L1,1 2,2")).toEqual([{ t: "M", x: 0, y: 0 }, { t: "L", x: 1, y: 1 }, { t: "L", x: 2, y: 2 }]);
  });

  it("change un arc en courbes qui finissent au point visé", () => {
    const segments = lireChemin("M0,10 A10,10 0 0,1 20,10");
    const dernier = segments.at(-1)!;
    expect(segments.every((s) => s.t === "M" || s.t === "C")).toBe(true);
    expect(segments.length).toBe(3);
    expect(dernier.t === "C" && Math.abs(dernier.x - 20) < 1e-9 && Math.abs(dernier.y - 10) < 1e-9).toBe(true);
    // Demi-cercle du dessus (balayage direct) : le milieu de l'arc passe par le sommet (10, 0).
    const milieu = segments[1];
    expect(milieu.t === "C" && Math.abs(milieu.x - 10) < 1e-9 && Math.abs(milieu.y) < 1e-9).toBe(true);
  });

  it("reconnaît losange, triangles et rectangle ; laisse les autres en forme libre", () => {
    expect(formeNative(lireChemin("M10,0 L20,10 L10,20 L0,10 Z"))).toEqual({ forme: "diamond", retournee: false });
    expect(formeNative(lireChemin("M10,0 L20,14 L0,14 Z"))).toEqual({ forme: "triangle", retournee: false });
    expect(formeNative(lireChemin("M0,0 L20,0 L10,14 Z"))).toEqual({ forme: "triangle", retournee: true });
    expect(formeNative(lireChemin("M0,0 H20 V10 H0 Z"))).toEqual({ forme: "rect", retournee: false });
    expect(formeNative(lireChemin("M0,0 L20,0 L24,5 L20,10 L0,10 L4,5 Z"))).toBeNull();
    expect(formeNative(lireChemin("M0,0 C 0 10 10 10 10 0 Z"))).toBeNull();
  });
});

describe("vueEnCsv", () => {
  const csv = vueEnCsv(vueEssai(), documentEssai());
  const lignes = csv.slice(1).trimEnd().split("\r\n");

  it("commence par le BOM UTF-8 et l'en-tête, une ligne par élément visible", () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(lignes[0]).toBe("Source;Élément;Nature;N° uniques liés;Début;Fin;Avancement (%);Couloirs;Glissement (j)");
    expect(lignes.length).toBe(4);
    expect(csv).not.toContain("Élément masqué");
  });

  it("R-dates-flottantes : dates JJ/MM/AAAA lues sans fuseau ; segments, couloirs, glissement", () => {
    expect(lignes[1]).toBe("Programme A;Études d'exécution;Barre;12, 15;12/01/2026;20/03/2026;60;Ingénierie / Bureau d'études;12");
    expect(lignes[3]).toBe("Programme A;Revue de conception;Jalon;40;10/02/2026;10/02/2026;100;Ingénierie;-3");
  });

  it("met entre guillemets une cellule qui contient le séparateur ou un guillemet", () => {
    expect(lignes[2]).toBe('Programme A;"Lot ""Gros œuvre"" ; bâtiment B";Barre;31;05/03/2026;30/05/2026;30;Travaux;');
  });
});

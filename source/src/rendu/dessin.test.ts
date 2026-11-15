// Essais de la description des primitives : motif et tirets d'un chemin comme d'un rectangle, graisse d'un texte à l'écran et pour le PDF, halo (R-halo).
import { describe, expect, it } from "vitest";
import type { Prim, Scene } from "../types";
import { definitions, epaisseurHalo, noeudPrim, type OptionsDessin } from "./dessin";
import { sceneSymboles } from "./essai-scene";

const ecran: OptionsDessin = { prefixe: "t", pdf: false };
const pdf: OptionsDessin = { prefixe: "t", pdf: true };
const chemin = (plus: Partial<Extract<Prim, { t: "chemin" }>>): Prim => ({ t: "chemin", d: "M0,0 L10,0 L10,10 Z", ...plus });
const texte = (plus: Partial<Extract<Prim, { t: "texte" }>>): Prim => ({ t: "texte", x: 0, y: 10, texte: "A", largeur: 6, police: "Aptos", taille: 11, couleur: "#000", ...plus });

describe("chemin : motif et tirets", () => {
  it("hachures et points : remplissage par motif, défini une fois", () => {
    expect(noeudPrim(chemin({ fond: "#123456", motif: "hachures" }), ecran).attrs.fill).toBe("url(#tmh_23123456)");
    expect(noeudPrim(chemin({ fond: "#123456", motif: "points" }), ecran).attrs.fill).toBe("url(#tmp_23123456)");
    const scene: Scene = { largeur: 10, hauteur: 10, fond: "#fff", calques: [{ nom: "jalons", prims: [chemin({ fond: "#123456", motif: "hachures" }), chemin({ fond: "#123456", motif: "hachures" })] }], geo: { t0: 0, t1: 1, x0: 0, x1: 1, haut: 0, bas: 1, items: {}, lignes: [], couloirs: [] }, pages: [{ x: 0, y: 0, l: 10, h: 10 }] };
    expect(definitions(scene, ecran).map((d) => d.attrs.id)).toEqual(["tmh_23123456"]);
  });

  it("contour : forme vide, bord dans la couleur du fond ; tirets", () => {
    const attrs = noeudPrim(chemin({ fond: "#123456", motif: "contour", tirets: "3 2" }), ecran).attrs;
    expect(attrs).toMatchObject({ fill: "none", stroke: "#123456", "stroke-width": 1.5, "stroke-dasharray": "3 2", "stroke-linejoin": "round" });
  });

  it("toutes les rangées de la scène des symboles portent symbole ou forme et boîte", () => {
    const chemins = sceneSymboles().calques.flatMap((c) => c.prims).flatMap((p) => (p.t === "groupe" ? p.enfants : [p])).filter((p) => p.t === "chemin");
    expect(chemins.length).toBe(4 * 12 + 4 * 6);
    expect(chemins.every((p) => p.t === "chemin" && (p.symbole || p.forme) && p.boite)).toBe(true);
  });
});

describe("texte : graisse", () => {
  it("à l'écran : graisse précise, qui l'emporte sur gras", () => {
    expect(noeudPrim(texte({ graisse: 600 }), ecran).attrs["font-weight"]).toBe(600);
    expect(noeudPrim(texte({ graisse: 600, gras: false }), ecran).attrs["font-weight"]).toBe(600);
    expect(noeudPrim(texte({ graisse: 400, gras: true }), ecran).attrs["font-weight"]).toBeUndefined();
    expect(noeudPrim(texte({ gras: true }), ecran).attrs["font-weight"]).toBe(700);
    expect(noeudPrim(texte({}), ecran).attrs["font-weight"]).toBeUndefined();
  });

  it("pour le PDF : 600 et plus en gras, en dessous normal", () => {
    expect(noeudPrim(texte({ graisse: 600 }), pdf).attrs["font-weight"]).toBe(700);
    expect(noeudPrim(texte({ graisse: 500 }), pdf).attrs["font-weight"]).toBeUndefined();
  });

  it("R-halo : épaisseur max(2, 0,22 × taille)", () => {
    expect(epaisseurHalo(5)).toBe(2);
    expect(epaisseurHalo(20)).toBeCloseTo(4.4);
    expect(noeudPrim(texte({ halo: "#fff", taille: 20 }), ecran).attrs["stroke-width"]).toBe(4.4);
  });
});

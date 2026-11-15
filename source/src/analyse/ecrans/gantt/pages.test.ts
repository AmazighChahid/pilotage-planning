// Essais de l'export groupé : scènes empilées, une page par Gantt, primitives descendues à leur page.
import { describe, expect, it } from "vitest";
import { mesureApprochee, mettreEnPage } from "../../../miseEnPage";
import { calculerVue } from "../../../moteur";
import type { Prim, Scene } from "../../../types";
import { CIBLES_EXEMPLE, exempleGantt, PROVISIONS_EXEMPLE } from "../../calcul/essais/cheminGantt";
import { documentGantt, OPTIONS_GANTT } from "../../calcul/gantt";
import { descendre, descendreTrace, empiler } from "./pages";

const ex = exempleGantt();
const scene = (cible: string, niveau: 1 | 2): Scene => {
  const doc = documentGantt({ titre: cible, taches: ex.cheminDe(cible), m: { planning: ex.m, date: ex.dateM }, m1: null, provisions: PROVISIONS_EXEMPLE }, { ...OPTIONS_GANTT, niveau });
  return mettreEnPage(doc, calculerVue(doc), mesureApprochee);
};
const groupes = (s: Scene) => s.calques.flatMap((c) => c.prims.filter((p): p is Extract<Prim, { t: "groupe" }> => p.t === "groupe"));

describe("export groupé", () => {
  it("A50 : une page par Gantt, à la taille du plus grand, chaque Gantt descendu à sa page", () => {
    const a = scene(CIBLES_EXEMPLE[0].cle, 1), b = scene(CIBLES_EXEMPLE[1].cle, 2);
    const pile = empiler([a, b]);
    const hauteur = Math.max(a.hauteur, b.hauteur);
    expect(pile.pages).toEqual([{ x: 0, y: 0, l: a.largeur, h: hauteur }, { x: 0, y: hauteur, l: a.largeur, h: hauteur }]);
    expect(pile.hauteur).toBe(2 * hauteur);
    const barres = (s: Scene) => groupes(s).filter((g) => g.role === "item");
    expect(barres(pile)).toHaveLength(barres(a).length + barres(b).length);
    // Les barres du second Gantt sont toutes dans la seconde page, à leur place relative.
    const secondes = barres(pile).slice(barres(a).length);
    expect(secondes.map((g) => g.boite.y - hauteur)).toEqual(barres(b).map((g) => g.boite.y));
    expect(secondes.every((g) => g.enfants.every((p) => p.t !== "rect" || p.y >= hauteur))).toBe(true);
  });

  it("A50 : tracés, clips et boîtes descendent avec leur primitive", () => {
    expect(descendreTrace("M0,0L10,0l0,10Z", 100)).toBe("M0,100L10,100L10,110Z");
    expect(descendreTrace("M1,2C3,4 5,6 7,8Q9,10 11,12", 10)).toBe("M1,12C3,14 5,16 7,18Q9,20 11,22");
    expect(descendre({ t: "rect", x: 1, y: 2, l: 3, h: 4, clip: { x: 0, y: 0, l: 9, h: 9, rx: 2 } }, 50)).toEqual({ t: "rect", x: 1, y: 52, l: 3, h: 4, clip: { x: 0, y: 50, l: 9, h: 9, rx: 2 } });
    expect(descendre({ t: "chemin", d: "M0,0L4,0L2,4Z", symbole: "losange", boite: { x: 0, y: 0, l: 4, h: 4 } }, 20)).toMatchObject({ d: "M0,20L4,20L2,24Z", boite: { x: 0, y: 20, l: 4, h: 4 } });
    expect(descendre({ t: "ligne", x1: 0, y1: 1, x2: 5, y2: 6, trait: "#000", ep: 1 }, 3)).toMatchObject({ y1: 4, y2: 9 });
  });

  it("A50 : sans Gantt, l'export groupé dit pourquoi il s'arrête", () => {
    expect(() => empiler([])).toThrow(/aucun Gantt/);
  });
});

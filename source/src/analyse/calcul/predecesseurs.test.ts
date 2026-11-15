// Essais des prédécesseurs complets : fermeture amont, matrice entre cibles, logigramme par rang.
import { describe, expect, it } from "vitest";
import { planning, type TacheEssai } from "./planningEssai";
import { logigramme, predecesseursComplets } from "./predecesseurs";

// D ← C ← A ; D ← B ← A ; B ← E ; D ← X, hors du planning.
const TACHES: TacheEssai[] = [
  { cle: "LOT" },
  { cle: "A", niveau: 2, debut: "2026-01-05", fin: "2026-01-09" },
  { cle: "E", niveau: 2, debut: "2026-01-05", fin: "2026-01-14" },
  { cle: "B", niveau: 2, debut: "2026-01-15", fin: "2026-01-16", liens: ["A", "E"] },
  { cle: "C", niveau: 2, debut: "2026-01-12", fin: "2026-01-13", liens: ["A"] },
  { cle: "D", debut: "2026-01-19", jalon: true, liens: ["C", "B", "X"] },
];

describe("predecesseurs", () => {
  it("A35 : tous les prédécesseurs directs et indirects de chaque cible, du plus proche au plus lointain, sans la cible", () => {
    const p = predecesseursComplets(planning(TACHES), ["D", "B", "E"]);
    expect(p.cibles.map((c) => [c.cle, c.predecesseurs.map((x) => `${x.cle}${x.rang}`)])).toEqual([["D", ["C1", "B1", "A2", "E2"]], ["B", ["A1", "E1"]], ["E", []]]);
    expect(p.cibles[0]).toMatchObject({ nom: "D", debut: p.cibles[0].fin, predecesseurs: [{ cle: "C", nom: "C" }, {}, {}, {}] });
  });

  it("A35 : la matrice dit quelle cible précède quelle autre", () => {
    const p = predecesseursComplets(planning(TACHES), ["D", "B", "E"]);
    expect(p.matrice).toEqual([[false, true, true], [false, false, true], [false, false, false]]);
  });

  it("A35 : aucune limite de taille, une clé absente du planning est une erreur", () => {
    const longue: TacheEssai[] = Array.from({ length: 40000 }, (_, i) => ({ cle: `T${i}`, liens: i ? [`T${i - 1}`] : [] }));
    expect(predecesseursComplets(planning(longue), ["T39999"]).cibles[0].predecesseurs).toHaveLength(39999);
    expect(() => predecesseursComplets(planning(TACHES), ["D", "Z"])).toThrow(/Activité « Z » absente du planning/);
  });

  it("H13 : le logigramme range la tâche et ses prédécesseurs par rang, avec leurs liens", () => {
    const l = logigramme(planning(TACHES), "D");
    expect(l.rangs).toEqual([["D"], ["C", "B"], ["A", "E"]]);
    expect(l.noeuds.map((n) => [n.cle, n.rang, n.recap, n.jalon])).toEqual([["D", 0, null, true], ["C", 1, "LOT", false], ["B", 1, "LOT", false], ["A", 2, "LOT", false], ["E", 2, "LOT", false]]);
    // B finit après C : c'est elle qui pilote D ; E, qui finit après A, pilote B.
    expect(l.aretes.map((a) => `${a.de}>${a.vers}${a.pilotant ? "*" : ""}`)).toEqual(["C>D", "B>D*", "A>C*", "A>B", "E>B*"]);
    expect(l.aretes[0]).toEqual({ de: "C", vers: "D", type: "FD", decalage: 0, pilotant: false });
  });
});

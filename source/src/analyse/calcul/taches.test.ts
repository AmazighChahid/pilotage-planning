// Essais des tâches prêtes pour l'analyse : champs du lecteur ramenés à des propriétés, population des ratios (R-population), successeurs déduits des liens.
import { describe, expect, it } from "vitest";
import { jour, lien, planning } from "./essaisQualite";
import { analyser, CONTRAINTES_DURES } from "./taches";

describe("tâches pour l'analyse", () => {
  it("les champs du lecteur deviennent des propriétés typées ; un champ absent vaut null", () => {
    const p = planning([
      { cle: "A", debut: "2026-11-16 09:00", fin: "2026-11-20 18:00", avancement: 40, champs: { debutReel: jour("2026-11-16 09:00"), finRef: jour("2026-11-18 18:00"), dureePrevue: 4.5, margeTotale: 3, margeLibre: 1, critique: false, ressources: "Bureau d'études", contrainte: "Fin au plus tard le", dateContrainte: jour("2026-11-27"), wbs: "1.1" } },
      { cle: "B" },
    ]);
    const [a, b] = analyser(p).taches;
    expect(a).toMatchObject({ cle: "A", avancement: 40, debutReel: jour("2026-11-16 09:00"), finReel: null, finRef: jour("2026-11-18 18:00"), duree: 4.5, margeTotale: 3, margeLibre: 1, critique: false, critiqueDonne: true, ressources: "Bureau d'études", contrainte: "Fin au plus tard le", contrainteDure: false, dateContrainte: jour("2026-11-27"), inactive: false, wbs: "1.1" });
    expect(b).toMatchObject({ debut: null, fin: null, duree: null, margeTotale: null, margeLibre: null, critique: null, critiqueDonne: false, ressources: null, contrainte: null, dateContrainte: null, wbs: null });
    expect(a.source).toBe(p.taches[0]);
  });
  it("la durée est celle du planning ; à défaut, les jours ouvrés du début à la fin, 0 pour un jalon", () => {
    const [donnee, comptee, jalon] = analyser(planning([
      { cle: "A", debut: "2026-11-16", fin: "2026-11-20", champs: { dureePrevue: 3 } },
      { cle: "B", debut: "2026-11-16", fin: "2026-11-27" },
      { cle: "C", debut: "2026-11-20", fin: "2026-11-20", jalon: true },
    ])).taches;
    expect([donnee.duree, comptee.duree, jalon.duree]).toEqual([3, 10, 0]);
  });
  it("R-population : une récapitulative, un niveau d'effort et une récapitulative de WBS de P6 sont hors des ratios", () => {
    const taches = analyser(planning([{ cle: "R" }, { cle: "A", niveau: 2 }, { cle: "L", niveau: 2, champs: { typeActivite: "loe" } }, { cle: "W", niveau: 2, champs: { typeActivite: "wbs" } }])).taches;
    expect(taches.map((t) => [t.cle, t.recap, t.parent])).toEqual([["R", true, null], ["A", false, "R"], ["L", true, "R"], ["W", true, "R"]]);
  });
  it("une contrainte « dès que possible » n'en est pas une ; quatre types sont des contraintes dures", () => {
    const types = ["Dès que possible", "Le plus tard possible", "Doit commencer le", "Doit finir le", "Début au plus tôt le", "Fin au plus tard le", "Début impératif le", "Fin impérative le"];
    const taches = analyser(planning(types.map((contrainte, i) => ({ cle: String(i), champs: { contrainte } })))).taches;
    expect(taches.map((t) => t.contrainte)).toEqual([null, ...types.slice(1)]);
    expect(taches.filter((t) => t.contrainteDure).map((t) => t.contrainte)).toEqual(CONTRAINTES_DURES);
  });
  it("le critique est celui du planning ; sans lui, il se déduit de la marge totale : nulle ou négative, tâche non terminée", () => {
    const taches = analyser(planning([
      { cle: "donne", champs: { critique: false, margeTotale: 0 } },
      { cle: "nulle", champs: { margeTotale: 0 } },
      { cle: "negative", champs: { margeTotale: -2 } },
      { cle: "positive", champs: { margeTotale: 4 } },
      { cle: "terminee", avancement: 100, champs: { margeTotale: 0 } },
      { cle: "inconnue" },
    ])).taches;
    expect(taches.map((t) => [t.critique, t.critiqueDonne])).toEqual([[false, true], [true, false], [true, false], [false, false], [false, false], [null, false]]);
  });
  it("les successeurs se déduisent des liens, récapitulatives comprises ; un lien vers une tâche absente n'en donne pas", () => {
    const pa = analyser(planning([{ cle: "A" }, { cle: "B", liens: ["A", lien("X", "DD", 2)] }, { cle: "R", liens: [lien("B", "FF", 1)] }, { cle: "C", niveau: 2, liens: ["A"] }]));
    expect(pa.index.get("A")!.successeurs).toEqual([{ vers: "B", type: "FD", decalage: 0 }, { vers: "C", type: "FD", decalage: 0 }]);
    expect(pa.index.get("B")!.successeurs).toEqual([{ vers: "R", type: "FF", decalage: 1 }]);
    expect(pa.index.get("C")!.successeurs).toEqual([]);
    expect(pa.index.get("B")!.liens).toHaveLength(2);
  });
  it("une tâche inactive est signalée ; l'analyse d'un planning est gardée tant qu'il vit", () => {
    const p = planning([{ cle: "A", champs: { inactive: true } }, { cle: "B" }]);
    expect(analyser(p).taches.map((t) => t.inactive)).toEqual([true, false]);
    expect(analyser(p)).toBe(analyser(p));
  });
});

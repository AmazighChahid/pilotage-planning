// Essais du KPI de décalage entre deux versions (A27) : classes, profondeur, branches du WBS ; hors jalons, récapitulatives et tâches terminées.
import { describe, expect, it } from "vitest";
import { comparer } from "./comparaison";
import { decalages } from "./decalages";
import { planning, type TacheDecrite } from "./essaisQualite";

// M-1 : toutes les fins au jeudi 10 décembre 2026.
const fin = (cle: string, date = "2026-12-10", autres: Partial<TacheDecrite> = {}): TacheDecrite => ({ cle, niveau: 2, fin: date, ...autres });
const M1: TacheDecrite[] = [
  { cle: "1", nom: "Études" }, fin("A"), fin("B"), fin("C"),
  { cle: "2", nom: "Travaux" }, fin("D"), fin("E"), fin("F"), fin("G"), fin("H"), fin("J", "2026-12-10", { jalon: true, debut: "2026-12-10" }), fin("T"), fin("S"),
  { cle: "X", fin: "2026-12-10" },
];
const M: TacheDecrite[] = [
  { cle: "1", nom: "Études" }, fin("A"), fin("B", "2026-12-11"), fin("C", "2026-12-03"),
  { cle: "2", nom: "Travaux" }, fin("D", "2027-01-10"), fin("E", "2027-03-09"), fin("F", "2027-03-10"), fin("G", "2027-06-10"), fin("H", "2027-06-11"),
  fin("J", "2026-12-24", { jalon: true, debut: "2026-12-24" }), fin("T", "2026-12-24", { avancement: 100 }), fin("N", "2026-12-24"),
  { cle: "X", fin: "2026-12-11" },
];

describe("décalages entre deux versions", () => {
  const d = decalages(comparer(planning(M), planning(M1), {}));
  it("A27 : classes de décalage sur les tâches non terminées, hors jalons et récapitulatives : sans décalage, fin avancée, décalage, nouvelles", () => {
    expect(d.classes).toEqual({ sansDecalage: 1, avancees: 1, decalees: 7, nouvelles: 1, total: 10 });
    expect(d.decalees).toEqual(["B", "D", "E", "F", "G", "H", "X"]);
  });
  it("A27 : profondeur des décalages en mois de calendrier : moins d'un mois, de 1 à moins de 3, de 3 à 6 compris, plus de 6", () => {
    expect(d.profondeur).toEqual({ moinsUnMois: 2, unATroisMois: 2, troisASixMois: 2, plusSixMois: 1, total: 7 });
  });
  it("A27 : tâches décalées par branche du WBS, dans l'ordre du planning ; les tâches de premier niveau sont sans branche", () => {
    expect(d.branches).toEqual([{ cle: "1", nom: "Études", taches: 3, decalees: 1 }, { cle: "2", nom: "Travaux", taches: 6, decalees: 5 }, { cle: null, nom: "Sans branche", taches: 1, decalees: 1 }]);
  });
  it("A27 : un mois plus tard tombe au même quantième, reporté sur le dernier jour d'un mois plus court", () => {
    const profondeur = (avant: string, apres: string) => decalages(comparer(planning([{ cle: "A", fin: apres }]), planning([{ cle: "A", fin: avant }]), {})).profondeur;
    expect(profondeur("2026-11-30", "2026-12-29")).toMatchObject({ moinsUnMois: 1, unATroisMois: 0 });
    expect(profondeur("2026-11-30", "2026-12-30")).toMatchObject({ moinsUnMois: 0, unATroisMois: 1 });
    expect(profondeur("2027-01-31", "2027-02-26")).toMatchObject({ moinsUnMois: 1, unATroisMois: 0 });
    expect(profondeur("2027-01-29", "2027-02-26")).toMatchObject({ moinsUnMois: 1, unATroisMois: 0 });
    expect(profondeur("2027-01-31", "2027-03-01")).toMatchObject({ moinsUnMois: 0, unATroisMois: 1 });
  });
  it("A27 : sans tâche à compter, tout est à zéro", () => {
    expect(decalages(comparer(planning([]), planning([]), {}))).toEqual({ classes: { sansDecalage: 0, avancees: 0, decalees: 0, nouvelles: 0, total: 0 }, profondeur: { moinsUnMois: 0, unATroisMois: 0, troisASixMois: 0, plusSixMois: 0, total: 0 }, branches: [], decalees: [] });
  });
});

// Essais des liens : date d'entraînement par type, pilotant et marges libres, origine d'une chaîne, détail des prédécesseurs.
import { describe, expect, it } from "vitest";
import type { TypeLien } from "../../types";
import { chainePilotante, detailPredecesseurs, enDateContrainte, liensDe } from "./liens";
import { jour, lien, planning, type TacheEssai } from "./planningEssai";
import { analyser } from "./taches";

// Janvier 2026 : lundi 5, vendredi 9, lundi 12, vendredi 16.
const liens = (taches: TacheEssai[], cle: string) => {
  const pa = analyser(planning(taches));
  return liensDe(pa, pa.index.get(cle)!);
};
const chaineDe = (taches: TacheEssai[], depart: string) => {
  const pa = analyser(planning(taches));
  return chainePilotante(pa, pa.index.get(depart)!);
};
const cles = (taches: TacheEssai[], depart: string): string[] => chaineDe(taches, depart).map((t) => t.cle);
const signalees = (taches: TacheEssai[], depart: string): string[] => chaineDe(taches, depart).filter(enDateContrainte).map((t) => t.cle);

// T, trois jours, a cinq prédécesseurs : A finit mercredi, B et C vendredi, D plus tard mais inactif, X hors du planning.
const CINQ: TacheEssai[] = [
  { cle: "O", debut: "2025-12-29", fin: "2026-01-02" },
  { cle: "A", debut: "2026-01-05", fin: "2026-01-07", liens: ["O"] },
  { cle: "B", debut: "2026-01-05", fin: "2026-01-09" },
  { cle: "C", debut: "2026-01-05", fin: "2026-01-09" },
  { cle: "D", debut: "2026-01-05", fin: "2026-01-16", champs: { inactive: true } },
  { cle: "T", debut: "2026-01-12", fin: "2026-01-14", liens: ["A", "B", "C", "D", "X"] },
];

describe("liens", () => {
  it("R-entrainement : FD fin + décalage, DD début + décalage, FF fin + décalage − durée, DF début + décalage − durée", () => {
    // P va du lundi 5 au vendredi 9 ; T dure 3 jours.
    const date = (type: TypeLien, decalage: number) => liens([{ cle: "P", debut: "2026-01-05", fin: "2026-01-09" }, { cle: "T", debut: "2026-01-12", fin: "2026-01-14", liens: [lien("P", type, decalage)] }], "T")[0].entrainement;
    expect(date("FD", 0)).toBe(jour("2026-01-09"));
    expect(date("FD", 2)).toBe(jour("2026-01-13"));
    expect(date("DD", 3)).toBe(jour("2026-01-08"));
    expect(date("FF", 0)).toBe(jour("2026-01-06"));
    expect(date("FF", 1)).toBe(jour("2026-01-07"));
    expect(date("DF", 4)).toBe(jour("2026-01-06"));
  });

  it("H5 : le décalage vient de la valeur du lien et s'ajoute en jours ouvrés, sans compter le week-end", () => {
    const date = (decalage: number) => liens([{ cle: "P", debut: "2026-01-05", fin: "2026-01-09" }, { cle: "T", debut: "2026-01-19", fin: "2026-01-20", liens: [lien("P", "FD", decalage)] }], "T")[0].entrainement;
    expect(date(1)).toBe(jour("2026-01-12"));
    expect(date(5)).toBe(jour("2026-01-16"));
    expect(date(-1)).toBe(jour("2026-01-08"));
  });

  it("R-pilotant : la date d'entraînement la plus tardive pilote, le premier du planning à égalité ; marge libre des autres en jours ouvrés", () => {
    const [a, b, c, d, x] = liens(CINQ, "T");
    expect([a, b, c, d, x].map((l) => l.pilotant)).toEqual([false, true, false, false, false]);
    expect([a, b, c].map((l) => l.margeLibre)).toEqual([2, 0, 0]);
    // Un prédécesseur inactif ou absent du planning n'entraîne rien : ni date, ni marge.
    expect([d.entrainement, d.margeLibre, x.entrainement, x.margeLibre, x.nom]).toEqual([null, null, null, null, null]);
  });

  it("R-pilotant : une tâche sans prédécesseur daté n'a pas de pilotant", () => {
    expect(liens(CINQ, "O")).toEqual([]);
    expect(liens([{ cle: "T", debut: "2026-01-12", fin: "2026-01-14", liens: ["X"] }], "T").some((l) => l.pilotant)).toBe(false);
  });

  it("R-origine : la chaîne s'arrête à une tâche sans prédécesseur ; un début à la date de contrainte est signalé, sans l'arrêter", () => {
    const chaine: TacheEssai[] = [
      { cle: "O", debut: "2025-12-29", fin: "2026-01-02" },
      { cle: "A", debut: "2026-01-05", fin: "2026-01-09", liens: ["O"] },
      { cle: "B", debut: "2026-01-12", fin: "2026-01-16", liens: ["A"] },
    ];
    expect(cles(chaine, "B")).toEqual(["B", "A", "O"]);
    expect(signalees(chaine, "B")).toEqual([]);
    // A commence à sa date de contrainte : elle est signalée, la chaîne continue jusqu'à O.
    const ancree = chaine.map((t) => (t.cle === "A" ? { ...t, champs: { dateContrainte: jour("2026-01-05") } } : t));
    expect(cles(ancree, "B")).toEqual(["B", "A", "O"]);
    expect(signalees(ancree, "B")).toEqual(["A"]);
    // Une date de contrainte qui n'est pas le début n'est pas signalée.
    const libre = chaine.map((t) => (t.cle === "A" ? { ...t, champs: { dateContrainte: jour("2026-01-02") } } : t));
    expect(signalees(libre, "B")).toEqual([]);
  });

  it("R-origine : des liens en boucle sont une erreur qui nomme les tâches", () => {
    const boucle: TacheEssai[] = [{ cle: "X", debut: "2026-01-05", fin: "2026-01-09", liens: ["Y"] }, { cle: "Y", debut: "2026-01-05", fin: "2026-01-09", liens: ["X"] }];
    expect(() => cles(boucle, "X")).toThrow(/Liens en boucle.*« X ».*repasse par « X »/);
  });

  it("A30 : prédécesseurs d'une tâche, le pilotant d'abord puis par marge libre, chacun avec sa chaîne amont", () => {
    const detail = detailPredecesseurs(planning(CINQ), "T");
    expect(detail.map((p) => p.de)).toEqual(["B", "C", "A", "D", "X"]);
    expect(detail.map((p) => p.chaine.map((m) => m.cle))).toEqual([["B"], ["C"], ["A", "O"], ["D"], []]);
    expect(detail[2]).toMatchObject({ nom: "A", type: "FD", decalage: 0, margeLibre: 2, entrainement: jour("2026-01-07") });
    expect(() => detailPredecesseurs(planning(CINQ), "Z")).toThrow(/Activité « Z » absente du planning « essai.mpp »/);
  });
});

// Essais des dates : lecture sans fuseau, formats de libellé, tranches de l'axe avec un exercice décalé, écarts et durées.
import { describe, expect, it } from "vitest";
import { debutPeriode, depuisDate, dureeJours, ecartJours, enIso, formater, lireIso, tranches } from "./dates";

const U = Date.UTC;

describe("dates", () => {
  it("R-dates-flottantes : l'heure écrite est lue et rendue telle quelle, sans fuseau", () => {
    expect(lireIso("2026-01-05T08:00:00.0")).toBe(U(2026, 0, 5, 8));
    expect(lireIso("2026-01-05")).toBe(U(2026, 0, 5));
    expect(lireIso("05/01/2026")).toBeNull();
    // Une année de moins de cent ans reste celle qui est écrite (Date.UTC la lirait 19xx).
    expect(new Date(lireIso("0026-03-01")!).getUTCFullYear()).toBe(26);
    expect(enIso(U(2026, 0, 5, 8), true)).toBe("2026-01-05T08:00:00");
    expect(enIso(U(2026, 0, 5, 23, 30))).toBe("2026-01-05");
    expect(depuisDate(new Date(2026, 0, 5, 8, 30))).toBe(U(2026, 0, 5, 8, 30));
    expect(formater(U(2026, 0, 5, 23, 30), "JJ/MM/AAAA")).toBe("05/01/2026");
  });

  it("formats de date : chaque jeton du modèle, le reste repris tel quel", () => {
    const lundi = U(2026, 0, 5);
    const attendus: [string, string][] = [["AAAA", "2026"], ["AA", "26"], ["S", "S1"], ["T", "T1"], ["MMMM", "janvier"], ["MMM", "janv."], ["MM", "01"], ["M", "j"], ["SEM", "S02"], ["JJ", "05"], ["J", "5"], ["JJJ", "lun."], ["T AAAA", "T1 2026"], ["JJJ J MMMM", "lun. 5 janvier"]];
    for (const [modele, texte] of attendus) expect(formater(lundi, modele)).toBe(texte);
    expect(formater(U(2026, 11, 31), "SEM")).toBe("S53");
    expect(formater(U(2026, 8, 1), "MMM S AA")).toBe("sept. S2 26");
  });

  it("formats de date : l'exercice décale années, semestres et trimestres, pas les mois", () => {
    expect(formater(U(2026, 1, 15), "T AAAA", 4)).toBe("T4 2025");
    expect(formater(U(2026, 3, 1), "S T AAAA MMM", 4)).toBe("S1 T1 2026 avr.");
    expect(formater(U(2026, 9, 1), "S", 4)).toBe("S2");
  });

  it("tranches de l'axe : trimestres d'un exercice d'avril, coupées aux bornes", () => {
    const t = tranches(U(2026, 1, 15), U(2026, 8, 1), "trimestre", 4);
    expect(t).toEqual([{ debut: U(2026, 1, 15), fin: U(2026, 3, 1) }, { debut: U(2026, 3, 1), fin: U(2026, 6, 1) }, { debut: U(2026, 6, 1), fin: U(2026, 8, 1) }]);
    expect(t.map((x) => formater(x.debut, "T AAAA", 4))).toEqual(["T4 2025", "T1 2026", "T2 2026"]);
  });

  it("tranches de l'axe : années et semestres décalés, mois, semaines du lundi, jours", () => {
    expect(tranches(U(2026, 0, 1), U(2028, 0, 1), "annee", 4).map((x) => [x.debut, formater(x.debut, "AAAA", 4)])).toEqual([[U(2026, 0, 1), "2025"], [U(2026, 3, 1), "2026"], [U(2027, 3, 1), "2027"]]);
    expect(tranches(U(2026, 0, 1), U(2027, 0, 1), "semestre", 7).map((x) => formater(x.debut, "S AAAA", 7))).toEqual(["S2 2025", "S1 2026"]);
    expect(tranches(U(2026, 0, 15), U(2026, 2, 2), "mois")).toHaveLength(3);
    expect(tranches(U(2026, 0, 1), U(2026, 0, 20), "semaine").map((x) => x.debut)).toEqual([U(2026, 0, 1), U(2026, 0, 5), U(2026, 0, 12), U(2026, 0, 19)]);
    expect(tranches(U(2026, 0, 1, 12), U(2026, 0, 3, 12), "jour")).toHaveLength(3);
    expect(debutPeriode(U(2026, 0, 7, 15), "semaine")).toBe(U(2026, 0, 5));
  });

  it("écart en jours et durée en jours de calendrier", () => {
    expect(ecartJours(U(2026, 0, 1), U(2026, 0, 31))).toBe(30);
    expect(ecartJours(U(2026, 0, 31, 18), U(2026, 0, 1, 18))).toBe(-30);
    expect(dureeJours(U(2026, 0, 5, 9), U(2026, 0, 16, 18))).toBe(12);
    expect(dureeJours(U(2026, 0, 5, 18), U(2026, 0, 5, 18))).toBe(0);
  });
});

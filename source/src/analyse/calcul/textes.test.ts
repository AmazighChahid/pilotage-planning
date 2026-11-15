// Essais des nombres et des dates en clair : écrits à la française, de la même façon sur tous les postes.
import { describe, expect, it } from "vitest";
import { jour } from "./essaisQualite";
import { date, dateHeure, jours, moisAnnee, nombre, pourcent, signe } from "./textes";

describe("nombres et dates en clair", () => {
  it("un nombre s'écrit à la française sur tous les postes : virgule décimale, milliers séparés par une espace insécable", () => {
    expect(nombre(1234567.891, 2)).toBe("1 234 567,89");
    expect([nombre(12), nombre(0.5, 1), nombre(-3.25, 1), nombre(-0.04, 1), nombre(999), nombre(1000)]).toEqual(["12", "0,5", "-3,3", "0,0", "999", "1 000"]);
  });
  it("part en pourcentage, écart signé, jours", () => {
    expect([pourcent(0.125), pourcent(1), pourcent(0.05, 0)]).toEqual(["12,5 %", "100,0 %", "5 %"]);
    expect([signe(3), signe(-2.5, 1), signe(0), signe(-0.01, 1)]).toEqual(["+3", "-2,5", "+0", "+0,0"]);
    expect([jours(12), jours(2.5, 1)]).toEqual(["12 j", "2,5 j"]);
  });
  it("date, date et heure, mois et année", () => {
    const d = jour("2026-11-09 17:05");
    expect([date(d), dateHeure(d), moisAnnee(d)]).toEqual(["09/11/2026", "09/11/2026 17:05", "nov. 2026"]);
  });
});

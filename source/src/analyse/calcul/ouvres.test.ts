// Essais des jours ouvrés (R-ouvres) : écart, décalage et durée, du lundi au vendredi, sans jours fériés.
import { describe, expect, it } from "vitest";
import { jour } from "./essaisQualite";
import { ajouterOuvres, dureeOuvres, ecartOuvres, estOuvre } from "./ouvres";

// Novembre 2026 : lundi 16, vendredi 20, samedi 21, dimanche 22, lundi 23.
describe("jours ouvrés", () => {
  it("R-ouvres : un jour est ouvré du lundi au vendredi", () => {
    expect(["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22"].map((d) => estOuvre(jour(d)))).toEqual([true, true, true, true, true, false, false]);
    // Avant 1970 aussi : le vendredi 26 décembre 1969 et le samedi 27.
    expect([estOuvre(jour("1969-12-26")), estOuvre(jour("1969-12-27"))]).toEqual([true, false]);
  });
  it("R-ouvres : l'écart compte les jours ouvrés franchis, vendredi → lundi = 1, vendredi → samedi = 0, samedi → lundi = 1", () => {
    expect(ecartOuvres(jour("2026-11-20"), jour("2026-11-23"))).toBe(1);
    expect(ecartOuvres(jour("2026-11-20"), jour("2026-11-21"))).toBe(0);
    expect(ecartOuvres(jour("2026-11-21"), jour("2026-11-23"))).toBe(1);
    expect(ecartOuvres(jour("2026-11-16"), jour("2026-11-30"))).toBe(10);
    expect(ecartOuvres(jour("2026-11-16"), jour("2027-11-16"))).toBe(261);
  });
  it("R-ouvres : l'écart est nul le même jour, quelle que soit l'heure, et négatif vers le passé", () => {
    expect(ecartOuvres(jour("2026-11-19 09:00"), jour("2026-11-19 18:00"))).toBe(0);
    expect(ecartOuvres(jour("2026-11-19 18:00"), jour("2026-11-20 09:00"))).toBe(1);
    expect(ecartOuvres(jour("2026-11-23"), jour("2026-11-20"))).toBe(-1);
    expect(ecartOuvres(jour("2026-11-30"), jour("2026-11-16"))).toBe(-10);
  });
  it("R-ouvres : un décalage saute le week-end, dans les deux sens, et garde l'heure", () => {
    expect(ajouterOuvres(jour("2026-11-20 18:00"), 1)).toBe(jour("2026-11-23 18:00"));
    expect(ajouterOuvres(jour("2026-11-23 09:00"), -1)).toBe(jour("2026-11-20 09:00"));
    expect(ajouterOuvres(jour("2026-11-16"), 10)).toBe(jour("2026-11-30"));
    expect(ajouterOuvres(jour("2026-11-19"), 0)).toBe(jour("2026-11-19"));
  });
  it("R-ouvres : un décalage parti d'un week-end part du jour ouvré voisin ; sa part décimale s'ajoute en fraction de jour", () => {
    expect(ajouterOuvres(jour("2026-11-21"), 1)).toBe(jour("2026-11-23"));
    expect(ajouterOuvres(jour("2026-11-21"), -1)).toBe(jour("2026-11-20"));
    expect(ajouterOuvres(jour("2026-11-16"), 1.5)).toBe(jour("2026-11-17 12:00"));
    expect(ajouterOuvres(jour("2026-11-17 12:00"), -1.5)).toBe(jour("2026-11-16"));
  });
  it("R-ouvres : la durée d'une tâche compte ses deux bornes ; 0 si la fin précède le début ou sur un week-end", () => {
    expect(dureeOuvres(jour("2026-11-16 09:00"), jour("2026-11-20 18:00"))).toBe(5);
    expect(dureeOuvres(jour("2026-11-19 09:00"), jour("2026-11-19 18:00"))).toBe(1);
    expect(dureeOuvres(jour("2026-11-20"), jour("2026-11-23"))).toBe(2);
    expect(dureeOuvres(jour("2026-11-21"), jour("2026-11-23"))).toBe(1);
    expect(dureeOuvres(jour("2026-11-21"), jour("2026-11-22"))).toBe(0);
    expect(dureeOuvres(jour("2026-11-20"), jour("2026-11-19"))).toBe(0);
  });
});

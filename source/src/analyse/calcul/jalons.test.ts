// Essais des jalons M / M-1 : écarts d'une liste de clés, jalons des chemins de la cible.
import { describe, expect, it } from "vitest";
import { chemin } from "./chemins";
import { ecartsJalons, jalonsChemin } from "./jalons";
import { jour, planning, type TacheEssai } from "./planningEssai";

// M-1 : O ← J1 ← A ← J2 ; en M, J1 recule de 2 jours ouvrés, J2 de 3, et A n'est plus précédée de J1 mais du jalon JN, nouveau.
const M1: TacheEssai[] = [
  { cle: "O", debut: "2026-01-05", fin: "2026-01-09" },
  { cle: "J1", debut: "2026-01-09", jalon: true, liens: ["O"] },
  { cle: "A", debut: "2026-01-12", fin: "2026-01-16", liens: ["J1"] },
  { cle: "J2", debut: "2026-01-16", jalon: true, liens: ["A"] },
];
const M: TacheEssai[] = [
  { cle: "O", debut: "2026-01-05", fin: "2026-01-13" },
  { cle: "J1", debut: "2026-01-13", jalon: true, liens: ["O"] },
  { cle: "JN", debut: "2026-01-14", jalon: true },
  { cle: "A", debut: "2026-01-15", fin: "2026-01-21", liens: ["JN"] },
  { cle: "J2", debut: "2026-01-21", jalon: true, liens: ["A"] },
];

describe("jalons", () => {
  it("A37 : dates en M et en M-1 des jalons d'une liste, écarts en jours ouvrés, positifs pour un recul", () => {
    const [j2, j1, jn, absent] = ecartsJalons(planning(M), planning(M1), ["J2", "J1", "JN", "Z"]);
    expect(j2).toEqual({ cle: "J2", nom: "J2", presentM: true, presentM1: true, debutM: jour("2026-01-21"), finM: jour("2026-01-21"), debutM1: jour("2026-01-16"), finM1: jour("2026-01-16"), ecartDebut: 3, ecartFin: 3 });
    expect([j1.ecartDebut, j1.ecartFin]).toEqual([2, 2]);
    expect(jn).toMatchObject({ presentM: true, presentM1: false, debutM1: null, ecartDebut: null, ecartFin: null });
    expect(absent).toMatchObject({ nom: "", presentM: false, presentM1: false, debutM: null, ecartFin: null });
    // Sans M-1 : les dates de M seules.
    expect(ecartsJalons(planning(M), null, ["J2"])[0]).toMatchObject({ debutM: jour("2026-01-21"), presentM1: false, ecartDebut: null });
  });

  it("A37 : jalons du chemin de M, puis ceux du chemin de M-1 qui n'y sont plus", () => {
    const jalons = jalonsChemin(chemin(planning(M), "J2", {}), chemin(planning(M1), "J2", {}));
    expect(jalons.map((j) => [j.cle, j.surCheminM, j.surCheminM1, j.ecartFin])).toEqual([["J2", true, true, 3], ["JN", true, false, null], ["J1", false, true, 2]]);
    expect(jalonsChemin(chemin(planning(M), "J2", {}), null).map((j) => j.cle)).toEqual(["J2", "JN"]);
  });
});

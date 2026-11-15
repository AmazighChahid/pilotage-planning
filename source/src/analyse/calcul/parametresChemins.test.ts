import { describe, expect, it } from "vitest";
import { DEFINITIONS, valeur } from "./parametres";
import { PARAMETRES_CHEMINS } from "./parametresChemins";

describe("parametresChemins", () => {
  it("R-seuils : les seuils des chemins et du 2MLA se lisent dans les paramètres, avec les valeurs du classeur et de la procédure par défaut", () => {
    expect(PARAMETRES_CHEMINS.map((d) => [d.cle, d.groupe, d.defaut, d.unite])).toEqual([
      ["chemins.pilotage", "chemins", 5, "j"],
      ["chemins.calendrier", "chemins", 4, "j"],
      ["2mla.tolerance", "2mla", 2, "j"],
      ["2mla.periodePrecedente", "2mla", 15, "j"],
      ["2mla.horizon", "2mla", 2, "mois"],
      ["2mla.jauge", "2mla", 20, "occurrences"],
      ["2mla.seances", "2mla", 10, "séances"],
    ]);
    expect(PARAMETRES_CHEMINS.every((d) => d.libelle && d.note && DEFINITIONS.includes(d))).toBe(true);
    expect(valeur({}, "2mla.tolerance")).toBe(2);
    expect(valeur({ "2mla.tolerance": 3 }, "2mla.tolerance")).toBe(3);
  });
});

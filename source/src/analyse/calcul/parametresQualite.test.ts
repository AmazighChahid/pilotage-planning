import { describe, expect, it } from "vitest";
import { DEFINITIONS, valeur } from "./parametres";
import { PARAMETRES_QUALITE } from "./parametresQualite";

const defauts = (groupe: string) => Object.fromEntries(PARAMETRES_QUALITE.filter((p) => p.groupe === groupe).map((p) => [p.cle, p.defaut]));

describe("paramètres de la qualité", () => {
  it("R-seuils : les 15 seuils DCMA avec leur valeur par défaut, et 4 seuils complémentaires", () => {
    expect(defauts("dcma")).toEqual({
      "dcma.logique": 5, "dcma.leads": 0, "dcma.lags": 5, "dcma.lagJours": 0, "dcma.liensFD": 90, "dcma.contraintesDures": 5, "dcma.margeElevee": 44, "dcma.margeEleveePart": 5, "dcma.margeNegative": 0,
      "dcma.dureeLongue": 44, "dcma.sansRessource": 0, "dcma.cpli": 0.95, "dcma.critiquesMin": 10, "dcma.critiquesMax": 40, "dcma.demarragesManquants": 5,
      "dcma.dureesLongues": 5, "dcma.datesInvalides": 0, "dcma.duesNonAchevees": 5, "dcma.coherenceCritique": 0,
    });
  });
  it("R-seuils : les 8 seuils AACE avec leur valeur par défaut", () => {
    expect(defauts("aace")).toEqual({ "aace.retard": 5, "aace.adherence": 80, "aace.fenetre": 5, "aace.robustesse": 90, "aace.jalons": 10, "aace.nouvelles": 10, "aace.supprimees": 5, "aace.bei": 0.9 });
  });
  it("R-seuils : les seuils des écarts et les classes du score sont des paramètres", () => {
    expect(defauts("ecarts")).toEqual({ "ecarts.variationTaches": 10, "ecarts.dureeAugmentee": 10, "ecarts.scoreBon": 80, "ecarts.scoreAcceptable": 65 });
  });
  it("chaque paramètre a une clé unique, préfixée par son groupe, un libellé, une unité et une note d'usage", () => {
    const cles = DEFINITIONS.map((d) => d.cle);
    expect(new Set(cles).size).toBe(cles.length);
    for (const p of PARAMETRES_QUALITE) {
      expect(p.cle.startsWith(`${p.groupe}.`)).toBe(true);
      expect([p.libelle.length > 0, p.unite.length > 0, p.note.length > 20]).toEqual([true, true, true]);
    }
  });
  it("R-seuils : un paramètre que l'étude ne porte pas vaut sa valeur par défaut, une valeur saisie l'emporte, même nulle ; une clé inconnue est refusée", () => {
    expect(valeur({}, "dcma.logique")).toBe(5);
    expect(valeur({ "dcma.logique": 0 }, "dcma.logique")).toBe(0);
    expect(valeur({ "dcma.logique": 12.5 }, "dcma.logique")).toBe(12.5);
    expect(() => valeur({}, "dcma.inconnu")).toThrow("Paramètre inconnu : « dcma.inconnu ».");
  });
});

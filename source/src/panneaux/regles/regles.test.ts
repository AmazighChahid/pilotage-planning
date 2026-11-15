// Essais des conditions (F30, F31) : opérateurs proposés selon le type du champ, condition remise d'aplomb, valeurs présentes, phrase d'une condition.
import { describe, expect, it } from "vitest";
import { evaluer } from "../../modele";
import type { ChampSource } from "../../types";
import { ajuster, conditionNeuve, decrireCondition, decrireFiltre, operateursPour, valeursPresentes } from "./operateurs";

const ops = (type: Parameters<typeof operateursPour>[0]) => operateursPour(type).map((o) => o.op);

describe("Opérateurs selon le type du champ", () => {
  it("F30 : texte : contient, est, n'est pas, commence par, est parmi, vide, non vide", () => {
    expect(ops("texte")).toEqual(["contient", "egal", "different", "commence", "dans", "vide", "nonVide"]);
  });
  it("F30 : nombre : comparaisons et vide", () => {
    expect(ops("nombre")).toEqual(["egal", "different", "sup", "supEgal", "inf", "infEgal", "vide", "nonVide"]);
  });
  it("F30 : date : avant, après, le, au plus tard, au plus tôt, avec ou sans date", () => {
    expect(ops("date")).toEqual(["avant", "apres", "egal", "infEgal", "supEgal", "vide", "nonVide"]);
  });
  it("F30 : durée : comparaisons ; indicateur : oui ou non", () => {
    expect(ops("duree")).toEqual(["egal", "sup", "supEgal", "inf", "infEgal"]);
    expect(ops("indicateur")).toEqual(["vrai", "faux"]);
  });
  it("F30 : aucun opérateur de texte n'est proposé pour une date, et inversement", () => {
    expect(ops("date")).not.toContain("contient");
    expect(ops("texte")).not.toContain("avant");
    expect(ops("indicateur")).not.toContain("egal");
  });
});

describe("Condition remise d'aplomb", () => {
  const champs: ChampSource[] = [{ id: "texte3", titre: "Lot", type: "texte" }];
  it("F30 : une condition neuve prend le premier opérateur du type et une valeur de sa forme", () => {
    expect(conditionNeuve("avancement", [])).toEqual({ champ: "avancement", op: "egal", valeur: 0 });
    expect(conditionNeuve("fin", [])).toEqual({ champ: "fin", op: "avant", valeur: 0, relatif: true });
    expect(conditionNeuve("texte3", champs)).toEqual({ champ: "texte3", op: "contient", valeur: "" });
    expect(conditionNeuve("critique", [])).toEqual({ champ: "critique", op: "vrai", valeur: null });
  });
  it("F30 : changer de champ ramène l'opérateur et la valeur au nouveau type", () => {
    expect(ajuster({ champ: "fin", op: "contient", valeur: "abc" }, "date")).toEqual({ champ: "fin", op: "avant", valeur: 0, relatif: true });
    expect(ajuster({ champ: "avancement", op: "contient", valeur: "abc" }, "nombre")).toEqual({ champ: "avancement", op: "egal", valeur: 0 });
    expect(ajuster({ champ: "nom", op: "egal", valeur: "Études" }, "texte")).toEqual({ champ: "nom", op: "egal", valeur: "Études" });
  });
  it("F30 : « est parmi » attend une liste, « est vide » aucune valeur", () => {
    expect(ajuster({ champ: "nom", op: "dans", valeur: "Études" }, "texte")).toEqual({ champ: "nom", op: "dans", valeur: ["Études"] });
    expect(ajuster({ champ: "nom", op: "vide", valeur: "Études" }, "texte")).toEqual({ champ: "nom", op: "vide", valeur: null });
  });
  it("F30 : une date absolue reste absolue, une date relative reste relative", () => {
    const jour = Date.UTC(2026, 5, 1);
    expect(ajuster({ champ: "fin", op: "apres", valeur: jour }, "date")).toEqual({ champ: "fin", op: "apres", valeur: jour });
    expect(ajuster({ champ: "fin", op: "apres", valeur: -7, relatif: true }, "date")).toEqual({ champ: "fin", op: "apres", valeur: -7, relatif: true });
  });
  it("F30 : la condition neuve d'une date relative se lit « avant la date d'état » et s'évalue", () => {
    const c = conditionNeuve("fin", []);
    const etat = Date.UTC(2026, 5, 1);
    expect(evaluer(c, { fin: Date.UTC(2026, 4, 1) }, etat)).toBe(true);
    expect(evaluer(c, { fin: Date.UTC(2026, 6, 1) }, etat)).toBe(false);
  });
});

describe("Valeurs présentes et phrases", () => {
  it("F30 : valeurs distinctes, triées à la française, sans les vides", () => {
    const fiches = [{ nom: "Études" }, { nom: "Achats" }, { nom: "Études" }, { nom: null }, { nom: "" }, { nom: "Réalisation" }];
    expect(valeursPresentes(fiches, "nom")).toEqual(["Achats", "Études", "Réalisation"]);
    expect(valeursPresentes([{ n: 10 }, { n: 2 }, { n: 10 }], "n")).toEqual([2, 10]);
  });
  it("F30 : phrase d'une condition et d'un filtre", () => {
    expect(decrireCondition({ champ: "avancement", op: "egal", valeur: 100 }, [])).toBe("Avancement = 100");
    expect(decrireCondition({ champ: "fin", op: "avant", valeur: 0, relatif: true }, [])).toBe("Fin avant la date d'état");
    expect(decrireCondition({ champ: "fin", op: "infEgal", valeur: -14, relatif: true }, [])).toBe("Fin au plus tard à la date d'état − 14 j");
    expect(decrireCondition({ champ: "fin", op: "apres", valeur: Date.UTC(2026, 2, 5) }, [])).toBe("Fin après le 05/03/2026");
    expect(decrireCondition({ champ: "critique", op: "vrai", valeur: null }, [])).toBe("Critique est oui");
    expect(decrireFiltre({ tous: false, conditions: [{ champ: "nom", op: "contient", valeur: "Essais" }, { champ: "jalon", op: "vrai", valeur: null }] }, [])).toBe("Nom contient « Essais » ou Jalon est oui");
    expect(decrireFiltre({ tous: true, conditions: [] }, [])).toBe("Toutes les phases et tous les jalons");
  });
});

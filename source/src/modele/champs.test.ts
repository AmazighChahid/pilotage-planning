// Essais des champs : fiche d'une tâche avec ses champs calculés, types et titres, chaque opérateur des conditions, filtres ET / OU.
import { describe, expect, it } from "vitest";
import type { Condition, Operateur, Valeur } from "../types";
import { evaluer, fiche, repond, titreDe, typeDe, type Fiche } from "./champs";
import { indexer } from "./outils";
import { planningEssai } from "./essais/planningEssai";

const U = Date.UTC;
const F: Fiche = { nom: "Études APS", avancement: 50, fin: U(2026, 1, 13, 18), jalon: false, critique: "Oui", ressources: "", texte1: "Lot A" };
const ETAT = U(2026, 1, 20);
const c = (champ: string, op: Operateur, valeur: Valeur | Valeur[] = null, relatif?: boolean): Condition => ({ champ, op, valeur, relatif });

describe("champs", () => {
  it("fiche : propriétés directes, durée, source et ancêtres de chaque niveau", () => {
    const planning = planningEssai();
    const index = indexer(planning.taches);
    const f = fiche(index.get("4")!, { source: "Sous-projet A", index });
    expect(f).toMatchObject({ nom: "Études APS", numero: 4, niveau: 2, recap: false, duree: 26, source: "Sous-projet A", ancetre1: "Avant-projet sommaire (APS)", ancetre2: "Études APS" });
    expect(f.ancetre3).toBeUndefined();
  });

  it("types et titres : tableau « Champs », familles numérotées, préfixes, titre donné par le planning", () => {
    expect(typeDe("debut3", [])).toBe("date");
    expect(typeDe("indicateur20", [])).toBe("indicateur");
    expect(typeDe("udf:Lot", [{ id: "udf:Lot", titre: "Lot", type: "nombre" }])).toBe("nombre");
    expect(typeDe("inconnu", [])).toBe("texte");
    expect(titreDe("texte5", [])).toBe("Texte 5");
    expect(titreDe("ancetre2", [])).toBe("Niveau 2");
    expect(titreDe("col:Responsable", [])).toBe("Responsable");
    expect(titreDe("texte1", [{ id: "texte1", titre: "Lot", type: "texte" }])).toBe("Lot");
    expect(titreDe("finRef", [])).toBe("Fin de référence");
  });

  it("opérateurs : texte sans accents ni casse, nombres, vides, listes, indicateurs", () => {
    const vrais = [c("nom", "egal", "etudes aps"), c("nom", "different", "Autre"), c("nom", "contient", "APS"), c("nom", "commence", "études"), c("ressources", "vide"), c("texte2", "vide"), c("nom", "nonVide"), c("avancement", "sup", 40), c("avancement", "supEgal", 50), c("avancement", "inf", 60), c("avancement", "infEgal", 50), c("texte1", "dans", ["Lot B", "lot a"]), c("critique", "vrai"), c("jalon", "faux"), c("texte2", "faux")];
    const faux = [c("nom", "egal", "Études"), c("nom", "different", "ETUDES APS"), c("nom", "contient", "APD"), c("nom", "commence", "APS"), c("nom", "vide"), c("texte2", "nonVide"), c("avancement", "sup", 50), c("avancement", "supEgal", 51), c("avancement", "inf", 50), c("avancement", "infEgal", 49), c("texte1", "dans", ["Lot B"]), c("jalon", "vrai"), c("critique", "faux"), c("texte2", "sup", 3)];
    for (const x of vrais) expect(evaluer(x, F, ETAT), `${x.champ} ${x.op}`).toBe(true);
    for (const x of faux) expect(evaluer(x, F, ETAT), `${x.champ} ${x.op}`).toBe(false);
  });

  it("opérateurs de date : au jour près, avant, après, relatif à la date d'état", () => {
    expect(evaluer(c("fin", "egal", U(2026, 1, 13)), F, ETAT)).toBe(true);
    expect(evaluer(c("fin", "avant", U(2026, 1, 14)), F, ETAT)).toBe(true);
    expect(evaluer(c("fin", "apres", U(2026, 1, 13)), F, ETAT)).toBe(false);
    expect(evaluer(c("fin", "apres", U(2026, 1, 12)), F, ETAT)).toBe(true);
    expect(evaluer(c("fin", "avant", 0, true), F, ETAT)).toBe(true);
    expect(evaluer(c("fin", "apres", -10, true), F, ETAT)).toBe(true);
    expect(evaluer(c("fin", "apres", -5, true), F, ETAT)).toBe(false);
    expect(evaluer(c("fin", "avant", 0, true), F, null)).toBe(false);
  });

  it("filtre : toutes les conditions (ET), au moins une (OU), aucune condition = oui", () => {
    const conditions = [c("avancement", "sup", 40), c("jalon", "vrai")];
    expect(repond({ tous: true, conditions }, F, ETAT)).toBe(false);
    expect(repond({ tous: false, conditions }, F, ETAT)).toBe(true);
    expect(repond({ tous: true, conditions: [] }, F, ETAT)).toBe(true);
  });
});

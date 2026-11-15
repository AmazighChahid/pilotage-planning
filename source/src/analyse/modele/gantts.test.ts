// Essais des opérations de l'étude sur les provisions et les Gantt gardés.
import { describe, expect, it } from "vitest";
import { creerDocument, GABARITS } from "../../modele";
import type { GanttGarde } from "../types";
import { creerEtude } from "./etude";
import { garderGantts, marquerProvisions, renommerGantt, supprimerGantts } from "./gantts";

const gantt = (id: string, nom = id): GanttGarde => ({ id, nom, cibles: [id], cree: 0, doc: creerDocument(nom, GABARITS[0]) });

describe("provisions de l'étude", () => {
  it("A42 : la liste gardée est remplacée ; la même liste, dans un autre ordre, rend la même étude", () => {
    const e = marquerProvisions(creerEtude(), ["12", "7", "12"]);
    expect(e.provisions).toEqual(["12", "7"]);
    expect(marquerProvisions(e, ["7", "12"])).toBe(e);
    expect(marquerProvisions(e, []).provisions).toEqual([]);
  });
});

describe("Gantt gardés", () => {
  it("A47 : garder ajoute à la fin ; un Gantt de même identifiant est remplacé à sa place", () => {
    const e = garderGantts(creerEtude(), [gantt("a"), gantt("b")]);
    const suite = garderGantts(e, [gantt("a", "A neuf"), gantt("c")]);
    expect(suite.gantts.map((g) => `${g.id}:${g.nom}`)).toEqual(["a:A neuf", "b:b", "c:c"]);
    expect(garderGantts(e, [])).toBe(e);
  });
  it("A47 : supprimer retire les Gantt donnés ; un identifiant inconnu ne change rien", () => {
    const e = garderGantts(creerEtude(), [gantt("a"), gantt("b"), gantt("c")]);
    expect(supprimerGantts(e, ["a", "c"]).gantts.map((g) => g.id)).toEqual(["b"]);
    expect(supprimerGantts(e, ["z"])).toBe(e);
  });
  it("A47 : renommer garde le reste du Gantt ; un nom vide ou un Gantt inconnu est refusé, avec sa cause", () => {
    const e = garderGantts(creerEtude(), [gantt("a", "Fin de projet")]);
    const suite = renommerGantt(e, "a", "  Jalon client ");
    expect(suite.gantts[0]).toMatchObject({ id: "a", nom: "Jalon client", cibles: ["a"] });
    expect(renommerGantt(suite, "a", "Jalon client")).toBe(suite);
    expect(() => renommerGantt(e, "a", "  ")).toThrow("Renommer le Gantt « Fin de projet » : le nom est vide.");
    expect(() => renommerGantt(e, "z", "x")).toThrow("aucun Gantt d'identifiant « z »");
  });
});

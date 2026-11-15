// Essais du champ « Fait » de la revue 2MLA (A72, R-fait) : tâches déclarées faites, antérieures non achevées.
import { describe, expect, it } from "vitest";
import type { LigneRevue } from "../types";
import { anterieuresNonAchevees, faitesDe } from "./fait";
import { jour, planning } from "./planningEssai";

// A achevée par sa fin réelle, B à 100 %, C ni l'un ni l'autre, D déclarée faite ; E suit A, B, C et D ; F suit C et une tâche hors du planning ; G suit C sans être faite.
const essai = planning([
  { cle: "A", debut: "2026-10-01", fin: "2026-10-05", champs: { finReel: jour("2026-10-05") } },
  { cle: "B", debut: "2026-10-01", fin: "2026-10-05" },
  { cle: "C", debut: "2026-10-01", fin: "2026-10-05" },
  { cle: "D", debut: "2026-10-01", fin: "2026-10-05" },
  { cle: "E", debut: "2026-10-06", fin: "2026-10-09", liens: ["A", "B", "C", "D", "C"] },
  { cle: "F", debut: "2026-10-06", fin: "2026-10-09", liens: ["C", "Z99"] },
  { cle: "G", debut: "2026-10-06", fin: "2026-10-09", liens: ["C"] },
]);
essai.taches[1].avancement = 100;

const ligne = (cle: string, fait?: boolean): LigneRevue => ({ cle, periode: "1", nom: cle, wbs: "", debut: null, fin: null, propose: { adherence: null, robustesse: null }, adherence: null, robustesse: null, cause: null, reprevisionDebut: null, reprevisionFin: null, commentaire: "", commentairePrecedent: "", repris: [], criticite: null, revue: false, ...(fait === undefined ? {} : { fait }) });

describe("champ Fait (R-fait)", () => {
  it("R-fait : une tâche faite dont un prédécesseur n'est ni achevé (fin réelle ou 100 %) ni déclaré fait est signalée, avec ce prédécesseur une seule fois", () => {
    expect(anterieuresNonAchevees(essai, ["D", "E", "F"])).toEqual([
      { cle: "E", nom: "E", predecesseurs: [{ cle: "C", nom: "C" }] },
      { cle: "F", nom: "F", predecesseurs: [{ cle: "C", nom: "C" }] },
    ]);
  });

  it("R-fait : un prédécesseur déclaré fait vaut achevé ; une tâche non faite n'est pas contrôlée", () => {
    expect(anterieuresNonAchevees(essai, ["C", "D", "E", "F"])).toEqual([]);
    expect(anterieuresNonAchevees(essai, [])).toEqual([]);
  });

  it("R-fait : tâches faites d'après la séance, puis les saisies relues qui posent ou retirent « fait »", () => {
    const lignes = [ligne("A", true), ligne("B", false), ligne("C"), ligne("D", true)];
    expect(faitesDe(lignes)).toEqual(["A", "D"]);
    expect(faitesDe(lignes, [{ cle: "B", saisie: { fait: true } }, { cle: "D", saisie: { fait: undefined } }, { cle: "A", saisie: { commentaire: "x" } }]).sort()).toEqual(["A", "B"]);
  });
});

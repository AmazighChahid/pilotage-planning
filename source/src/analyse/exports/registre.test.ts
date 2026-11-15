// Essais des exports du registre et du rapport : CSV des lignes données (séparateur, BOM, guillemets, textes de colonne), classeur Excel relu par ExcelJS (en-tête, dates et nombres typés, teinte de ligne), coupe des textes du PDF.
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { couper } from "./rapport";
import { registreEnCsv, registreEnExcel, type ColonneRegistre } from "./registre";

interface Ligne { cle: string; nom: string; fin: number | null; retard: number | null }

const COLONNES: ColonneRegistre<Ligne>[] = [
  { titre: "N°", largeur: 70, valeur: (l) => l.cle },
  { titre: "Tâche", largeur: 260, valeur: (l) => l.nom },
  { titre: "Fin M", largeur: 100, genre: "date", valeur: (l) => l.fin, texte: (l) => (l.fin === null ? "" : "19/11/2026") },
  { titre: "Retard (j)", largeur: 90, genre: "nombre", valeur: (l) => l.retard, texte: (l) => (l.retard === null ? "" : `+${l.retard}`) },
];
const LIGNES: Ligne[] = [
  { cle: "12", nom: "Pose; « réseau »", fin: Date.UTC(2026, 10, 19), retard: 7 },
  { cle: "14", nom: "Essais\nfinaux", fin: null, retard: null },
];

describe("exports du registre", () => {
  it("A25 : CSV des lignes affichées, au séparateur « ; », BOM UTF-8, textes de l'écran", () => {
    const csv = registreEnCsv(LIGNES, COLONNES);
    expect(csv.startsWith("﻿N°;Tâche;Fin M;Retard (j)\r\n")).toBe(true);
    expect(csv).toContain('12;"Pose; « réseau »";19/11/2026;+7\r\n');
    expect(csv).toContain('14;"Essais\nfinaux";;\r\n');
  });

  it("A25 : classeur Excel relu : en-tête, date et nombre typés, ligne teintée", async () => {
    const octets = await registreEnExcel(LIGNES, COLONNES, "Registre Octobre 2026 / Septembre", (l) => (l.retard ? "#FEF3C7" : null));
    const classeur = new ExcelJS.Workbook();
    await classeur.xlsx.load(octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength) as ArrayBuffer);
    const feuille = classeur.worksheets[0];
    expect(feuille.name).toBe("Registre Octobre 2026 - Septemb");
    expect(feuille.getRow(1).values).toEqual([undefined, "N°", "Tâche", "Fin M", "Retard (j)"]);
    expect(feuille.getCell("C2").value).toEqual(new Date(Date.UTC(2026, 10, 19)));
    expect(feuille.getCell("C2").numFmt).toBe("dd/mm/yyyy");
    expect(feuille.getCell("D2").value).toBe(7);
    expect((feuille.getCell("A2").fill as ExcelJS.FillPattern).fgColor?.argb).toBe("FFFEF3C7");
    expect(feuille.getCell("C3").value).toBe(null);
    expect(feuille.rowCount).toBe(3);
  });
});

describe("coupe des textes du rapport PDF", () => {
  // Un caractère vaut une unité : la place se compte en caractères.
  const mesurer = (t: string) => t.length;

  it("A65 : mot à mot, sauts de ligne gardés", () => {
    expect(couper("un deux trois quatre", 9, mesurer)).toEqual(["un deux", "trois", "quatre"]);
    expect(couper("un\ndeux", 20, mesurer)).toEqual(["un", "deux"]);
  });

  it("A65 : au-delà du nombre de lignes, la dernière finit par « … » dans la place", () => {
    expect(couper("un deux trois quatre", 9, mesurer, 2)).toEqual(["un deux", "trois…"]);
    expect(couper("abcdefghijkl", 5, mesurer, 1)).toEqual(["abcd…"]);
  });

  it("A65 : un mot plus long que la place se coupe où il déborde", () => {
    expect(couper("abcdefghij kl", 4, mesurer)).toEqual(["abcd", "efgh", "ij", "kl"]);
  });
});

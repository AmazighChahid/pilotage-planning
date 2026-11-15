// Registres de l'analyse en CSV et en classeur Excel (A25) : les lignes affichées, dans les colonnes de l'écran ; CSV au séparateur « ; » avec BOM UTF-8, classeur à en-tête figé, filtre automatique, dates et nombres typés, ligne teintée par son statut.
import ExcelJS from "exceljs";
import type { Instant } from "../../types";

/** Colonne exportée : la même que celle de l'écran ; `genre` type la cellule du classeur. */
export interface ColonneRegistre<L> {
  titre: string;
  /** Largeur à l'écran, en px : le classeur en déduit la sienne. */
  largeur: number;
  /** « date » : instant écrit en date ; « nombre » : valeur numérique ; par défaut, le texte de la cellule. */
  genre?: "date" | "nombre";
  valeur: (ligne: L) => string | number | boolean | null;
  /** Texte de la cellule (CSV, et classeur pour une colonne sans genre) ; par défaut la valeur. */
  texte?: (ligne: L) => string;
}

/** Type du classeur, pour le téléchargement. */
export const TYPE_CLASSEUR = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const FORMAT_DATE = "dd/mm/yyyy";
// Teintes du classeur : en-tête violet, texte blanc.
const VIOLET = "FF4B2882";
const BLANC = "FFFFFFFF";
const TRAIT = "FFD1D5DB";
const POLICE = "Aptos Narrow";
// Pixels d'écran par unité de largeur de colonne d'Excel.
const PX_PAR_CARACTERE = 7;

/** Texte d'une cellule : celui de la colonne, sinon la valeur écrite à la française. */
function texteDe<L>(colonne: ColonneRegistre<L>, ligne: L): string {
  if (colonne.texte) return colonne.texte(ligne);
  const v = colonne.valeur(ligne);
  if (v === null) return "";
  if (typeof v === "boolean") return v ? "oui" : "non";
  return typeof v === "number" ? String(v).replace(".", ",") : v;
}

/** Cellule CSV : entre guillemets quand elle contient le séparateur, un guillemet ou un saut de ligne. */
const celluleCsv = (texte: string): string => (/[;"\r\n]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte);

/** CSV des lignes : séparateur « ; », BOM UTF-8 pour qu'Excel lise les accents, fins de ligne Windows. */
export function registreEnCsv<L>(lignes: L[], colonnes: ColonneRegistre<L>[]): string {
  const tableau = [colonnes.map((c) => c.titre), ...lignes.map((ligne) => colonnes.map((c) => texteDe(c, ligne)))];
  return "﻿" + tableau.map((ligne) => ligne.map(celluleCsv).join(";")).join("\r\n") + "\r\n";
}

/** Valeur d'une cellule du classeur : date flottante écrite telle quelle (ExcelJS compte une Date en UTC), nombre, ou texte. */
function celluleExcel<L>(colonne: ColonneRegistre<L>, ligne: L): ExcelJS.CellValue {
  const v = colonne.valeur(ligne);
  if (v === null) return null;
  if (colonne.genre === "date" && typeof v === "number") return new Date(v as Instant);
  if (colonne.genre === "nombre" && typeof v === "number") return v;
  return texteDe(colonne, ligne) || null;
}

/** Classeur d'un registre : une feuille `feuille`, l'en-tête figé et filtrable, une ligne par ligne affichée ; `fond` teinte une ligne (couleur « #RRGGBB »). */
export async function registreEnExcel<L>(lignes: L[], colonnes: ColonneRegistre<L>[], feuille: string, fond?: (ligne: L) => string | null): Promise<Uint8Array> {
  const classeur = new ExcelJS.Workbook();
  classeur.creator = "Analyse planning";
  // Un nom de feuille Excel tient en 31 caractères, sans \ / ? * [ ] :
  const onglet = classeur.addWorksheet(feuille.replace(/[\\/?*[\]:]/g, "-").slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
  onglet.columns = colonnes.map((c) => ({ header: c.titre, width: Math.max(8, Math.round(c.largeur / PX_PAR_CARACTERE)), style: { font: { name: POLICE, size: 10 }, ...(c.genre === "date" ? { numFmt: FORMAT_DATE } : {}) } }));
  const entete = onglet.getRow(1);
  entete.font = { name: POLICE, size: 10, bold: true, color: { argb: BLANC } };
  entete.fill = { type: "pattern", pattern: "solid", fgColor: { argb: VIOLET } };
  entete.alignment = { vertical: "middle", wrapText: true };
  entete.height = 30;
  for (const ligne of lignes) {
    const rangee = onglet.addRow(colonnes.map((c) => celluleExcel(c, ligne)));
    const teinte = fond?.(ligne) ?? null;
    if (teinte) rangee.eachCell({ includeEmpty: true }, (cellule) => { cellule.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${teinte.slice(1).toUpperCase()}` } }; });
    rangee.eachCell({ includeEmpty: true }, (cellule) => { cellule.border = { bottom: { style: "thin", color: { argb: TRAIT } } }; });
  }
  onglet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: colonnes.length } };
  return new Uint8Array(await classeur.xlsx.writeBuffer());
}

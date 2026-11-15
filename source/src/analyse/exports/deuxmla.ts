// Fichier de préparation 2MLA (A57, A69 à A74) : classeur Excel au format de la trame (onglet Revue, colonnes B à O, bandeaux et titres des lignes 2 et 3, listes Oui / Non / N/A, causes et criticité, couleurs de période et de réponse, reprises de la séance précédente en jaune), « Fait » en P et colonnes ajoutées en lecture seule (R-fichier-2mla), dates de la version précédente en note de cellule, onglet Planning global, onglet Liste masqué ; un fichier par segment réunis en archive .zip (R-segment) ; relecture du classeur rempli par le titulaire, rapprochée par « ID activité », et fusion de plusieurs relectures (R-relecture-multiple).
import ExcelJS from "exceljs";
import { zipSync } from "fflate";
import { formater } from "../../modele";
import type { Instant, PlanningLu } from "../../types";
import { analyser, colonnesDisponibles, ecartOuvres, periodeTache, valeursColonnes, type ColonneRevue, type SaisieRevue } from "../calcul";
import type { Cause, Criticite, DateJugee, LigneRevue, Periode, Reponse, Seance2MLA } from "../types";

// Lignes de l'onglet Revue : réunion en ligne 1, bandeaux d'étapes en ligne 2, titres en ligne 3, tâches à partir de la ligne 4.
const LIGNE_BANDEAUX = 2;
const LIGNE_TITRES = 3;
const PREMIERE = 4;
const FEUILLE = "Revue";
const FORMAT_DATE = "dd/mm/yyyy";
const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Colonnes B à O de la trame, dans son ordre : lettre, titre de la ligne 3, largeur. */
const COLONNES = [
  { lettre: "B", titre: "Période", largeur: 14 },
  { lettre: "C", titre: "ID activité", largeur: 13 },
  { lettre: "D", titre: "Nom WBS", largeur: 28 },
  { lettre: "E", titre: "Nom de l'activité", largeur: 44 },
  { lettre: "F", titre: "Début", largeur: 12 },
  { lettre: "G", titre: "Fin", largeur: 12 },
  { lettre: "H", titre: "Adhérence (période précédente) : tenue de la date", largeur: 16 },
  { lettre: "I", titre: "Robustesse (période +2 mois) : date maintenue", largeur: 16 },
  { lettre: "J", titre: "Causes du retard / décalage", largeur: 24 },
  { lettre: "K", titre: "Réprévision Début", largeur: 13 },
  { lettre: "L", titre: "Réprévision Fin", largeur: 13 },
  { lettre: "M", titre: "Commentaires", largeur: 40 },
  { lettre: "N", titre: "Commentaires BIM n-1", largeur: 36 },
  { lettre: "O", titre: "Impact / criticité", largeur: 15 },
] as const;
// R-fichier-2mla : « Fait » en P (colonne 16), puis les colonnes ajoutées.
const FAIT = { lettre: "P", titre: "Fait", largeur: 9 };
const PREMIERE_AJOUTEE = 17;
// Colonnes de l'onglet Planning global : titre, largeur.
const COLONNES_GLOBAL: [string, number][] = [["ID activité", 13], ["WBS", 16], ["Nom de l'activité", 56], ["Début", 12], ["Fin", 12], ["Début réel", 12], ["Fin réelle", 12], ["Avancement (%)", 12], ["Période de la séance", 16]];
const FEUILLE_GLOBAL = "Planning global";

/** Libellés de la trame (onglet Liste). */
export const PERIODES_TRAME: Record<Periode, string> = { "1": "[Periode 1]", "2": "[Periode 2]", "1,2": "[Periode 1,2]" };
export const REPONSES_TRAME: Record<Reponse, string> = { oui: "Oui", non: "Non", na: "N/A" };
export const CRITICITES_TRAME: Record<Criticite, string> = { critique: "Critique", "sous-critique": "Sous-critique", "pas-critique": "Pas critique" };
const SENS_PERIODES: Record<Periode, string> = { "1": "Période précédente", "2": "Période +2 mois", "1,2": "Commence en période précédente, se termine dans les 2 mois" };
const SENS_REPONSES: Record<Reponse, string> = { oui: "Activité débutée/terminée à l'heure (tolérance 2 jours période précédente)", non: "Activité non débutée/terminée à l'heure (tolérance 2 jours)", na: "Activité décalée par un prédécesseur déjà pris en compte" };

// Couleurs de la trame : périodes (accents 4, 5 et 6 du thème Office éclaircis de 60 %), Oui, Non, reprise de la séance précédente, bandeaux.
const FOND_PERIODES: Record<Periode, string> = { "1": "FFFFE699", "1,2": "FFBDD7EE", "2": "FFC6E0B4" };
const OUI = { fond: "FFC6EFCE", encre: "FF006100" };
const NON = { fond: "FFFFC7CE", encre: "FF9C0006" };
const REPRISE = "FFFFFF00";
const VIOLET = "FF4B2882";
const LAVANDE = "FFE4DCEF";
const BLANC = "FFFFFFFF";
// Fond des colonnes en lecture seule (R-colonnes-2mla).
const GRIS = "FFEDEDED";

const plein = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const fondRegle = (argb: string): Partial<ExcelJS.Style> => ({ fill: { type: "pattern", pattern: "solid", bgColor: { argb } } });
const filet: Partial<ExcelJS.Borders> = { top: { style: "thin", color: { argb: "FFBFBFBF" } }, bottom: { style: "thin", color: { argb: "FFBFBFBF" } }, left: { style: "thin", color: { argb: "FFBFBFBF" } }, right: { style: "thin", color: { argb: "FFBFBFBF" } } };
// Un instant flottant s'écrit tel quel : ExcelJS compte les dates en temps universel.
const date = (instant: Instant | null): Date | null => (instant === null ? null : new Date(instant));
const jj = (instant: Instant): string => formater(instant, "JJ/MM/AAAA");
// Sans accents ni casse : « non » se lit « Non », « priorite/strategie » se lit « Priorité/Stratégie ».
const aplatir = (texte: string): string => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Onglet Liste, masqué comme dans la trame : causes et descriptions, criticité, état, période ; les listes déroulantes de Revue y renvoient par leur nom. */
function feuilleListe(classeur: ExcelJS.Workbook, causes: Cause[]): void {
  const f = classeur.addWorksheet("Liste", { state: "hidden" });
  f.getCell("A1").value = "CAUSES";
  f.getCell("A2").value = "Codes";
  f.getCell("B2").value = "Description";
  causes.forEach((c, i) => {
    f.getCell(3 + i, 1).value = c.code;
    f.getCell(3 + i, 2).value = c.description;
  });
  f.getCell("L3").value = "Criticité";
  Object.values(CRITICITES_TRAME).forEach((v, i) => { f.getCell(4 + i, 12).value = v; });
  f.getCell("L8").value = "Etat";
  (Object.keys(REPONSES_TRAME) as Reponse[]).forEach((r, i) => {
    f.getCell(9 + i, 12).value = REPONSES_TRAME[r];
    f.getCell(9 + i, 13).value = SENS_REPONSES[r];
  });
  f.getCell("L13").value = "Période";
  (Object.keys(PERIODES_TRAME) as Periode[]).forEach((p, i) => {
    f.getCell(14 + i, 12).value = PERIODES_TRAME[p];
    f.getCell(14 + i, 13).value = SENS_PERIODES[p];
  });
  f.getColumn(1).width = 26;
  f.getColumn(2).width = 80;
  classeur.definedNames.add(`Liste!$A$3:$A$${Math.max(3, 2 + causes.length)}`, "Causes");
  classeur.definedNames.add("Liste!$L$4:$L$6", "Criticité");
  classeur.definedNames.add("Liste!$L$9:$L$11", "Etat");
  classeur.definedNames.add("Liste!$L$14:$L$16", "Période");
}

/** Date de la version précédente de la séance pour le début ou la fin d'une ligne, lue dans ses jugements ; null : absente ou non jugée. */
function datePrecedente(l: LigneRevue, quelle: DateJugee): Instant | null {
  return [...(l.jugements?.adherence ?? []), ...(l.jugements?.robustesse ?? [])].find((j) => j.date === quelle && j.reference !== null)?.reference ?? null;
}

/** A69 : note de cellule « Version précédente : JJ/MM/AAAA (± n j ouvrés) » quand la date de la revue diffère de celle de la version précédente ; null sinon. */
export function notePrecedente(l: LigneRevue, quelle: DateJugee): string | null {
  const avant = datePrecedente(l, quelle);
  const maintenant = l[quelle];
  if (avant === null || maintenant === null || Math.floor(avant / 86_400_000) === Math.floor(maintenant / 86_400_000)) return null;
  const n = ecartOuvres(avant, maintenant);
  return `Version précédente : ${jj(avant)} (${n < 0 ? "−" : "+"}${Math.abs(n)} j ouvrés)`;
}

/** Valeur d'une colonne ajoutée telle que l'écrit le classeur : date d'Excel, Oui / Non, nombre ou texte. */
const valeurAjoutee = (v: string | number | boolean | null, type: ColonneRevue["type"]): string | number | Date | null => (v === null || v === "" ? null : type === "date" && typeof v === "number" ? new Date(v) : typeof v === "boolean" ? (v ? "Oui" : "Non") : v);

/** Une ligne de la revue écrite dans l'onglet : valeurs retenues (saisies ou proposées), reprises de la séance précédente surlignées en jaune ; « Fait » en P ; colonnes ajoutées en gris ; notes de la version précédente sur Début et Fin. */
function ecrireLigne(f: ExcelJS.Worksheet, r: number, l: LigneRevue, ajoutees: ColonneRevue[], valeurs: (string | number | boolean | null)[]): void {
  ecrireTrame(f, r, l);
  const fait = f.getCell(`${FAIT.lettre}${r}`);
  fait.value = l.fait === undefined ? null : l.fait ? "Oui" : "Non";
  fait.border = filet;
  fait.alignment = { horizontal: "center" };
  fait.dataValidation = { type: "list", allowBlank: true, formulae: ['"Oui,Non"'] };
  ajoutees.forEach((c, i) => {
    const cellule = f.getCell(r, PREMIERE_AJOUTEE + i);
    cellule.value = valeurAjoutee(valeurs[i] ?? null, c.type);
    cellule.fill = plein(GRIS);
    cellule.border = filet;
    if (cellule.value instanceof Date) cellule.numFmt = FORMAT_DATE;
  });
  for (const [lettre, quelle] of [["F", "debut"], ["G", "fin"]] as const) {
    const note = notePrecedente(l, quelle);
    if (note) f.getCell(`${lettre}${r}`).note = note;
  }
}

/** Colonnes B à O d'une ligne, celles de la trame. */
function ecrireTrame(f: ExcelJS.Worksheet, r: number, l: LigneRevue): void {
  const valeurs: (string | number | Date | null)[] = [PERIODES_TRAME[l.periode], /^\d+$/.test(l.cle) ? Number(l.cle) : l.cle, l.wbs, l.nom, date(l.debut), date(l.fin), l.adherence && REPONSES_TRAME[l.adherence], l.robustesse && REPONSES_TRAME[l.robustesse], l.cause, date(l.reprevisionDebut), date(l.reprevisionFin), l.commentaire || null, l.commentairePrecedent || null, l.criticite && CRITICITES_TRAME[l.criticite]];
  COLONNES.forEach((c, i) => {
    const cellule = f.getCell(`${c.lettre}${r}`);
    cellule.value = valeurs[i];
    cellule.border = filet;
    if (valeurs[i] instanceof Date) cellule.numFmt = FORMAT_DATE;
    if (c.lettre === "M" || c.lettre === "N" || c.lettre === "E") cellule.alignment = { wrapText: true, vertical: "top" };
  });
  const repris = (lettre: string, champ: string) => { if (l.repris.includes(champ)) f.getCell(`${lettre}${r}`).fill = plein(REPRISE); };
  repris("K", "reprevisionDebut");
  repris("L", "reprevisionFin");
  if (l.commentairePrecedent) f.getCell(`N${r}`).fill = plein(REPRISE);
  f.getCell(`H${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ["Etat"] };
  f.getCell(`I${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ["Etat"] };
  f.getCell(`J${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ["Causes"] };
  f.getCell(`O${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ["Criticité"] };
}

/** Ce que le fichier de préparation écrit : la séance, les causes de l'étude, `titre` (le projet ou le périmètre), `version` (le libellé du planning revu) et son planning, les colonnes ajoutées (identifiants de `colonnesDisponibles`, R-colonnes-2mla). */
export interface EntreePreparation { seance: Seance2MLA; causes: Cause[]; titre: string; version: string; planning: PlanningLu; colonnes: string[] }

/** A71 : onglet Planning global, en lecture seule : toutes les tâches de la version revue, récapitulatives en gras et en retrait par niveau, période de la séance quand la tâche y entre (R-fenetre). */
function feuillePlanningGlobal(classeur: ExcelJS.Workbook, planning: PlanningLu, s: Seance2MLA): void {
  const f = classeur.addWorksheet(FEUILLE_GLOBAL, { views: [{ state: "frozen", xSplit: 1, ySplit: 1, topLeftCell: "B2", activeCell: "A2", zoomScale: 90 }] });
  COLONNES_GLOBAL.forEach(([titre, largeur], i) => {
    f.getColumn(i + 1).width = largeur;
    Object.assign(f.getCell(1, i + 1), { value: titre, fill: plein(LAVANDE), font: { bold: true, color: { argb: VIOLET } }, alignment: { wrapText: true, vertical: "middle", horizontal: "center" }, border: filet });
  });
  f.getRow(1).height = 32;
  analyser(planning).taches.forEach((t, i) => {
    const periode = periodeTache(t.debut, t.fin, s);
    const ligne = f.getRow(2 + i);
    ligne.values = [/^\d+$/.test(t.cle) ? Number(t.cle) : t.cle, t.wbs, t.nom, date(t.debut), date(t.fin), date(t.debutReel), date(t.finReel), t.avancement, periode && PERIODES_TRAME[periode]];
    for (const c of [4, 5, 6, 7]) ligne.getCell(c).numFmt = FORMAT_DATE;
    ligne.getCell(3).alignment = { indent: Math.max(0, t.niveau - 1) };
    if (t.recap) ligne.font = { bold: true };
  });
  f.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(2, 1 + planning.taches.length), column: COLONNES_GLOBAL.length } };
}

/** A57, A69 à A72 : classeur de préparation de la séance, prêt à envoyer au titulaire : onglet Revue (B à O de la trame, « Fait » en P, colonnes ajoutées), onglet Planning global, onglet Liste masqué. */
export async function classeurPreparation({ seance: s, causes, titre, version, planning, colonnes }: EntreePreparation): Promise<Blob> {
  const classeur = new ExcelJS.Workbook();
  classeur.creator = "Analyse planning";
  classeur.created = new Date();
  const f = classeur.addWorksheet(FEUILLE, { views: [{ state: "frozen", xSplit: 5, ySplit: LIGNE_TITRES, topLeftCell: `F${PREMIERE}`, activeCell: `H${PREMIERE}`, zoomScale: 90 }] });
  f.getColumn("A").width = 3;
  for (const c of COLONNES) f.getColumn(c.lettre).width = c.largeur;
  f.getColumn(FAIT.lettre).width = FAIT.largeur;
  // R-colonnes-2mla : titres de la liste offerte ; un identifiant inconnu est refusé par valeursColonnes, qui le nomme.
  const offertes = colonnesDisponibles(planning);
  const valeurs = valeursColonnes(planning, colonnes);
  const ajoutees = colonnes.map((id) => offertes.find((c) => c.id === id) ?? { id, libelle: id, type: "texte" as const });

  // Ligne 1 : réunion, fenêtre et planning revu.
  Object.assign(f.getCell("B1"), { value: "Revue 2MLA du", font: { bold: true, size: 12, color: { argb: VIOLET } } });
  Object.assign(f.getCell("E1"), { value: date(s.date), numFmt: FORMAT_DATE, font: { bold: true, size: 12, color: { argb: VIOLET } }, alignment: { horizontal: "left" } });
  f.getCell("H1").value = `${titre} · période précédente du ${jj(s.precedente)} au ${jj(s.date)}, 2 mois à venir jusqu'au ${jj(s.horizon)} · planning « ${version} »`;
  f.getCell("H1").font = { italic: true, color: { argb: "FF595959" } };

  // Ligne 2 : bandeaux des étapes de la trame.
  f.mergeCells(`C${LIGNE_BANDEAUX}:G${LIGNE_BANDEAUX}`);
  f.mergeCells(`H${LIGNE_BANDEAUX}:J${LIGNE_BANDEAUX}`);
  f.mergeCells(`M${LIGNE_BANDEAUX}:O${LIGNE_BANDEAUX}`);
  const bandeaux: [string, string][] = [["B", "2: Tri"], ["C", "1: Copier/coller les données  planning"], ["H", "3: Prépa"], ["K", "Date BiM-1"], ["L", "Date BiM-1"], ["M", "3: Prépa"]];
  for (const [lettre, texte] of bandeaux) Object.assign(f.getCell(`${lettre}${LIGNE_BANDEAUX}`), { value: texte, fill: plein(VIOLET), font: { bold: true, color: { argb: BLANC } }, alignment: { horizontal: "center", vertical: "middle" } });
  f.getRow(LIGNE_BANDEAUX).height = 20;

  // Ligne 3 : titres des colonnes de la trame, de « Fait » et des colonnes ajoutées.
  const titrer = (cellule: ExcelJS.Cell, texte: string) => Object.assign(cellule, { value: texte, fill: plein(LAVANDE), font: { bold: true, color: { argb: VIOLET } }, alignment: { wrapText: true, vertical: "middle", horizontal: "center" }, border: filet });
  for (const c of COLONNES) titrer(f.getCell(`${c.lettre}${LIGNE_TITRES}`), c.titre);
  titrer(f.getCell(`${FAIT.lettre}${LIGNE_TITRES}`), FAIT.titre);
  ajoutees.forEach((c, i) => {
    titrer(f.getCell(LIGNE_TITRES, PREMIERE_AJOUTEE + i), c.libelle);
    f.getColumn(PREMIERE_AJOUTEE + i).width = c.type === "texte" ? 24 : 13;
  });
  f.getRow(LIGNE_TITRES).height = 48;

  s.lignes.forEach((l, i) => ecrireLigne(f, PREMIERE + i, l, ajoutees, valeurs.get(l.cle) ?? []));
  const derniere = Math.max(PREMIERE, PREMIERE + s.lignes.length - 1);
  f.autoFilter = { from: { row: LIGNE_TITRES, column: 2 }, to: { row: derniere, column: PREMIERE_AJOUTEE - 1 + ajoutees.length } };

  // Couleurs de période sur B:G, couleurs Oui / Non sur H:I (mises en forme conditionnelles de la trame : elles suivent une valeur changée).
  f.addConditionalFormatting({ ref: `B${PREMIERE}:G${derniere}`, rules: (Object.keys(FOND_PERIODES) as Periode[]).map((p, i) => ({ type: "expression", priority: i + 1, formulae: [`$B${PREMIERE}="${PERIODES_TRAME[p]}"`], style: fondRegle(FOND_PERIODES[p]) })) });
  f.addConditionalFormatting({ ref: `H${PREMIERE}:I${derniere}`, rules: [
    { type: "cellIs", operator: "equal", priority: 4, formulae: ['"Oui"'], style: { ...fondRegle(OUI.fond), font: { color: { argb: OUI.encre } } } },
    { type: "cellIs", operator: "equal", priority: 5, formulae: ['"Non"'], style: { ...fondRegle(NON.fond), font: { color: { argb: NON.encre } } } },
  ] });

  feuillePlanningGlobal(classeur, planning, s);
  feuilleListe(classeur, causes);
  return new Blob([await classeur.xlsx.writeBuffer()], { type: MIME });
}

// Nom de fichier sans caractère refusé par Windows.
const propre = (texte: string): string => texte.replace(/[\\/:*?"<>|]/g, "_");

/** Nom du fichier de préparation : « 2MLA <titre> <aaaa-mm-jj>.xlsx », sans caractère refusé par Windows. */
export const nomPreparation = (s: Seance2MLA, titre: string): string => `2MLA ${propre(titre)} ${formater(s.date, "AAAA-MM-JJ")}.xlsx`;

// ─────────────────────────────────────────────────────────────── Segments (A73)

/** R-segment : colonne qui découpe le fichier de préparation : la période, le nom WBS, ou une colonne de `colonnesDisponibles` ; null : un seul fichier. */
export type Segmentation = null | "periode" | "wbs" | { colonne: string };
/** Valeur des tâches qui n'en ont pas dans la colonne choisie. */
export const SANS_VALEUR = "(sans valeur)";
export interface SegmentPreparation { valeur: string; lignes: LigneRevue[] }

/** R-segment : lignes de la revue groupées par valeur de la colonne choisie, dans l'ordre des périodes ou des valeurs, « (sans valeur) » à la fin ; chaque groupe garde l'ordre de la revue. */
export function segmenter(s: Seance2MLA, planning: PlanningLu, par: Exclude<Segmentation, null>): SegmentPreparation[] {
  let valeurDe: (l: LigneRevue) => string;
  if (par === "periode") valeurDe = (l) => `Période ${l.periode}`;
  else if (par === "wbs") valeurDe = (l) => l.wbs || SANS_VALEUR;
  else {
    const type = colonnesDisponibles(planning).find((c) => c.id === par.colonne)?.type ?? "texte";
    const valeurs = valeursColonnes(planning, [par.colonne]);
    valeurDe = (l) => {
      const v = valeurs.get(l.cle)?.[0] ?? null;
      return v === null || v === "" ? SANS_VALEUR : type === "date" && typeof v === "number" ? jj(v) : typeof v === "boolean" ? (v ? "Oui" : "Non") : String(v);
    };
  }
  const groupes = new Map<string, LigneRevue[]>();
  for (const l of s.lignes) {
    const v = valeurDe(l);
    groupes.set(v, [...(groupes.get(v) ?? []), l]);
  }
  // Les lignes de la revue sont déjà dans l'ordre des périodes : le tri stable le garde.
  return [...groupes].map(([valeur, lignes]) => ({ valeur, lignes })).sort((a, b) => Number(a.valeur === SANS_VALEUR) - Number(b.valeur === SANS_VALEUR) || (par === "periode" ? 0 : a.valeur.localeCompare(b.valeur, "fr", { numeric: true })));
}

/** Fichier à télécharger : un classeur, ou l'archive des classeurs par segment ; chaque classeur nommé avec son nombre de tâches. */
export interface FichierPreparation { nom: string; contenu: Blob; classeurs: { nom: string; taches: number }[] }

/** A73 : fichier de préparation de la séance ; sans segmentation, un classeur ; sinon un classeur par valeur de la colonne, au nom suffixé de la valeur, réunis dans une archive .zip (R-segment). */
export async function fichierPreparation(e: EntreePreparation, segmentation: Segmentation): Promise<FichierPreparation> {
  const nom = nomPreparation(e.seance, e.titre);
  if (segmentation === null) return { nom, contenu: await classeurPreparation(e), classeurs: [{ nom, taches: e.seance.lignes.length }] };
  const base = nom.replace(/\.xlsx$/, "");
  const segments = segmenter(e.seance, e.planning, segmentation);
  const classeurs = segments.map((sg) => ({ nom: `${base} - ${propre(sg.valeur)}.xlsx`, taches: sg.lignes.length }));
  // Deux valeurs qui ne diffèrent que par un caractère refusé ou par la casse donneraient le même fichier sous Windows.
  const doublon = classeurs.find((c, i) => classeurs.findIndex((d) => d.nom.toLowerCase() === c.nom.toLowerCase()) !== i);
  if (doublon) throw new Error(`Deux valeurs de la colonne de segmentation donnent le même nom de fichier « ${doublon.nom} » : choisissez une autre colonne.`);
  const contenus = await Promise.all(segments.map(async (sg) => new Uint8Array(await (await classeurPreparation({ ...e, seance: { ...e.seance, lignes: sg.lignes } })).arrayBuffer())));
  const archive = zipSync(Object.fromEntries(classeurs.map((c, i) => [c.nom, contenus[i]])));
  return { nom: `${base}.zip`, contenu: new Blob([archive], { type: "application/zip" }), classeurs };
}

// ─────────────────────────────────────────────────────────────── Relecture

/** Une ligne du fichier qui change la séance : sa clé, ce qu'elle saisit, les champs touchés en clair. */
export interface LigneRelue { cle: string; nom: string; ligne: number; saisie: SaisieRevue; champs: string[] }
/** Valeur du fichier que la relecture refuse : où, quoi, pourquoi. */
export interface ValeurRefusee { ligne: number; id: string; colonne: string; valeur: string; raison: string }

/** Bilan de la relecture, montré avant d'appliquer. */
export interface Relecture {
  /** Lignes de tâche lues (ID activité non vide). */
  lues: number;
  changees: LigneRelue[];
  /** Lignes lues identiques à la séance. */
  inchangees: number;
  /** ID absents de la revue de la séance. */
  inconnues: { ligne: number; id: string; nom: string }[];
  refusees: ValeurRefusee[];
  /** Date de réunion écrite dans le fichier (cellule E1) ; null si absente. */
  dateFichier: Instant | null;
}

type ValeurCellule = ExcelJS.CellValue;

/** Texte d'une cellule, quelle que soit sa forme (texte riche, formule, lien, nombre). */
function texteDe(v: ValeurCellule): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return jj(v.getTime());
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("result" in v) return texteDe(v.result as ValeurCellule);
    if ("text" in v) return String(v.text);
    if ("error" in v) return String(v.error);
    return "";
  }
  return String(v);
}

/** Jour lu dans une cellule : date d'Excel, numéro de série, ou texte JJ/MM/AAAA ; minuit du jour, en instant flottant. */
function jourDe(v: ValeurCellule): Instant | null | undefined {
  if (v === null || v === undefined || texteDe(v).trim() === "") return null;
  if (v instanceof Date) return Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate());
  if (typeof v === "object" && "result" in v) return jourDe(v.result as ValeurCellule);
  if (typeof v === "number") return Math.round(v - 25569) * 86_400_000;
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(texteDe(v));
  if (!m) return undefined;
  const instant = Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return new Date(instant).getUTCDate() === Number(m[1]) ? instant : undefined;
}

const enVaut = <T extends string>(libelles: Record<T, string>, texte: string): T | null | undefined => {
  if (!texte.trim()) return null;
  const cherche = aplatir(texte.trim()).replace(/\s+/g, " ");
  return (Object.keys(libelles) as T[]).find((cle) => aplatir(libelles[cle]) === cherche || aplatir(cle) === cherche);
};

const memeJour = (a: Instant | null, b: Instant | null): boolean => (a === null || b === null ? a === b : Math.floor(a / 86_400_000) === Math.floor(b / 86_400_000));

/** A57 : relit le classeur rempli par le titulaire ; chaque ligne est rapprochée de la revue par son ID activité, ce qui diffère de la séance devient une saisie ; rien n'est appliqué ici. */
export async function lireClasseurRempli(octets: ArrayBuffer, s: Seance2MLA, causes: Cause[]): Promise<Relecture> {
  const classeur = new ExcelJS.Workbook();
  try {
    await classeur.xlsx.load(octets);
  } catch (e) {
    throw new Error(`Classeur illisible : ${e instanceof Error ? e.message : String(e)}. Le fichier attendu est un .xlsx (fichier de préparation 2MLA rempli).`);
  }
  const f = classeur.getWorksheet(FEUILLE);
  if (!f) throw new Error(`Onglet « ${FEUILLE} » absent du classeur (onglets lus : ${classeur.worksheets.map((x) => `« ${x.name} »`).join(", ") || "aucun"}).`);
  const titreId = texteDe(f.getCell(`C${LIGNE_TITRES}`).value);
  if (aplatir(titreId).trim() !== aplatir("ID activité")) throw new Error(`Onglet « ${FEUILLE} » : la cellule C${LIGNE_TITRES} devrait porter le titre « ID activité », elle porte « ${titreId} ». Le classeur n'a pas la forme du fichier de préparation.`);

  const parCle = new Map(s.lignes.map((l) => [l.cle, l]));
  const codes = new Map(causes.map((c) => [aplatir(c.code.trim()), c.code]));
  const bilan: Relecture = { lues: 0, changees: [], inchangees: 0, inconnues: [], refusees: [], dateFichier: jourDe(f.getCell("E1").value) ?? null };
  // R-fichier-2mla : « Fait » n'est lu que si P3 porte son titre ; un fichier de la version précédente de l'outil n'a pas de P.
  const avecFait = aplatir(texteDe(f.getCell(`${FAIT.lettre}${LIGNE_TITRES}`).value)).trim() === aplatir(FAIT.titre);

  for (let r = PREMIERE; r <= f.rowCount; r++) {
    const cellule = (lettre: string): ValeurCellule => f.getCell(`${lettre}${r}`).value;
    const id = texteDe(cellule("C")).trim();
    if (!id) continue;
    bilan.lues++;
    const l = parCle.get(id);
    if (!l) {
      bilan.inconnues.push({ ligne: r, id, nom: texteDe(cellule("E")) });
      continue;
    }
    const saisie: SaisieRevue = {};
    const champs: string[] = [];
    const poser = <C extends keyof SaisieRevue>(champ: C, valeur: SaisieRevue[C], libelle: string = LIBELLES_SAISIE[champ]) => {
      saisie[champ] = valeur;
      champs.push(libelle);
    };
    const refuser = (colonne: string, valeur: string, raison: string) => bilan.refusees.push({ ligne: r, id, colonne, valeur, raison });
    const reponse = (lettre: string, champ: "adherence" | "robustesse", libelle: string) => {
      const texte = texteDe(cellule(lettre));
      const lue = enVaut(REPONSES_TRAME, texte);
      if (lue === undefined) refuser(`${lettre} · ${libelle}`, texte, "attendu : Oui, Non ou N/A");
      else if (lue !== l[champ]) poser(champ, lue, libelle);
    };
    reponse("H", "adherence", "Adhérence");
    reponse("I", "robustesse", "Robustesse");
    const texteCause = texteDe(cellule("J")).trim();
    // Une cause retirée de la liste depuis reste lisible sur la ligne qui la porte déjà.
    const cause = !texteCause ? null : l.cause !== null && aplatir(l.cause) === aplatir(texteCause) ? l.cause : codes.get(aplatir(texteCause));
    if (cause === undefined) refuser("J · Cause", texteCause, "cause absente de la liste de l'étude");
    else if (cause !== l.cause) poser("cause", cause, "Cause");
    const reprevision = (lettre: string, champ: "reprevisionDebut" | "reprevisionFin", libelle: string) => {
      const lue = jourDe(cellule(lettre));
      if (lue === undefined) refuser(`${lettre} · ${libelle}`, texteDe(cellule(lettre)), "date illisible (attendu : JJ/MM/AAAA)");
      else if (!memeJour(lue, l[champ])) poser(champ, lue, libelle);
    };
    reprevision("K", "reprevisionDebut", "Re-prévision du début");
    reprevision("L", "reprevisionFin", "Re-prévision de la fin");
    const commentaire = texteDe(cellule("M")).trim();
    if (commentaire !== l.commentaire) poser("commentaire", commentaire, "Commentaire");
    const texteCriticite = texteDe(cellule("O"));
    const criticite = enVaut(CRITICITES_TRAME, texteCriticite);
    if (criticite === undefined) refuser("O · Criticité", texteCriticite, "attendu : Critique, Sous-critique ou Pas critique");
    else if (criticite !== l.criticite) poser("criticite", criticite, "Criticité");
    if (avecFait) {
      // R-fait : Oui déclare la tâche faite, Non non faite ; une cellule vide retire la déclaration.
      const texteFait = texteDe(cellule(FAIT.lettre));
      const lu = enVaut({ oui: "Oui", non: "Non" }, texteFait);
      const fait = lu === null ? undefined : lu === "oui";
      if (lu === undefined) refuser(`${FAIT.lettre} · Fait`, texteFait, "attendu : Oui ou Non");
      else if (fait !== l.fait) poser("fait", fait);
    }
    if (champs.length) bilan.changees.push({ cle: id, nom: l.nom, ligne: r, saisie, champs });
    else bilan.inchangees++;
  }
  return bilan;
}

// ─────────────────────────────────────────────────────────────── Relecture de plusieurs fichiers (A74)

/** Libellé de chaque champ d'une saisie, dans le bilan de relecture. */
export const LIBELLES_SAISIE: Record<keyof SaisieRevue, string> = { adherence: "Adhérence", robustesse: "Robustesse", cause: "Cause", reprevisionDebut: "Re-prévision du début", reprevisionFin: "Re-prévision de la fin", commentaire: "Commentaire", criticite: "Criticité", revue: "Revue", fait: "Fait" };

/** Valeur d'un champ de saisie en clair : libellé de la trame, date JJ/MM/AAAA, Oui / Non ; « (vide) » sans valeur. */
function texteSaisie<C extends keyof SaisieRevue>(champ: C, valeur: SaisieRevue[C]): string {
  if (valeur === undefined || valeur === null || valeur === "") return "(vide)";
  if (champ === "adherence" || champ === "robustesse") return REPONSES_TRAME[valeur as Reponse];
  if (champ === "criticite") return CRITICITES_TRAME[valeur as Criticite];
  if (champ === "reprevisionDebut" || champ === "reprevisionFin") return jj(valeur as Instant);
  if (typeof valeur === "boolean") return valeur ? "Oui" : "Non";
  return String(valeur);
}

/** Relecture d'un fichier, sous son nom. */
export interface RelectureFichier { fichier: string; bilan: Relecture }
/** Saisie d'une tâche retenue de plusieurs fichiers : les champs sans désaccord, et les fichiers d'où ils viennent. */
export interface LigneFusionnee { cle: string; nom: string; saisie: SaisieRevue; champs: string[]; fichiers: string[] }
/** Champ d'une tâche lu avec des valeurs différentes : refusé dans tous les fichiers, chacun cité avec sa ligne et sa valeur. */
export interface ConflitRelecture { cle: string; nom: string; champ: string; valeurs: { fichier: string; ligne: number; valeur: string }[] }
/** Bilan global de plusieurs relectures : ce qui s'applique, ce qui est refusé pour désaccord. */
export interface RelectureMultiple { changees: LigneFusionnee[]; conflits: ConflitRelecture[] }

/** R-relecture-multiple : fusion des changements lus dans plusieurs fichiers. Une même valeur d'un champ, lue dans un ou plusieurs fichiers, s'applique une fois ; des valeurs différentes d'un même champ d'une tâche sont refusées toutes, fichiers cités ; les autres champs de la tâche restent. Un fichier qui laisse un champ tel qu'en séance ne s'oppose pas à celui qui le change. */
export function fusionnerRelectures(relectures: RelectureFichier[]): RelectureMultiple {
  type Lue = { fichier: string; ligne: number; valeur: SaisieRevue[keyof SaisieRevue] };
  const parCle = new Map<string, { nom: string; champs: Map<keyof SaisieRevue, Lue[]> }>();
  for (const { fichier, bilan } of relectures) {
    for (const l of bilan.changees) {
      const tache = parCle.get(l.cle) ?? { nom: l.nom, champs: new Map<keyof SaisieRevue, Lue[]>() };
      parCle.set(l.cle, tache);
      for (const champ of Object.keys(l.saisie) as (keyof SaisieRevue)[]) tache.champs.set(champ, [...(tache.champs.get(champ) ?? []), { fichier, ligne: l.ligne, valeur: l.saisie[champ] }]);
    }
  }
  const fusion: RelectureMultiple = { changees: [], conflits: [] };
  for (const [cle, { nom, champs }] of parCle) {
    const saisie: Record<string, unknown> = {};
    const retenus: string[] = [];
    const fichiers = new Set<string>();
    for (const [champ, lues] of champs) {
      if (new Set(lues.map((x) => x.valeur)).size > 1) {
        fusion.conflits.push({ cle, nom, champ: LIBELLES_SAISIE[champ], valeurs: lues.map((x) => ({ fichier: x.fichier, ligne: x.ligne, valeur: texteSaisie(champ, x.valeur) })) });
        continue;
      }
      saisie[champ] = lues[0].valeur;
      retenus.push(LIBELLES_SAISIE[champ]);
      for (const x of lues) fichiers.add(x.fichier);
    }
    if (retenus.length) fusion.changees.push({ cle, nom, saisie: saisie as SaisieRevue, champs: retenus, fichiers: [...fichiers] });
  }
  return fusion;
}

// Export Excel sur trame de Gantt (F46) : à gauche le tableau T_Rang0, à droite la frise dessinée par des mises en forme conditionnelles qui lisent ses dates ; changer une date déplace la barre.
import ExcelJS from "exceljs";
import { ajouterJours, debutJour, depuisDate, formater } from "../../modele";
import type { DocumentMP, Instant, ItemVue, Vue } from "../../types";
import { frise, type Frise } from "./frise";
import { argb, eclaircir, TEINTES, teinteProche } from "./teintes";

// Natures d'une ligne du tableau, lues par les formules de la frise.
const BARRE = "Barre";
const JALON = "Jalon";
const SOUS_PROJET = "Sous-projet";
// Colonnes du tableau T_Rang0 (A à H) et leur largeur ; la colonne I sépare le tableau de la frise.
const COLONNES: [string, number][] = [["Sous-projet", 16], ["Phase", 38], ["Nature", 11], ["N° uniques", 12], ["Début", 11], ["Fin", 11], ["Avancement", 13], ["Couleur", 13]];
// Ligne des en-têtes du tableau et des dates de colonnes de la frise ; première ligne de données.
const ENTETE = 6;
const PREMIERE = 7;
// Lignes préparées sous le tableau : une ligne ajoutée y dessine sa barre.
const AVANCE = 200;
// Première colonne de la frise : J.
const DEBUT_FRISE = 10;
const FORMAT_DATE = "dd/mm/yyyy";
const LOSANGE = "◆";
// Teintes du classeur.
const VIOLET = "#4B2882";
const VIOLET_FONCE = "#2A164A";
const LAVANDE = "#CDBBDC";
const CORAIL = "#F26B43";
const ENCRE = "#3F3F3F";
const POLICE = "Aptos Narrow";
// Format A3 d'Excel, absent de l'énumération d'ExcelJS.
const A3 = 8 as ExcelJS.PaperSize;
const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Une ligne du tableau T_Rang0. */
interface Ligne { sousProjet: string; phase: string; nature: string; numeros: string; debut: Instant | null; fin: Instant | null; avancement: number | null; couleur: string }

// Lettre d'une colonne à partir de son numéro (1 = A).
const lettre = (n: number): string => (n > 26 ? lettre(Math.floor((n - 1) / 26)) : "") + String.fromCharCode(65 + ((n - 1) % 26));
// N° unique ou année seuls écrits en nombre (pas d'alerte « nombre stocké en texte »), plusieurs en texte, aucun en cellule vide (pas d'alerte de liste de choix).
const cle = (texte: string): string | number | null => (/^\d+$/.test(texte) ? Number(texte) : texte || null);
// Date flottante écrite telle quelle : ExcelJS compte une Date en UTC (R-dates-flottantes).
const date = (instant: Instant | null): Date | null => (instant === null ? null : new Date(instant));
// Fond plein et police d'une cellule.
const fond = (hex: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb: argb(hex) } });
const police = (plus: Partial<ExcelJS.Font> = {}): Partial<ExcelJS.Font> => ({ name: POLICE, size: 10, color: { argb: argb(ENCRE) }, ...plus });
// Fond d'une mise en forme conditionnelle : Excel y lit la couleur de fond du motif, pas celle du premier plan.
const fondMfc = (hex: string): Partial<ExcelJS.Style> => ({ fill: { type: "pattern", pattern: "solid", bgColor: { argb: argb(hex) } } });

/** Lignes du tableau : par sous-projet, une ligne d'en-tête puis ses éléments visibles dans l'ordre de la vue. */
function lignesDu(doc: DocumentMP, visibles: ItemVue[]): Ligne[] {
  return doc.sources.flatMap((source) => [
    { sousProjet: source.nom, phase: "", nature: SOUS_PROJET, numeros: "", debut: null, fin: null, avancement: null, couleur: "" },
    ...visibles.filter((item) => item.source === source.id).map((item) => ({
      sousProjet: source.nom,
      phase: item.nom,
      nature: item.genre === "jalon" ? JALON : BARRE,
      numeros: item.segments.map((segment) => segment.cle).join(", "),
      debut: debutJour(item.debut),
      fin: debutJour(item.fin),
      avancement: item.avancement / 100,
      couleur: teinteProche(item.style.couleur).nom,
    })),
  ]);
}

/** Bornes de la frise : celles de l'axe quand elles sont saisies, sinon les éléments visibles et la date d'état. */
function bornes(doc: DocumentMP, vue: Vue, visibles: ItemVue[]): [Instant, Instant] {
  const axe = doc.graphique.axe;
  if (!axe.auto && axe.debut !== null && axe.fin !== null) return [axe.debut, axe.fin];
  const dates = [...visibles.flatMap((item) => [item.debut, item.fin]), ...(vue.dateEtat === null ? [] : [vue.dateEtat])];
  if (dates.length === 0) dates.push(depuisDate(new Date()));
  return [Math.min(...dates), Math.max(...dates)];
}

/** Onglet « Master plan » : titre, date d'état, tableau T_Rang0, frise. */
function feuilleMasterPlan(classeur: ExcelJS.Workbook, doc: DocumentMP, vue: Vue, lignes: Ligne[], f: Frise): void {
  const nbColonnes = f.colonnes.length;
  const derniereColonne = lettre(DEBUT_FRISE + nbColonnes - 1);
  const derniereDonnee = ENTETE + lignes.length;
  const derniere = derniereDonnee + AVANCE;
  const feuille = classeur.addWorksheet("Master plan", {
    properties: { tabColor: { argb: argb(VIOLET) } },
    views: [{ state: "frozen", xSplit: DEBUT_FRISE - 1, ySplit: ENTETE, topLeftCell: `${lettre(DEBUT_FRISE)}${PREMIERE}`, activeCell: `A${PREMIERE}`, zoomScale: 85 }],
    pageSetup: { orientation: "landscape", paperSize: A3, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printArea: `A1:${derniereColonne}${derniereDonnee}`, printTitlesRow: `3:${ENTETE}`, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 } },
    headerFooter: { oddFooter: "&LMaster plan&RPage &P / &N" },
  });

  // Largeurs : tableau, séparation, frise.
  COLONNES.forEach(([, largeur], i) => (feuille.getColumn(i + 1).width = largeur));
  feuille.getColumn(DEBUT_FRISE - 1).width = 2;
  for (let i = 0; i < nbColonnes; i++) feuille.getColumn(DEBUT_FRISE + i).width = f.mensuelle ? 5 : 3;

  // Titre, date d'état (cellule nommée DateEtat), rappel du mode d'emploi.
  const libelle = doc.instantanes.find((instantane) => instantane.id === vue.instantane)?.libelle ?? "";
  Object.assign(feuille.getCell("A1"), { value: doc.graphique.titre.texte || doc.titre, font: police({ size: 16, bold: true, color: { argb: argb(VIOLET_FONCE) } }) });
  Object.assign(feuille.getCell("A2"), { value: "Date d'état", font: police({ bold: true }) });
  Object.assign(feuille.getCell("B2"), { value: date(vue.dateEtat === null ? null : debutJour(vue.dateEtat)), numFmt: FORMAT_DATE, font: police({ bold: true, color: { argb: argb(CORAIL) } }), alignment: { horizontal: "left" } });
  feuille.getCell("B2").name = "DateEtat";
  Object.assign(feuille.getCell("C2"), { value: `${libelle ? `Mise à jour « ${libelle} ». ` : ""}Changer une date dans le tableau : la frise suit (onglet Mode d'emploi).`, font: police({ italic: true, color: { argb: "FF6B6676" } }) });

  // Tableau structuré ; ses en-têtes aux teintes de l'outil.
  feuille.addTable({
    name: "T_Rang0",
    displayName: "T_Rang0",
    ref: `A${ENTETE}`,
    headerRow: true,
    totalsRow: false,
    style: { theme: "TableStyleLight1", showRowStripes: false },
    columns: COLONNES.map(([name]) => ({ name, filterButton: true })),
    rows: lignes.map((l) => [l.sousProjet, l.phase || null, l.nature, cle(l.numeros), date(l.debut), date(l.fin), l.avancement, l.couleur || null]),
  });
  for (let c = 1; c <= COLONNES.length; c++) Object.assign(feuille.getCell(ENTETE, c), { fill: fond(VIOLET), font: police({ bold: true, color: { argb: "FFFFFFFF" } }), alignment: { vertical: "middle" } });

  // Formats des colonnes du tableau et listes de choix, sur le tableau et les lignes d'avance.
  for (let r = PREMIERE; r <= derniere; r++) {
    for (let c = 1; c <= COLONNES.length; c++) feuille.getCell(r, c).font = police();
    feuille.getCell(r, 5).numFmt = FORMAT_DATE;
    feuille.getCell(r, 6).numFmt = FORMAT_DATE;
    feuille.getCell(r, 7).numFmt = "0%";
    feuille.getCell(r, 3).dataValidation = { type: "list", allowBlank: true, formulae: [`"${BARRE},${JALON},${SOUS_PROJET}"`] };
    feuille.getCell(r, 8).dataValidation = { type: "list", allowBlank: true, formulae: [`"${TEINTES.map((t) => t.nom).join(",")}"`] };
  }

  // En-têtes de la frise : années, trimestres, mois, puis le début de chaque colonne (jour du lundi, ou caché en mensuel).
  const styles: [string, string][] = [[VIOLET_FONCE, "#FFFFFF"], [VIOLET, "#FFFFFF"], [LAVANDE, VIOLET_FONCE]];
  f.bandes.forEach((bandes, niveau) => {
    const r = 3 + niveau;
    for (const b of bandes) {
      const cellule = feuille.getCell(r, DEBUT_FRISE + b.de);
      Object.assign(cellule, { value: cle(b.libelle), fill: fond(styles[niveau][0]), font: police({ size: 9, bold: niveau === 0, color: { argb: argb(styles[niveau][1]) } }), alignment: { horizontal: "center", vertical: "middle" }, border: { left: { style: "thin", color: { argb: "FFFFFFFF" } } } });
      if (b.a > b.de) feuille.mergeCells(r, DEBUT_FRISE + b.de, r, DEBUT_FRISE + b.a);
    }
  });
  f.colonnes.forEach((debut, i) => Object.assign(feuille.getCell(ENTETE, DEBUT_FRISE + i), { value: new Date(debut), numFmt: f.mensuelle ? ";;;" : "dd", fill: fond(eclaircir(LAVANDE, 0.6)), font: police({ size: 8, color: { argb: argb(VIOLET_FONCE) } }), alignment: { horizontal: "center", vertical: "middle" } }));

  // Fin de la colonne dont le début est en ligne 6, pour une formule relative à la colonne `l`.
  const finColonne = (l: string) => (f.mensuelle ? `EDATE(${l}$${ENTETE},1)` : `${l}$${ENTETE}+7`);
  const finDe = (i: number) => f.colonnes[i + 1] ?? f.fin;

  // Cellules de la frise : un losange écrit par formule dans la colonne de la date d'un jalon ; résultat calculé d'avance pour un affichage sans recalcul.
  for (let r = PREMIERE; r <= derniere; r++) {
    const ligne = lignes[r - PREMIERE];
    for (let i = 0; i < nbColonnes; i++) {
      const l = lettre(DEBUT_FRISE + i);
      const pose = ligne?.nature === JALON && ligne.fin !== null && ligne.fin >= f.colonnes[i] && ligne.fin < finDe(i);
      Object.assign(feuille.getCell(r, DEBUT_FRISE + i), {
        value: { formula: `IF(AND($C${r}="${JALON}",$F${r}>=${l}$${ENTETE},$F${r}<${finColonne(l)}),"${LOSANGE}","")`, result: pose ? LOSANGE : "" },
        font: police({ size: 10 }),
        alignment: { horizontal: "center", vertical: "middle" },
      });
    }
  }

  // Mises en forme conditionnelles de la frise, écrites pour sa cellule en haut à gauche ; la première qui fixe une propriété l'emporte.
  const l0 = lettre(DEBUT_FRISE);
  const couvre = `$E${PREMIERE}<${finColonne(l0)},$F${PREMIERE}>=${l0}$${ENTETE}`;
  const realise = `${l0}$${ENTETE}<$E${PREMIERE}+($F${PREMIERE}-$E${PREMIERE}+1)*$G${PREMIERE}`;
  const nature = (n: string) => `$C${PREMIERE}="${n}"`;
  const regles: { formule: string; style: Partial<ExcelJS.Style> }[] = [{ formule: nature(SOUS_PROJET), style: fondMfc(eclaircir(LAVANDE, 0.6)) }];
  // Par teinte : réalisé en teinte forte, reste en teinte claire, losange du jalon dans la teinte forte ; puis le violet pour une couleur vide ou inconnue.
  for (const [teinte, filtre] of [...TEINTES.map((t) => [t, `,$H${PREMIERE}="${t.nom}"`] as const), [TEINTES[0], ""] as const]) {
    regles.push({ formule: `AND(${nature(BARRE)}${filtre},${couvre},${realise})`, style: fondMfc(teinte.forte) });
    regles.push({ formule: `AND(${nature(BARRE)}${filtre},${couvre})`, style: fondMfc(teinte.claire) });
    regles.push({ formule: `AND(${nature(JALON)}${filtre})`, style: { font: { bold: true, color: { argb: argb(teinte.forte) } } } });
  }
  // Date d'état : sa colonne se trace en corail clair, sous les barres.
  regles.push({ formule: `AND(DateEtat>=${l0}$${ENTETE},DateEtat<${finColonne(l0)})`, style: fondMfc(eclaircir(CORAIL, 0.8)) });
  feuille.addConditionalFormatting({ ref: `${l0}${PREMIERE}:${derniereColonne}${derniere}`, rules: regles.map((r, i) => ({ type: "expression", priority: i + 1, formulae: [r.formule], style: r.style })) });
  // En-tête de la colonne de la date d'état ; lignes d'en-tête de sous-projet du tableau.
  feuille.addConditionalFormatting({ ref: `${l0}${ENTETE}:${derniereColonne}${ENTETE}`, rules: [{ type: "expression", priority: regles.length + 1, formulae: [`AND(DateEtat>=${l0}$${ENTETE},DateEtat<${finColonne(l0)})`], style: { ...fondMfc(CORAIL), font: { bold: true, color: { argb: "FFFFFFFF" } } } }] });
  feuille.addConditionalFormatting({ ref: `A${PREMIERE}:H${derniere}`, rules: [{ type: "expression", priority: regles.length + 2, formulae: [nature(SOUS_PROJET)], style: { ...fondMfc(eclaircir(LAVANDE, 0.6)), font: { bold: true, color: { argb: argb(VIOLET_FONCE) } } } }] });
}

/** Onglet « Correspondance » : pour chaque phase, les tâches liées avec leurs dates. */
function feuilleCorrespondance(classeur: ExcelJS.Workbook, doc: DocumentMP, visibles: ItemVue[]): void {
  const feuille = classeur.addWorksheet("Correspondance", { properties: { tabColor: { argb: argb(LAVANDE) } }, views: [{ state: "frozen", ySplit: 1, zoomScale: 90 }] });
  const noms = new Map(doc.sources.map((source) => [source.id, source.nom]));
  const colonnes: [string, number][] = [["Sous-projet", 16], ["Phase", 38], ["N° unique", 11], ["Tâche liée", 44], ["Début", 11], ["Fin", 11]];
  const lignes = visibles.flatMap((item) => item.segments.map((s) => [noms.get(item.source) ?? item.source, item.nom, cle(s.cle), s.nom, date(debutJour(s.debut)), date(debutJour(s.fin))]));
  colonnes.forEach(([, largeur], i) => (feuille.getColumn(i + 1).width = largeur));
  feuille.addTable({ name: "T_Correspondance", displayName: "T_Correspondance", ref: "A1", headerRow: true, totalsRow: false, style: { theme: "TableStyleLight1", showRowStripes: true }, columns: colonnes.map(([name]) => ({ name, filterButton: true })), rows: lignes });
  for (let c = 1; c <= colonnes.length; c++) Object.assign(feuille.getCell(1, c), { fill: fond(VIOLET), font: police({ bold: true, color: { argb: "FFFFFFFF" } }) });
  for (let r = 2; r <= lignes.length + 1; r++) {
    for (let c = 1; c <= colonnes.length; c++) feuille.getCell(r, c).font = police();
    feuille.getCell(r, 5).numFmt = FORMAT_DATE;
    feuille.getCell(r, 6).numFmt = FORMAT_DATE;
  }
}

/** Onglet « Mode d'emploi » : ce qu'on peut changer et ce qui suit tout seul. */
function feuilleModeEmploi(classeur: ExcelJS.Workbook, f: Frise): void {
  const feuille = classeur.addWorksheet("Mode d'emploi", { properties: { tabColor: { argb: argb(VIOLET_FONCE) } }, views: [{ showGridLines: false, zoomScale: 100 }] });
  const lignes = [
    "Le tableau T_Rang0 de l'onglet Master plan pilote la frise : chaque ligne y dessine sa barre ou son jalon, sur la même ligne.",
    "Changer une date de Début ou de Fin : la barre se redessine aussitôt, sans macro ni actualisation.",
    `Jalon : sa date est la colonne Fin ; le losange ${LOSANGE} se pose dans la colonne de cette date.`,
    "Avancement : la part réalisée se colore en teinte forte, le reste à faire en teinte claire.",
    "Couleur : choisir une teinte dans la liste (Violet, Turquoise, Orange…) ; une couleur vide ou inconnue donne le violet.",
    "Libellés : sous-projet, phase et N° uniques se renomment librement, rien n'en dépend.",
    `Ajouter une ligne : écrire juste sous le tableau, il s'agrandit ; choisir la Nature (Barre, Jalon ou Sous-projet) puis les dates. ${AVANCE} lignes sont préparées.`,
    "Ordre : insérer, supprimer ou déplacer des lignes dans le tableau ; la frise suit ligne à ligne. Une ligne Sous-projet sert d'en-tête de groupe.",
    "Date d'état : changer la cellule nommée DateEtat (B2 de Master plan) ; sa colonne se trace en corail.",
    `La frise va du ${formater(f.colonnes[0], "JJ/MM/AAAA")} au ${formater(ajouterJours(f.fin, -1), "JJ/MM/AAAA")} : une date hors de ces bornes ne se dessine pas. L'onglet Correspondance liste les tâches rattachées à chaque phase, tel qu'exporté ; il ne suit pas les changements.`,
  ];
  feuille.getColumn(1).width = 4;
  feuille.getColumn(2).width = 130;
  Object.assign(feuille.getCell("A1"), { value: "Mode d'emploi", font: police({ size: 14, bold: true, color: { argb: argb(VIOLET_FONCE) } }) });
  lignes.forEach((texte, i) => {
    Object.assign(feuille.getCell(3 + i, 1), { value: i + 1, font: police({ bold: true, color: { argb: argb(VIOLET) } }), alignment: { vertical: "top" } });
    Object.assign(feuille.getCell(3 + i, 2), { value: texte, font: police({ size: 11 }), alignment: { wrapText: true, vertical: "top" } });
  });
}

/** Classeur Excel de la vue : onglets Master plan (tableau T_Rang0 et frise), Correspondance, Mode d'emploi. */
export async function vueEnExcel(doc: DocumentMP, vue: Vue): Promise<Blob> {
  const visibles = vue.items.filter((item) => !item.masque);
  const [debut, fin] = bornes(doc, vue, visibles);
  const f = frise(debut, fin, doc.graphique.axe.exercice);
  const classeur = new ExcelJS.Workbook();
  classeur.creator = "Master plan";
  classeur.calcProperties.fullCalcOnLoad = true;
  feuilleMasterPlan(classeur, doc, vue, lignesDu(doc, visibles), f);
  feuilleCorrespondance(classeur, doc, visibles);
  feuilleModeEmploi(classeur, f);
  return new Blob([await classeur.xlsx.writeBuffer()], { type: MIME });
}

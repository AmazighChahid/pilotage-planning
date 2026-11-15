// Essais du lot 10 : classeur Excel relu (onglets, tableau, mises en forme, noms), anonymisation, document d'impression ; fichiers écrits dans essai\ de l'atelier pour le contrôle dans Excel et dans Edge.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { strFromU8, unzipSync } from "fflate";
import { beforeAll, describe, expect, it } from "vitest";
import { documentExemple } from "../../exemple";
import { calculerVue } from "../../moteur";
import { sceneCouverture, sceneDecoupee } from "../../rendu/essai-scene";
import type { DocumentMP, Vue } from "../../types";
import { anonymiser } from "../anonyme";
import { documentImpression } from "../impression";
import { frise } from "./frise";
import { vueEnExcel } from "./index";
import { eclaircir, teinteProche, TEINTES } from "./teintes";

// Dossier des fichiers d'essai, dans l'atelier.
const ESSAI = join(process.cwd(), "essai");

describe("vueEnExcel", () => {
  let doc: DocumentMP;
  let vue: Vue;
  let octets: Uint8Array;
  let parties: Record<string, string>;
  let classeur: ExcelJS.Workbook;

  beforeAll(async () => {
    doc = documentExemple();
    vue = calculerVue(doc);
    octets = new Uint8Array(await (await vueEnExcel(doc, vue)).arrayBuffer());
    mkdirSync(ESSAI, { recursive: true });
    writeFileSync(join(ESSAI, "master-plan.xlsx"), octets);
    parties = Object.fromEntries(Object.entries(unzipSync(octets)).filter(([nom]) => nom.endsWith(".xml") || nom.endsWith(".rels")).map(([nom, contenu]) => [nom, strFromU8(contenu)]));
    classeur = new ExcelJS.Workbook();
    await classeur.xlsx.load(octets as unknown as ArrayBuffer);
  });

  it("trois onglets, dans l'ordre", () => {
    expect(classeur.worksheets.map((f) => f.name)).toEqual(["Master plan", "Correspondance", "Mode d'emploi"]);
  });

  it("tableau T_Rang0 : huit colonnes, une ligne d'en-tête par sous-projet plus une ligne par élément visible", () => {
    const visibles = vue.items.filter((item) => !item.masque).length;
    const table = Object.entries(parties).find(([nom, xml]) => nom.startsWith("xl/tables/") && xml.includes('name="T_Rang0"'))![1];
    expect(table).toContain(`ref="A6:H${6 + doc.sources.length + visibles}"`);
    expect([...table.matchAll(/<tableColumn /g)].length).toBe(8);
    expect(table).toContain('name="N° uniques"');
    const feuille = classeur.getWorksheet("Master plan")!;
    expect(feuille.getCell("C7").value).toBe("Sous-projet");
    expect(feuille.getCell("A7").value).toBe("Sous-projet A");
    // Première barre : ses dates sont celles de la vue, à minuit.
    const premier = vue.items.find((item) => !item.masque && item.source === doc.sources[0].id)!;
    expect(feuille.getCell("B8").value).toBe(premier.nom);
    expect((feuille.getCell("E8").value as Date).toISOString().slice(0, 10)).toBe(new Date(premier.debut).toISOString().slice(0, 10));
    expect(feuille.getCell("E8").numFmt).toBe("dd/mm/yyyy");
    expect(feuille.getCell("G8").numFmt).toBe("0%");
  });

  it("frise : 29 mises en forme sur la zone des barres (200 lignes d'avance), 1 sur les dates de colonnes, 1 sur le tableau", () => {
    const feuille = parties["xl/worksheets/sheet1.xml"];
    const blocs = [...feuille.matchAll(/<conditionalFormatting sqref="([^"]+)">([\s\S]*?)<\/conditionalFormatting>/g)].map((m) => ({ plage: m[1], regles: [...m[2].matchAll(/<cfRule /g)].length }));
    const lignes = 6 + doc.sources.length + vue.items.filter((item) => !item.masque).length + 200;
    expect(blocs.length).toBe(3);
    expect(blocs[0].plage).toMatch(new RegExp(`^J7:[A-Z]+${lignes}$`));
    expect(blocs[0].regles).toBe(1 + 3 * (TEINTES.length + 1) + 1);
    expect(blocs[1].plage).toMatch(/^J6:[A-Z]+6$/);
    expect(blocs[2].plage).toBe(`A7:H${lignes}`);
    // Formules lues par les barres : nature, teinte, début, fin, avancement de la ligne, début de la colonne.
    expect(feuille).toContain("AND($C7=&quot;Barre&quot;,$H7=&quot;Violet&quot;,$E7&lt;J$6+7,$F7&gt;=J$6,J$6&lt;$E7+($F7-$E7+1)*$G7)");
    expect(feuille).toContain("AND(DateEtat&gt;=J$6,DateEtat&lt;J$6+7)");
  });

  it("jalons : un losange par formule dans chaque cellule de la frise, résultat calculé d'avance", () => {
    const feuille = classeur.getWorksheet("Master plan")!;
    const cellule = feuille.getCell("J7").value as ExcelJS.CellFormulaValue;
    expect(cellule.formula).toBe('IF(AND($C7="Jalon",$F7>=J$6,$F7<J$6+7),"◆","")');
    const ligneJalon = [...Array(feuille.rowCount).keys()].map((i) => i + 1).find((r) => feuille.getCell(r, 3).value === "Jalon")!;
    const losanges = [];
    for (let c = 10; c <= feuille.columnCount; c++) if ((feuille.getCell(ligneJalon, c).value as ExcelJS.CellFormulaValue | null)?.result === "◆") losanges.push(c);
    expect(losanges.length).toBe(1);
  });

  it("noms définis : DateEtat, zone et titres d'impression ; volets figés en J7", () => {
    const classeurXml = parties["xl/workbook.xml"];
    expect(classeurXml).toContain(`<definedName name="DateEtat">&apos;Master plan&apos;!$B$2</definedName>`);
    expect(classeurXml).toMatch(/_xlnm\.Print_Area/);
    expect(classeurXml).toMatch(/_xlnm\.Print_Titles/);
    expect(parties["xl/worksheets/sheet1.xml"]).toMatch(/<pane xSplit="9" ySplit="6" topLeftCell="J7" activePane="bottomRight" state="frozen"\/>/);
    expect(parties["xl/worksheets/sheet1.xml"]).toMatch(/<pageSetup [^>]*orientation="landscape"[^>]*fitToHeight="0"|<pageSetup [^>]*fitToHeight="0"[^>]*orientation="landscape"/);
  });

  it("listes de choix sur Nature et Couleur ; Correspondance : une ligne par tâche liée ; Mode d'emploi : dix lignes", () => {
    const feuille = parties["xl/worksheets/sheet1.xml"];
    expect(feuille).toContain("&quot;Barre,Jalon,Sous-projet&quot;");
    expect(feuille).toContain(`&quot;${TEINTES.map((t) => t.nom).join(",")}&quot;`);
    const segments = vue.items.filter((item) => !item.masque).reduce((n, item) => n + item.segments.length, 0);
    expect(classeur.getWorksheet("Correspondance")!.actualRowCount).toBe(segments + 1);
    const mode = classeur.getWorksheet("Mode d'emploi")!;
    expect([3, 12].map((r) => mode.getCell(r, 1).value)).toEqual([1, 10]);
    expect(mode.getCell(13, 1).value).toBeNull();
  });

  it("au-delà de trois ans, une colonne par mois : fin de colonne par EDATE ; fichier écrit pour le contrôle dans Excel", async () => {
    const long = { ...doc, graphique: { ...doc.graphique, axe: { ...doc.graphique.axe, auto: false, debut: Date.UTC(2025, 9, 1), fin: Date.UTC(2029, 5, 30) } } };
    const fichier = new Uint8Array(await (await vueEnExcel(long, vue)).arrayBuffer());
    writeFileSync(join(ESSAI, "master-plan-mensuel.xlsx"), fichier);
    const feuille = strFromU8(unzipSync(fichier)["xl/worksheets/sheet1.xml"]);
    expect(feuille).toContain('IF(AND($C7=&quot;Jalon&quot;,$F7&gt;=J$6,$F7&lt;EDATE(J$6,1)),&quot;◆&quot;,&quot;&quot;)');
    // Ligne 6 : huit en-têtes du tableau, puis une colonne par mois d'octobre 2025 à juin 2029.
    expect([...feuille.matchAll(/<c r="[A-Z]+6"/g)].length).toBe(8 + 45);
  });
});
describe("frise et teintes", () => {
  it("une colonne par semaine jusqu'à trois ans, par mois au-delà ; bandes année, trimestre, mois", () => {
    const f = frise(Date.UTC(2026, 0, 15), Date.UTC(2026, 11, 3), 1);
    expect(f.mensuelle).toBe(false);
    // Lundi 29 décembre 2025 : sa semaine (jeudi 1er janvier) est en janvier 2026.
    expect(new Date(f.colonnes[0]).toISOString().slice(0, 10)).toBe("2025-12-29");
    expect(f.bandes[0].map((b) => b.libelle)).toEqual(["2026"]);
    expect(f.bandes[1].map((b) => b.libelle)).toEqual(["T1", "T2", "T3", "T4"]);
    expect(f.bandes[2].length).toBe(12);
    expect(f.fin).toBeGreaterThanOrEqual(Date.UTC(2027, 0, 1));
    const longue = frise(Date.UTC(2026, 0, 1), Date.UTC(2030, 5, 1), 4);
    expect(longue.mensuelle).toBe(true);
    expect(longue.colonnes.length).toBe(54);
    // Exercice d'avril : janvier à mars 2026 appartiennent à l'exercice 2025, au quatrième trimestre.
    expect(longue.bandes[0][0]).toEqual({ libelle: "2025", de: 0, a: 2 });
    expect(longue.bandes[1][0].libelle).toBe("T4");
  });

  it("teinte la plus proche, teinte claire du reste à faire", () => {
    expect(teinteProche("#4B2882").nom).toBe("Violet");
    expect(teinteProche("#F36C44").nom).toBe("Corail");
    expect(teinteProche("rouge").nom).toBe("Violet");
    expect(eclaircir("#000000", 0.5)).toBe("#808080");
  });
});

describe("anonymiser", () => {
  const doc = documentExemple();
  const original = JSON.stringify(doc);
  const anonyme = anonymiser(doc);
  const texte = JSON.stringify(anonyme);

  it("plus aucun texte d'origine : sources, tâches, éléments, natures, objets, titres, instantanés", () => {
    const origines = new Set<string>([doc.titre, doc.graphique.titre.texte, doc.graphique.titre.sousTitre]);
    for (const source of doc.sources) [source.nom, source.fichier].forEach((t) => origines.add(t));
    for (const instantane of doc.instantanes) {
      origines.add(instantane.libelle);
      for (const planning of Object.values(instantane.plannings)) for (const tache of planning.taches) origines.add(tache.nom);
    }
    for (const element of doc.graphique.elements) [element.nom, element.court].forEach((t) => t && origines.add(t));
    for (const objet of doc.graphique.objets) origines.add(objet.texte);
    for (const nature of doc.graphique.natures) origines.add(nature.nom);
    const verifies = [...origines].filter((t) => t.length > 3);
    expect(verifies.length).toBeGreaterThan(30);
    for (const t of verifies) expect(texte, t).not.toContain(JSON.stringify(t).slice(1, -1));
    expect(anonyme.sources.map((s) => s.nom)).toEqual(["Sous-projet n° 1", "Sous-projet n° 2", "Sous-projet n° 3", "Sous-projet n° 4"]);
    expect(anonyme.sources[0].fichier).toBe("Sous-projet n° 1.mpp");
  });

  it("même structure : éléments, liaisons, dates, styles ; même vue", () => {
    expect(anonyme.graphique.elements.map((e) => e.cles)).toEqual(doc.graphique.elements.map((e) => e.cles));
    expect(anonyme.graphique.barre).toEqual(doc.graphique.barre);
    const [avant, apres] = [calculerVue(doc), calculerVue(anonyme)];
    expect(apres.items.length).toBe(avant.items.length);
    expect(apres.items.map((i) => [i.id, i.debut, i.fin, i.masque])).toEqual(avant.items.map((i) => [i.id, i.debut, i.fin, i.masque]));
    // Un même nom de tâche donne le même libellé neutre d'un sous-projet à l'autre.
    const premiere = (d: DocumentMP, s: number) => Object.values(d.instantanes[0].plannings)[s].taches[0].nom;
    expect(premiere(anonyme, 0)).toBe("Tâche 1");
    expect(premiere(anonyme, 1)).toBe("Tâche 1");
  });

  it("ne touche pas au document d'origine", () => {
    expect(JSON.stringify(doc)).toBe(original);
  });
});

describe("documentImpression", () => {
  it("une feuille par page, chacune à son format, en SVG ; fichiers écrits pour l'essai dans Edge", () => {
    const une = documentImpression(sceneCouverture());
    const deux = documentImpression(sceneDecoupee());
    expect([...une.matchAll(/@page p\d/g)].length).toBe(1);
    expect(une).toContain("@page p0 { size: 1280px 720px; margin: 0 }");
    expect([...deux.matchAll(/<div class="feuille" style="page: p\d; width: 1280px; height: 360px">/g)].length).toBe(2);
    expect(deux).toContain('viewBox="0 360 1280 360"');
    expect(deux).not.toContain("<?xml");
    mkdirSync(ESSAI, { recursive: true });
    writeFileSync(join(ESSAI, "impression-une.html"), une);
    writeFileSync(join(ESSAI, "impression-deux.html"), deux);
    // Pages de tailles différentes : chacune garde la sienne.
    const mixte = documentImpression({ ...sceneCouverture(), pages: [{ x: 0, y: 0, l: 1280, h: 400 }, { x: 0, y: 400, l: 900, h: 320 }] });
    expect(mixte).toContain("@page p1 { size: 900px 320px; margin: 0 }");
    writeFileSync(join(ESSAI, "impression-mixte.html"), mixte);
  });
});

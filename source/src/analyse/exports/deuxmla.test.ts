// Essais du fichier de préparation 2MLA (A57, A69 à A74) : écrit, relu sans changement ; rempli par le titulaire, relu en saisies ; ID inconnu et valeurs refusées signalés ; forme de la trame (titres, listes, couleurs, onglet Liste masqué) ; « Fait » en P et colonnes ajoutées ; notes de la version précédente ; onglet Planning global ; fichiers par segment ; relecture de plusieurs fichiers.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { unzipSync } from "fflate";
import { beforeAll, describe, expect, it } from "vitest";
import { lireIso } from "../../modele";
import type { PlanningLu } from "../../types";
import { analyser, CAUSES_DEFAUT, COLONNES_DEFAUT_2MLA, valeursColonnes } from "../calcul";
import { etudeExemple } from "../exemple";
import { creerSeance, saisirLigne, seanceDe, seanceProposee } from "../modele";
import type { Seance2MLA } from "../types";
import { classeurPreparation, fichierPreparation, fusionnerRelectures, lireClasseurRempli, notePrecedente, SANS_VALEUR, segmenter, type EntreePreparation, type Relecture } from "./deuxmla";

const jour = (texte: string): number => lireIso(texte) as number;
const ESSAI = join(process.cwd(), "essai");
const charger = async (octets: ArrayBuffer | Uint8Array): Promise<ExcelJS.Workbook> => {
  const c = new ExcelJS.Workbook();
  await c.xlsx.load(octets as ArrayBuffer);
  return c;
};

describe("fichier de préparation 2MLA", () => {
  let s: Seance2MLA;
  let planning: PlanningLu;
  let entree: EntreePreparation;
  let octets: ArrayBuffer;
  let classeur: ExcelJS.Workbook;

  beforeAll(async () => {
    const depart = etudeExemple();
    let etude = creerSeance(depart, seanceProposee(depart, jour("2026-11-04")));
    const [a, b] = seanceDe(etude, "s1").lignes;
    etude = saisirLigne(etude, "s1", a.cle, { cause: "Ressources", commentaire: "Équipe absente", criticite: "critique", reprevisionFin: jour("2026-12-11"), fait: true });
    etude = saisirLigne(etude, "s1", b.cle, { robustesse: "na" });
    s = seanceDe(etude, "s1");
    planning = etude.versions.find((v) => v.id === s.version)!.planning;
    entree = { seance: s, causes: CAUSES_DEFAUT, titre: "Atelier", version: "Octobre 2026", planning, colonnes: COLONNES_DEFAUT_2MLA };
    octets = await (await classeurPreparation(entree)).arrayBuffer();
    mkdirSync(ESSAI, { recursive: true });
    writeFileSync(join(ESSAI, "2mla-preparation.xlsx"), new Uint8Array(octets));
    classeur = await charger(octets);
  });

  it("A57 : forme de la trame : Revue, Planning global puis Liste masquée, bandeaux en ligne 2, titres B à O en ligne 3, une ligne par tâche à partir de la ligne 4", () => {
    expect(classeur.worksheets.map((f) => [f.name, f.state])).toEqual([["Revue", "visible"], ["Planning global", "visible"], ["Liste", "hidden"]]);
    const f = classeur.getWorksheet("Revue")!;
    expect(["B2", "C2", "H2", "K2"].map((c) => f.getCell(c).value)).toEqual(["2: Tri", "1: Copier/coller les données  planning", "3: Prépa", "Date BiM-1"]);
    expect(f.getCell("C3").value).toBe("ID activité");
    expect(f.getCell("O3").value).toBe("Impact / criticité");
    expect(f.getCell(`C${3 + s.lignes.length}`).value).not.toBeNull();
    expect(f.getCell(`C${4 + s.lignes.length}`).value).toBeNull();
    expect(f.getCell("B4").value).toMatch(/^\[Periode (1|2|1,2)\]$/);
    expect(f.getCell("H4").dataValidation).toMatchObject({ type: "list", formulae: ["Etat"] });
    expect(f.getCell("J4").dataValidation).toMatchObject({ type: "list", formulae: ["Causes"] });
    expect(f.getCell("O4").dataValidation).toMatchObject({ type: "list", formulae: ["Criticité"] });
    expect(classeur.getWorksheet("Liste")!.getCell("A3").value).toBe("Priorité/Stratégie");
  });

  it("R-fichier-2mla : « Fait » en P (liste Oui / Non, d'après la ligne), puis les colonnes ajoutées en gris, valeurs de la version revue ; filtre jusqu'à la dernière colonne", () => {
    const f = classeur.getWorksheet("Revue")!;
    expect(["P3", "Q3", "R3", "S3"].map((c) => f.getCell(c).value)).toEqual(["Fait", "Avancement", "Terminée", null]);
    expect(f.getCell("P4").dataValidation).toMatchObject({ type: "list", formulae: ['"Oui,Non"'] });
    const rang = (cle: string) => 4 + s.lignes.findIndex((l) => l.cle === cle);
    const [a, b] = s.lignes;
    expect([f.getCell(`P${rang(a.cle)}`).value, f.getCell(`P${rang(b.cle)}`).value]).toEqual(["Oui", null]);
    const valeurs = valeursColonnes(planning, COLONNES_DEFAUT_2MLA);
    for (const l of s.lignes) {
      const [avancement, terminee] = valeurs.get(l.cle)!;
      expect([f.getCell(`Q${rang(l.cle)}`).value, f.getCell(`R${rang(l.cle)}`).value]).toEqual([avancement, terminee ? "Oui" : "Non"]);
    }
    expect(f.getCell("Q4").fill).toMatchObject({ type: "pattern", fgColor: { argb: "FFEDEDED" } });
    expect(f.autoFilter).toBe(`B3:R${3 + s.lignes.length}`);
  });

  it("A69 : une note « Version précédente : JJ/MM/AAAA (± n j ouvrés) » sur Début et Fin quand la date a changé depuis la version précédente, aucune sinon", () => {
    const f = classeur.getWorksheet("Revue")!;
    const notes = s.lignes.flatMap((l, i) => (["F", "G"] as const).map((lettre) => ({ attendue: notePrecedente(l, lettre === "F" ? "debut" : "fin"), lue: f.getCell(`${lettre}${4 + i}`).note ?? null })));
    expect(notes.map((n) => n.lue)).toEqual(notes.map((n) => n.attendue));
    expect(notes.filter((n) => n.lue !== null).length).toBeGreaterThan(0);
    const l = { ...s.lignes[0], debut: jour("2026-11-09"), jugements: { tolerance: 2, adherence: [{ date: "debut" as const, reference: jour("2026-11-04"), comparee: null, ecart: null, tenue: null, raison: null }], robustesse: [] } };
    expect(notePrecedente(l, "debut")).toBe("Version précédente : 04/11/2026 (+3 j ouvrés)");
    expect(notePrecedente({ ...l, debut: jour("2026-11-02") }, "debut")).toBe("Version précédente : 04/11/2026 (−2 j ouvrés)");
    expect(notePrecedente({ ...l, debut: jour("2026-11-04") }, "debut")).toBeNull();
    expect(notePrecedente(l, "fin")).toBeNull();
  });

  it("A71 : onglet Planning global : toutes les tâches de la version revue, récapitulatives en gras et en retrait, période de la séance ; filtre et volets figés", () => {
    const f = classeur.getWorksheet("Planning global")!;
    const taches = analyser(planning).taches;
    expect(f.getRow(1).values).toEqual([undefined, "ID activité", "WBS", "Nom de l'activité", "Début", "Fin", "Début réel", "Fin réelle", "Avancement (%)", "Période de la séance"]);
    expect(f.rowCount).toBe(1 + taches.length);
    const recap = taches.findIndex((t) => t.recap);
    const fine = taches.findIndex((t) => !t.recap && t.niveau > 1);
    expect(f.getRow(2 + recap).font).toMatchObject({ bold: true });
    expect(f.getCell(2 + fine, 3).value).toBe(taches[fine].nom);
    expect(f.getCell(2 + fine, 3).alignment).toMatchObject({ indent: taches[fine].niveau - 1 });
    const enRevue = s.lignes[0];
    expect(f.getCell(2 + taches.findIndex((t) => t.cle === enRevue.cle), 9).value).toBe(`[Periode ${enRevue.periode}]`);
    expect(f.autoFilter).toBe(`A1:I${1 + taches.length}`);
    expect(f.views[0]).toMatchObject({ state: "frozen", xSplit: 1, ySplit: 1 });
  });

  it("A57 : relu tel qu'écrit, le classeur ne change rien : toutes les lignes retrouvées, aucune inconnue, rien de refusé", async () => {
    const r = await lireClasseurRempli(octets, s, CAUSES_DEFAUT);
    expect(r).toMatchObject({ lues: s.lignes.length, changees: [], inchangees: s.lignes.length, inconnues: [], refusees: [], dateFichier: jour("2026-11-04") });
  });

  it("A57 : un fichier envoyé avant le passage à « activité » (légendes « Tâche … » de l'onglet Liste) se relit comme un fichier neuf", async () => {
    const ancien = await charger(octets);
    const liste = ancien.getWorksheet("Liste")!;
    expect([9, 10, 11].map((r) => String(liste.getCell(r, 13).value).split(" ")[0])).toEqual(["Activité", "Activité", "Activité"]);
    ["Tâche débutée/terminée à l'heure (tolérance 2 jours période précédente)", "Tâche non débutée/terminée à l'heure (tolérance 2 jours)", "Tâche décalée par un prédécesseur déjà pris en compte"].forEach((texte, i) => { liste.getCell(9 + i, 13).value = texte; });
    const r = await lireClasseurRempli(await ancien.xlsx.writeBuffer() as ArrayBuffer, s, CAUSES_DEFAUT);
    expect(r).toMatchObject({ lues: s.lignes.length, changees: [], inchangees: s.lignes.length, inconnues: [], refusees: [] });
  });

  it("A57 : rempli par le titulaire, le classeur devient des saisies ; ID inconnu et valeurs refusées sont signalés", async () => {
    const rempli = await charger(octets);
    const f = rempli.getWorksheet("Revue")!;
    const [, , c, d] = s.lignes;
    f.getCell("H6").value = "NON";
    f.getCell("J6").value = "aléa technique etudes";
    f.getCell("K6").value = "18/12/2026";
    f.getCell("M6").value = "Plan reçu en retard";
    f.getCell("I7").value = "Peut-être";
    f.getCell("O7").value = "Sous-critique";
    f.getCell(`C${4 + s.lignes.length}`).value = "ZZ99";
    f.getCell(`E${4 + s.lignes.length}`).value = "Tâche ajoutée par le titulaire";
    const r = await lireClasseurRempli(await rempli.xlsx.writeBuffer() as ArrayBuffer, s, CAUSES_DEFAUT);
    expect(r.lues).toBe(s.lignes.length + 1);
    expect(r.inconnues).toEqual([{ ligne: 4 + s.lignes.length, id: "ZZ99", nom: "Tâche ajoutée par le titulaire" }]);
    expect(r.refusees).toEqual([expect.objectContaining({ ligne: 7, id: d.cle, colonne: "I · Robustesse", valeur: "Peut-être" })]);
    const lue = r.changees.find((x) => x.cle === c.cle)!;
    expect(lue.saisie).toEqual({ ...(c.adherence === "non" ? {} : { adherence: "non" }), cause: "Aléa Technique Etudes", reprevisionDebut: jour("2026-12-18"), commentaire: "Plan reçu en retard" });
    expect(r.changees.find((x) => x.cle === d.cle)?.saisie).toEqual({ criticite: "sous-critique" });
    expect(r.changees).toHaveLength(2);
  });

  it("R-fait : « Fait » relu en P : Oui déclare la tâche faite, une cellule vidée retire la déclaration, une autre valeur est refusée", async () => {
    const rempli = await charger(octets);
    const f = rempli.getWorksheet("Revue")!;
    const [a, , c, d] = s.lignes;
    f.getCell("P4").value = null;
    f.getCell("P6").value = "oui";
    f.getCell("P7").value = "Bientôt";
    const r = await lireClasseurRempli(await rempli.xlsx.writeBuffer() as ArrayBuffer, s, CAUSES_DEFAUT);
    expect(r.changees.map((x) => [x.cle, x.saisie, x.champs])).toEqual([[a.cle, { fait: undefined }, ["Fait"]], [c.cle, { fait: true }, ["Fait"]]]);
    expect("fait" in r.changees[0].saisie).toBe(true);
    expect(r.refusees).toEqual([{ ligne: 7, id: d.cle, colonne: "P · Fait", valeur: "Bientôt", raison: "attendu : Oui ou Non" }]);
  });

  it("R-fichier-2mla : un fichier de la version précédente de l'outil (sans « Fait » en P3) se relit : P n'est pas lu", async () => {
    const ancien = await charger(octets);
    const f = ancien.getWorksheet("Revue")!;
    f.getCell("P3").value = null;
    for (let r = 4; r < 4 + s.lignes.length; r++) f.getCell(`P${r}`).value = "Oui";
    f.getCell("M5").value = "Lu dans un ancien fichier";
    const r = await lireClasseurRempli(await ancien.xlsx.writeBuffer() as ArrayBuffer, s, CAUSES_DEFAUT);
    expect(r.changees.map((x) => [x.cle, x.saisie])).toEqual([[s.lignes[1].cle, { commentaire: "Lu dans un ancien fichier" }]]);
    expect(r.refusees).toEqual([]);
  });

  it("A57 : une cause retirée de la liste depuis reste sur sa ligne : relue sans refus ni changement", async () => {
    const restantes = CAUSES_DEFAUT.filter((c) => c.code !== "Ressources");
    const ecrit = await (await classeurPreparation({ ...entree, causes: restantes })).arrayBuffer();
    expect(await lireClasseurRempli(ecrit, s, restantes)).toMatchObject({ changees: [], refusees: [] });
  });

  it("A57 : un classeur sans onglet Revue ou d'une autre forme est refusé, la cause dite", async () => {
    const autre = new ExcelJS.Workbook();
    autre.addWorksheet("Feuil1");
    await expect(lireClasseurRempli(await autre.xlsx.writeBuffer() as ArrayBuffer, s, CAUSES_DEFAUT)).rejects.toThrow(/Onglet « Revue » absent.*« Feuil1 »/);
    autre.addWorksheet("Revue").getCell("C3").value = "Code";
    await expect(lireClasseurRempli(await autre.xlsx.writeBuffer() as ArrayBuffer, s, CAUSES_DEFAUT)).rejects.toThrow(/C3 devrait porter le titre « ID activité », elle porte « Code »/);
  });

  it("R-segment : un classeur par période dans une archive .zip, au nom suffixé de la valeur ; chacun a la forme du fichier et ses seules tâches", async () => {
    const fichier = await fichierPreparation(entree, "periode");
    const periodes = [...new Set(s.lignes.map((l) => l.periode))];
    expect(fichier.nom).toBe("2MLA Atelier 2026-11-04.zip");
    expect(fichier.classeurs.map((c) => c.nom)).toEqual(periodes.map((p) => `2MLA Atelier 2026-11-04 - Période ${p}.xlsx`));
    const archive = unzipSync(new Uint8Array(await fichier.contenu.arrayBuffer()));
    expect(Object.keys(archive)).toEqual(fichier.classeurs.map((c) => c.nom));
    let total = 0;
    for (const [i, p] of periodes.entries()) {
      const lu = await charger(archive[fichier.classeurs[i].nom]);
      expect(lu.worksheets.map((f) => f.name)).toEqual(["Revue", "Planning global", "Liste"]);
      const lignes = s.lignes.filter((l) => l.periode === p);
      expect(fichier.classeurs[i].taches).toBe(lignes.length);
      const f = lu.getWorksheet("Revue")!;
      expect(Array.from({ length: lignes.length }, (_, k) => f.getCell(`B${4 + k}`).value)).toEqual(lignes.map(() => `[Periode ${p}]`));
      expect(f.getCell(`C${4 + lignes.length}`).value).toBeNull();
      total += lignes.length;
    }
    expect(total).toBe(s.lignes.length);
    writeFileSync(join(ESSAI, "2mla-segments.zip"), new Uint8Array(await fichier.contenu.arrayBuffer()));
  });

  it("R-segment : par une colonne du planning ou par nom WBS ; les tâches sans valeur vont dans « (sans valeur) », à la fin ; sans segmentation, un seul classeur", async () => {
    const parTerminee = segmenter(s, planning, { colonne: "terminee" });
    expect(parTerminee.map((g) => g.valeur).sort()).toEqual([...new Set(s.lignes.map((l) => (valeursColonnes(planning, ["terminee"]).get(l.cle)![0] ? "Oui" : "Non")))].sort());
    const sansWbs = { ...s, lignes: s.lignes.map((l, i) => (i === 0 ? { ...l, wbs: "" } : l)) };
    const parWbs = segmenter(sansWbs, planning, "wbs");
    expect(parWbs.at(-1)).toEqual({ valeur: SANS_VALEUR, lignes: [sansWbs.lignes[0]] });
    expect(parWbs.flatMap((g) => g.lignes)).toHaveLength(s.lignes.length);
    const seul = await fichierPreparation(entree, null);
    expect([seul.nom, seul.classeurs]).toEqual(["2MLA Atelier 2026-11-04.xlsx", [{ nom: "2MLA Atelier 2026-11-04.xlsx", taches: s.lignes.length }]]);
  });

  it("R-relecture-multiple : même valeur dans deux fichiers appliquée une fois ; deux valeurs différentes d'un champ refusées toutes deux, fichiers cités ; les autres champs restent", () => {
    const [a, b, c] = s.lignes;
    const relecture = (changees: Relecture["changees"]): Relecture => ({ lues: changees.length, changees, inchangees: 0, inconnues: [], refusees: [], dateFichier: null });
    const fusion = fusionnerRelectures([
      { fichier: "Lot A.xlsx", bilan: relecture([{ cle: a.cle, nom: a.nom, ligne: 4, saisie: { commentaire: "Vu", criticite: "critique" }, champs: ["Commentaire", "Criticité"] }, { cle: b.cle, nom: b.nom, ligne: 5, saisie: { fait: undefined }, champs: ["Fait"] }]) },
      { fichier: "Lot B.xlsx", bilan: relecture([{ cle: a.cle, nom: a.nom, ligne: 9, saisie: { commentaire: "Vu", criticite: "pas-critique", reprevisionFin: jour("2026-12-18") }, champs: ["Commentaire", "Criticité", "Re-prévision de la fin"] }, { cle: c.cle, nom: c.nom, ligne: 6, saisie: { fait: true }, champs: ["Fait"] }]) },
    ]);
    expect(fusion.changees).toEqual([
      { cle: a.cle, nom: a.nom, saisie: { commentaire: "Vu", reprevisionFin: jour("2026-12-18") }, champs: ["Commentaire", "Re-prévision de la fin"], fichiers: ["Lot A.xlsx", "Lot B.xlsx"] },
      { cle: b.cle, nom: b.nom, saisie: { fait: undefined }, champs: ["Fait"], fichiers: ["Lot A.xlsx"] },
      { cle: c.cle, nom: c.nom, saisie: { fait: true }, champs: ["Fait"], fichiers: ["Lot B.xlsx"] },
    ]);
    expect(fusion.conflits).toEqual([{ cle: a.cle, nom: a.nom, champ: "Criticité", valeurs: [{ fichier: "Lot A.xlsx", ligne: 4, valeur: "Critique" }, { fichier: "Lot B.xlsx", ligne: 9, valeur: "Pas critique" }] }]);
  });
});

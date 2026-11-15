import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import type { PlanningLu } from "../types";
import { controlesLiens } from "../analyse/calcul/controles";
import { comparer } from "../analyse/calcul/comparaison";
import { indicateur, mesurer } from "../analyse/calcul/qualite";
import { analyser } from "../analyse/calcul/taches";
import { citer, decalagePourcent, enJours } from "./commun";
import { fichier } from "./essais";
import { lirePlanning } from "./index";
import { texteMemo } from "./xer";

// Codage Windows-1252 : table inverse du décodeur.
const CP1252 = new Map([...new TextDecoder("windows-1252").decode(Uint8Array.from({ length: 256 }, (_, i) => i))].map((c, i) => [c, i]));
const encoder1252 = (texte: string) => Uint8Array.from(texte, (c) => CP1252.get(c) ?? 0x3f);
const texteXer = () => new TextDecoder("windows-1252").decode(fichier("Test.xer").octets);

/** Lignes d'une table du XER réécrites : `modifier` reçoit la ligne par nom de colonne et rend les colonnes à changer. */
function reecrire(texte: string, table: string, modifier: (ligne: Record<string, string>) => Record<string, string>): string {
  const lignes = texte.split("\n");
  const debut = lignes.findIndex((l) => l.replace("\r", "") === `%T\t${table}`);
  const colonnes = lignes[debut + 1].replace("\r", "").split("\t").slice(1);
  for (let i = debut + 2; i < lignes.length && lignes[i].startsWith("%R"); i++) {
    const valeurs = lignes[i].replace("\r", "").split("\t").slice(1);
    const ligne = Object.fromEntries(colonnes.map((c, j) => [c, valeurs[j] ?? ""]));
    Object.assign(ligne, modifier(ligne));
    lignes[i] = ["%R", ...colonnes.map((c) => ligne[c])].join("\t");
  }
  return lignes.join("\n");
}

/** XER d'essai auquel s'ajoute une table, avant la table TASKPRED. */
const ajouterTable = (texte: string, table: string, colonnes: string[], lignes: string[][]): string => texte.replace("%T\tTASKPRED", [`%T\t${table}`, ["%F", ...colonnes].join("\t"), ...lignes.map((l) => ["%R", ...l].join("\t")), "%T\tTASKPRED"].join("\r\n"));

const lireXer = (texte: string) => lirePlanning({ nom: "essai.xer", octets: encoder1252(texte) });
const tache = (p: PlanningLu, cle: string) => p.taches.find((t) => t.cle === cle)!;

describe("décalages des liens", () => {
  it("GA-06, SA-21 : un décalage en pourcentage se compte sur la durée du prédécesseur ; une année vaut douze mois du calendrier", () => {
    expect(decalagePourcent(50, 10)).toBe(5);
    expect(decalagePourcent(25, null)).toBe(0);
    const cal = { minutesParJour: 420, minutesParSemaine: 2100, joursParMois: 20 };
    expect([enJours(1, "YEARS", cal), enJours(1, "ELAPSED_YEARS", cal), enJours(50, "PERCENT", cal)]).toEqual([240, 365, 0]);
  });
  it("GA-06, SA-21 : XML MS Project, LagFormat 19 (%) : LinkLag est le pourcentage (comme MPXJ), compté sur la durée du prédécesseur", async () => {
    // Lien dont le prédécesseur est la tâche 3, de durée non nulle.
    const texte = new TextDecoder("utf-8").decode(fichier("Test.xml").octets).replace(/<PredecessorUID>3<\/PredecessorUID>([\s\S]*?)<LinkLag>0<\/LinkLag>\s*<LagFormat>7<\/LagFormat>/, "<PredecessorUID>3</PredecessorUID>$1<LinkLag>50</LinkLag><LagFormat>19</LagFormat>");
    const lu = await lirePlanning({ nom: "Test.xml", octets: new TextEncoder().encode(texte) });
    const successeur = lu.taches.find((t) => t.liens.some((l) => l.de === "3"))!;
    const duree = tache(lu, "3").champs.dureePrevue as number;
    expect(duree).toBeGreaterThan(0);
    expect(successeur.liens.find((l) => l.de === "3")!.decalage).toBeCloseTo(duree / 2, 9);
  });
  it("SA-21 : XER, décalage aux heures par jour du calendrier du prédécesseur ; celui du successeur si le projet le demande", async () => {
    // 1.2 (task_id 3) sur un calendrier de 10 h, lien 1.2 → 1.3 de 20 h ; 1.3 reste au calendrier du projet, 7 h.
    const texte = reecrire(reecrire(reecrire(texteXer(), "CALENDAR", (c): Record<string, string> => (c.clndr_id === "2" ? { day_hr_cnt: "10" } : {})), "TASK", (a): Record<string, string> => (a.task_code === "1.2" ? { clndr_id: "2" } : {})), "TASKPRED", (p): Record<string, string> => (p.task_pred_id === "2" ? { lag_hr_cnt: "20" } : {}));
    expect(tache(await lireXer(texte), "1.3").liens).toEqual([{ de: "1.2", type: "FD", decalage: 2 }]);
    const successeur = reecrire(texte, "SCHEDOPTIONS", () => ({ sched_calendar_on_relationship_lag: "rcal_Successor" }));
    expect(tache(await lireXer(successeur), "1.3").liens[0].decalage).toBeCloseTo(20 / 7, 9);
  });
  it("SA-21 : XER, un lien vers une activité d'un autre projet n'est pas un lien du planning ; compté dans les avertissements, gardé sur la tâche (liensExternes), qui n'est pas « sans prédécesseur »", async () => {
    const texte = reecrire(texteXer(), "TASKPRED", (p): Record<string, string> => (p.task_pred_id === "2" ? { pred_task_id: "99999" } : {}));
    const lu = await lireXer(texte);
    expect(tache(lu, "1.3").liens).toEqual([]);
    expect(tache(lu, "1.3").champs.liensExternes).toBe("99999");
    expect(lu.avertissements).toEqual(["Liens vers une activité d'un autre projet, écartés (1) ; activités qui les portent : « 1.3 »."]);
    expect(analyser(lu).index.get("1.3")!.liensExternes).toEqual(["99999"]);
    const sansPredecesseur = indicateur(mesurer(lu, null, { m: lu.dateEtat, m1: null }, {}), "sansPredecesseur");
    expect(sansPredecesseur.taches).not.toContain("1.3");
    expect(controlesLiens(lu).find((c) => c.cle === "sansPredecesseur")!.taches.map((t) => t.cle)).not.toContain("1.3");
    // Sans le champ, la même tâche serait sans prédécesseur : le lien externe est bien ce qui la relie.
    expect(sansPredecesseur.m!.numerateur).toBe(indicateur(mesurer(await lirePlanning(fichier("Test.xer")), null, { m: lu.dateEtat, m1: null }, {}), "sansPredecesseur").m!.numerateur);
  });
  it("SA-21 : un lien externe vers une activité que le fichier contient (autre projet exporté) est désigné par son code", async () => {
    const lignes = texteXer().split("\n");
    const i = lignes.findIndex((l) => l.startsWith("%T\tTASK")) + 2;
    const colonnes = lignes[i - 1].replace("\r", "").split("\t").slice(1);
    const autre = Object.fromEntries(colonnes.map((c, j) => [c, lignes[i].replace("\r", "").split("\t")[j + 1] ?? ""]));
    Object.assign(autre, { task_id: "901", proj_id: "99", task_code: "B10" });
    lignes.splice(i, 0, ["%R", ...colonnes.map((c) => autre[c])].join("\t"));
    const lu = await lireXer(reecrire(lignes.join("\n"), "TASKPRED", (p): Record<string, string> => (p.task_pred_id === "2" ? { pred_task_id: "901" } : {})));
    expect(tache(lu, "1.3").champs.liensExternes).toBe("B10");
  });
});

describe("criticité selon le projet P6", () => {
  it("SA-16 : seuil de criticité du projet (critical_drtn_hr_cnt) : critiqueProjet, lu par l'analyse avant critique, qui ne change pas", async () => {
    // Seuil de 14 h ; 6.3 a 7 h de marge (1 jour), 6.4 en a 21 (3 jours).
    const texte = reecrire(reecrire(texteXer(), "PROJECT", () => ({ critical_drtn_hr_cnt: "14" })), "TASK", (a): Record<string, string> => (a.task_code === "6.3" ? { total_float_hr_cnt: "7" } : a.task_code === "6.4" ? { total_float_hr_cnt: "21" } : {}));
    const lu = await lireXer(texte);
    expect([tache(lu, "6.3").champs.critique, tache(lu, "6.3").champs.critiqueProjet, tache(lu, "6.4").champs.critique, tache(lu, "6.4").champs.critiqueProjet]).toEqual([false, true, false, false]);
    expect([analyser(lu).index.get("6.3")!.critique, analyser(lu).index.get("6.4")!.critique]).toEqual([true, false]);
    // Une activité terminée n'est jamais critique : le champ n'est pas posé.
    expect("critiqueProjet" in tache(lu, "1.2").champs).toBe(false);
  });
  it("SA-16 : chemin directeur (CT_DrivPath) : critique = driving_path_flag", async () => {
    const texte = reecrire(reecrire(texteXer(), "PROJECT", () => ({ critical_path_type: "CT_DrivPath" })), "TASK", (a): Record<string, string> => (a.task_code === "6.4" ? { driving_path_flag: "Y" } : {}));
    const lu = await lireXer(texte);
    expect(lu.taches.filter((t) => t.champs.critiqueProjet === true).map((t) => t.cle)).toEqual(["6.4"]);
    expect(tache(lu, "6.3").champs.critiqueProjet).toBe(false);
  });
  it("SA-16 : règle par défaut du projet (marge ≤ 0) : aucun champ ajouté, Test.xer lu comme avant", async () => {
    const lu = await lirePlanning(fichier("Test.xer"));
    expect(lu.taches.some((t) => "critiqueProjet" in t.champs)).toBe(false);
    expect(lu.avertissements).toEqual([]);
  });
});

describe("lignes, valeurs et cellules illisibles", () => {
  it("SA-05 : XER, ligne au mauvais nombre de champs : signalée avec sa table et son n° de ligne", async () => {
    const lignes = texteXer().split("\n");
    // Première ligne de TASKPRED : après %T et %F.
    const i = lignes.findIndex((l) => l.startsWith("%T\tTASKPRED")) + 2;
    lignes[i] = lignes[i].replace(/\r$/, "") + "\tde trop\r";
    const lu = await lireXer(lignes.join("\n"));
    expect(lu.avertissements).toEqual([`Lignes qui n'ont pas le nombre de champs de leur table, complétées de vides ou tronquées (1) : TASKPRED ligne ${i + 1} (12 champs pour 11).`]);
  });
  it("SA-53 : XER, nombre ou date illisible : lu vide et signalé avec table, colonne, ligne et valeur ; dix cités au plus", async () => {
    const texte = reecrire(texteXer(), "TASK", (a): Record<string, string> => (a.task_code === "6.3" ? { target_drtn_hr_cnt: "abc", early_start_date: "le 3 mars" } : {}));
    const lu = await lireXer(texte);
    const numero = texte.split("\n").findIndex((l) => l.includes("\tabc\t")) + 1;
    expect(lu.avertissements).toEqual([`Valeurs illisibles, lues vides (2) : TASK.target_drtn_hr_cnt ligne ${numero} (« abc ») ; TASK.early_start_date ligne ${numero} (« le 3 mars »).`]);
    expect("dureePrevue" in tache(lu, "6.3").champs).toBe(false);
    expect(citer(Array.from({ length: 12 }, (_, i) => String(i)))).toBe("0 ; 1 ; 2 ; 3 ; 4 ; 5 ; 6 ; 7 ; 8 ; 9 ; et 2 autres");
  });
  it("SA-53 : Excel, cellule en erreur (#N/A, #DIV/0!) : lue vide, signalée avec sa colonne et sa ligne", async () => {
    const classeur = new ExcelJS.Workbook();
    const feuille = classeur.addWorksheet("Planning");
    feuille.addRows([["Nom", "Début", "Fin", "Coût"], ["A", new Date(Date.UTC(2026, 0, 5)), new Date(Date.UTC(2026, 0, 9)), 10], ["B", new Date(Date.UTC(2026, 0, 12)), new Date(Date.UTC(2026, 0, 16)), 0]]);
    feuille.getCell("D2").value = { error: "#N/A" };
    feuille.getCell("D3").value = { formula: "1/0", result: { error: "#DIV/0!" } };
    const lu = await lirePlanning({ nom: "essai.xlsx", octets: new Uint8Array(await classeur.xlsx.writeBuffer()) });
    expect(lu.avertissements).toEqual(["Cellules en erreur (2) : « Coût » ligne 2 (#N/A) ; « Coût » ligne 3 (#DIV/0!)."]);
    expect(lu.taches.map((t) => t.champs["col:Coût"] ?? null)).toEqual([null, null]);
  });
  it("SA-53 : CSV, texte d'erreur d'Excel : signalé avec sa colonne et sa ligne", async () => {
    const lu = await lirePlanning({ nom: "essai.csv", octets: new TextEncoder().encode("Nom;Début;Fin;Durée\nA;05/01/2026;09/01/2026;#N/A\nB;12/01/2026;16/01/2026;5\n") });
    expect(lu.avertissements).toEqual(["Cellules en erreur (1) : « Durée » ligne 2 (#N/A)."]);
  });
  it("SA-53 : tableau, texte non numérique dans une colonne de nombre (avancement, niveau) : lu vide, signalé avec la colonne et la ligne", async () => {
    const lu = await lirePlanning({ nom: "essai.csv", octets: new TextEncoder().encode("N° unique;Nom;Début;Fin;% achevé;Niveau\n1;A;05/01/2026;09/01/2026;abc;1\n2;B;12/01/2026;16/01/2026;50;deux\n3;C;19/01/2026;23/01/2026;45 %;2\n") });
    expect(lu.taches.map((t) => [t.avancement, t.niveau])).toEqual([[null, 1], [50, 1], [45, 2]]);
    expect(lu.avertissements).toEqual(["Nombres illisibles, lus vides (2) : « % achevé » ligne 2 (« abc ») ; « Niveau » ligne 3 (« deux »)."]);
  });
  it("SA-52 : avancement hors de 0 à 100 % : gardé, signalé avec les tâches", async () => {
    const lu = await lirePlanning({ nom: "essai.csv", octets: new TextEncoder().encode("N° unique;Nom;Début;Fin;% achevé\n1;A;05/01/2026;09/01/2026;120\n2;B;12/01/2026;16/01/2026;-5\n3;C;19/01/2026;23/01/2026;50\n") });
    expect(lu.taches.map((t) => t.avancement)).toEqual([120, -5, 50]);
    expect(lu.avertissements).toEqual(["Avancement hors de 0 à 100 % : « 1 » (120 %) ; « 2 » (-5 %)."]);
  });
});

describe("calendrier de la tâche", () => {
  it("SA-70 : XER, calendrier de l'activité (clndr_id → nom du calendrier) ; aucun : champ absent", async () => {
    const lu = await lireXer(reecrire(texteXer(), "TASK", (a): Record<string, string> => (a.task_code === "6.3" ? { clndr_id: "8" } : {})));
    expect(tache(lu, "6.3").champs.calendrier).toBe("Entreprise GC");
    expect("calendrier" in tache(lu, "6.4").champs).toBe(false);
    expect(analyser(lu).index.get("6.3")!.calendrier).toBe("Entreprise GC");
  });
  it("SA-70 : XML MS Project, calendrier propre à la tâche (CalendarUID ; -1 : celui du projet)", async () => {
    const texte = new TextDecoder("utf-8").decode(fichier("Test.xml").octets).replace(/(<Task>\s*<UID>5<\/UID>[\s\S]*?)<CalendarUID>-1<\/CalendarUID>/, "$1<CalendarUID>1</CalendarUID>");
    const lu = await lirePlanning({ nom: "Test.xml", octets: new TextEncoder().encode(texte) });
    expect(lu.taches.filter((t) => "calendrier" in t.champs).map((t) => [t.cle, t.champs.calendrier])).toEqual([["5", "Standard"]]);
  });
  it("SA-70 : un calendrier changé entre M-1 et M donne le complément « Calendrier modifié »", async () => {
    const m1 = await lirePlanning(fichier("Test.xer"));
    const m = await lireXer(reecrire(texteXer(), "TASK", (a): Record<string, string> => (a.task_code === "6.3" ? { clndr_id: "8" } : {})));
    expect(comparer(m, m1, {}).lignes.filter((l) => l.complements.includes("calendrier")).map((l) => l.cle)).toEqual(["6.3"]);
  });
});

describe("notes et avancement d'un XER", () => {
  it("SA-24 : notes des activités (TASKMEMO) dans le champ notes, en texte brut ; une note par carnet", async () => {
    const memo = "<HTML><BODY><P>Approvisionnement &amp; essais</P>\x7f\x7f<P>Voir&nbsp;le <B>lot 2</B></P></BODY></HTML>";
    const texte = ajouterTable(texteXer(), "TASKMEMO", ["memo_id", "task_id", "memo_type_id", "proj_id", "task_memo"], [["1", "3", "1", "1", memo], ["2", "3", "2", "1", "<p>Second carnet</p>"]]);
    const lu = await lireXer(texte);
    expect(tache(lu, "1.2").champs.notes).toBe("Approvisionnement & essais\n\nVoir le lot 2\n\nSecond carnet");
    expect(texteMemo("a<br/>b&#233;")).toBe("a\nbé");
  });
  it("SA-15 : avancement physique (CP_Phys) et en unités (CP_Units)", async () => {
    const texte = reecrire(texteXer(), "TASK", (a): Record<string, string> => (a.task_code === "6.3" ? { complete_pct_type: "CP_Phys", phys_complete_pct: "42.5" } : a.task_code === "6.4" ? { complete_pct_type: "CP_Units", act_work_qty: "30", remain_work_qty: "90" } : {}));
    const lu = await lireXer(texte);
    expect([tache(lu, "6.3").avancement, tache(lu, "6.4").avancement]).toEqual([42.5, 25]);
  });
});

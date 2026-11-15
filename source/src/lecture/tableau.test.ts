// Essais des tableaux : classeur et CSV fabriqués depuis Test.mpxj.json et relus, correspondance devinée en français et en anglais, clés en double.
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import type { CorrespondanceTableau, PlanningLu } from "../types";
import { instant } from "./commun";
import { lireMpxj } from "./essais";
import { apercuTableau, devinerCorrespondance, lirePlanning } from "./index";

/** Tâches de référence : celles de MPXJ, sans la tâche projet, dans l'ordre des numéros. */
const mpxj = lireMpxj("Test.mpxj.json");
const ressources = new Map((mpxj.resources ?? []).map((r) => [r.unique_id, r.name]));
const lignes = mpxj.tasks.filter((t) => t.unique_id !== 0).sort((a, b) => (a.id ?? 0) - (b.id ?? 0)).map((t) => ({
  uid: t.unique_id,
  nom: t.name ?? "",
  niveau: t.outline_level ?? 1,
  debut: instant(t.start as string)!,
  fin: instant(t.finish as string)!,
  avancement: Number(t.percent_complete ?? 0),
  jalon: t.milestone === true,
  debutRef: instant(t.baseline_start as string),
  finRef: instant(t.baseline_finish as string),
  ressources: (mpxj.assignments ?? []).filter((a) => a.task_unique_id === t.unique_id).map((a) => ressources.get(a.resource_unique_id ?? -1)).filter(Boolean).join(", "),
}));

/** Ce que le tableau doit rendre, tâche par tâche. */
function verifier(lu: PlanningLu, colonneRessources: string) {
  expect(lu.taches).toHaveLength(39);
  const parents = new Map<number, number | null>();
  const pile: { uid: number; niveau: number }[] = [];
  for (const l of lignes) {
    while (pile.length && pile[pile.length - 1].niveau >= l.niveau) pile.pop();
    parents.set(l.uid, pile.length ? pile[pile.length - 1].uid : null);
    pile.push({ uid: l.uid, niveau: l.niveau });
  }
  lu.taches.forEach((t, i) => {
    const l = lignes[i];
    expect({ cle: t.cle, nom: t.nom, niveau: t.niveau, parent: t.parent, jalon: t.jalon, debut: t.debut, fin: t.fin, avancement: t.avancement, debutRef: t.champs.debutRef ?? null, finRef: t.champs.finRef ?? null, ressources: t.champs[`col:${colonneRessources}`] ?? null })
      .toEqual({ cle: String(l.uid), nom: l.nom, niveau: l.niveau, parent: parents.get(l.uid) === null ? null : String(parents.get(l.uid)), jalon: l.jalon, debut: l.debut, fin: l.fin, avancement: l.avancement, debutRef: l.debutRef, finRef: l.finRef, ressources: l.ressources || null });
    expect(t.recap).toBe(lu.taches.some((x) => x.parent === t.cle));
  });
  expect(lu.champs).toContainEqual({ id: `col:${colonneRessources}`, titre: colonneRessources, type: "texte" });
}

describe("classeur Excel", () => {
  it("fabriqué depuis Test.mpxj.json, il se relit tâche par tâche, avancement sur 1 multiplié par 100", async () => {
    const classeur = new ExcelJS.Workbook();
    classeur.addWorksheet("Notes").addRow(["Planning exporté"]);
    const ws = classeur.addWorksheet("Tâches");
    ws.addRow(["Export du planning"]);
    ws.addRow(["N° unique", "Nom de la tâche", "Niveau hiérarchique", "Début", "Fin", "% achevé", "Jalon", "Début de référence", "Fin de référence", "Responsables"]);
    for (const l of lignes) ws.addRow([l.uid, l.nom, l.niveau, new Date(l.debut), new Date(l.fin), l.avancement / 100, l.jalon ? "Oui" : "Non", l.debutRef === null ? null : new Date(l.debutRef), l.finRef === null ? null : new Date(l.finRef), l.ressources || null]);
    const octets = new Uint8Array(await classeur.xlsx.writeBuffer());
    const fichier = { nom: "Test.xlsx", octets };

    const apercu = await apercuTableau(fichier);
    expect(apercu.feuilles.map((f) => [f.nom, f.lignes])).toEqual([["Notes", 0], ["Tâches", 39]]);
    const entetes = apercu.feuilles[1].entetes;
    expect(apercu.feuilles[1].apercu).toHaveLength(5);
    expect(apercu.feuilles[1].apercu[0].slice(0, 2)).toEqual([String(lignes[0].uid), lignes[0].nom]);
    expect(apercu.feuilles[1].apercu[0][3]).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    const correspondance: CorrespondanceTableau = { ...devinerCorrespondance(entetes, "Tâches"), avancementSur1: true };
    expect(correspondance).toEqual({ feuille: "Tâches", cle: "N° unique", nom: "Nom de la tâche", niveau: "Niveau hiérarchique", debut: "Début", fin: "Fin", avancement: "% achevé", avancementSur1: true, jalon: "Jalon", debutRef: "Début de référence", finRef: "Fin de référence", echeance: null });
    const lu = await lirePlanning(fichier, correspondance);
    expect(lu.format).toBe("excel");
    verifier(lu, "Responsables");
  });
});

describe("CSV", () => {
  const date = (v: number) => {
    const d = new Date(v);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
  };
  it("en-têtes anglais, « ; », dates JJ/MM/AAAA, « 68 % », Windows-1252 : correspondance devinée sans aide", async () => {
    const texte = ["Unique ID;Task Name;Outline Level;Start;Finish;% Complete;Milestone;Baseline Start;Baseline Finish;Resource Names",
      ...lignes.map((l) => [l.uid, `"${l.nom.replace(/"/g, "\"\"")}"`, l.niveau, date(l.debut), date(l.fin), `${l.avancement} %`, l.jalon ? "Yes" : "No", l.debutRef === null ? "" : date(l.debutRef), l.finRef === null ? "" : date(l.finRef), `"${l.ressources}"`].join(";"))].join("\r\n");
    const cp1252 = new Map([...new TextDecoder("windows-1252").decode(Uint8Array.from({ length: 256 }, (_, i) => i))].map((c, i) => [c, i]));
    const lu = await lirePlanning({ nom: "Test.csv", octets: Uint8Array.from(texte, (c) => cp1252.get(c) ?? 0x3f) });
    expect(lu.format).toBe("csv");
    verifier(lu, "Resource Names");
  });
  it("séparateur « , », champs entre guillemets, dates ISO, sans colonne de clé : n° de ligne ; un début sans fin est un jalon", async () => {
    const texte = "Nom,Début,Fin,Lot\n\"Études, phase 1\",2026-01-05,2026-02-13T18:00,A\nRevue,2026-02-16,,B\n";
    const lu = await lirePlanning({ nom: "petit.csv", octets: new TextEncoder().encode(texte) });
    expect(lu.taches.map((t) => [t.cle, t.nom, t.debut, t.fin, t.jalon, t.champs["col:Lot"]])).toEqual([
      ["2", "Études, phase 1", Date.UTC(2026, 0, 5), Date.UTC(2026, 1, 13, 18), false, "A"],
      ["3", "Revue", Date.UTC(2026, 1, 16), Date.UTC(2026, 1, 16), true, "B"],
    ]);
  });
  it("R-identite-tache : deux lignes de même clé refusent la lecture, avec la liste", async () => {
    const texte = "ID\tNom\tDébut\n1\tA\t05/01/2026\n2\tB\t06/01/2026\n1\tC\t07/01/2026\n";
    await expect(lirePlanning({ nom: "doublons.csv", octets: new TextEncoder().encode(texte) })).rejects.toThrow("Plusieurs tâches portent la même clé : « 1 » (rangs 1, 3)");
  });
  it("sans colonne de nom désignée : refus qui dit quoi faire", async () => {
    const texte = "Code;Quand\nA;05/01/2026\n";
    await expect(lirePlanning({ nom: "sans-nom.csv", octets: new TextEncoder().encode(texte) })).rejects.toThrow("La colonne du nom des tâches n'est pas désignée");
  });
});

describe("devinerCorrespondance", () => {
  it("en-têtes français de MS Project : le N° unique passe avant le N°", () => {
    const c = devinerCorrespondance(["N°", "Mode Tâche", "Nom de la tâche", "Durée", "Début", "Fin", "% achevé", "N° unique", "Niveau hiérarchique", "Jalon", "Début de référence", "Fin de référence", "Échéance"], "Tâches");
    expect(c).toEqual({ feuille: "Tâches", cle: "N° unique", nom: "Nom de la tâche", debut: "Début", fin: "Fin", avancement: "% achevé", avancementSur1: false, niveau: "Niveau hiérarchique", jalon: "Jalon", debutRef: "Début de référence", finRef: "Fin de référence", echeance: "Échéance" });
  });
  it("en-têtes anglais", () => {
    const c = devinerCorrespondance(["ID", "Task Name", "Duration", "Start", "Finish", "% Complete", "Unique ID", "Outline Level", "Milestone", "Baseline Start", "Baseline Finish", "Deadline"], null);
    expect(c).toEqual({ feuille: null, cle: "Unique ID", nom: "Task Name", debut: "Start", fin: "Finish", avancement: "% Complete", avancementSur1: false, niveau: "Outline Level", jalon: "Milestone", debutRef: "Baseline Start", finRef: "Baseline Finish", echeance: "Deadline" });
  });
  it("en-têtes libres : Tâche, Date de début, Date de fin, Avancement ; rien d'inventé", () => {
    const c = devinerCorrespondance(["Tâche", "Date de début", "Date de fin", "Avancement", "Commentaire"], "Feuil1");
    expect(c).toEqual({ feuille: "Feuil1", cle: null, nom: "Tâche", debut: "Date de début", fin: "Date de fin", avancement: "Avancement", avancementSur1: false, niveau: null, jalon: null, debutRef: null, finRef: null, echeance: null });
  });
});

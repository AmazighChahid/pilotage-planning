// Essais du XER delta 2MLA (A75, R-xer-delta) sur le XER fabriqué du jeu d'essai (M.xer) : forme exigée par P6, dates et mémo écrits, refus, XER d'une autre version refusé, delta relu par le lecteur commun.
import { beforeAll, describe, expect, it } from "vitest";
import { lirePlanning } from "../../lecture";
import { instant } from "../../lecture/commun";
import { fichier } from "../../lecture/essais";
import { lireXer } from "../../lecture/xer";
import type { Instant, PlanningLu } from "../../types";
import { ficheVide } from "../calcul";
import type { LigneRevue, Seance2MLA } from "../types";
import { nomDelta, xerDelta, type DeltaXer } from "./xerDelta";

const date = (texte: string): Instant => instant(texte)!;
const COMMENTAIRE = "Plans \"attendus\" — révisés\nsuite au BE";

let source: { nom: string; octets: Uint8Array };
let m: PlanningLu;
/** Ligne de la revue d'une tâche de M, avec ses saisies. */
const ligne = (cle: string, saisie: Partial<LigneRevue> = {}): LigneRevue => {
  const t = m.taches.find((x) => x.cle === cle);
  return { cle, periode: "2", nom: t?.nom ?? cle, wbs: "", debut: t?.debut ?? null, fin: t?.fin ?? null, propose: { adherence: null, robustesse: null }, adherence: null, robustesse: null, cause: null, reprevisionDebut: null, reprevisionFin: null, commentaire: "", commentairePrecedent: "", repris: [], criticite: null, revue: false, ...saisie };
};
const seance = (lignes: LigneRevue[]): Seance2MLA => ({ id: "s1", date: date("2026-11-26 00:00"), precedente: date("2026-11-11 00:00"), horizon: date("2027-01-26 00:00"), version: "m", versionPrecedente: null, perimetre: null, lignes, fiche: ficheVide() });
/** Séance d'essai : 6.4 non commencée re-prévue en début et en fin ; 6.2 en cours, début et fin re-prévus ; 6.3 contrainte, début re-prévu ; 1.1 terminée re-prévue ; 6.5 commentée ; 6.1 sans saisie. */
const seanceEssai = () => seance([
  ligne("6.4", { reprevisionDebut: date("2027-03-25 00:00"), reprevisionFin: date("2027-04-28 00:00") }),
  ligne("6.2", { reprevisionDebut: date("2026-11-02 00:00"), reprevisionFin: date("2027-02-03 00:00") }),
  ligne("6.3", { reprevisionDebut: date("2027-01-28 00:00") }),
  ligne("1.1", { reprevisionFin: date("2026-01-09 00:00") }),
  ligne("6.5", { commentaire: COMMENTAIRE }),
  ligne("6.1"),
]);

/** Lignes `%R` d'un bloc du delta, en valeurs par champ. */
function table(d: DeltaXer, nom: string): Record<string, string>[] {
  const lignes = d.texte.split("\r\n");
  const debut = lignes.indexOf(`%T\t${nom}`);
  const champs = lignes[debut + 1].split("\t").slice(1);
  const resultat: Record<string, string>[] = [];
  for (let i = debut + 2; lignes[i]?.startsWith("%R\t"); i++) resultat.push(Object.fromEntries(lignes[i].split("\t").slice(1).map((v, j) => [champs[j], v])));
  return resultat;
}
/** Ligne `%R` brute du source pour une activité. */
const ligneSource = (cle: string): string => new TextDecoder("windows-1252").decode(source.octets).split("\n").map((l) => l.replace(/\r$/, "")).find((l) => l.startsWith("%R\t") && l.split("\t").includes(cle) && l.includes("TK_"))!;

beforeAll(async () => {
  source = fichier("analyse/M.xer");
  m = await lirePlanning(source);
});

describe("XER delta 2MLA", () => {
  it("R-xer-delta : forme exigée par P6 — ERMHDR du source en tête, %T/%F/%R alignés, %E final, blocs indispensables dans l'ordre, CRLF, Windows-1252", () => {
    const d = xerDelta(source.octets, seanceEssai(), m);
    expect(d.motif).toBeNull();
    const lignes = d.texte.split("\r\n");
    expect(lignes[0]).toBe(new TextDecoder("windows-1252").decode(source.octets).split("\n")[0].replace(/\r$/, ""));
    expect(d.texte.replace(/\r\n/g, "").includes("\n")).toBe(false);
    expect(lignes.slice(-2)).toEqual(["%E", ""]);
    // Chaque %R a autant de champs que le %F de sa table ; seuls %T, %F, %R entre l'en-tête et %E.
    let champs = 0;
    for (const l of lignes.slice(1, -2)) {
      const genre = l.split("\t")[0];
      expect(["%T", "%F", "%R"]).toContain(genre);
      if (genre === "%F") champs = l.split("\t").length;
      if (genre === "%R") expect(l.split("\t").length).toBe(champs);
    }
    // Ordre du source, MEMOTYPE déclaré avant PROJECT, TASKMEMO après TASK ; CALENDAR sans calendrier propre au projet, omis ; OBS absent du source, signalé.
    expect(d.blocs.map((b) => b.nom)).toEqual(["MEMOTYPE", "PROJECT", "SCHEDOPTIONS", "PROJWBS", "TASK", "TASKMEMO"]);
    expect(d.avertissements).toEqual([expect.stringContaining("Bloc OBS absent")]);
    // Windows-1252 : « é » en E9, « — » en 97, aucune séquence UTF-8 C3 A9.
    const hex = Buffer.from(d.octets!).toString("hex");
    expect(hex).toContain("e9");
    expect(hex).toContain("97");
    expect(hex).not.toContain("c3a9");
    expect(new TextDecoder("windows-1252").decode(d.octets!)).toBe(d.texte);
    expect(nomDelta("M.xer", seanceEssai())).toBe("M delta 2MLA 2026-11-26.xer");
  });

  it("R-xer-delta : dates re-prévues et mémo — contrainte « Début au plus tôt le » et fin prévue à l'heure du planning, activité commentée déclarée inchangée, mémo de la rubrique 2MLA", () => {
    const d = xerDelta(source.octets, seanceEssai(), m);
    const taches = table(d, "TASK");
    expect(taches.map((t) => t.task_code)).toEqual(["6.2", "6.4", "6.5"]);
    const t64 = taches.find((t) => t.task_code === "6.4")!;
    expect([t64.cstr_type, t64.cstr_date, t64.expect_end_date]).toEqual(["CS_MSOA", "2027-03-25 09:00", "2027-04-28 18:00"]);
    const t62 = taches.find((t) => t.task_code === "6.2")!;
    expect([t62.cstr_type, t62.cstr_date, t62.expect_end_date, t62.act_start_date]).toEqual(["", "", "2027-02-03 18:00", "2026-10-29 09:00"]);
    // Hors champs re-prévus, la ligne est celle du source ; l'activité seulement commentée est recopiée telle quelle.
    const brute = (cle: string) => d.texte.split("\r\n").find((l) => l.startsWith("%R\t") && l.split("\t").includes(cle) && l.includes("TK_"))!;
    expect(brute("6.5")).toBe(ligneSource("6.5"));
    const ecartsA64 = brute("6.4").split("\t").map((v, i) => (v === ligneSource("6.4").split("\t")[i] ? null : i)).filter((i) => i !== null);
    expect(ecartsA64.length).toBe(3);
    // PROJWBS : racine et nœud des activités écrites.
    expect(table(d, "PROJWBS").map((w) => w.wbs_id)).toEqual(["0", "27"]);
    // Rubrique 2MLA déclarée, mémo brut daté de la réunion, guillemets doublés, saut de ligne en deux 0x7F.
    expect(table(d, "MEMOTYPE")).toEqual([{ memo_type_id: "1", seq_num: "0", eps_flag: "N", proj_flag: "N", wbs_flag: "N", task_flag: "Y", memo_type: "2MLA" }]);
    const memos = table(d, "TASKMEMO");
    const id65 = taches.find((t) => t.task_code === "6.5")!.task_id;
    expect(memos).toEqual([{ memo_id: "1", task_id: id65, memo_type_id: "1", proj_id: "1", task_memo: "2MLA du 26/11/2026 : Plans \"\"attendus\"\" — révisés\x7f\x7fsuite au BE" }]);
    expect(d.memos).toEqual(["6.5"]);
    expect(d.ecrites).toEqual([
      { cle: "6.4", nom: t64.task_name, debut: "2027-03-25 09:00", fin: "2027-04-28 18:00", memo: false },
      { cle: "6.2", nom: t62.task_name, debut: null, fin: "2027-02-03 18:00", memo: false },
      { cle: "6.5", nom: taches[2].task_name, debut: null, fin: null, memo: true },
    ]);
  });

  it("R-xer-delta : re-prévisions refusées avec leur raison — activité terminée, début réel, contrainte déjà posée", () => {
    const d = xerDelta(source.octets, seanceEssai(), m);
    expect(d.refusees).toEqual([
      { cle: "6.2", raison: expect.stringContaining("commencée le 2026-10-29") },
      { cle: "6.3", raison: expect.stringContaining("contrainte CS_MSO déjà posée") },
      { cle: "1.1", raison: expect.stringContaining("terminée") },
    ]);
  });

  it("R-xer-delta : une tâche de la séance absente du XER est refusée, citée, et le fichier n'est pas fabriqué", () => {
    const d = xerDelta(source.octets, seance([ligne("6.4", { commentaire: "à voir" }), ligne("ZZ.9", { commentaire: "inconnue" })]), m);
    expect([d.octets, d.texte]).toEqual([null, ""]);
    expect(d.refusees).toEqual([{ cle: "ZZ.9", raison: "absente du XER déposé" }]);
    expect(d.motif).toContain("ZZ.9");
  });

  it("R-xer-delta : XER d'un autre projet ou d'une autre date d'état refusé", async () => {
    const autreProjet = xerDelta(source.octets, seanceEssai(), { ...m, titre: "Autre projet" });
    expect(autreProjet.octets).toBeNull();
    expect(autreProjet.motif).toContain("« Autre projet »");
    const m1 = fichier("analyse/M-1.xer");
    const autreVersion = xerDelta(m1.octets, seance([ligne("6.4", { commentaire: "à voir" })]), m);
    expect(autreVersion.octets).toBeNull();
    expect(autreVersion.motif).toContain("date d'état 2026-10-22 17:00");
    expect(() => xerDelta(new TextEncoder().encode("pas un XER"), seanceEssai(), m)).toThrow(/ERMHDR/);
  });

  it("R-xer-delta : sans rien à reporter, pas de fichier ; un commentaire hors Windows-1252 est refusé, cité", () => {
    const vide = xerDelta(source.octets, seance([ligne("6.4")]), m);
    expect([vide.octets, vide.motif]).toEqual([null, expect.stringContaining("Rien à reporter")]);
    const emoji = xerDelta(source.octets, seance([ligne("6.4", { commentaire: "ok ✔" }), ligne("6.5", { commentaire: "fin" })]), m);
    expect(emoji.refusees).toEqual([{ cle: "6.4", raison: expect.stringContaining("« ✔ »") }]);
    expect(emoji.memos).toEqual(["6.5"]);
  });

  it("R-xer-delta : le delta se relit par le lecteur XER commun, sans avertissement, dates et mémo compris", () => {
    const d = xerDelta(source.octets, seanceEssai(), m);
    const lu = lireXer("delta.xer", d.octets!);
    expect(lu.avertissements).toEqual([]);
    expect(lu.taches.filter((t) => !t.recap).map((t) => t.cle).sort()).toEqual(["6.2", "6.4", "6.5"]);
    expect(lu.taches.find((t) => t.cle === "6.5")!.champs.notes).toBe("2MLA du 26/11/2026 : Plans \"attendus\" — révisés\nsuite au BE");
    expect(lu.taches.find((t) => t.cle === "6.4")!.champs.dateContrainte).toBe(date("2027-03-25 09:00"));
  });
});

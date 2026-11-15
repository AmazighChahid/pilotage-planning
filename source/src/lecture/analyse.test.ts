// Essais des champs lus pour Analyse planning (durée, marges, date de contrainte, tâche inactive, type d'activité) contre MPXJ, et du choix du projet d'un XER.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { PlanningLu } from "../types";
import { instant, margeParDates } from "./commun";
import { fichier, JEU, lireMpxj, type Mpxj, type TacheMpxj } from "./essais";
import { lirePlanning, projetsDuXer } from "./index";

/** Jours d'une durée de MPXJ, écrite en secondes de temps ouvré. */
const jours = (secondes: unknown, minutesParJour: number) => Number(secondes ?? 0) / 60 / minutesParJour;
const arrondi = (v: unknown) => (typeof v === "number" ? Math.round(v * 10000) / 10000 : v ?? null);
const minute = (v: unknown) => (typeof v === "number" ? Math.floor(v / 60000) : null);

/** Écarts avec MPXJ sur les champs de l'analyse qu'un fichier MS Project enregistre : durée, marge libre, date de contrainte, tâche inactive. */
function ecartsEnregistres(lu: PlanningLu, mpxj: Mpxj, minutesParJour: number): string[] {
  const attendues = new Map(mpxj.tasks.map((t) => [String(t.unique_id), t]));
  const resultat: string[] = [];
  for (const t of lu.taches) {
    const a = attendues.get(t.cle)!;
    const paires: [string, unknown, unknown][] = [
      // Durée écoulée (unité « e… ») : MPXJ l'écrit en secondes de jours de 24 h.
      ["dureePrevue", arrondi(t.champs.dureePrevue), arrondi(jours(a.duration, String(a.actual_duration_units ?? "").startsWith("e") ? 1440 : minutesParJour))],
      ["margeLibre", arrondi(t.champs.margeLibre), arrondi(jours(a.free_slack, minutesParJour))],
      ["dateContrainte", minute(t.champs.dateContrainte), minute(instant(a.constraint_date as string | undefined))],
      ["inactive", t.champs.inactive === true, a.active !== true],
    ];
    for (const [nom, obtenu, attendu] of paires) if (obtenu !== attendu) resultat.push(`${t.cle} ${nom} : lu ${obtenu}, MPXJ ${attendu}`);
  }
  return resultat;
}

/** Écarts de marge totale avec MPXJ, en jours, par clé de tâche ; hors tâches à durée écoulée, dont MPXJ compte la marge en temps écoulé et non en jours ouvrés. */
function ecartsMargeTotale(lu: PlanningLu, mpxj: Mpxj, minutesParJour: number): { cle: string; ecart: number }[] {
  const attendues = new Map(mpxj.tasks.map((t) => [String(t.unique_id), t]));
  return lu.taches.filter((t) => !String(attendues.get(t.cle)!.actual_duration_units ?? "").startsWith("e")).map((t) => ({ cle: t.cle, ecart: Math.abs((t.champs.margeTotale as number) - jours(attendues.get(t.cle)!.total_slack, minutesParJour)) }));
}

const echantillons = readdirSync(join(JEU, "mpxj")).filter((f) => f.endsWith(".mpp") && !/^mpp(9|12)/.test(f)).map((f) => `mpxj/${f}`);

describe("champs de l'analyse dans un .mpp, contre MPXJ", () => {
  it("Test.mpp : durée, marge libre, date de contrainte, tâche inactive et marge totale = MPXJ", async () => {
    const lu = await lirePlanning(fichier("Test.mpp"));
    const mpxj = lireMpxj("Test.mpxj.json");
    expect(ecartsEnregistres(lu, mpxj, 420)).toEqual([]);
    expect(ecartsMargeTotale(lu, mpxj, 420).filter((e) => e.ecart > 0)).toEqual([]);
    expect(lu.taches.every((t) => typeof t.champs.dureePrevue === "number" && t.champs.margeTotale === 0 && t.champs.margeLibre === 0)).toBe(true);
    expect(lu.champs.filter((c) => ["dureePrevue", "margeTotale", "margeLibre"].includes(c.id))).toEqual([{ id: "dureePrevue", titre: "Durée", type: "duree" }, { id: "margeTotale", titre: "Marge totale", type: "duree" }, { id: "margeLibre", titre: "Marge libre", type: "duree" }]);
  });
  it.each(["ListesValeurs.mpp", ...echantillons])("%s : durée, marge libre, date de contrainte et tâche inactive = MPXJ", async (nom) => {
    const lu = await lirePlanning(fichier(nom));
    const mpxj = lireMpxj(nom.replace(/\.mpp$/, ".mpxj.json"));
    expect(ecartsEnregistres(lu, mpxj, Number(mpxj.property_values.minutes_per_day ?? 480))).toEqual([]);
  });
  it("marge totale déduite des dates au plus tôt et au plus tard : à moins de 0,15 jour de celle que MPXJ calcule avec les calendriers, sur tous les échantillons", async () => {
    const tous: { fichier: string; cle: string; ecart: number }[] = [];
    for (const nom of ["Test.mpp", "ListesValeurs.mpp", ...echantillons]) {
      const lu = await lirePlanning(fichier(nom));
      const mpxj = lireMpxj(nom.replace(/\.mpp$/, ".mpxj.json"));
      for (const e of ecartsMargeTotale(lu, mpxj, Number(mpxj.property_values.minutes_per_day ?? 480))) tous.push({ fichier: nom, ...e });
    }
    const egales = tous.filter((e) => e.ecart < 1e-9).length;
    console.log(`Marge totale .mpp contre MPXJ : ${tous.length} tâches comparées, ${egales} égales, ${tous.length - egales} approchées (écart maximal ${Math.max(...tous.map((e) => e.ecart)).toFixed(4)} j)`);
    expect(tous.filter((e) => e.ecart > 0.15)).toEqual([]);
    expect([tous.length, egales]).toEqual([461, 441]);
  });
});

describe("marge totale par les dates", () => {
  const journee = { debut: 9 * 60, fin: 18 * 60 };
  const d = (jour: number, heure: number) => Date.UTC(2026, 10, jour, heure);
  it("la fin d'un jour vaut le début du jour ouvré suivant : marge nulle", () => {
    // Jeudi 19 à 18 h au plus tôt, vendredi 20 à 9 h au plus tard.
    expect(margeParDates({ debutTot: d(19, 18), finTot: d(19, 18), debutTard: d(20, 9), finTard: d(20, 9) }, false, false, journee)).toBe(0);
    // Vendredi 20 à 18 h au plus tôt, lundi 23 à 9 h au plus tard : le week-end ne compte pas.
    expect(margeParDates({ debutTot: d(20, 18), finTot: d(20, 18), debutTard: d(23, 9), finTard: d(23, 9) }, false, false, journee)).toBe(0);
  });
  it("la plus petite des marges de début et de fin ; la marge de fin seule si la tâche a commencé ; 0 pour « le plus tard possible » ; null si une date manque", () => {
    const dates = { debutTot: d(16, 9), finTot: d(17, 18), debutTard: d(18, 9), finTard: d(24, 18) };
    expect(margeParDates(dates, false, false, journee)).toBe(2);
    expect(margeParDates(dates, true, false, journee)).toBe(5);
    expect(margeParDates(dates, false, true, journee)).toBe(0);
    expect(margeParDates({ ...dates, finTard: null }, false, false, journee)).toBeNull();
  });
  it("une date au plus tard avant la date au plus tôt : marge négative", () => {
    expect(margeParDates({ debutTot: d(18, 9), finTot: d(19, 18), debutTard: d(16, 9), finTard: d(17, 18) }, false, false, journee)).toBe(-2);
  });
});

describe("champs de l'analyse dans un XML MS Project", () => {
  it("Test.xml : mêmes durée, marges, date de contrainte et tâche inactive que Test.mpp", async () => {
    const xml = await lirePlanning(fichier("Test.xml"));
    const mpp = await lirePlanning(fichier("Test.mpp"));
    const champs = (p: PlanningLu) => p.taches.map((t) => [t.cle, t.champs.dureePrevue, t.champs.margeTotale, t.champs.margeLibre, t.champs.dateContrainte ?? null, t.champs.inactive ?? null]);
    expect(champs(xml)).toEqual(champs(mpp));
  });
  it("TotalSlack, FreeSlack, ConstraintDate, Active et durée écoulée lus quand le XML les écrit", async () => {
    const texte = new TextDecoder("utf-8").decode(fichier("Test.xml").octets);
    // Tâche 5 : marges de 1,5 j et 0,5 j (7 h par jour), contrainte datée, inactive, durée de 2 jours écoulés.
    const modifie = texte.replace(/<Name>Estimation APS<\/Name>\s*<Active>1<\/Active>([\s\S]*?)<Duration>PT35H0M0S<\/Duration>\s*<DurationFormat>39<\/DurationFormat>/, "<Name>Estimation APS</Name><Active>0</Active><TotalSlack>6300</TotalSlack><FreeSlack>2100</FreeSlack><ConstraintDate>2026-02-16T09:00:00</ConstraintDate>$1<Duration>PT48H0M0S</Duration><DurationFormat>8</DurationFormat>");
    const lu = await lirePlanning({ nom: "Test.xml", octets: new TextEncoder().encode(modifie) });
    expect(lu.taches.find((t) => t.cle === "5")!.champs).toMatchObject({ margeTotale: 1.5, margeLibre: 0.5, dateContrainte: Date.UTC(2026, 1, 16, 9), inactive: true, dureePrevue: 2 });
    expect(lu.taches.filter((t) => t.champs.inactive === true).map((t) => t.cle)).toEqual(["5"]);
    expect(lu.champs.find((c) => c.id === "inactive")).toEqual({ id: "inactive", titre: "Inactive", type: "indicateur" });
  });
});

// Codage Windows-1252 : table inverse du décodeur.
const CP1252 = new Map([...new TextDecoder("windows-1252").decode(Uint8Array.from({ length: 256 }, (_, i) => i))].map((c, i) => [c, i]));
const encoder1252 = (texte: string) => Uint8Array.from(texte, (c) => CP1252.get(c) ?? 0x3f);
const texteXer = () => new TextDecoder("windows-1252").decode(fichier("Test.xer").octets);

/** Texte du XER d'essai dont les lignes d'une table sont réécrites : `modifier` reçoit la ligne par nom de colonne et rend les colonnes à changer. */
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

describe("champs de l'analyse dans un XER", () => {
  it("Test.xer : durée prévue, marge totale et marge libre = MPXJ, en jours du calendrier (7 h)", async () => {
    const lu = await lirePlanning(fichier("Test.xer"));
    const mpxj = lireMpxj("Test.xer.mpxj.json");
    const attendues = new Map(mpxj.tasks.map((t: TacheMpxj) => [t.activity_id!, t]));
    for (const t of lu.taches.filter((x) => !x.recap)) {
      const a = attendues.get(t.cle)!;
      expect([t.cle, arrondi(t.champs.dureePrevue), arrondi(t.champs.margeTotale), arrondi(t.champs.margeLibre), t.champs.dateContrainte ?? null]).toEqual([t.cle, arrondi(jours(a.planned_duration, 420)), arrondi(jours(a.total_slack, 420)), arrondi(jours(a.free_slack, 420)), instant(a.constraint_date as string | undefined)]);
    }
    expect(lu.taches.some((t) => "typeActivite" in t.champs || "inactive" in t.champs)).toBe(false);
  });
  it("marges, date de contrainte, calendrier de l'activité, niveau d'effort et récapitulative de WBS", async () => {
    const texte = reecrire(reecrire(texteXer(), "CALENDAR", (c): Record<string, string> => (c.clndr_id === "2" ? { day_hr_cnt: "10" } : {})), "TASK", (a): Record<string, string> => {
      if (a.task_code === "6.3") return { total_float_hr_cnt: "35", free_float_hr_cnt: "-14", cstr_type: "CS_MSO", cstr_date: "2027-01-07 09:00" };
      if (a.task_code === "6.4") return { clndr_id: "2", total_float_hr_cnt: "25" };
      if (a.task_code === "7.1") return { task_type: "TT_LOE", total_float_hr_cnt: "" };
      if (a.task_code === "7.2") return { task_type: "TT_WBS" };
      return {};
    });
    const lu = await lirePlanning({ nom: "Test.xer", octets: encoder1252(texte) });
    const champs = (cle: string) => lu.taches.find((t) => t.cle === cle)!.champs;
    expect(champs("6.3")).toMatchObject({ dureePrevue: 40, margeTotale: 5, margeLibre: -2, contrainte: "Doit commencer le", dateContrainte: Date.UTC(2027, 0, 7, 9) });
    // 6.4 : 140 h et 25 h de marge sur un calendrier de 10 h par jour.
    expect(champs("6.4")).toMatchObject({ dureePrevue: 14, margeTotale: 2.5 });
    expect(champs("7.1").typeActivite).toBe("loe");
    expect("margeTotale" in champs("7.1")).toBe(false);
    expect(champs("7.2").typeActivite).toBe("wbs");
    expect(lu.champs.find((c) => c.id === "typeActivite")).toEqual({ id: "typeActivite", titre: "Type d'activité", type: "texte" });
  });
});

describe("XER à plusieurs projets", () => {
  /** XER d'essai auquel s'ajoute un second projet exporté, avec son nœud WBS et une activité. */
  function deuxProjets(): Uint8Array {
    const lignes = texteXer().split("\n");
    const ajouter = (table: string, modifier: (ligne: Record<string, string>) => Record<string, string>) => {
      const debut = lignes.findIndex((l) => l.replace("\r", "") === `%T\t${table}`);
      const colonnes = lignes[debut + 1].replace("\r", "").split("\t").slice(1);
      const valeurs = lignes[debut + 2].replace("\r", "").split("\t").slice(1);
      const ligne = Object.fromEntries(colonnes.map((c, j) => [c, valeurs[j] ?? ""]));
      Object.assign(ligne, modifier(ligne));
      let fin = debut + 2;
      while (lignes[fin]?.startsWith("%R")) fin++;
      lignes.splice(fin, 0, ["%R", ...colonnes.map((c) => ligne[c])].join("\t"));
    };
    ajouter("PROJECT", () => ({ proj_id: "99", proj_short_name: "AUTRE", last_recalc_date: "2026-12-17 17:00" }));
    ajouter("PROJWBS", () => ({ wbs_id: "900", proj_id: "99", wbs_short_name: "AUTRE", wbs_name: "Second projet" }));
    ajouter("TASK", () => ({ task_id: "901", proj_id: "99", wbs_id: "900", task_code: "B10", task_name: "Activité du second projet" }));
    return encoder1252(lignes.join("\n"));
  }
  it("projetsDuXer liste les projets exportés : identifiant, code, nom, nombre d'activités", () => {
    expect(projetsDuXer(fichier("Test.xer"))).toEqual([{ id: "1", code: "PROJECT", nom: "Planning test — projet type", activites: 31 }]);
    expect(projetsDuXer({ nom: "deux.xer", octets: deuxProjets() })).toEqual([{ id: "1", code: "PROJECT", nom: "Planning test — projet type", activites: 31 }, { id: "99", code: "AUTRE", nom: "Second projet", activites: 1 }]);
  });
  it("lirePlanning lit le projet choisi, sans avertissement ; sans choix, le premier, avec l'avertissement", async () => {
    const f = { nom: "deux.xer", octets: deuxProjets() };
    const second = await lirePlanning(f, undefined, { projetXer: "99" });
    expect(second.taches.map((t) => t.cle)).toEqual(["B10"]);
    expect([second.titre, second.dateEtat, second.avertissements]).toEqual(["Second projet", Date.UTC(2026, 11, 17, 17), []]);
    const premier = await lirePlanning(f);
    expect(premier.taches).toHaveLength(39);
    expect(premier.avertissements).toEqual(["Le fichier contient 2 projets : seul « PROJECT » est lu ; ignorés : « AUTRE »."]);
    expect((await lirePlanning(f, undefined, { projetXer: "1" })).taches).toHaveLength(39);
  });
  it("un projet absent du fichier est refusé, avec la liste des projets exportés", async () => {
    await expect(lirePlanning({ nom: "deux.xer", octets: deuxProjets() }, undefined, { projetXer: "7" })).rejects.toThrow("Le projet « 7 » n'est pas exporté dans ce fichier XER ; projets exportés : « 1 » (PROJECT), « 99 » (AUTRE).");
  });
});

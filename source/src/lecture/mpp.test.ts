// Essais du lecteur .mpp contre MPXJ : Test.mpp, échantillons de MPXJ (Project 2010 à 365), listes de valeurs et codes hiérarchiques, formats refusés, vitesse.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import CFB from "cfb";
import { describe, expect, it } from "vitest";
import { lirePlanning } from "./index";
import { openProject } from "./mpp/reader.js";
import { texteRtf } from "./mpp";
import { ecarts, fichier, JEU, lireMpxj, type TacheMpxj } from "./essais";

const parUid = (t: TacheMpxj) => String(t.unique_id);
const tacheProjet = (t: TacheMpxj) => t.unique_id === 0;

describe("Test.mpp", () => {
  it("rend les 39 tâches de MPXJ : clés, niveaux, parents, dates à la minute, avancement, jalons, récapitulatives, liens, références, ressources", async () => {
    const lu = await lirePlanning(fichier("Test.mpp"));
    const mpxj = lireMpxj("Test.mpxj.json");
    expect(lu.taches).toHaveLength(39);
    expect(ecarts(lu, mpxj, { cle: parUid, exclure: tacheProjet, minutesParJour: 420, references: true, ressources: true })).toEqual([]);
    expect(lu.titre).toBe(mpxj.property_values.project_title);
    expect(lu.dateEtat).toBe(Date.UTC(2026, 10, 19, 17));
    expect(lu.taches.some((t) => "critique" in t.champs)).toBe(false);
    expect(lu.champs.map((c) => c.id)).toEqual(expect.arrayContaining(["debutRef", "finRef", "wbs", "ressources", "travail"]));
  });
});

describe("échantillons de MPXJ, Project 2010 à 365", () => {
  const echantillons = readdirSync(join(JEU, "mpxj")).filter((f) => f.endsWith(".mpp") && !/^mpp(9|12)/.test(f));
  it.each(echantillons)("%s : mêmes champs que MPXJ", async (nom) => {
    const lu = await lirePlanning(fichier(`mpxj/${nom}`));
    const mpxj = lireMpxj(`mpxj/${nom.replace(/\.mpp$/, ".mpxj.json")}`);
    expect(ecarts(lu, mpxj, { cle: parUid, exclure: tacheProjet, minutesParJour: Number(mpxj.property_values.minutes_per_day ?? 480), references: true, ressources: true, perso: true })).toEqual([]);
  });
});

describe("listes de valeurs et codes hiérarchiques", () => {
  it("ListesValeurs.mpp (fabriqué dans Project 2016) : textes, nombres, dates et codes tirés d'une liste = MPXJ ; titres des champs = alias", async () => {
    const lu = await lirePlanning(fichier("ListesValeurs.mpp"));
    const mpxj = lireMpxj("ListesValeurs.mpxj.json");
    // Coût 1 et Durée 1 à liste : MPXJ lit le renvoi comme un nombre, comparés plus bas aux valeurs affichées par Project.
    expect(ecarts(lu, mpxj, { cle: parUid, exclure: tacheProjet, minutesParJour: 420, perso: true, ignorer: ["cout1", "duree1"] })).toEqual([]);
    expect(lu.taches.filter((t) => t.champs.texte1 !== undefined || t.champs.code1 !== undefined)).toHaveLength(5);
    expect(lu.taches[0].champs).toMatchObject({ texte1: "Études", texte3: "Nord", nombre1: 10, code1: "GC.FONDATIONS", code2: "F1" });
    expect(lu.taches[1].champs).toMatchObject({ texte3: "Hors liste", code1: "GC.STRUCTURE" });
    expect(lu.champs).toEqual(expect.arrayContaining([{ id: "texte1", titre: "Phase", type: "texte" }, { id: "texte3", titre: "Zone", type: "texte" }, { id: "code1", titre: "Lot", type: "texte" }, { id: "code2", titre: "Famille", type: "texte" }]));
    expect(lu.avertissements).toEqual([]);
  });
  it("ListesValeurs.mpp : Coût 1 et Durée 1 à liste = valeurs affichées par Project (100 et 250 ; 1 j et 3 j)", async () => {
    const lu = await lirePlanning(fichier("ListesValeurs.mpp"));
    expect(lu.taches.map((t) => t.champs.cout1 ?? null)).toEqual([100, 250, null, null, null, null]);
    expect(lu.taches.map((t) => t.champs.duree1 ?? null)).toEqual([1, null, 3, null, null, null]);
  });
  it("task-outlinecodes (Project 2010, 2013) : les 20 codes, plats et à deux niveaux, = MPXJ", async () => {
    for (const nom of ["task-outlinecodes-project2010-mpp14", "task-outlinecodes-project2013-mpp14"]) {
      const lu = await lirePlanning(fichier(`mpxj/${nom}.mpp`));
      expect(lu.taches.flatMap((t) => Object.keys(t.champs).filter((id) => id.startsWith("code")))).toHaveLength(20);
      expect(lu.taches.find((t) => t.numero === 20)?.champs.code10).toBe("OC10A.OC10B");
      expect(ecarts(lu, lireMpxj(`mpxj/${nom}.mpxj.json`), { cle: parUid, exclure: tacheProjet, minutesParJour: 480, perso: true })).toEqual([]);
    }
  });
  it.each(["project-valuelists-project2010-mpp14", "project-valuelists-project2019-mpp14"])("%s : entrées des listes = essai ProjectValueListsTest de MPXJ", (nom) => {
    const { valueLists } = openProject(fichier(`mpxj/${nom}.mpp`).octets, CFB);
    const valeurs = (kind: string) => [...valueLists.byUniqueId.values()].filter((e) => e.kind === kind).map((e) => (typeof e.value === "object" && e.value ? `${e.value.value} ${e.value.units}` : e.value));
    expect(valeurs("string")).toEqual(["Value 1", "Value 2", "Value 3"]);
    // Nombre 1 et Coût 1 (montant en centimes ramené en unités).
    expect(valeurs("number").sort()).toEqual([1, 1, 2, 2, 3, 3]);
    expect(valeurs("date")).toEqual(["2015-01-01T08:00", "2015-01-02T08:00", "2015-01-03T08:00"]);
    expect(valeurs("duration")).toEqual(["1 DAYS", "2 DAYS", "3 DAYS"]);
  });
});

describe("formats refusés", () => {
  it.each([["mpp9task-from14.mpp", "Project 2000, 2002 ou 2003"], ["mpp12task-from14.mpp", "Project 2007"]])("%s : refusé avec le conseil d'enregistrer au format actuel", async (nom, version) => {
    await expect(lirePlanning(fichier(`mpxj/${nom}`))).rejects.toThrow(`Ce planning est au format de ${version}, que Master plan ne lit pas : ouvrez-le dans Project et enregistrez-le au format actuel (Project 2010 ou ultérieur).`);
  });
  it("un fichier qui n'est pas un .mpp est refusé en français", async () => {
    await expect(lirePlanning({ nom: "faux.mpp", octets: new TextEncoder().encode("pas un planning") })).rejects.toThrow("Ce fichier n'est pas un planning MS Project (.mpp), ou il est endommagé.");
  });
});

describe("notes en RTF", () => {
  it("rend le texte brut : en-têtes écartés, paragraphes, accents codés", () => {
    expect(texteRtf("{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}{\\*\\generator Riched20;}\\pard\\f0 Premi\\'e8re ligne\\par Seconde \\u233?t\\'e9\\par}")).toBe("Première ligne\nSeconde été");
  });
});

describe("vitesse", () => {
  it("lit le plus gros échantillon et Test.mpp en moins de 2 s chacun", async () => {
    const tailles = readdirSync(join(JEU, "mpxj")).filter((f) => f.endsWith(".mpp") && !/^mpp(9|12)/.test(f)).map((f) => `mpxj/${f}`);
    for (const nom of [...tailles, "Test.mpp"]) {
      const f = fichier(nom);
      const debut = performance.now();
      const lu = await lirePlanning(f);
      const duree = performance.now() - debut;
      console.log(`Vitesse : ${nom} (${Math.round(f.octets.length / 1024)} Ko, ${lu.taches.length} tâches) lu en ${Math.round(duree)} ms`);
      expect(duree).toBeLessThan(2000);
    }
  });
});

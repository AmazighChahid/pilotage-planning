import { describe, expect, it } from "vitest";
import { devinerCorrespondance, lirePlanning } from "../../lecture";
import type { CorrespondanceTableau, PlanningLu, TacheLue } from "../../types";
import { dateEtatTableau, depuisColonnes, liensDuTexte } from "./colonnesTableau";
import { comparer } from "./comparaison";
import { jour, versionsEssai } from "./essaisQualite";
import { mesurer } from "./qualite";
import { noter } from "./score";
import { analyser } from "./taches";

const SCHEMA = ["ID Tache", "Nom de la tache", "Duree (j)", "Debut planifie", "Fin planifiee", "Debut reel", "Fin reelle", "% acheve", "Critique (O/N)", "Jalon (O/N)", "Contrainte", "Contrainte dure (O/N)", "Ressources", "Predecesseurs", "Marge", "Tache sommaire", "Notes", "Baseline Finish", "Status date"];
// Correspondance des rôles que le lecteur de tableaux devine seul pour ce schéma : les autres colonnes restent dans champs["col:<titre>"].
const CORRESPONDANCE: CorrespondanceTableau = { feuille: null, cle: "ID Tache", nom: "Nom de la tache", debut: "Debut planifie", fin: "Fin planifiee", avancement: "% acheve", avancementSur1: false, niveau: null, jalon: "Jalon (O/N)", debutRef: null, finRef: "Baseline Finish", echeance: null };
const SCHEMA_ACTIVITE = SCHEMA.map((titre) => ({ "ID Tache": "ID Activite", "Nom de la tache": "Nom de l'activite", "Tache sommaire": "Activite sommaire" } as Record<string, string>)[titre] ?? titre);

const iso = (v: number | null): string => (v === null ? "" : new Date(v).toISOString().slice(0, 16).replace("T", " "));
const oui = (v: boolean | null): string => (v ? "O" : "N");
const champCsv = (v: string): string => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, "\"\"")}"` : v);

function versCsv(p: PlanningLu, schema: string[] = SCHEMA): Uint8Array {
  const lignes = analyser(p).taches.map((t) => [
    t.cle, t.nom, t.duree === null ? "" : String(t.duree), iso(t.debut), iso(t.fin), iso(t.debutReel), iso(t.finReel), String(t.avancement ?? 0),
    oui(t.critique), oui(t.jalon), t.contrainte ?? "Aucune", oui(t.contrainteDure), t.ressources ? "Oui" : "",
    t.liens.map((l) => `${l.de}${l.type}${l.decalage ? `${l.decalage > 0 ? "+" : ""}${l.decalage}` : ""}`).join(";"),
    t.margeTotale === null ? "" : String(t.margeTotale), t.recap ? "1" : "0", "", "", iso(p.dateEtat),
  ]);
  return new TextEncoder().encode([schema, ...lignes].map((l) => l.map(champCsv).join(";")).join("\n"));
}

/** Tâche de tableau décrite par ses colonnes. */
const ligneTableau = (colonnes: Record<string, string | number | boolean>): TacheLue => ({ cle: "A1", numero: null, rang: 1, nom: "A", niveau: 1, parent: null, recap: false, jalon: false, debut: null, fin: null, avancement: 0, champs: Object.fromEntries(Object.entries(colonnes).map(([titre, v]) => [`col:${titre}`, v])), liens: [] });

describe("champs d'analyse d'un tableau", () => {
  it("SA-28 : texte des prédécesseurs, type et décalage en jours ; virgule décimale ; identifiant seul = fin-début ; liste à virgules d'un export P6", () => {
    expect(liensDuTexte("A1010FD;A1020DD+2.5; A1030FF-1")).toEqual([{ de: "A1010", type: "FD", decalage: 0 }, { de: "A1020", type: "DD", decalage: 2.5 }, { de: "A1030", type: "FF", decalage: -1 }]);
    expect(liensDuTexte("12FD+1,5;13DF")).toEqual([{ de: "12", type: "FD", decalage: 1.5 }, { de: "13", type: "DF", decalage: 0 }]);
    expect(liensDuTexte("A1000, A1010")).toEqual([{ de: "A1000", type: "FD", decalage: 0 }, { de: "A1010", type: "FD", decalage: 0 }]);
  });
  it("SA-28 : colonnes du schéma à 19 colonnes : O/N, libellés de contrainte du XER et du XML, ressource « Oui », tâche sommaire", () => {
    const t = depuisColonnes(ligneTableau({ "Duree (j)": 12.5, "Critique (O/N)": "O", "Jalon (O/N)": "N", "Contrainte": "Ne peut commencer avant le", "Contrainte dure (O/N)": "N", "Ressources": "Oui", "Predecesseurs": "A0FD", "Marge": -2, "Tache sommaire": 1, "Debut reel": jour("2026-01-05 08:00") }));
    expect(t.champs).toMatchObject({ dureePrevue: 12.5, critique: true, contrainte: "Début au plus tôt le", contrainteDure: false, ressources: "Oui", margeTotale: -2, debutReel: jour("2026-01-05 08:00") });
    expect([t.recap, t.jalon, t.liens]).toEqual([true, false, [{ de: "A0", type: "FD", decalage: 0 }]]);
    expect(depuisColonnes(ligneTableau({ Contrainte: "Début le" })).champs.contrainte).toBe("Doit commencer le");
    expect("contrainte" in depuisColonnes(ligneTableau({ Contrainte: "Aucune" })).champs).toBe(false);
  });
  it("SA-28 : « Activite sommaire » (schéma titré « activité ») vaut « Tache sommaire » ; accentuée aussi", () => {
    expect(["Activite sommaire", "Activité sommaire", "Tache sommaire"].map((titre) => depuisColonnes(ligneTableau({ [titre]: 1 })).recap)).toEqual([true, true, true]);
    expect(depuisColonnes(ligneTableau({ "Activite sommaire": 0 })).recap).toBe(false);
  });
  it("SA-28 : schéma des 19 colonnes titré « ID Activite », « Nom de l'activite », « Activite sommaire » : clé et nom devinés seuls, même analyse que l'ancien titrage", async () => {
    expect(devinerCorrespondance(SCHEMA_ACTIVITE, null)).toEqual({ ...CORRESPONDANCE, cle: "ID Activite", nom: "Nom de l'activite" });
    const xer = await versionsEssai("xer");
    const [ancien, nouveau] = await Promise.all([SCHEMA, SCHEMA_ACTIVITE].map((schema) => lirePlanning({ nom: "M.csv", octets: versCsv(xer.m, schema) })));
    const resume = (p: PlanningLu) => analyser(p).taches.map((t) => [t.cle, t.nom, t.recap]);
    expect(resume(nouveau)).toEqual(resume(ancien));
    expect(resume(nouveau).filter((t) => t[2]).length).toBeGreaterThan(0);
  });
  it("SA-28 : colonnes d'un export Excel de P6 : « (*) » des colonnes calculées ignoré, durée initiale, type d'activité (jalon, niveau d'effort), contrainte principale et sa date, marge totale", () => {
    const t = depuisColonnes(ligneTableau({ "Durée initiale": 10, "Type d'activité": "Niveau d'effort", "Critique": "Oui", "Contrainte principale": "Fin au plus tard le", "Date de contrainte principale": "15/03/2027", "(*)Marge totale": 3, "Prédécesseurs": "A1000, A1010", "(*)Nom WBS": "Génie civil" }));
    expect(t.champs).toMatchObject({ dureePrevue: 10, typeActivite: "loe", critique: true, contrainte: "Fin au plus tard le", dateContrainte: jour("2027-03-15"), margeTotale: 3, wbs: "Génie civil" });
    expect(t.liens.map((l) => l.de)).toEqual(["A1000", "A1010"]);
    expect(depuisColonnes(ligneTableau({ "Type d'activité": "Jalon de fin" })).jalon).toBe(true);
    expect(analyser({ format: "csv", fichier: "e.csv", titre: "e", dateEtat: null, debut: null, fin: null, taches: [ligneTableau({ "Type d'activité": "Niveau d'effort" })], champs: [], avertissements: [] }).taches[0].recap).toBe(true);
  });
  it("SA-53 : texte non numérique dans une colonne de durée ou de marge : lu vide, signalé par l'analyse du tableau avec la colonne et la tâche", async () => {
    const lu = await lirePlanning({ nom: "e.csv", octets: new TextEncoder().encode("N° unique;Nom;Début;Fin;Duree (j);Marge\n1;A;05/01/2026;09/01/2026;5;abc\n2;B;12/01/2026;16/01/2026;quatre;0\n3;C;19/01/2026;23/01/2026;3;-1\n") });
    const pa = analyser(lu);
    expect(pa.taches.map((t) => [t.duree, t.margeTotale])).toEqual([[5, null], [5, 0], [3, -1]]);
    expect(pa.avertissements).toEqual(["Nombres illisibles dans les colonnes lues par l'analyse, lus vides (2) : « Marge » activité « 1 » (« abc ») ; « Duree (j) » activité « 2 » (« quatre »)."]);
    expect(analyser(await versionsEssai("xer").then((v) => v.m)).avertissements).toEqual([]);
  });
  it("SA-28 : un champ porté par un rôle de la correspondance l'emporte sur la colonne ; un planning MS Project ou P6 n'est pas touché", () => {
    const t = ligneTableau({ "Baseline Finish": jour("2027-01-01") });
    t.champs.finRef = jour("2026-12-01");
    expect(depuisColonnes(t).champs.finRef).toBe(jour("2026-12-01"));
    const xer = { format: "xer" as const, fichier: "e.xer", titre: "e", dateEtat: null, debut: null, fin: null, taches: [ligneTableau({ "Duree (j)": 4 })], champs: [], avertissements: [] };
    expect(analyser(xer).taches[0].duree).toBeNull();
    expect(dateEtatTableau(xer)).toBeNull();
  });
  it("SA-28 : la correspondance devinée reconnaît seule le schéma à 19 colonnes et l'export Excel de P6 ; « Nom WBS » reste hors rôle ; « Début planifié » à côté de « Début » reste le début de référence", () => {
    expect(devinerCorrespondance(SCHEMA, null)).toEqual(CORRESPONDANCE);
    expect(devinerCorrespondance(["ID activité", "Nom WBS", "Nom de l'activité", "Début", "Fin", "Durée initiale", "Type d'activité"], "Extraction P6")).toMatchObject({ cle: "ID activité", nom: "Nom de l'activité", debut: "Début", fin: "Fin" });
    const etoiles = devinerCorrespondance(["ID activité", "(*)Nom WBS", "Nom de l'activité", "(*)Début", "(*)Fin"], null);
    expect(etoiles).toMatchObject({ cle: "ID activité", nom: "Nom de l'activité", debut: "(*)Début", fin: "(*)Fin" });
    expect(Object.values(etoiles)).not.toContain("(*)Nom WBS");
    expect(devinerCorrespondance(["Nom", "Début", "Fin", "Début planifié", "Fin planifiée"], null)).toMatchObject({ debut: "Début", fin: "Fin", debutRef: "Début planifié", finRef: "Fin planifiée" });
  });
  it("SA-28 : un CSV au schéma des 19 colonnes fabriqué depuis le jeu d'essai XER, lu sans correspondance fournie, rend la même comparaison, les mêmes indicateurs et le même score que le XER ; la date d'état vient de sa colonne", async () => {
    const xer = await versionsEssai("xer");
    const csv = { m: await lirePlanning({ nom: "M.csv", octets: versCsv(xer.m) }), m1: await lirePlanning({ nom: "M-1.csv", octets: versCsv(xer.m1) }) };
    expect(csv.m.taches.filter((t) => t.jalon).map((t) => t.cle)).toEqual(xer.m.taches.filter((t) => t.jalon).map((t) => t.cle));
    expect([dateEtatTableau(csv.m), dateEtatTableau(csv.m1)]).toEqual([xer.m.dateEtat, xer.m1.dateEtat]);
    const analyse = (p: { m: PlanningLu; m1: PlanningLu }, dates: { m: number | null; m1: number | null }) => {
      const indicateurs = mesurer(p.m, p.m1, dates, {});
      return { compteurs: comparer(p.m, p.m1, {}).compteurs, indicateurs: indicateurs.map((i) => [i.cle, i.m1?.numerateur, i.m1?.denominateur, i.m?.numerateur, i.m?.denominateur, i.statut, i.taches]), score: noter(indicateurs, {}).valeur };
    };
    const deXer = analyse(xer, { m: xer.m.dateEtat, m1: xer.m1.dateEtat });
    expect(analyse(csv, { m: dateEtatTableau(csv.m), m1: dateEtatTableau(csv.m1) })).toEqual(deXer);
    // Les indicateurs ne sont pas tous non mesurés : liens, marges, critique, ressources et dates réelles sont lus.
    expect(deXer.indicateurs.filter((i) => i[5] === "nonMesure").map((i) => i[0])).toEqual(["cpli", "spi"]);
  });
});

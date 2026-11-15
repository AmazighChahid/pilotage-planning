// Tenue en charge des calculs (lot P) : un planning P6 de 15 000 activités en trois versions mensuelles, fabriqué en mémoire (essais/grosPlanning.ts), lu par le lecteur XER puis passé à chaque calcul ; chaque durée a son plafond (2 s par calcul, 5 s pour l'historique), le tas est relevé après chacun.
// Les mesures s'écrivent dans la sortie de l'essai et dans charge-mesures.json, à la racine de l'atelier.
import { writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lirePlanning } from "../../lecture";
import type { PlanningLu } from "../../types";
import { ecrireEtude, lireEtude } from "../fichiers";
import { ajouterVersion, choisirVersions, creerEtude, creerSeance, saisirLigne, seanceAJour, seanceProposee } from "../modele";
import type { Etude, VersionPlanning } from "../types";
import { chemin, type Chemin } from "./chemins";
import { comparer, type Comparaison } from "./comparaison";
import { controlesLiens } from "./controles";
import { decalages } from "./decalages";
import { bilanSeance, fenetreSeance, seance } from "./deuxmla";
import { enOctets, fabriquerGros } from "./essais/grosPlanning";
import { evolutionChemin } from "./evolution";
import { documentGantt, OPTIONS_GANTT } from "./gantt";
import { historique } from "./historique";
import { depuisChemin, phases, type TacheDuChemin } from "./phases";
import { logigramme, predecesseursComplets } from "./predecesseurs";
import { mesurer, type Indicateurs } from "./qualite";
import { noter } from "./score";
import { analyser } from "./taches";

const PLAFOND = 2000;
const PLAFOND_HISTORIQUE = 5000;
const SEMAINE = 7 * 86_400_000;

interface Mesure { calcul: string; millisecondes: number; plafond: number; tasMo: number; detail: string }
const mesures: Mesure[] = [];
const tas = (): number => Math.round(process.memoryUsage().heapUsed / 1e6);

/** Joue le calcul une fois, garde sa durée et le tas qui suit, contrôle le plafond ; rend son résultat. */
async function mesurerCalcul<T>(calcul: string, plafond: number, faire: () => T | Promise<T>, detail: (r: T) => string = () => ""): Promise<T> {
  const depart = performance.now();
  const resultat = await faire();
  const millisecondes = Math.round(performance.now() - depart);
  mesures.push({ calcul, millisecondes, plafond, tasMo: tas(), detail: detail(resultat) });
  expect(millisecondes, `${calcul} : ${millisecondes} ms pour un plafond de ${plafond} ms`).toBeLessThan(plafond);
  return resultat;
}

// Versions M-2, M-1 et M, lues ; la cible est la tâche de M qui finit le plus tard.
let versions: PlanningLu[] = [];
let m: PlanningLu, m1: PlanningLu;
let cible = "";
let comparaison: Comparaison, indicateurs: Indicateurs, cheminM: Chemin, cheminM1: Chemin, taches: TacheDuChemin[];
let etude: Etude;
const octets: Uint8Array[] = [];

beforeAll(() => {
  for (const v of fabriquerGros({ versions: 3 })) octets.push(enOctets(v.xer));
});

afterAll(() => {
  const largeur = Math.max(...mesures.map((x) => x.calcul.length));
  console.log(["Calcul".padEnd(largeur), "ms".padStart(6), "plafond".padStart(8), "tas Mo".padStart(7), "détail"].join(" | "));
  for (const x of mesures) console.log([x.calcul.padEnd(largeur), String(x.millisecondes).padStart(6), String(x.plafond).padStart(8), String(x.tasMo).padStart(7), x.detail].join(" | "));
  writeFileSync("charge-mesures.json", JSON.stringify(mesures, null, 2));
});

describe("tenue en charge : 15 000 activités, trois versions", () => {
  it("lecture XER des trois versions", async () => {
    versions = [];
    for (const [i, nom] of ["M-2.xer", "M-1.xer", "M.xer"].entries()) versions.push(await mesurerCalcul(`lirePlanning ${nom}`, PLAFOND, () => lirePlanning({ nom, octets: octets[i] }), (p) => `${(octets[i].length / 1e6).toFixed(1)} Mo, ${p.taches.length} tâches, ${p.taches.reduce((n, t) => n + t.liens.length, 0)} liens`));
    [, m1, m] = versions;
    expect(m.taches.length).toBeGreaterThan(15_000);
  });

  it("tâches, comparaison, indicateurs, score, décalages", async () => {
    await mesurerCalcul("analyser M", PLAFOND, () => analyser(m));
    await mesurerCalcul("analyser M-1", PLAFOND, () => analyser(m1));
    comparaison = await mesurerCalcul("comparer", PLAFOND, () => comparer(m, m1, {}), (c) => `${c.lignes.length} lignes, ${c.compteurs.glissees} glissées, ${c.compteurs.nouvelles} nouvelles, ${c.compteurs.supprimees} supprimées`);
    indicateurs = await mesurerCalcul("mesurer (comparaison en cache)", PLAFOND, () => mesurer(m, m1, { m: m.dateEtat, m1: m1.dateEtat }, {}), (x) => `${x.length} indicateurs`);
    await mesurerCalcul("noter", PLAFOND, () => noter(indicateurs, {}), (s) => `score ${s.valeur}`);
    await mesurerCalcul("decalages", PLAFOND, () => decalages(comparaison), (d) => `${d.classes.decalees} décalées, ${d.branches.length} branches`);
  });

  it("historique sur trois versions, plannings jamais analysés", async () => {
    // Copies des plannings : aucun calcul n'est en cache, comme à l'ouverture d'une étude.
    const neuves: VersionPlanning[] = versions.map((p, i) => ({ id: `v${i + 1}`, libelle: p.fichier, dateEtat: p.dateEtat, ajoutee: i, planning: structuredClone(p) }));
    await mesurerCalcul("historique (3 versions)", PLAFOND_HISTORIQUE, () => historique(neuves, {}, 0), (h) => `${h.length} lignes`);
  });

  it("chemin d'une cible en fin de planning, sous-critiques, évolution, prédécesseurs, logigramme, contrôles", async () => {
    const pa = analyser(m);
    cible = pa.taches.filter((t) => !t.recap && t.fin !== null).reduce((a, b) => (b.fin! > a.fin! ? b : a)).cle;
    cheminM = await mesurerCalcul("chemin M", PLAFOND, () => chemin(m, cible, {}), (c) => `cible ${cible}, ${c.taches.length} tâches, ${c.sousCritiques.length} sous-critiques, ${c.sousCritiques.reduce((n, s) => n + s.chaine.length, 0)} maillons amont`);
    cheminM1 = await mesurerCalcul("chemin M-1", PLAFOND, () => chemin(m1, cible, {}), (c) => `${c.taches.length} tâches`);
    await mesurerCalcul("evolutionChemin", PLAFOND, () => evolutionChemin(cheminM, cheminM1), (e) => `${e.verdict}, ${e.lignes.length} lignes`);
    const jalons = pa.taches.filter((t) => t.jalon).slice(-5).map((t) => t.cle);
    await mesurerCalcul("predecesseursComplets (5 jalons)", PLAFOND, () => predecesseursComplets(m, [cible, ...jalons]), (p) => `${p.cibles.map((c) => c.predecesseurs.length).join(", ")} prédécesseurs`);
    await mesurerCalcul("logigramme", PLAFOND, () => logigramme(m, cible), (l) => `${l.noeuds.length} nœuds, ${l.aretes.length} arêtes, ${l.rangs.length} rangs`);
    await mesurerCalcul("controlesLiens", PLAFOND, () => controlesLiens(m), (c) => c.map((x) => x.taches.length).join(", "));
  });

  it("phases et Gantt du chemin", async () => {
    taches = await mesurerCalcul("depuisChemin", PLAFOND, () => depuisChemin(cheminM, m1));
    const provisions = taches.filter((_, i) => i % 7 === 3).map((t) => t.cle);
    await mesurerCalcul("phases (niveau 1)", PLAFOND, () => phases(taches, 1, provisions), (p) => `${p.length} phases`);
    const doc = await mesurerCalcul("documentGantt (vision M-1)", PLAFOND, () => documentGantt({ titre: "Fin de planning", taches, m: { planning: m, date: m.dateEtat! }, m1: { planning: m1, date: m1.dateEtat! }, provisions }, { ...OPTIONS_GANTT, visionM1: true }), (d) => `${d.graphique.elements.length} éléments`);
    mesures.push({ calcul: "taille du Gantt gardé (JSON)", millisecondes: 0, plafond: 0, tasMo: tas(), detail: `${(JSON.stringify(doc).length / 1e6).toFixed(1)} Mo` });
  });

  it("2MLA : séance, bilan, saisie, séance à jour", async () => {
    const fenetre = fenetreSeance(m.dateEtat! + SEMAINE, m1.dateEtat, {});
    const lignes = await mesurerCalcul("seance", PLAFOND, () => seance(m, m1, fenetre, null, {}), (l) => `${l.length} lignes`);
    await mesurerCalcul("bilanSeance", PLAFOND, () => bilanSeance({ id: "s1", ...fenetre, version: "v2", versionPrecedente: "v1", lignes, fiche: { perimetre: "", participants: "", priorites: "", difficultes: "", succes: "", jalonsCles: "", voyants: { donnees: null, preparation: null, participation: null, revue: null, compteRendu: null }, supportTransmis: null, compteRenduTransmis: null } }));
    etude = creerEtude("Charge");
    for (const p of versions) etude = ajouterVersion(etude, p, 0);
    etude = choisirVersions(etude, etude.versions[2].id, etude.versions[1].id);
    etude = await mesurerCalcul("creerSeance (étude)", PLAFOND, () => creerSeance(etude, seanceProposee(etude, m.dateEtat! + SEMAINE)), (e) => `${e.seances[0].lignes.length} lignes`);
    const s = etude.seances[0];
    const saisie = await mesurerCalcul("saisirLigne", PLAFOND, () => saisirLigne(etude, s.id, s.lignes[0].cle, { commentaire: "Essai" }));
    await mesurerCalcul("seanceAJour (après une saisie)", PLAFOND, () => seanceAJour(saisie, saisie.seances[0]), (a) => String(a));
  });

  it("étude : enregistrement, relecture, copie pour la mémoire du navigateur", async () => {
    const fichier = await mesurerCalcul("ecrireEtude (.analyse)", PLAFOND, () => ecrireEtude(etude), (o) => `${(o.length / 1e6).toFixed(1)} Mo`);
    await mesurerCalcul("lireEtude", PLAFOND, () => lireEtude(fichier), (e) => `${e.versions.length} versions`);
    await mesurerCalcul("JSON de l'étude", PLAFOND, () => JSON.stringify(etude), (j) => `${(j.length / 1e6).toFixed(1)} Mo`);
    // Brouillon : l'étude s'écrit sans ses plannings à chaque modification ; le planning d'une version s'écrit une fois.
    await mesurerCalcul("copie du brouillon (étude sans plannings)", PLAFOND, () => structuredClone({ ...etude, versions: etude.versions.map((v) => ({ ...v, planning: v.id })) }));
    await mesurerCalcul("copie d'un planning (une fois par version)", PLAFOND, () => structuredClone(m));
  });

  it("limite : douze versions mensuelles dans une étude", { timeout: 300_000 }, async () => {
    const douze = fabriquerGros({ versions: 12 });
    const lues: VersionPlanning[] = [];
    const depart = performance.now();
    for (const [i, v] of douze.entries()) lues.push({ id: `v${i + 1}`, libelle: v.nom, dateEtat: null, ajoutee: i, planning: await lirePlanning({ nom: `${v.nom}.xer`, octets: enOctets(v.xer) }) });
    for (const v of lues) v.dateEtat = v.planning.dateEtat;
    mesures.push({ calcul: "lecture de douze versions", millisecondes: Math.round(performance.now() - depart), plafond: 0, tasMo: tas(), detail: `${lues.at(-1)!.planning.taches.length} tâches dans la dernière` });
    await mesurerCalcul("historique (12 versions)", PLAFOND_HISTORIQUE, () => historique(lues, {}, 0), (h) => `${h.length} lignes`);
    let grande = creerEtude("Douze versions");
    for (const v of lues) grande = ajouterVersion(grande, v.planning, v.ajoutee);
    await mesurerCalcul("ecrireEtude (12 versions)", PLAFOND_HISTORIQUE, () => ecrireEtude(grande), (o) => `${(o.length / 1e6).toFixed(1)} Mo, JSON ${(JSON.stringify(grande).length / 1e6).toFixed(0)} Mo`);
  });
});

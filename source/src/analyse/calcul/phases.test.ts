// Essais des phases : une règle par essai (R-phase, R-pilotage), niveaux, chiffrage, séries des graphiques, vision M-1, commentaires, adaptateur depuis le chemin.
import { describe, expect, it } from "vitest";
import { JOUR, type PlanningLu, type TacheLue } from "../../types";
import type { Chemin } from "./chemins";
import { chiffrer, commentaire, depuisChemin, enPilotage, evolutionProvisions, libellePhase, NIVEAUX, phases, pilotageDe, provisionDe, provisionParPhase, sansProvisions, visionM1, vuDeM1, type TacheDuChemin } from "./phases";

// Jour n du chemin d'essai, compté depuis le lundi 5 janvier 2026.
const jour = (n: number) => Date.UTC(2026, 0, 5) + n * JOUR;
// Tâche du jour `debut` au jour `fin` ; `retard` : jours de glissement depuis M-1 (null : absente de M-1).
function tache(cle: string, debut: number, fin: number, recapitulatives: string[], retard: number | null = 0): TacheDuChemin {
  return { cle, nom: `Tâche ${cle}`, debut: jour(debut), fin: jour(fin), duree: fin - debut, decalage: 0, jalon: debut === fin, recapitulatives, m1: retard === null ? null : { debut: jour(debut - retard), fin: jour(fin - retard), duree: fin - debut } };
}

// Trois phases qui se suivent : Études (pilotage puis provision), Travaux (pilotage), Essais (provision puis pilotage).
const CHEMIN: TacheDuChemin[] = [
  tache("a", 0, 6, ["Projet", "Études"]),
  tache("b", 6, 10, ["Projet", "Études"]),
  tache("c", 10, 15, ["Projet", "Études"]),
  tache("d", 15, 30, ["Projet", "Travaux"]),
  tache("e", 30, 34, ["Projet", "Essais"]),
  tache("f", 34, 40, ["Projet", "Essais"]),
];
const PROVISIONS = ["c", "e"];

describe("niveaux de regroupement", () => {
  it("A39 : cinq niveaux, du détail (0) au plus regroupé (4), dans une seule numérotation", () => {
    expect(NIVEAUX.map((n) => n.niveau)).toEqual([0, 1, 2, 3, 4]);
    const t = tache("x", 0, 1, ["Projet", "Lot", "Sous-lot"]);
    expect([0, 1, 2, 3, 4].map((n) => libellePhase(t, n as 0))).toEqual(["Tâche x", "Sous-lot", "Lot", "Projet", "Projet"]);
  });

  it("A39 : une tâche sans récapitulative garde son nom à tous les niveaux", () => {
    expect(libellePhase(tache("x", 0, 1, []), 3)).toBe("Tâche x");
  });
});

describe("phases", () => {
  it("R-phase : une phase par suite de tâches voisines de même récapitulative, dans l'ordre du temps", () => {
    const lignes = phases(CHEMIN, 1, []);
    expect(lignes.map((p) => [p.nom, p.taches.map((t) => t.cle).join("")])).toEqual([["Études", "abc"], ["Travaux", "d"], ["Essais", "ef"]]);
    expect(lignes.map((p) => [p.debut, p.fin])).toEqual([[jour(0), jour(15)], [jour(15), jour(30)], [jour(30), jour(40)]]);
    expect(phases(CHEMIN, 0, [])).toHaveLength(6);
    expect(phases(CHEMIN, 2, []).map((p) => p.nom)).toEqual(["Projet"]);
  });

  it("R-phase : les segments d'une phase alternent pilotage et provision d'après la liste des provisions", () => {
    const [etudes, travaux, essais] = phases(CHEMIN, 1, PROVISIONS);
    expect(etudes.segments.map((s) => [s.type, s.debut, s.fin])).toEqual([["pilotage", jour(0), jour(10)], ["provision", jour(10), jour(15)]]);
    expect(travaux.segments.map((s) => s.type)).toEqual(["pilotage"]);
    expect(essais.segments.map((s) => [s.type, s.taches.map((t) => t.cle).join("")])).toEqual([["provision", "e"], ["pilotage", "f"]]);
  });

  it("R-phase : aucune limite au nombre de segments (le classeur n'en dessinait que cinq)", () => {
    const longue = Array.from({ length: 12 }, (_, i) => tache(`t${i}`, i * 2, i * 2 + 2, ["Lot"]));
    const [phase] = phases(longue, 1, longue.filter((_, i) => i % 2 === 1).map((t) => t.cle));
    expect(phase.segments).toHaveLength(12);
    expect(phase.segments.map((s) => s.type).slice(0, 4)).toEqual(["pilotage", "provision", "pilotage", "provision"]);
  });

  it("R-phase : une phase qui revient plus loin sur le chemin ouvre une nouvelle ligne, de clé distincte", () => {
    const aller = [tache("a", 0, 5, ["Études"]), tache("b", 5, 9, ["Travaux"]), tache("c", 9, 12, ["Études"])];
    expect(phases(aller, 1, []).map((p) => p.cle)).toEqual(["Études#1", "Travaux#1", "Études#2"]);
  });

  it("R-phase : une phase dont le début est la fin est un jalon", () => {
    const lignes = phases([tache("a", 0, 5, ["Études"]), tache("j", 5, 5, ["Jalons"])], 1, []);
    expect(lignes.map((p) => p.jalon)).toEqual([false, true]);
  });

  it("A38 : un chemin vide ne donne aucune phase", () => {
    expect(phases([], 1, [])).toEqual([]);
  });
});

describe("chiffrage", () => {
  it("A42 : pilotage et provision par phase, en jours ouvrés ; le décalage du lien pilotant compte dans le pilotage", () => {
    const avecDecalage = CHEMIN.map((t) => (t.cle === "d" ? { ...t, decalage: 3 } : t));
    const lignes = phases(avecDecalage, 1, PROVISIONS);
    expect(lignes.map(provisionDe)).toEqual([5, 0, 4]);
    expect(lignes.map(pilotageDe)).toEqual([10, 18, 6]);
  });

  it("A42 : bandeau — totaux, durée calendaire partagée au prorata, reste à faire et part de provision à la date de référence", () => {
    const c = chiffrer(phases(CHEMIN, 1, PROVISIONS), jour(10));
    expect(c).toMatchObject({ pilotage: 31, provision: 9, duree: 40, passe: 10, reste: 30 });
    expect([c.provisionCalendaire, c.pilotageCalendaire, c.partProvision].map((n) => Math.round(n! * 1000) / 1000)).toEqual([9, 31, 30]);
    expect(chiffrer(phases(CHEMIN, 1, PROVISIONS), null)).toMatchObject({ passe: null, reste: null, partProvision: null });
    expect(chiffrer([], jour(0))).toMatchObject({ duree: 0, partProvision: null });
  });

  it("A42 : séries du graphique « Provision par phase »", () => {
    expect(provisionParPhase(phases(CHEMIN, 1, PROVISIONS))).toEqual({ phases: [{ cle: "Études#1", nom: "Études", jours: 5 }, { cle: "Travaux#1", nom: "Travaux", jours: 0 }, { cle: "Essais#1", nom: "Essais", jours: 4 }], total: 9 });
  });

  it("A42 : séries du graphique « Évolution des provisions », M et M-1, provision absente de M-1 comprise", () => {
    const chemin = CHEMIN.map((t) => (t.cle === "c" ? { ...t, m1: { ...t.m1!, duree: 8 } } : t.cle === "e" ? { ...t, m1: null } : t));
    expect(evolutionProvisions(phases(chemin, 1, PROVISIONS))).toEqual({ provisions: [{ cle: "c", phase: "Études", nom: "Tâche c", m: 5, m1: 8 }, { cle: "e", phase: "Essais", nom: "Tâche e", m: 4, m1: null }], total: { m: 9, m1: 8 } });
  });
});

describe("vue pilotage", () => {
  it("R-pilotage : chaque phase est avancée du cumul des provisions qui la précèdent et perd les siennes", () => {
    const lignes = phases(enPilotage(CHEMIN, 1, PROVISIONS), 1, []);
    // Études perd ses 5 jours ; Travaux avance de 5 ; Essais avance de 5 et perd ses 4 jours.
    expect(lignes.map((p) => [(p.debut - jour(0)) / JOUR, (p.fin - jour(0)) / JOUR])).toEqual([[0, 10], [10, 25], [25, 31]]);
    expect(lignes.every((p) => p.segments.length === 1 && p.segments[0].type === "pilotage")).toBe(true);
  });

  it("R-pilotage : le début d'une phase ne recule pas de ses propres provisions (H11 ; le classeur les comptait)", () => {
    const [, , essais] = phases(enPilotage(CHEMIN, 1, PROVISIONS), 1, []);
    expect(essais.debut).toBe(jour(30 - 5));
  });

  it("R-pilotage : une phase faite d'une seule provision se réduit à un jalon, à la fin de la phase précédente", () => {
    const lignes = phases(enPilotage(CHEMIN, 0, PROVISIONS), 0, []);
    const c = lignes.find((p) => p.taches[0].cle === "c")!;
    expect(c.jalon).toBe(true);
    expect(c.debut).toBe(lignes.find((p) => p.taches[0].cle === "b")!.fin);
  });

  it("R-pilotage : deux provisions qui se recouvrent ne sont retirées qu'une fois", () => {
    const croisees = [tache("a", 0, 10, ["A"]), tache("b", 8, 14, ["B"]), tache("c", 14, 20, ["C"])];
    const horloge = sansProvisions(phases(croisees, 1, ["a", "b"]));
    expect(horloge(jour(20))).toBe(jour(6));
    expect(horloge(jour(9))).toBe(jour(0));
  });

  it("R-pilotage : M-1 se lit avec ses propres provisions", () => {
    const chemin = CHEMIN.map((t) => (t.cle === "c" ? { ...t, m1: { debut: jour(10), fin: jour(12), duree: 2 } } : t.cle >= "d" ? { ...t, m1: { debut: t.debut - 3 * JOUR, fin: t.fin - 3 * JOUR, duree: t.duree } } : t));
    const d = enPilotage(chemin, 1, PROVISIONS).find((t) => t.cle === "d")!;
    expect(d.debut).toBe(jour(10));
    expect(d.m1!.debut).toBe(jour(10));
    expect(vuDeM1(chemin).find((t) => t.cle === "d")!.debut).toBe(jour(12));
  });
});

describe("vision M-1", () => {
  it("A43 : dates M-1 d'une phase, écart de fin et écart de durée en jours (H10)", () => {
    const chemin = [tache("a", 4, 10, ["Études"], 4), { ...tache("b", 10, 20, ["Études"]), m1: { debut: jour(6), fin: jour(13), duree: 7 } }];
    const [etudes] = phases(chemin, 1, []);
    expect(visionM1(etudes)).toEqual({ debut: jour(0), fin: jour(13), ecartFin: 7, ecartDuree: 3 });
  });

  it("A43 : une phase dont aucune tâche n'est dans M-1 est absente de M-1", () => {
    const [nouvelle, ancienne] = phases([tache("a", 0, 5, ["Nouvelle"], null), tache("b", 5, 9, ["Ancienne"], 2)], 1, []);
    expect(visionM1(nouvelle)).toBeNull();
    expect(visionM1(ancienne)).toMatchObject({ ecartFin: 2, ecartDuree: 0 });
  });
});

describe("commentaires", () => {
  it("A46 : le commentaire d'une phase liste ses tâches dans l'ordre du temps, avec leur durée", () => {
    const [etudes, travaux] = phases(CHEMIN, 1, []);
    expect(commentaire(etudes)).toBe("1) Tâche a : 6 jours\n2) Tâche b : 4 jours\n3) Tâche c : 5 jours");
    expect(commentaire(travaux)).toBe("Tâche d : 15 jours");
    expect(commentaire(phases([{ ...tache("u", 0, 1, []), duree: 1 }], 0, [])[0])).toBe("Tâche u : 1 jour");
  });
});

describe("adaptateur depuis le chemin", () => {
  const maillon = (cle: string, debut: number | null, fin: number | null, recaps: string[], decalage: number | null) => ({ cle, nom: `Tâche ${cle}`, debut: debut === null ? null : jour(debut), fin: fin === null ? null : jour(fin), duree: 5, jalon: false, recaps: recaps.map((nom) => ({ cle: nom, nom })), pilotant: decalage === null ? null : { decalage } });
  const lue = (cle: string, debut: number, fin: number): TacheLue => ({ cle, numero: null, rang: 1, nom: cle, niveau: 1, parent: null, recap: false, jalon: false, debut: jour(debut), fin: jour(fin), avancement: 0, champs: { dureePrevue: 4 }, liens: [] });
  const m1: PlanningLu = { format: "mspdi", fichier: "m1.xml", titre: "M-1", dateEtat: null, debut: null, fin: null, taches: [lue("a", 0, 4)], champs: [], avertissements: [] };

  it("A38 : le chemin se lit de l'origine à la cible, récapitulatives de la plus haute au parent, dates de M-1 jointes", () => {
    const chemin = { cible: "b", planning: { fichier: "m.xml" }, taches: [maillon("b", 7, 12, ["Études", "Projet"], 2), maillon("a", 1, 5, ["Études", "Projet"], null)] } as unknown as Chemin;
    expect(depuisChemin(chemin, m1)).toEqual([
      { cle: "a", nom: "Tâche a", debut: jour(1), fin: jour(5), duree: 5, decalage: 0, jalon: false, recapitulatives: ["Projet", "Études"], m1: { debut: jour(0), fin: jour(4), duree: 4 } },
      { cle: "b", nom: "Tâche b", debut: jour(7), fin: jour(12), duree: 5, decalage: 2, jalon: false, recapitulatives: ["Projet", "Études"], m1: null },
    ]);
    expect(depuisChemin(chemin, null).every((t) => t.m1 === null)).toBe(true);
  });

  it("A38 : une tâche du chemin sans date est refusée, avec sa clé et le planning lu", () => {
    const chemin = { cible: "b", planning: { fichier: "m.xml" }, taches: [maillon("b", null, 12, [], null)] } as unknown as Chemin;
    expect(() => depuisChemin(chemin, null)).toThrow(/« b ».*m\.xml/);
  });
});

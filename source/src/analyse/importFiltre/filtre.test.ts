// Essais du test d'import filtré sur le jeu d'essai essais/jeu-essai/filtre (fabriquer.mjs, Fabriquer-Mpp.ps1) : un même planning en .mpp, XML et XER, champ « Lot » ajouté.
import { describe, expect, it } from "vitest";
import { lirePlanning, projetsDuXer } from "../../lecture";
import { fichier } from "../../lecture/essais";
import type { PlanningLu } from "../../types";
import { changementsPerimetre, filtrer, inventaire, valeursDuChamp, VIDE, type ChampInventaire } from "./filtre";

// Identifiant du champ « Lot » par format : code d'activité P6, Texte1 de MS Project nommé « Lot ».
const LOT = { xer: "code:Lot", xml: "texte1", mpp: "texte1" } as const;
const FORMATS = ["xer", "xml", "mpp"] as const;

const lire = async (format: string, version: string): Promise<PlanningLu> => lirePlanning(fichier(`filtre/${version}.${format}`));
const champ = (m: PlanningLu, m1: PlanningLu, id: string): ChampInventaire => inventaire(m, m1).find((c) => c.id === id)!;
const cles = (p: PlanningLu, nom: string): string => p.taches.find((t) => t.nom === nom)!.cle;

describe.each(FORMATS)("jeu d'essai filtre en %s", (format) => {
  it("inventaire : le champ Lot est trouvé dans M et M-1, avec son titre et son origine", async () => {
    const [m, m1] = [await lire(format, "M"), await lire(format, "M-1")];
    const lot = inventaire(m, m1).find((c) => c.id === LOT[format])!;
    expect(lot.titre).toBe("Lot");
    expect(lot.origine).toBe(format === "xer" ? "Code d'activité P6" : "Champ personnalisé MS Project");
    // M : Lot A à E (Lot F n'existe que dans M-1) ; M-1 : Lot A à F.
    expect([lot.valeursM, lot.valeursM1]).toEqual([5, 6]);
    expect(lot.renseigneesM).toBe(29);
  });

  it("valeurs : effectifs par version, valeur de M-1 seule, « (vide) » en dernier", async () => {
    const [m, m1] = [await lire(format, "M"), await lire(format, "M-1")];
    const valeurs = valeursDuChamp(m, m1, champ(m, m1, LOT[format]));
    const de = (v: string) => valeurs.find((x) => x.valeur === v);
    expect(de("Lot D")).toEqual({ valeur: "Lot D", m: 4, m1: 4 });
    expect(de("Lot E")).toEqual({ valeur: "Lot E", m: 4, m1: 3 });
    expect(de("Lot F")).toEqual({ valeur: "Lot F", m: 0, m1: 1 });
    expect(valeurs.at(-1)).toEqual({ valeur: VIDE, m: 2, m1: 2 });
  });

  it("filtre Lot D : activités, récapitulatives et liens coupés", async () => {
    const [m, m1] = [await lire(format, "M"), await lire(format, "M-1")];
    const c = champ(m, m1, LOT[format]);
    const f = filtrer(m, c, new Set(["Lot D"]));
    expect(f.gardees).toBe(4);
    expect(f.recapsGardees).toBeGreaterThan(0);
    // Chaque activité gardée a sa récapitulative gardée.
    const gardees = new Set(f.planning.taches.map((t) => t.cle));
    expect(f.planning.taches.every((t) => t.parent === null || gardees.has(t.parent))).toBe(true);
    // Aucun lien gardé ne vise une activité écartée ; chaque lien coupé a une seule extrémité gardée.
    expect(f.planning.taches.every((t) => t.liens.every((l) => gardees.has(l.de)))).toBe(true);
    expect(f.liensCoupes.length).toBeGreaterThan(0);
    expect(f.liensCoupes.every((l) => gardees.has(l.de) !== gardees.has(l.vers) && !gardees.has(l.ecartee))).toBe(true);
    // Raccordements (6.4), passé au Lot E en M, coupe le lien qui le relie au montage.
    expect(f.liensCoupes.some((l) => l.ecartee === cles(m, "Raccordements"))).toBe(true);
    expect(f.ecartees.length + f.planning.taches.length).toBe(m.taches.length);
    expect(f.champAbsent).toBe(false);
  });

  it("filtre sur plusieurs valeurs et sur « (vide) »", async () => {
    const [m, m1] = [await lire(format, "M"), await lire(format, "M-1")];
    const c = champ(m, m1, LOT[format]);
    expect(filtrer(m, c, new Set(["Lot A", "Lot B"])).gardees).toBe(17);
    expect(filtrer(m, c, new Set([VIDE])).gardees).toBe(2);
  });

  it("même filtre sur M et M-1 : Raccordements change de périmètre", async () => {
    const [m, m1] = [await lire(format, "M"), await lire(format, "M-1")];
    const c = champ(m, m1, LOT[format]);
    expect(filtrer(m1, c, new Set(["Lot D"])).gardees).toBe(4);
    const changements = changementsPerimetre(m, m1, c, new Set(["Lot D"]));
    expect(changements).toEqual([{ cle: cles(m, "Raccordements"), nom: "Raccordements", valeurM1: "Lot D", valeurM: "Lot E", gardeeM1: true, gardeeM: false }]);
  });
});

describe("XER : champs propres à P6 et plusieurs projets", () => {
  it("UDF texte et nombre, second code d'activité", async () => {
    const m = await lire("xer", "M");
    const ids = inventaire(m, null).map((c) => `${c.id} ${c.origine} ${c.type}`);
    expect(ids).toEqual(expect.arrayContaining(["udf:Lot (UDF) Champ utilisateur P6 (UDF) texte", "udf:Poids Champ utilisateur P6 (UDF) nombre", "code:Zone Code d'activité P6 texte"]));
  });

  it("XER à deux projets : le second se lit et se filtre", async () => {
    const f = fichier("filtre/M-2projets.xer");
    const projets = projetsDuXer(f);
    expect(projets.map((p) => p.code)).toEqual(["PROJECT", "PROJET-B"]);
    const b = await lirePlanning(f, undefined, { projetXer: projets[1].id });
    const lot = inventaire(b, null).find((c) => c.id === "code:Lot")!;
    expect(filtrer(b, lot, new Set(["Lot C"])).gardees).toBe(4);
  });
});

describe("filtre sans valeur retenue, champ absent", () => {
  it("rien n'est gardé ; un champ absent de la version est signalé", async () => {
    const m = await lire("xer", "M");
    const absent: ChampInventaire = { id: "texte9", titre: "Texte9", type: "texte", origine: "Champ personnalisé MS Project" };
    const f = filtrer(m, absent, new Set(["Lot A"]));
    expect([f.gardees, f.recapsGardees, f.planning.taches.length, f.champAbsent]).toEqual([0, 0, 0, true]);
    expect(f.liensCoupes).toEqual([]);
  });
});

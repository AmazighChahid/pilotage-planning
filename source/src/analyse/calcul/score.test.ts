// Essais du score de qualité (R-score) : pénalités des indicateurs hors seuil, plancher, classes, indicateurs non mesurés.
import { describe, expect, it } from "vitest";
import { jour, planning, type TacheDecrite } from "./essaisQualite";
import { mesurer, type Indicateur, type Indicateurs } from "./qualite";
import { noter } from "./score";

const DATES = { m: jour("2026-11-19 17:00"), m1: jour("2026-10-22 17:00") };
/** Les vingt-quatre indicateurs, tous conformes sauf ceux que l'essai met hors seuil ou déclare non mesurés. */
function indicateurs(horsSeuil: string[] = [], nonMesures: string[] = []): Indicateurs {
  const p = planning([{ cle: "A" }]);
  return mesurer(p, p, DATES, {}).map((i): Indicateur => ({ ...i, statut: horsSeuil.includes(i.cle) ? "alerte" : nonMesures.includes(i.cle) ? "nonMesure" : "conforme", horsSeuil: horsSeuil.includes(i.cle) }));
}

describe("score de qualité", () => {
  it("R-score : 100 moins les pénalités des indicateurs hors seuil, avec le détail des points", () => {
    expect(noter(indicateurs(), {})).toMatchObject({ valeur: 100, classe: "bon", penalites: [], texte: "100,0 / 100", detail: "Bon (≥ 80 / 100)" });
    const s = noter(indicateurs(["sansPredecesseur", "margeNegative", "bei"]), {});
    expect(s.valeur).toBe(75);
    expect(s.penalites).toEqual([{ cle: "sansPredecesseur", libelle: "Activités sans prédécesseur", points: 5 }, { cle: "margeNegative", libelle: "Marge totale négative", points: 10 }, { cle: "bei", libelle: "BEI (Baseline Execution Index, référence M-1)", points: 10 }]);
    expect([s.classe, s.texte, s.detail]).toEqual(["acceptable", "75,0 / 100", "Acceptable (65 à 80 / 100)"]);
  });
  it("R-score : vingt indicateurs notés, 125 points au plus ; le plancher est 0", () => {
    const tous = indicateurs().filter((i) => i.penalite > 0).map((i) => i.cle);
    expect(tous).toHaveLength(20);
    const s = noter(indicateurs(tous), {});
    expect([s.valeur, s.penalites.reduce((t, p) => t + p.points, 0), s.classe, s.detail]).toEqual([0, 125, "insuffisant", "Insuffisant (< 65 / 100)"]);
  });
  it("R-score : un indicateur hors score ne retire rien, même hors seuil", () => {
    expect(noter(indicateurs(["duesNonAchevees", "variationTaches"]), {}).valeur).toBe(100);
  });
  it("R-indicateur : un indicateur non mesuré ne retire rien ; il est cité et sort du maximum", () => {
    const s = noter(indicateurs(["sansRessource"], ["margeElevee", "margeNegative", "coherenceCritique"]), {});
    expect([s.valeur, s.nonMesures, s.maximum]).toEqual([95, ["margeElevee", "margeNegative", "coherenceCritique"], 105]);
    // Sans version de comparaison : la structure seule est notée.
    const sain = planning([{ cle: "A", champs: { ressources: "Équipe" } }]);
    const seul = noter(mesurer(sain, null, DATES, {}), {});
    expect(seul.nonMesures).toEqual(expect.arrayContaining(["bei", "adherence", "robustesse", "nouvelles", "supprimees", "retardJalons"]));
  });
  it("R-score : bon à partir de 80, acceptable à partir de 65 ; les bornes viennent des paramètres", () => {
    const de = (points: string[]) => noter(indicateurs(points), {}).classe;
    // 80 : quatre pénalités de 5 ; 75 puis 65 et 60 avec les pénalités de 10.
    expect(de(["sansPredecesseur", "sansSuccesseur", "leads", "lags"])).toBe("bon");
    expect(de(["sansPredecesseur", "sansSuccesseur", "leads", "lags", "liensFD"])).toBe("acceptable");
    expect(de(["sansPredecesseur", "bei", "adherence", "robustesse"])).toBe("acceptable");
    expect(de(["bei", "adherence", "robustesse", "retardJalons"])).toBe("insuffisant");
    const severe = noter(indicateurs(["sansPredecesseur"]), { "ecarts.scoreBon": 96, "ecarts.scoreAcceptable": 95 });
    expect([severe.classe, severe.detail]).toEqual(["acceptable", "Acceptable (95 à 96 / 100)"]);
  });
  it("R-score et R-seuils : la pénalité suit le même seuil que le statut", () => {
    const taches: TacheDecrite[] = [{ cle: "A", champs: { ressources: "Équipe" } }, { cle: "B", liens: ["A"] }];
    const p = planning(taches);
    expect(noter(mesurer(p, p, DATES, {}), {}).penalites.map((x) => x.cle)).toEqual(["sansPredecesseur", "sansSuccesseur", "sansRessource"]);
    const large = { "dcma.logique": 50, "dcma.sansRessource": 50 };
    expect(noter(mesurer(p, p, DATES, large), large).penalites).toEqual([]);
  });
});

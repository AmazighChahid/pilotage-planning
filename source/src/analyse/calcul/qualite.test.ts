// Essais des indicateurs de qualité et d'exécution : un essai par indicateur, puis les règles R-population, R-indicateur et R-seuils.
import { describe, expect, it } from "vitest";
import type { Parametres } from "../types";
import { jour, lien, planning, type TacheDecrite } from "./essaisQualite";
import { indicateur, mesurer, nonMesures, type CleIndicateur, type Indicateur } from "./qualite";

const DATES = { m: jour("2026-11-19 17:00"), m1: jour("2026-10-22 17:00") };
/** Indicateur d'un planning seul, à la date d'état de M. */
const seul = (cle: CleIndicateur, taches: TacheDecrite[], parametres: Parametres = {}): Indicateur => indicateur(mesurer(planning(taches), null, DATES, parametres), cle);
/** Indicateur d'un couple de versions. */
const couple = (cle: CleIndicateur, m: TacheDecrite[], m1: TacheDecrite[], parametres: Parametres = {}): Indicateur => indicateur(mesurer(planning(m), planning(m1), DATES, parametres), cle);
/** Fraction, valeur écrite, statut, dépassement et tâches en défaut d'un indicateur mesuré. */
const resume = (i: Indicateur) => [i.m?.numerateur, i.m?.denominateur, i.m?.texte, i.statut, i.horsSeuil, i.taches];

describe("indicateurs de structure", () => {
  it("sansPredecesseur : tâches sans prédécesseur, sur les tâches non récapitulatives (DCMA #1)", () => {
    const i = seul("sansPredecesseur", [{ cle: "A" }, { cle: "B", liens: ["A"] }, { cle: "C", liens: ["B"] }, { cle: "D" }]);
    expect(resume(i)).toEqual([2, 4, "50,0 %", "alerte", true, ["A", "D"]]);
    expect([i.libelle, i.famille, i.reference, i.seuil, i.penalite, i.format]).toEqual(["Activités sans prédécesseur", "logique", "DCMA #1", "≤ 5 %", 5, "part"]);
  });
  it("sansSuccesseur : successeurs déduits des prédécesseurs ; le lien d'une récapitulative donne un successeur à son prédécesseur", () => {
    const i = seul("sansSuccesseur", [{ cle: "A" }, { cle: "B", liens: ["A"] }, { cle: "C", liens: ["A"] }, { cle: "R", liens: ["C"] }, { cle: "X", niveau: 2 }]);
    expect(resume(i)).toEqual([2, 4, "50,0 %", "alerte", true, ["B", "X"]]);
  });
  const LIENS: TacheDecrite[] = [{ cle: "A" }, { cle: "B", liens: [lien("A", "FD", -2)] }, { cle: "C", liens: ["A", lien("B", "DD", 1)] }];
  it("leads : part des liens à décalage négatif ; avec un seuil nul, tout lead est en alerte (DCMA #2)", () => {
    const i = seul("leads", LIENS);
    expect(resume(i)).toEqual([1, 3, "33,3 %", "alerte", true, ["B"]]);
    expect(i.seuil).toBe("≤ 0 %");
    expect(seul("leads", [{ cle: "A" }, { cle: "B", liens: ["A"] }]).statut).toBe("conforme");
  });
  it("lags : part des liens dont le décalage dépasse le seuil de lag, 0 jour par défaut (DCMA #3)", () => {
    expect(resume(seul("lags", LIENS))).toEqual([1, 3, "33,3 %", "alerte", true, ["C"]]);
    expect(resume(seul("lags", LIENS, { "dcma.lagJours": 1 }))).toEqual([0, 3, "0,0 %", "conforme", false, []]);
  });
  it("liensFD : part des liens fin-début, à tenir au-dessus du seuil ; les tâches en défaut portent un lien d'un autre type (DCMA #4)", () => {
    const i = seul("liensFD", LIENS);
    expect(resume(i)).toEqual([2, 3, "66,7 %", "alerte", true, ["C"]]);
    expect(i.seuil).toBe("≥ 90 %");
    // Vigilance de 90 % du seuil au seuil : 9 liens fin-début sur 11 = 81,8 %.
    const onze: TacheDecrite[] = [{ cle: "A" }, ...Array.from({ length: 9 }, (_, n) => ({ cle: `F${n}`, liens: ["A"] })), { cle: "G", liens: [lien("A", "DD"), lien("F0", "FF")] }];
    expect(resume(seul("liensFD", onze)).slice(0, 5)).toEqual([9, 11, "81,8 %", "vigilance", true]);
    expect(seul("liensFD", [{ cle: "A" }, { cle: "B", liens: ["A"] }]).statut).toBe("conforme");
  });
  it("contraintesDures : doit commencer le, doit finir le, début ou fin impératifs (DCMA #5)", () => {
    const i = seul("contraintesDures", [{ cle: "A", champs: { contrainte: "Doit commencer le" } }, { cle: "B", champs: { contrainte: "Fin au plus tard le" } }, { cle: "C", champs: { contrainte: "Fin impérative le" } }, { cle: "D" }]);
    expect(resume(i)).toEqual([2, 4, "50,0 %", "alerte", true, ["A", "C"]]);
  });
  const MARGES: TacheDecrite[] = [{ cle: "A", champs: { margeTotale: 50 } }, { cle: "B", champs: { margeTotale: 44 } }, { cle: "C", champs: { margeTotale: -1 } }, { cle: "D" }];
  it("margeElevee : marge totale au-delà du seuil en jours, sur toutes les tâches non récapitulatives (DCMA #6)", () => {
    expect(resume(seul("margeElevee", MARGES))).toEqual([1, 4, "25,0 %", "alerte", true, ["A"]]);
    expect(resume(seul("margeElevee", MARGES, { "dcma.margeElevee": 40, "dcma.margeEleveePart": 50 }))).toEqual([2, 4, "50,0 %", "conforme", false, ["A", "B"]]);
  });
  it("margeNegative : marge totale inférieure à zéro, zéro attendu ; 10 points de pénalité (DCMA #7)", () => {
    const i = seul("margeNegative", MARGES);
    expect(resume(i)).toEqual([1, 4, "25,0 %", "alerte", true, ["C"]]);
    expect([i.seuil, i.penalite]).toEqual(["= 0 %", 10]);
  });
  it("coherenceCritique : tâches non terminées dont le critique contredit la marge ; une tâche terminée ou sans marge n'est pas jugée (DCMA #12)", () => {
    const taches: TacheDecrite[] = [
      { cle: "A", champs: { critique: true, margeTotale: 3 } }, { cle: "B", champs: { critique: false, margeTotale: 0 } }, { cle: "C", champs: { critique: true, margeTotale: 0 } }, { cle: "D", champs: { critique: false, margeTotale: 5 } },
      { cle: "E", avancement: 100, champs: { critique: false, margeTotale: 0 } }, { cle: "F", champs: { critique: false } },
    ];
    expect(resume(seul("coherenceCritique", taches))).toEqual([2, 4, "50,0 %", "alerte", true, ["A", "B"]]);
    // Critique déduit de la marge (planning .mpp) : rien à confronter.
    const deduit = seul("coherenceCritique", [{ cle: "A", champs: { margeTotale: 0 } }]);
    expect([deduit.statut, deduit.motif]).toEqual(["nonMesure", "Le planning ne donne pas l'indicateur critique."]);
  });
  it("critiques : part de tâches critiques, attendue dans une fourchette ; hors fourchette : vigilance, jamais alerte", () => {
    const taches = (critiques: number): TacheDecrite[] => Array.from({ length: 10 }, (_, n) => ({ cle: `T${n}`, champs: { critique: n < critiques } }));
    const i = seul("critiques", taches(2));
    expect(resume(i)).toEqual([2, 10, "20,0 %", "conforme", false, ["T0", "T1"]]);
    expect([i.seuil, i.reference]).toEqual(["10 % à 40 %", "Indicatif"]);
    expect([seul("critiques", taches(1)).statut, seul("critiques", taches(4)).statut]).toEqual(["conforme", "conforme"]);
    expect([seul("critiques", taches(0)).statut, seul("critiques", taches(9)).statut, seul("critiques", taches(9)).horsSeuil]).toEqual(["vigilance", "vigilance", true]);
    // Sans indicateur critique, il se déduit de la marge.
    expect(resume(seul("critiques", [{ cle: "A", champs: { margeTotale: 0 } }, { cle: "B", champs: { margeTotale: 4 } }])).slice(0, 2)).toEqual([1, 2]);
  });
  it("dureesLongues : durée au-delà du seuil en jours ; la part tolérée est un paramètre (DCMA #8)", () => {
    const taches: TacheDecrite[] = [{ cle: "A", champs: { dureePrevue: 45 } }, { cle: "B", champs: { dureePrevue: 44 } }, { cle: "C", champs: { dureePrevue: 10 } }, { cle: "D" }];
    expect(resume(seul("dureesLongues", taches))).toEqual([1, 4, "25,0 %", "alerte", true, ["A"]]);
    const large = seul("dureesLongues", taches, { "dcma.dureesLongues": 25 });
    expect([large.statut, large.horsSeuil, large.seuil]).toEqual(["conforme", false, "≤ 25 %"]);
    expect(seul("dureesLongues", taches, { "dcma.dureeLongue": 9 }).taches).toEqual(["A", "B", "C"]);
  });
  it("datesInvalides : six anomalies, une tâche comptée une fois, à la date d'état et à son heure (DCMA #9)", () => {
    const reel = (debut: string | null, fin: string | null) => ({ debutReel: debut === null ? null : jour(debut), finReel: fin === null ? null : jour(fin) });
    const taches: TacheDecrite[] = [
      { cle: "debutFutur", avancement: 10, champs: reel("2026-11-19 17:30", null) },
      { cle: "finFuture", avancement: 100, champs: reel("2026-11-02", "2026-11-20") },
      { cle: "sansDebut", avancement: 10, champs: reel(null, null) },
      { cle: "sansFin", avancement: 100, champs: reel("2026-11-02", null) },
      { cle: "finAvant100", avancement: 80, champs: reel("2026-11-02", "2026-11-10") },
      { cle: "plusDe100", avancement: 120, champs: reel("2026-11-02", "2026-11-10") },
      { cle: "deuxAnomalies", avancement: 100, champs: reel(null, null) },
      { cle: "saine", avancement: 100, champs: reel("2026-11-02", "2026-11-19 17:00") },
      { cle: "nonCommencee" },
    ];
    const i = seul("datesInvalides", taches);
    expect(resume(i)).toEqual([7, 9, "77,8 %", "alerte", true, ["debutFutur", "finFuture", "sansDebut", "sansFin", "finAvant100", "plusDe100", "deuxAnomalies"]]);
    expect(i.seuil).toBe("= 0 %");
    const sansDate = indicateur(mesurer(planning(taches), null, { m: null, m1: null }, {}), "datesInvalides");
    expect([sansDate.statut, sansDate.motif, sansDate.m]).toEqual(["nonMesure", "Date d'état absente.", null]);
  });
  it("demarragesManquants : parmi les tâches dont le début est passé à la date d'état, celles sans avancement ni début réel", () => {
    const taches: TacheDecrite[] = [
      { cle: "A", debut: "2026-11-10" }, { cle: "B", debut: "2026-11-10", avancement: 20, champs: { debutReel: jour("2026-11-10") } }, { cle: "C", debut: "2026-11-19 17:00", champs: { debutReel: jour("2026-11-19") } },
      { cle: "D", debut: "2026-11-19 17:30" }, { cle: "E" },
    ];
    expect(resume(seul("demarragesManquants", taches))).toEqual([1, 3, "33,3 %", "alerte", true, ["A"]]);
    const aucune = seul("demarragesManquants", [{ cle: "D", debut: "2026-12-01" }]);
    expect([aucune.statut, aucune.motif]).toEqual(["nonMesure", "Aucune activité dont le début est passé à la date d'état."]);
  });
  it("sansRessource : tâches sans ressource affectée, zéro attendu (DCMA #10)", () => {
    const i = seul("sansRessource", [{ cle: "A", champs: { ressources: "Équipe" } }, { cle: "B" }, { cle: "C", champs: { ressources: "Équipe; Grue" } }]);
    expect(resume(i)).toEqual([1, 3, "33,3 %", "alerte", true, ["B"]]);
    expect(i.seuil).toBe("= 0 %");
  });
});

describe("indicateurs d'exécution", () => {
  // Date d'état de M : jeudi 19 novembre 2026 à 17 h.
  const M1: TacheDecrite[] = [{ cle: "R", fin: "2026-11-01" }, { cle: "A", niveau: 2, fin: "2026-11-10" }, { cle: "B", niveau: 2, fin: "2026-11-18" }, { cle: "C", niveau: 2, fin: "2026-11-19 18:00" }, { cle: "D", niveau: 2, fin: "2026-11-05" }];
  const M: TacheDecrite[] = [{ cle: "R", fin: "2026-11-01" }, { cle: "A", niveau: 2, fin: "2026-11-10", avancement: 100 }, { cle: "B", niveau: 2, fin: "2026-11-25", avancement: 60 }, { cle: "C", niveau: 2, fin: "2026-11-19 18:00" }];
  it("duesNonAchevees : tâches que M-1 prévoyait finies à la date d'état de M et qui ne le sont pas ; une tâche due supprimée compte ; hors score (DCMA #11)", () => {
    const i = couple("duesNonAchevees", M, M1);
    expect(resume(i)).toEqual([2, 3, "66,7 %", "alerte", true, ["B"]]);
    expect([i.seuil, i.penalite, i.m1]).toEqual(["≤ 5 %", 0, null]);
    expect(couple("duesNonAchevees", M, M1, { "dcma.duesNonAchevees": 70 }).statut).toBe("conforme");
  });
  it("bei : part des tâches dues qui sont achevées dans M, la référence étant M-1 (DCMA #14)", () => {
    const i = couple("bei", M, M1);
    expect(resume(i)).toEqual([1, 3, "0,33", "alerte", true, ["B"]]);
    expect([i.seuil, i.penalite, i.format, i.favorable]).toEqual(["≥ 0,90", 10, "ratio", "hausse"]);
    const sansDue = couple("bei", [{ cle: "A", fin: "2026-12-10" }], [{ cle: "A", fin: "2026-12-10" }]);
    expect([sansDue.statut, sansDue.motif]).toEqual(["nonMesure", "Aucune activité due à la date d'état de M."]);
  });
  it("adherence : démarrages faits dans la fenêtre autour du début prévu par M-1, parmi ceux que M-1 prévoyait avant la date d'état de M", () => {
    const debut = (prevu: string, reel: string | null, cle: string): TacheDecrite => ({ cle, debut: reel ?? prevu, champs: { debutReel: reel === null ? null : jour(reel) } });
    const m1: TacheDecrite[] = [debut("2026-11-02", null, "A"), debut("2026-11-02", null, "B"), debut("2026-11-09", null, "C"), debut("2026-11-23", null, "D"), debut("2026-11-09", null, "E"), { cle: "F", debut: "2026-11-02" }, { cle: "F1", niveau: 2 }];
    // B : le début courant de M est son début réel, hors fenêtre du début prévu par M-1. F : récapitulative dans M-1, tâche dans M.
    const m: TacheDecrite[] = [debut("2026-11-02", "2026-11-04", "A"), debut("2026-11-02", "2026-11-12", "B"), debut("2026-11-16", null, "C"), debut("2026-11-23", null, "D"), debut("2026-11-09", "2026-11-02", "E"), debut("2026-11-02", "2026-11-03", "F"), debut("2026-11-02", "2026-11-02", "N")];
    const i = couple("adherence", m, m1);
    expect(resume(i)).toEqual([3, 5, "60,0 %", "alerte", true, ["B", "C"]]);
    expect(i.seuil).toBe("≥ 80 %");
    expect(resume(couple("adherence", m, m1, { "aace.fenetre": 8 })).slice(0, 2)).toEqual([4, 5]);
  });
  it("cpli et spi : présents, non calculés, sans statut ni pénalité", () => {
    const liste = mesurer(planning(M), planning(M1), DATES, {});
    expect(["cpli", "spi"].map((cle) => { const i = indicateur(liste, cle as CleIndicateur); return [i.libelle, i.reference, i.statut, i.motif, i.m, i.seuil, i.penalite, i.horsSeuil]; })).toEqual([
      ["CPLI (Critical Path Length Index)", "DCMA #13", "nonMesure", "Non calculé : méthode à valider.", null, "—", 0, false],
      ["SPI (Schedule Performance Index)", "EVM", "nonMesure", "Non calculé : données de valeur acquise requises.", null, "—", 0, false],
    ]);
  });
});

describe("indicateurs d'évolution", () => {
  it("robustesse : part des tâches communes dont la fin n'a pas reculé ; une avance compte comme robuste, un jour de recul la rompt", () => {
    const m1: TacheDecrite[] = [{ cle: "A", fin: "2026-12-10" }, { cle: "B", fin: "2026-12-10" }, { cle: "C", fin: "2026-12-10" }, { cle: "S", fin: "2026-12-10" }, { cle: "E" }];
    const m: TacheDecrite[] = [{ cle: "A", fin: "2026-12-10" }, { cle: "B", fin: "2026-12-11" }, { cle: "C", fin: "2026-12-07" }, { cle: "N", fin: "2026-12-10" }, { cle: "E" }];
    const i = couple("robustesse", m, m1);
    expect(resume(i)).toEqual([2, 3, "66,7 %", "alerte", true, ["B"]]);
    expect([i.seuil, i.penalite]).toEqual(["≥ 90 %", 10]);
  });
  const quatre = (cles: string[]): TacheDecrite[] => cles.map((cle) => ({ cle }));
  it("nouvelles : part des tâches de M absentes de M-1", () => {
    const i = couple("nouvelles", quatre(["A", "B", "C", "N"]), quatre(["A", "B", "C", "S"]));
    expect(resume(i)).toEqual([1, 4, "25,0 %", "alerte", true, ["N"]]);
    expect(i.seuil).toBe("≤ 10 %");
  });
  it("supprimees : part des tâches de M-1 absentes de M ; elles ne sont plus dans M, aucune à montrer", () => {
    const i = couple("supprimees", quatre(["A", "B", "C", "N"]), quatre(["A", "B", "C", "S"]));
    expect(resume(i)).toEqual([1, 4, "25,0 %", "alerte", true, []]);
    expect(i.seuil).toBe("≤ 5 %");
  });
  it("retardJalons : retard moyen des seuls jalons glissés ; aucun glissement : conforme, jusqu'au seuil : vigilance sans pénalité, au-delà : alerte", () => {
    const jalon = (cle: string, date: string): TacheDecrite => ({ cle, jalon: true, debut: date, fin: date });
    const m1 = [jalon("J1", "2026-12-10"), jalon("J2", "2026-12-10"), jalon("J3", "2026-12-10")];
    const m = [jalon("J1", "2026-12-14"), jalon("J2", "2026-12-18"), jalon("J3", "2026-12-10"), jalon("J4", "2026-12-25")];
    const i = couple("retardJalons", m, m1);
    expect([i.m?.valeur, i.m?.numerateur, i.m?.denominateur, i.m?.texte, i.statut, i.horsSeuil, i.taches, i.seuil]).toEqual([4, 2, 3, "4,0 j (2 / 3 jalons)", "vigilance", false, ["J1", "J2"], "≤ 10 j"]);
    const severe = couple("retardJalons", m, m1, { "aace.jalons": 3 });
    expect([severe.statut, severe.horsSeuil]).toEqual(["alerte", true]);
    expect(resume(couple("retardJalons", m1, m1)).slice(2, 5)).toEqual(["0,0 j (0 / 3 jalons)", "conforme", false]);
    expect(couple("retardJalons", [{ cle: "A" }], [{ cle: "A" }]).motif).toBe("Aucun jalon commun aux deux versions.");
  });
  it("variationTaches : nombre de tâches de M-1 et de M ; au-delà de la variation tolérée : vigilance, hors score", () => {
    const taches = (n: number): TacheDecrite[] => Array.from({ length: n }, (_, k) => ({ cle: `T${k}` }));
    const i = couple("variationTaches", taches(12), taches(10));
    expect([i.m1?.texte, i.m?.texte, i.m?.numerateur, i.m?.denominateur, i.statut, i.seuil, i.penalite, i.format]).toEqual(["10", "12", 2, 10, "vigilance", "stable à ± 10 %", 0, "nombre"]);
    expect([couple("variationTaches", taches(11), taches(10)).statut, couple("variationTaches", taches(9), taches(10)).statut, couple("variationTaches", taches(8), taches(10)).statut]).toEqual(["conforme", "conforme", "vigilance"]);
    expect(couple("variationTaches", taches(12), taches(10), { "ecarts.variationTaches": 20 }).statut).toBe("conforme");
  });
});

describe("règles des indicateurs", () => {
  it("R-population : récapitulatives et niveaux d'effort sont hors des ratios, et leurs liens hors du compte des liens", () => {
    const taches: TacheDecrite[] = [{ cle: "R", liens: [lien("X", "DD", -1)] }, { cle: "A", niveau: 2 }, { cle: "B", niveau: 2, liens: ["A"] }, { cle: "L", champs: { typeActivite: "loe" }, liens: [lien("A", "FF", 3)] }];
    const liste = mesurer(planning(taches), null, DATES, {});
    expect(["sansPredecesseur", "sansSuccesseur", "sansRessource", "contraintesDures"].map((cle) => indicateur(liste, cle as CleIndicateur).m?.denominateur)).toEqual([2, 2, 2, 2]);
    expect(["leads", "lags", "liensFD"].map((cle) => indicateur(liste, cle as CleIndicateur).m?.denominateur)).toEqual([1, 1, 1]);
    // A a un successeur dans le niveau d'effort L et dans B.
    expect(indicateur(liste, "sansSuccesseur").taches).toEqual(["B"]);
  });
  it("R-indicateur : un indicateur sans donnée est non mesuré, sans statut ni pénalité, avec sa raison", () => {
    const vide = mesurer(planning([{ cle: "R" }, { cle: "L", niveau: 2, champs: { typeActivite: "loe" } }]), null, DATES, {});
    expect(nonMesures(vide)).toHaveLength(24);
    expect(indicateur(vide, "sansPredecesseur")).toMatchObject({ statut: "nonMesure", motif: "Aucune activité non récapitulative.", m: null, horsSeuil: false, taches: [] });
    const sansLien = mesurer(planning([{ cle: "A" }, { cle: "B" }]), null, DATES, {});
    expect(["leads", "lags", "liensFD"].map((cle) => indicateur(sansLien, cle as CleIndicateur).motif)).toEqual(Array(3).fill("Aucun lien entre les activités."));
    expect(["margeElevee", "margeNegative", "coherenceCritique"].map((cle) => indicateur(sansLien, cle as CleIndicateur).motif)).toEqual(Array(3).fill("Marge totale absente du planning."));
    expect(indicateur(sansLien, "critiques").motif).toBe("Le planning ne donne ni l'indicateur critique ni la marge totale.");
  });
  it("R-indicateur : sans version de comparaison, l'exécution et l'évolution ne sont pas mesurées ; la structure l'est", () => {
    const liste = mesurer(planning([{ cle: "A" }, { cle: "B", liens: ["A"] }]), null, DATES, {});
    const sansM1 = liste.filter((i) => i.motif === "Version de comparaison absente.").map((i) => i.cle);
    expect(sansM1).toEqual(["duesNonAchevees", "bei", "adherence", "robustesse", "nouvelles", "supprimees", "retardJalons", "variationTaches"]);
    expect(indicateur(liste, "sansPredecesseur").statut).toBe("alerte");
    expect(liste.every((i) => i.m1 === null)).toBe(true);
  });
  it("les indicateurs de structure donnent la valeur de M-1, mesurée à la date d'état de M-1 ; l'exécution et l'évolution n'en ont pas", () => {
    const m1 = planning([{ cle: "A", avancement: 100, champs: { debutReel: jour("2026-10-01"), finReel: jour("2026-10-30") } }, { cle: "B", liens: ["A"] }]);
    const m = planning([{ cle: "A", avancement: 100, champs: { debutReel: jour("2026-10-01"), finReel: jour("2026-10-30") } }, { cle: "B", liens: ["A"] }, { cle: "C", liens: ["B"] }, { cle: "D", liens: ["C"] }]);
    const liste = mesurer(m, m1, DATES, {});
    // La fin réelle du 30 octobre est après la date d'état de M-1 (22 octobre), avant celle de M.
    expect([indicateur(liste, "datesInvalides").m1?.texte, indicateur(liste, "datesInvalides").m?.texte]).toEqual(["50,0 %", "0,0 %"]);
    expect([indicateur(liste, "sansPredecesseur").m1?.texte, indicateur(liste, "sansPredecesseur").m?.texte]).toEqual(["50,0 %", "25,0 %"]);
    expect(["bei", "adherence", "robustesse", "nouvelles", "supprimees", "retardJalons"].map((cle) => indicateur(liste, cle as CleIndicateur).m1)).toEqual(Array(6).fill(null));
  });
  it("R-seuils : seuil affiché, statut et dépassement lisent le même paramètre, y compris pour les ressources et la marge négative", () => {
    const taches: TacheDecrite[] = [{ cle: "A", champs: { ressources: "Équipe", margeTotale: -1 } }, { cle: "B", champs: { margeTotale: 2 } }, { cle: "C", champs: { ressources: "Équipe", margeTotale: 2 } }];
    for (const cle of ["sansRessource", "margeNegative"] as const) {
      const parametre = cle === "sansRessource" ? "dcma.sansRessource" : "dcma.margeNegative";
      const strict = seul(cle, taches);
      const large = seul(cle, taches, { [parametre]: 40 });
      expect([strict.seuil, strict.statut, strict.horsSeuil]).toEqual(["= 0 %", "alerte", true]);
      expect([large.seuil, large.statut, large.horsSeuil]).toEqual(["≤ 40 %", "conforme", false]);
    }
    expect(seul("sansPredecesseur", taches, { "dcma.logique": 12.5 }).seuil).toBe("≤ 12,5 %");
  });
  it("R-seuils : seuil maximal, vigilance jusqu'à 1,5 fois le seuil ; seuil à tolérance, vigilance jusqu'à 5 points au-dessus ; seuil minimal, vigilance jusqu'à sa part tolérée", () => {
    // Une tâche sur quatre sans prédécesseur... et sans ressource : 25 %.
    const taches: TacheDecrite[] = [{ cle: "A" }, { cle: "B", liens: ["A"], champs: { ressources: "Équipe" } }, { cle: "C", liens: ["B"], champs: { ressources: "Équipe" } }, { cle: "D", liens: ["C"], champs: { ressources: "Équipe" } }];
    const statuts = (cle: CleIndicateur, parametre: string, seuils: number[]) => seuils.map((s) => seul(cle, taches, { [parametre]: s }).statut);
    expect(statuts("sansPredecesseur", "dcma.logique", [25, 17, 16])).toEqual(["conforme", "vigilance", "alerte"]);
    expect(statuts("sansRessource", "dcma.sansRessource", [25, 20, 19])).toEqual(["conforme", "vigilance", "alerte"]);
    // Trois liens fin-début sur trois ; adhérence et BEI se jugent de même sur leur part tolérée.
    expect(statuts("liensFD", "dcma.liensFD", [100])).toEqual(["conforme"]);
    const bei = (seuil: number) => couple("bei", [{ cle: "A", avancement: 100 }, { cle: "B", avancement: 100 }, { cle: "C", avancement: 100 }, { cle: "D" }], ["A", "B", "C", "D"].map((cle) => ({ cle, fin: "2026-11-10" })), { "aace.bei": seuil }).statut;
    expect([bei(0.75), bei(0.78), bei(0.8)]).toEqual(["conforme", "vigilance", "alerte"]);
  });
  it("vingt-quatre indicateurs, rangés par famille, chacun avec sa référence, son seuil et son commentaire", () => {
    const liste = mesurer(planning([{ cle: "A" }]), planning([{ cle: "A" }]), DATES, {});
    expect(liste.map((i) => `${i.famille}:${i.cle}`)).toEqual([
      "logique:sansPredecesseur", "logique:sansSuccesseur", "logique:leads", "logique:lags", "logique:liensFD", "contraintes:contraintesDures", "marges:margeElevee", "marges:margeNegative", "marges:coherenceCritique", "marges:critiques",
      "durees:dureesLongues", "dates:datesInvalides", "dates:demarragesManquants", "ressources:sansRessource", "execution:duesNonAchevees", "execution:cpli", "execution:bei", "execution:adherence", "execution:spi",
      "evolution:robustesse", "evolution:nouvelles", "evolution:supprimees", "evolution:retardJalons", "evolution:variationTaches",
    ]);
    expect(liste.every((i) => i.libelle && i.reference && i.seuil && i.commentaire)).toBe(true);
    expect(liste.reduce((s, i) => s + i.penalite, 0)).toBe(125);
    expect(() => indicateur(liste.slice(1), "sansPredecesseur")).toThrow("Indicateur absent de la liste : « sansPredecesseur ».");
  });
});

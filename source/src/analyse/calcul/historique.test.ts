// Essais de l'historique et de la tendance (R-historique) : une ligne par couple de versions consécutives, calculée ; tendance contre le couple précédent.
import { describe, expect, it } from "vitest";
import type { LigneHistorique, VersionPlanning } from "../types";
import { comparer } from "./comparaison";
import { jour, planning, type TacheDecrite } from "./essaisQualite";
import { CLE_SCORE, cleCompteur, historique, ligneHistorique, lignePrecedente, periodeVersions, tendances } from "./historique";
import { indicateur, mesurer, type Indicateurs } from "./qualite";
import { noter } from "./score";

const DATES = { m: jour("2026-11-19 17:00"), m1: jour("2026-10-22 17:00") };

describe("historique et tendance", () => {
  const version = (id: string, dateEtat: string | null, taches: TacheDecrite[]): VersionPlanning => ({ id, libelle: id, dateEtat: dateEtat === null ? null : jour(dateEtat), ajoutee: 0, planning: planning(taches) });
  const septembre = version("v9", "2026-09-24 17:00", [{ cle: "A", champs: { ressources: "Équipe" } }, { cle: "B", liens: ["A"], champs: { ressources: "Équipe" } }]);
  const octobre = version("v10", "2026-10-22 17:00", [{ cle: "A", champs: { ressources: "Équipe" } }, { cle: "B", liens: ["A"], champs: { ressources: "Équipe" } }, { cle: "C", liens: ["B"], champs: { ressources: "Équipe" } }]);
  const novembre = version("v11", "2026-11-19 17:00", [{ cle: "A", champs: { ressources: "Équipe" } }, { cle: "B", liens: ["A"], champs: { ressources: "Équipe" } }, { cle: "C", liens: ["B"] }, { cle: "D" }]);
  /** Ligne d'historique du couple (M, M-1), calculée à l'instant donné. */
  function analyse(m: VersionPlanning, m1: VersionPlanning | null, calculee: number): { ligne: LigneHistorique; liste: Indicateurs } {
    const liste = mesurer(m.planning, m1?.planning ?? null, { m: m.dateEtat, m1: m1?.dateEtat ?? null }, {});
    return { ligne: ligneHistorique(m, m1, liste, noter(liste, {}), m1 ? comparer(m.planning, m1.planning, {}) : null, calculee), liste };
  }

  it("R-historique : une ligne porte le couple, sa période, son instant de calcul, le score, la valeur de M de chaque indicateur et les compteurs", () => {
    const { ligne, liste } = analyse(novembre, octobre, 1000);
    expect([ligne.m, ligne.m1, ligne.periode, ligne.calculee]).toEqual(["v11", "v10", "oct. 2026 / nov. 2026", 1000]);
    expect(ligne.valeurs[CLE_SCORE]).toBe(noter(liste, {}).valeur);
    for (const i of liste) expect(ligne.valeurs[i.cle]).toBe(i.m?.valeur ?? null);
    expect([ligne.valeurs.sansPredecesseur, ligne.valeurs.cpli, ligne.valeurs[cleCompteur("tachesM")], ligne.valeurs[cleCompteur("nouvelles")]]).toEqual([0.5, null, 4, 1]);
    expect(Object.keys(ligne.valeurs)).toHaveLength(1 + 24 + 8);
  });
  it("R-historique : sans version de comparaison, la période est le mois de M ; sans date d'état, elle est vide", () => {
    expect(analyse(novembre, null, 0).ligne).toMatchObject({ m1: null, periode: "nov. 2026" });
    expect([periodeVersions(null, null), periodeVersions(jour("2026-10-22"), null)]).toEqual(["", ""]);
  });
  it("R-historique : une ligne par couple de versions consécutives, dans l'ordre des dates d'état ; une version sans date d'état n'y figure pas", () => {
    const sansDate = version("v0", null, [{ cle: "A" }]);
    const lignes = historique([novembre, sansDate, septembre, octobre], {}, 7);
    expect(lignes.map((l) => [l.m, l.m1, l.calculee])).toEqual([["v10", "v9", 7], ["v11", "v10", 7]]);
    expect(lignes[1]).toEqual(analyse(novembre, octobre, 7).ligne);
    expect(historique([novembre], {}, 7)).toEqual([]);
  });
  it("R-historique : la tendance compare au couple précédent, celui dont M est le M-1 de la ligne", () => {
    const a = analyse(octobre, septembre, 1).ligne;
    const { ligne: b, liste } = analyse(novembre, octobre, 2);
    // Un autre couple de la même version M ne change pas la référence.
    const lignes = [a, b, analyse(novembre, septembre, 5).ligne];
    expect(lignePrecedente(lignes, b)).toBe(a);
    const t = tendances(lignes, b, liste);
    // Sans prédécesseur : 1 tâche sur 3 en octobre, 2 sur 4 en novembre.
    expect(t.sansPredecesseur).toEqual({ precedent: 1 / 3, ecart: 0.5 - 1 / 3, sens: "hausse", favorable: false, texte: "+16,7 pts" });
    expect(lignePrecedente(lignes, a)).toBeNull();
    expect(lignePrecedente([a, b], analyse(novembre, null, 9).ligne)).toBeNull();
  });
  it("R-historique : une tendance pour chaque valeur de la ligne, score, indicateurs et compteurs ; sans valeur des deux côtés, pas d'écart", () => {
    const a = analyse(octobre, septembre, 1).ligne;
    const { ligne: b, liste } = analyse(novembre, octobre, 2);
    const t = tendances([a, b], b, liste);
    expect(Object.keys(t).sort()).toEqual(Object.keys(b.valeurs).sort());
    expect(t.cpli).toEqual({ precedent: null, ecart: null, sens: null, favorable: null, texte: "—" });
    expect(t[CLE_SCORE]).toMatchObject({ precedent: a.valeurs[CLE_SCORE], sens: "baisse", favorable: false });
    expect(t[CLE_SCORE].texte).toBe(`-${(a.valeurs[CLE_SCORE]! - b.valeurs[CLE_SCORE]!).toFixed(1).replace(".", ",")} pts`);
    expect(t[cleCompteur("tachesM")]).toEqual({ precedent: 3, ecart: 1, sens: "hausse", favorable: null, texte: "+1" });
    expect(t.liensFD).toMatchObject({ ecart: 0, sens: "stable", favorable: null, texte: "+0,0 pts" });
    // Sans couple précédent : aucune tendance.
    expect(Object.values(tendances([b], b, liste)).every((x) => x.ecart === null && x.texte === "—")).toBe(true);
  });
  it("R-historique : le sens favorable suit l'indicateur, une hausse pour un minimum, une baisse pour un maximum ; écart en clair selon la nature de la valeur", () => {
    const liste = mesurer(novembre.planning, octobre.planning, DATES, {});
    const ligne = (valeurs: Record<string, number | null>, m: string, m1: string | null): LigneHistorique => ({ m, m1, periode: "", calculee: 0, valeurs });
    const avant = ligne({ bei: 0.8, sansPredecesseur: 0.2, retardJalons: 4, variationTaches: 30 }, "v10", "v9");
    const apres = ligne({ bei: 0.85, sansPredecesseur: 0.1, retardJalons: 5.5, variationTaches: 28 }, "v11", "v10");
    const t = tendances([avant, apres], apres, liste);
    expect([t.bei.favorable, t.bei.texte]).toEqual([true, "+0,05"]);
    expect([t.sansPredecesseur.favorable, t.sansPredecesseur.texte]).toEqual([true, "-10,0 pts"]);
    expect([t.retardJalons.favorable, t.retardJalons.texte]).toEqual([false, "+1,5 j"]);
    expect([t.variationTaches.favorable, t.variationTaches.texte]).toEqual([null, "-2"]);
    expect(indicateur(liste, "bei").favorable).toBe("hausse");
  });
});

// Essais du contenu du rapport A4 (A64) : identification, période, six tuiles, dix-huit indicateurs, note et pied.
import { describe, expect, it } from "vitest";
import type { PlanningLu } from "../../types";
import { comparer } from "./comparaison";
import { jour, planning } from "./essaisQualite";
import { mesurer } from "./qualite";
import { contenuRapport, type ContenuRapport } from "./rapport";
import { noter } from "./score";

const DATES = { m: jour("2026-11-19 17:00"), m1: jour("2026-10-22 17:00") };
const PROJET = { nom: "Usine de Roye", responsable: "J. Martin" };
const M1 = planning([{ cle: "A", fin: "2026-11-10", avancement: 100, champs: { ressources: "Équipe", debutReel: jour("2026-11-02"), finReel: jour("2026-11-10") } }, { cle: "B", fin: "2026-12-10", liens: ["A"], champs: { ressources: "Équipe" } }, { cle: "J", jalon: true, debut: "2026-12-10", fin: "2026-12-10", liens: ["B"], champs: { ressources: "Équipe" } }]);
const M = planning([{ cle: "A", fin: "2026-11-10", avancement: 100, champs: { ressources: "Équipe", debutReel: jour("2026-11-02"), finReel: jour("2026-11-10") } }, { cle: "B", fin: "2026-12-18", liens: ["A"], champs: { ressources: "Équipe" } }, { cle: "J", jalon: true, debut: "2026-12-18", fin: "2026-12-18", liens: ["B"], champs: { ressources: "Équipe" } }, { cle: "N", liens: ["B"] }]);

function rapport(m: PlanningLu, m1: PlanningLu | null): ContenuRapport {
  const indicateurs = mesurer(m, m1, DATES, {});
  return contenuRapport({ projet: PROJET, m, dates: m1 ? DATES : { m: DATES.m, m1: null }, comparaison: m1 ? comparer(m, m1, {}) : null, indicateurs, score: noter(indicateurs, {}), parametres: {}, dateRapport: jour("2026-11-20 10:30") });
}

describe("contenu du rapport", () => {
  const r = rapport(M, M1);
  it("A64 : identification, avec la période déduite des deux dates d'état", () => {
    expect(r.identification).toEqual([
      { libelle: "Projet", valeur: "Usine de Roye" }, { libelle: "Période", valeur: "oct. 2026 / nov. 2026" }, { libelle: "Date d'état M-1", valeur: "22/10/2026 17:00" },
      { libelle: "Date d'état M", valeur: "19/11/2026 17:00" }, { libelle: "Responsable planning", valeur: "J. Martin" }, { libelle: "Date du rapport", valeur: "20/11/2026" },
    ]);
    expect([r.titre, r.sousTitre]).toEqual(["Rapport mensuel d'analyse de planning", "Revue de mise à jour mensuelle M-1 / M (AACE 53R-06) avec contrôles qualité DCMA"]);
  });
  it("A64 : six tuiles, chacune avec sa valeur, son détail et le statut qui la colore", () => {
    const score = noter(mesurer(M, M1, DATES, {}), {});
    expect(r.tuiles).toEqual([
      { cle: "score", libelle: "Score qualité", valeur: score.texte, detail: score.detail, statut: { bon: "conforme", acceptable: "vigilance", insuffisant: "alerte" }[score.classe] },
      { cle: "tendance", libelle: "Tendance", valeur: "Dérive", detail: "2 glissées / 0 avancées (> 5 j ouvrés)", statut: "vigilance" },
      { cle: "taches", libelle: "Activités (M)", valeur: "4", detail: "M-1 : 3 (écart +1)", statut: null },
      { cle: "nouvelles", libelle: "Nouvelles activités", valeur: "1", detail: "25,0 % du planning M (seuil ≤ 10 %)", statut: "alerte" },
      { cle: "supprimees", libelle: "Activités supprimées", valeur: "0", detail: "0,0 % du planning M-1 (seuil ≤ 5 %)", statut: "conforme" },
      { cle: "jalons", libelle: "Jalons glissés", valeur: "1 / 1", detail: "retard moyen 6,0 j ouvrés (seuil ≤ 10 j)", statut: "vigilance" },
    ]);
  });
  it("A64 : tendance stable quand les tâches glissées ne dépassent pas les avancées ; aucun jalon glissé", () => {
    const stable = rapport(M1, M);
    expect(stable.tuiles[1]).toEqual({ cle: "tendance", libelle: "Tendance", valeur: "Stable", detail: "0 glissées / 2 avancées (> 5 j ouvrés)", statut: "conforme" });
    expect(stable.tuiles[5]).toMatchObject({ valeur: "0 / 1", detail: "aucun jalon glissé", statut: "conforme" });
  });
  it("A64 : dix-huit indicateurs dans l'ordre du rapport, quatorze contrôles DCMA puis quatre indicateurs de suivi", () => {
    expect(r.indicateurs.map((l) => l.cle)).toEqual(["sansPredecesseur", "sansSuccesseur", "leads", "lags", "liensFD", "contraintesDures", "margeElevee", "margeNegative", "dureesLongues", "datesInvalides", "sansRessource", "duesNonAchevees", "coherenceCritique", "bei", "robustesse", "adherence", "demarragesManquants", "critiques"]);
    expect([r.separation, r.indicateurs[r.separation - 1].reference, r.indicateurs[r.separation].reference]).toEqual([14, "DCMA #14", "AACE"]);
    expect(r.indicateurs.map((l) => l.reference).slice(0, 14)).toEqual(["DCMA #1", "DCMA #1", "DCMA #2", "DCMA #3", "DCMA #4", "DCMA #5", "DCMA #6", "DCMA #7", "DCMA #8", "DCMA #9", "DCMA #10", "DCMA #11", "DCMA #12", "DCMA #14"]);
  });
  it("A64 : chaque ligne donne M-1, M, le seuil et le statut ; « – » sans valeur pour M-1, « n/m » pour un indicateur non mesuré", () => {
    const ligne = (cle: string) => r.indicateurs.find((l) => l.cle === cle)!;
    expect(ligne("sansPredecesseur")).toEqual({ cle: "sansPredecesseur", libelle: "Activités sans prédécesseur", reference: "DCMA #1", m1: "33,3 %", m: "25,0 %", seuil: "≤ 5 %", statut: "alerte", texteStatut: "Alerte" });
    expect(ligne("sansRessource")).toMatchObject({ libelle: "Activités sans ressource", m1: "0,0 %", m: "25,0 %", seuil: "= 0 %", texteStatut: "Alerte" });
    expect(ligne("bei")).toEqual({ cle: "bei", libelle: "BEI (référence planning M-1)", reference: "DCMA #14", m1: "–", m: "1,00", seuil: "≥ 0,90", statut: "conforme", texteStatut: "Conforme" });
    expect(ligne("robustesse")).toMatchObject({ libelle: "Robustesse (fins sans glissement)", m1: "–", m: "33,3 %", texteStatut: "Alerte" });
    expect(ligne("margeElevee")).toMatchObject({ m1: "–", m: "n/m", statut: "nonMesure", texteStatut: "n/m" });
  });
  it("A64 : note du tableau et pied de page", () => {
    expect(r.note).toContain("n/m : non mesuré, donnée absente. Non calculés : CPLI (DCMA #13), SPI.");
    expect(r.pied).toHaveLength(2);
    expect(r.pied[0]).toContain("ne constitue ni une Time Impact Analysis (AACE 52R-06) ni une analyse forensique (AACE 29R-03)");
  });
  it("A64 : sans version de comparaison, le score et les tâches de M restent, le reste est sans valeur", () => {
    const seul = rapport(M, null);
    expect(seul.identification.slice(1, 3)).toEqual([{ libelle: "Période", valeur: "nov. 2026" }, { libelle: "Date d'état M-1", valeur: "—" }]);
    expect(seul.tuiles.map((t) => [t.cle, t.valeur, t.detail, t.statut]).slice(1)).toEqual([
      ["tendance", "—", "Version de comparaison absente", null], ["taches", "4", "Version de comparaison absente", null], ["nouvelles", "—", "Version de comparaison absente", null],
      ["supprimees", "—", "Version de comparaison absente", null], ["jalons", "—", "Version de comparaison absente", null],
    ]);
    expect(seul.indicateurs.find((l) => l.cle === "bei")).toMatchObject({ m: "n/m", texteStatut: "n/m" });
    expect(seul.indicateurs).toHaveLength(18);
  });
});

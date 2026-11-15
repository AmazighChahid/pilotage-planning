// Essai de bout en bout sur le jeu d'essai fabriqué (essais/jeu-essai/analyse) : lecture des versions M-1 et M en XER et en XML MS Project, comparaison, indicateurs, score, décalages, rapport ; les deux formats rendent la même analyse.
import { describe, expect, it } from "vitest";
import type { PlanningLu } from "../../types";
import { comparer, contraintesModifiees, dureesModifiees, nouvellesTaches, texteAnalyse, texteCategorie, texteStatut, type LigneComparaison } from "./comparaison";
import { decalages } from "./decalages";
import { jour, versionsEssai } from "./essaisQualite";
import { indicateur, mesurer, type CleIndicateur } from "./qualite";
import { contenuRapport } from "./rapport";
import { noter } from "./score";

const FORMATS = ["xer", "xml"] as const;
/** Analyse complète d'un couple de versions, avec les dates d'état lues dans les fichiers. */
function analyse({ m, m1 }: { m: PlanningLu; m1: PlanningLu }) {
  const comparaison = comparer(m, m1, {});
  const indicateurs = mesurer(m, m1, { m: m.dateEtat, m1: m1.dateEtat }, {});
  return { comparaison, indicateurs, score: noter(indicateurs, {}) };
}

describe.each(FORMATS)("jeu d'essai M-1 / M en %s", (format) => {
  /** Code de la tâche, le même dans les deux formats : code d'activité du XER, code WBS du XML. */
  const code = (l: LigneComparaison): string => (format === "xer" ? l.cle : l.wbs!);
  const lire = async () => {
    const versions = await versionsEssai(format);
    return { ...versions, ...analyse(versions) };
  };

  it("lit les deux versions à leur date d'état : 22 octobre et 19 novembre 2026, 17 h", async () => {
    const { m, m1 } = await lire();
    expect([m1.dateEtat, m.dateEtat]).toEqual([jour("2026-10-22 17:00"), jour("2026-11-19 17:00")]);
    expect([m1.taches.filter((t) => !t.recap).length, m.taches.filter((t) => !t.recap).length, m.avertissements, m1.avertissements]).toEqual([31, 31, [], []]);
  });
  it("R-statut : chaque tâche modifiée reçoit son statut, ses compléments et ses écarts en jours ouvrés", async () => {
    const { comparaison } = await lire();
    const taches = comparaison.lignes.filter((l) => !l.recap);
    expect(Object.fromEntries(taches.filter((l) => l.statut !== "inchangee" || l.complements.length).map((l) => [code(l), [texteStatut(l), l.retard, l.deltaDebut, l.deltaDuree]]))).toEqual({
      "4.3": ["Début modifié", 0, 1, 0],
      "5.2": ["Avancée", -10, 0, -10],
      "5.3": ["Avancée", -10, -10, 0],
      "5.4": ["Avancée", -10, -10, 0],
      "6.1": ["Avancement mis à jour | Criticité modifiée", 0, 0, 0],
      "6.2": ["Glissée", 10, 0, 10],
      "6.3": ["Glissée | Contrainte modifiée", 10, 10, 0],
      "6.4": ["Glissée", 10, 10, 0],
      "6.5": ["Nouvelle", null, null, null],
      "7.1": ["Glissée | Liens modifiés", 15, 15, 0],
      "8.1": ["Glissée | Liens modifiés", 7, 7, 0],
      "8.2": ["Glissée", 7, 7, 0],
      "8.3": ["Durée modifiée", 2, 7, -5],
      "8.4": ["Dates modifiées", 2, 2, 0],
      "7.2": ["Supprimée", null, null, null],
    });
    expect(taches.filter((l) => l.statut === "inchangee")).toHaveLength(17);
    expect(code(comparaison.lignes[comparaison.lignes.length - 1])).toBe("7.2");
  });
  it("catégorie de retard, causes, impact sur les jalons et commentaire d'analyse", async () => {
    const { comparaison } = await lire();
    const ligne = (c: string) => comparaison.lignes.find((l) => !l.recap && code(l) === c)!;
    expect(["6.2", "6.3", "6.4", "5.2", "8.3", "6.5", "7.2"].map((c) => texteCategorie(ligne(c)))).toEqual(["Retard : durée augmentée", "Retard : contrainte dure", "Retard : cause à investiguer", "Récupération de délai", "Variation normale", "Ajout de périmètre", "Suppression de périmètre"]);
    expect(["8.2", "8.4", "5.4", "6.4"].map((c) => ligne(c).impactJalon)).toEqual([7, 2, null, null]);
    expect(texteAnalyse(ligne("6.2"))).toBe("Retard critique : 10 j ouvrés sur le chemin critique (seuil : 10 j). | Durée supérieure à 44 j : à décomposer (DCMA #8).");
    expect(texteAnalyse(ligne("6.3"))).toBe("Retard critique : 10 j ouvrés sur le chemin critique (seuil : 10 j). | Contrainte dure : elle fragilise la logique du réseau (DCMA #5).");
    expect(texteAnalyse(ligne("8.1"))).toBe("Retard significatif : 7 j ouvrés (seuil : 5 j).");
    expect(texteAnalyse(ligne("6.5"))).toBe("Nouvelle activité : vérifier son intégration dans la logique du réseau. | Ressource manquante (DCMA #10).");
    expect(texteAnalyse(ligne("1.2"))).toBe("RAS");
  });
  it("compteurs et filtres : nouvelles, durées modifiées, dates de contrainte modifiées", async () => {
    const { comparaison } = await lire();
    expect(comparaison.compteurs).toEqual({ tachesM1: 31, tachesM: 31, nouvelles: 1, supprimees: 1, glissees: 6, avancees: 3, jalons: 8, jalonsGlisses: 2 });
    expect(nouvellesTaches(comparaison).map(code)).toEqual(["6.5"]);
    expect(dureesModifiees(comparaison).filter((l) => !l.recap).map((l) => [code(l), l.dureeM1, l.dureeM])).toEqual([["5.2", 80, 70], ["6.2", 50, 60], ["8.3", 20, 15]]);
    expect(contraintesModifiees(comparaison).map((l) => [code(l), l.contrainteM1, l.dateContrainteM1, l.contrainteM, l.dateContrainteM])).toEqual([["6.3", "Début au plus tôt le", jour("2027-01-04 09:00"), "Doit commencer le", jour("2027-01-21 09:00")]]);
  });
  it("indicateurs de M-1 et de M : numérateur, dénominateur et statut de chacun", async () => {
    const { indicateurs } = await lire();
    const fraction = (cle: CleIndicateur) => { const i = indicateur(indicateurs, cle); return [i.m1 ? `${i.m1.numerateur}/${i.m1.denominateur}` : null, i.m ? `${i.m.numerateur}/${i.m.denominateur}` : null, i.statut]; };
    expect(Object.fromEntries(indicateurs.filter((i) => i.cle !== "cpli" && i.cle !== "spi").map((i) => [i.cle, fraction(i.cle)]))).toEqual({
      sansPredecesseur: ["1/31", "1/31", "conforme"],
      sansSuccesseur: ["1/31", "1/31", "conforme"],
      leads: ["0/32", "0/32", "conforme"],
      lags: ["0/32", "1/32", "conforme"],
      liensFD: ["32/32", "32/32", "conforme"],
      contraintesDures: ["0/31", "1/31", "conforme"],
      margeElevee: ["0/31", "0/31", "conforme"],
      margeNegative: ["0/31", "9/31", "alerte"],
      coherenceCritique: ["0/13", "0/9", "conforme"],
      critiques: ["10/31", "9/31", "conforme"],
      dureesLongues: ["2/31", "2/31", "vigilance"],
      datesInvalides: ["0/31", "0/31", "conforme"],
      demarragesManquants: ["0/20", "0/23", "conforme"],
      sansRessource: ["0/31", "1/31", "vigilance"],
      duesNonAchevees: [null, "0/20", "conforme"],
      bei: [null, "20/20", "conforme"],
      adherence: [null, "21/22", "conforme"],
      robustesse: [null, "22/30", "alerte"],
      nouvelles: [null, "1/31", "conforme"],
      supprimees: [null, "1/31", "conforme"],
      retardJalons: [null, "2/8", "vigilance"],
      variationTaches: ["null/null", "0/31", "conforme"],
    });
    expect(indicateur(indicateurs, "retardJalons").m?.texte).toBe("4,5 j (2 / 8 jalons)");
    expect(indicateur(indicateurs, "adherence").taches).toHaveLength(1);
    expect(indicateur(indicateurs, "margeNegative").taches).toHaveLength(9);
  });
  it("R-score : 100 moins la marge négative (10), les durées longues (5), la ressource manquante (5) et la robustesse (10) = 70, acceptable", async () => {
    const { score } = await lire();
    expect([score.valeur, score.classe, score.penalites.map((p) => [p.cle, p.points]), score.nonMesures]).toEqual([70, "acceptable", [["margeNegative", 10], ["dureesLongues", 5], ["sansRessource", 5], ["robustesse", 10]], []]);
  });
  it("A27 : décalages des tâches non terminées, hors jalons, par classe, profondeur et branche du WBS", async () => {
    const { comparaison } = await lire();
    const d = decalages(comparaison);
    expect(d.classes).toEqual({ sansDecalage: 0, avancees: 0, decalees: 6, nouvelles: 1, total: 7 });
    expect(d.profondeur).toEqual({ moinsUnMois: 6, unATroisMois: 0, troisASixMois: 0, plusSixMois: 0, total: 6 });
    expect(d.branches.map((b) => [b.nom, b.taches, b.decalees])).toEqual([["Réalisation", 4, 3], ["Essais et mise en service", 1, 1], ["Réception", 2, 2]]);
  });
  it("A64 : le rapport reprend la période, la tendance et les jalons glissés", async () => {
    const { m, m1, comparaison, indicateurs, score } = await lire();
    const r = contenuRapport({ projet: { nom: "Projet type", responsable: "" }, m, dates: { m: m.dateEtat, m1: m1.dateEtat }, comparaison, indicateurs, score, parametres: {}, dateRapport: jour("2026-11-20") });
    expect(r.identification[1].valeur).toBe("oct. 2026 / nov. 2026");
    expect(r.tuiles.map((t) => [t.cle, t.valeur, t.statut])).toEqual([["score", "70,0 / 100", "vigilance"], ["tendance", "Dérive", "vigilance"], ["taches", "31", null], ["nouvelles", "1", "conforme"], ["supprimees", "1", "conforme"], ["jalons", "2 / 8", "vigilance"]]);
    expect(r.tuiles[1].detail).toBe("6 glissées / 3 avancées (> 5 j ouvrés)");
  });
});

describe("jeu d'essai : XER et XML MS Project", () => {
  it("les deux formats décrivent le même planning et rendent la même analyse, tâche par tâche et indicateur par indicateur", async () => {
    const xer = analyse(await versionsEssai("xer"));
    const xml = analyse(await versionsEssai("xml"));
    const registre = (lignes: LigneComparaison[], code: (l: LigneComparaison) => string) => Object.fromEntries(lignes.filter((l) => !l.recap).map((l) => [code(l), [l.nom, l.statut, l.complements, l.retard, l.deltaDebut, l.deltaDuree, l.dureeM1, l.dureeM, l.debutM, l.finM, l.debutM1, l.finM1, l.critiqueM1, l.critiqueM, l.contrainteM, l.dateContrainteM, l.categorie, l.causes, l.impactJalon, l.analyse, l.jalon, l.terminee, l.branche?.nom]]));
    expect(registre(xml.comparaison.lignes, (l) => l.wbs!)).toEqual(registre(xer.comparaison.lignes, (l) => l.cle));
    expect(xml.comparaison.compteurs).toEqual(xer.comparaison.compteurs);
    const mesures = (a: typeof xer) => a.indicateurs.map((i) => [i.cle, i.m1?.numerateur, i.m1?.denominateur, i.m?.numerateur, i.m?.denominateur, i.statut, i.horsSeuil, i.taches.length]);
    expect(mesures(xml)).toEqual(mesures(xer));
    expect([xml.score.valeur, xml.score.penalites]).toEqual([xer.score.valeur, xer.score.penalites]);
    // L'avancement vient d'un reste à faire dans le XER et d'un pourcentage dans le XML : égaux à l'arrondi près.
    const avancements = (lignes: LigneComparaison[], code: (l: LigneComparaison) => string) => Object.fromEntries(lignes.filter((l) => !l.recap).map((l) => [code(l), [Math.round(l.avancementM1 ?? -1), Math.round(l.avancementM ?? -1)]]));
    expect(avancements(xml.comparaison.lignes, (l) => l.wbs!)).toEqual(avancements(xer.comparaison.lignes, (l) => l.cle));
  });
});

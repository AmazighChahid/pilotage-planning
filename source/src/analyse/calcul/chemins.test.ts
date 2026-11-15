// Essais du chemin d'une cible : chaîne pilotante et colonnes de Synthèse, sous-critiques, dates contraintes, cible absente, longueur sans limite.
import { describe, expect, it } from "vitest";
import { chemin } from "./chemins";
import { jour, lien, planning, type TacheEssai } from "./planningEssai";

// Chemin de J : J ← B ← A ← O. S1 (prédécesseur de J) et S2 (prédécesseur de B) ne pilotent pas ; S0, en amont de S1, commence à sa date de contrainte.
// Janvier 2026 : lundis 5, 12, 19, 26 ; lundi 2 février.
const TACHES: TacheEssai[] = [
  { cle: "PROJET", niveau: 1 },
  { cle: "LOT", niveau: 2 },
  { cle: "ETUDES", niveau: 3 },
  { cle: "PHASE", niveau: 4 },
  { cle: "ETAPE", niveau: 5 },
  { cle: "O", niveau: 6, debut: "2026-01-05", fin: "2026-01-09" },
  { cle: "A", niveau: 6, debut: "2026-01-12", fin: "2026-01-16", liens: ["O"] },
  { cle: "S2", niveau: 3, debut: "2026-01-12", fin: "2026-01-20" },
  { cle: "B", niveau: 3, debut: "2026-01-26", fin: "2026-01-30", liens: [lien("A", "FD", 5), "S2"], champs: { critique: true, margeTotale: 0 } },
  { cle: "S0", niveau: 2, debut: "2026-01-12", fin: "2026-01-16", champs: { dateContrainte: jour("2026-01-12") } },
  { cle: "S1", niveau: 2, debut: "2026-01-19", fin: "2026-01-28", liens: ["S0"] },
  { cle: "J", niveau: 1, debut: "2026-02-02", jalon: true, liens: ["B", "S1"] },
];
const deJ = (taches = TACHES) => chemin(planning(taches), "J", {});

describe("chemins", () => {
  it("A29 : le chemin va de la cible à l'origine, avec début, fin, durée, lien pilotant, décalage et écart au pilotant", () => {
    const c = deJ();
    expect(c.trouvee).toBe(true);
    expect(c.taches.map((t) => t.cle)).toEqual(["J", "B", "A", "O"]);
    expect(c.taches.map((t) => [t.debut, t.fin, t.duree, t.jalon])).toEqual([[jour("2026-02-02"), jour("2026-02-02"), 0, true], [jour("2026-01-26"), jour("2026-01-30"), 5, false], [jour("2026-01-12"), jour("2026-01-16"), 5, false], [jour("2026-01-05"), jour("2026-01-09"), 5, false]]);
    expect(c.taches.map((t) => t.pilotant && [t.pilotant.de, t.pilotant.type, t.pilotant.decalage])).toEqual([["B", "FD", 0], ["A", "FD", 5], ["O", "FD", 0], null]);
    // Écart : jours ouvrés de la fin du pilotant au début de la tâche.
    expect(c.taches.map((t) => t.ecartPilotant)).toEqual([1, 6, 1, null]);
    // Tous les liens de la tâche restent lisibles, avec leur marge libre.
    expect(c.taches[1].liens.map((l) => [l.de, l.pilotant, l.margeLibre])).toEqual([["A", true, 0], ["S2", false, 3]]);
  });

  it("A29 : une tâche de durée nulle est un jalon du chemin, même si le planning ne la marque pas", () => {
    const c = chemin(planning([{ cle: "A", debut: "2026-01-05", fin: "2026-01-09" }, { cle: "Z", debut: "2026-01-09", liens: ["A"], champs: { dureePrevue: 0 } }]), "Z", {});
    expect(c.taches.map((t) => [t.cle, t.jalon, t.duree])).toEqual([["Z", true, 0], ["A", false, 5]]);
  });

  it("A29 : récapitulatives sur quatre niveaux, du parent direct vers le haut", () => {
    const c = deJ();
    expect(c.taches[3].recaps.map((r) => r.nom)).toEqual(["ETAPE", "PHASE", "ETUDES", "LOT"]);
    expect(c.taches[1].recaps.map((r) => r.cle)).toEqual(["LOT", "PROJET"]);
    expect(c.taches[0].recaps).toEqual([]);
  });

  it("A29 : dates de pilotage sous le seuil de décalage du lien pilotant, réglable", () => {
    const c = deJ();
    // B est entraînée avec 5 jours de décalage : son début n'est pas une date de pilotage, ni la fin de A qui la pilote.
    expect(c.taches.map((t) => t.debutPilotage !== null)).toEqual([true, false, true, true]);
    expect(c.taches.map((t) => t.finPilotage !== null)).toEqual([true, true, false, true]);
    expect(c.taches[0].finPilotage).toBe(jour("2026-02-02"));
    const large = chemin(planning(TACHES), "J", { "chemins.pilotage": 6 });
    expect(large.taches.every((t) => t.debutPilotage === t.debut && t.finPilotage === t.fin)).toBe(true);
  });

  it("H4 : le critique et la marge du planning accompagnent le chemin recalculé", () => {
    const c = deJ();
    expect([c.taches[1].critique, c.taches[1].margeTotale]).toEqual([true, 0]);
    expect([c.taches[2].critique, c.taches[2].margeTotale]).toEqual([null, null]);
  });

  it("R-sous-critique : chaque prédécesseur non pilotant d'une tâche du chemin est une tête, classée par marge libre, avec sa chaîne amont", () => {
    const c = deJ();
    expect(c.sousCritiques.map((s) => [s.tete.cle, s.successeur.cle, s.margeLibre])).toEqual([["S1", "J", 2], ["S2", "B", 3]]);
    expect(c.sousCritiques.map((s) => s.chaine.map((m) => m.cle))).toEqual([["S1", "S0"], ["S2"]]);
    expect(c.sousCritiques[0].chaine[1].enDateContrainte).toBe(true);
  });

  it("R-sous-critique : aucune tête n'est écartée d'après sa date, sauf sur option", () => {
    // Le classeur écartait d'office les têtes finies avant l'année en cours : ici S2 finit en 2019 et reste.
    const ancien = TACHES.map((t) => (t.cle === "S2" ? { ...t, debut: "2019-12-02", fin: "2019-12-06" } : t));
    expect(deJ(ancien).sousCritiques.map((s) => s.tete.cle)).toEqual(["S1", "S2"]);
    const filtre = chemin(planning(TACHES), "J", {}, { sousCritiquesDepuis: jour("2026-01-25") });
    expect(filtre.sousCritiques.map((s) => s.tete.cle)).toEqual(["S1"]);
  });

  it("R-sous-critique : un second prédécesseur à égalité de date est une tête de marge 0", () => {
    const egal = TACHES.map((t) => (t.cle === "S1" ? { ...t, fin: "2026-01-30" } : t));
    expect(deJ(egal).sousCritiques[0]).toMatchObject({ tete: { cle: "S1" }, margeLibre: 0 });
  });

  it("R-origine : une tâche qui commence à sa date de contrainte est signalée, le chemin et les chaînes amont continuent jusqu'à une tâche sans prédécesseur", () => {
    // A, sur le chemin, et S0, en amont de S1 et précédée de O, commencent à leur date de contrainte.
    const ancrees = TACHES.map((t) => (t.cle === "A" ? { ...t, champs: { dateContrainte: jour("2026-01-12") } } : t.cle === "S0" ? { ...t, liens: ["O"] } : t));
    const c = deJ(ancrees);
    expect(c.taches.map((t) => [t.cle, t.enDateContrainte])).toEqual([["J", false], ["B", false], ["A", true], ["O", false]]);
    expect(c.sousCritiques[0].chaine.map((m) => [m.cle, m.enDateContrainte])).toEqual([["S1", false], ["S0", true], ["O", false]]);
    expect(c.datesContraintes.map((d) => [d.cle, d.origine])).toEqual([["A", "chemin"], ["S0", "sous-critique"]]);
  });

  it("A33 : dates contraintes du chemin puis des sous-critiques, sans doublon", () => {
    expect(deJ().datesContraintes.map((d) => [d.cle, d.origine])).toEqual([["S0", "sous-critique"]]);
    // O commence à sa date de contrainte : le chemin la liste même si aucune tâche n'a deux prédécesseurs (défaut du classeur).
    const ancree = TACHES.filter((t) => !["S0", "S1", "S2"].includes(t.cle)).map((t) => (t.cle === "O" ? { ...t, champs: { dateContrainte: jour("2026-01-05") } } : { ...t, liens: t.liens?.filter((l) => l !== "S1" && l !== "S2") }));
    const c = deJ(ancree);
    expect(c.sousCritiques).toEqual([]);
    expect(c.datesContraintes).toEqual([{ cle: "O", nom: "O", debut: jour("2026-01-05"), fin: jour("2026-01-09"), dateContrainte: jour("2026-01-05"), enDateContrainte: true, origine: "chemin" }]);
    // S0 passe sur le chemin (elle pilote A) et reste en amont de S1 : elle est citée une seule fois.
    const double = TACHES.map((t) => (t.cle === "A" ? { ...t, liens: ["O", "S0"] } : t));
    expect(deJ(double).datesContraintes.map((d) => d.cle)).toEqual(["S0"]);
  });

  it("A31 : une cible absente du planning rend un chemin vide qui le dit", () => {
    expect(chemin(planning(TACHES), "ABSENTE", {})).toMatchObject({ cible: "ABSENTE", trouvee: false, taches: [], sousCritiques: [], datesContraintes: [] });
  });

  it("A29 : aucune limite de longueur, un chemin de 300 tâches est rendu entier", () => {
    const longue: TacheEssai[] = Array.from({ length: 300 }, (_, i) => ({ cle: `T${i}`, debut: "2026-01-05", jalon: true, liens: i ? [`T${i - 1}`] : [] }));
    const c = chemin(planning(longue), "T299", {});
    expect(c.taches).toHaveLength(300);
    expect(c.taches[299].cle).toBe("T0");
  });
});

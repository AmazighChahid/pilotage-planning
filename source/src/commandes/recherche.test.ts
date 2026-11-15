// Essais de la recherche de la palette : accents, casse, fautes de frappe, classement, groupes, éléments trouvés sur saisie seulement, volume de 3 000 éléments.
import { describe, expect, it } from "vitest";
import { evaluer, motsDe, preparer } from "./recherche";
import { classer, MAXIMUM_PAR_SECTION, preparerTout, type Commande } from "./resultats";

const commande = (id: string, section: Commande["section"], libelle: string, cles?: string, poids?: number): Commande => ({ id, section, libelle, cles, poids, icone: "commande", executer: () => {} });

const CATALOGUE = preparerTout([
  commande("enregistrer", "document", "Enregistrer", undefined, 25),
  commande("mettreAJour", "document", "Mettre à jour avec les nouveaux plannings…", "instantané actualiser", 20),
  commande("annuler", "edition", "Annuler"),
  commande("legende", "affichage", "Masquer la légende"),
  commande("majeurs", "affichage", "Afficher la ligne des jalons majeurs"),
  commande("periode", "inserer", "Insérer une période", "objet poser bande ombrée axe"),
  commande("pdf", "exporter", "Exporter en PDF", "exporter télécharger fichier"),
  commande("preferences", "aide", "Préférences", "réglages mouvement animation"),
  commande("e1", "elements", "Études d'avant-projet", "APS Sous-projet A"),
  commande("e2", "elements", "Réalisation des travaux", "Travaux Sous-projet B"),
]);

const premier = (saisie: string) => classer(CATALOGUE, saisie, [])[0]?.elements[0]?.commande.id;

describe("recherche de la palette", () => {
  it("met Enregistrer en tête pour « enr »", () => {
    expect(premier("enr")).toBe("enregistrer");
  });
  it("ignore accents et casse", () => {
    expect(premier("LEGENDE")).toBe("legende");
    expect(premier("reglages")).toBe("preferences");
    expect(evaluer(motsDe("etudes"), preparer("Études d'avant-projet"), null)?.passages).toEqual([[0, 6]]);
  });
  it("tolère une faute de frappe légère", () => {
    expect(premier("enregistrr")).toBe("enregistrer");
    expect(premier("legnede")).toBe("legende");
  });
  it("trouve par les débuts de mots : « jma » donne les jalons majeurs", () => {
    expect(premier("jma")).toBe("majeurs");
  });
  it("cherche aussi dans les mots-clés, sans surligner le libellé", () => {
    const groupes = classer(CATALOGUE, "bande", []);
    expect(groupes[0].elements[0].commande.id).toBe("periode");
    expect(groupes[0].elements[0].passages).toEqual([]);
  });
  it("trouve un élément de la page par son nom ou son sous-projet", () => {
    expect(premier("travaux")).toBe("e2");
    expect(classer(CATALOGUE, "sous-projet b", [])[0].elements.map((t) => t.commande.id)).toEqual(["e2"]);
  });
  it("écarte une commande dont un mot manque", () => {
    expect(classer(CATALOGUE, "legende zzz", [])).toEqual([]);
  });
  it("sans saisie : récentes d'abord, puis les sections dans l'ordre, sans les éléments", () => {
    const groupes = classer(CATALOGUE, "", ["pdf", "inconnue"]);
    expect(groupes.map((g) => g.section)).toEqual(["recentes", "document", "edition", "inserer", "affichage", "exporter", "aide"]);
    expect(groupes[0].elements.map((t) => t.commande.id)).toEqual(["pdf"]);
    expect(groupes[1].elements[0].commande.id).toBe("enregistrer");
  });
  it("cherche dans 3 000 éléments en moins de 100 ms et en affiche 50 au plus par section", () => {
    const volume = preparerTout(Array.from({ length: 3000 }, (_, i) => commande(`v${i}`, "elements", `Lot ${Math.floor(i / 30)} tâche ${i % 30}`, `Sous-projet ${i % 4}`)));
    const debut = performance.now();
    const groupes = classer(volume, "lot 12", []);
    const duree = performance.now() - debut;
    expect(groupes[0].elements.length).toBe(MAXIMUM_PAR_SECTION);
    expect(groupes[0].total).toBeGreaterThan(MAXIMUM_PAR_SECTION);
    expect(groupes[0].elements[0].commande.libelle).toMatch(/^Lot 12 /);
    expect(duree).toBeLessThan(100);
  });
});

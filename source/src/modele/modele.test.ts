// Essais du modèle sur Test : sélection (cinq modes), affectation et couverture, mise à jour et instantanés, retouches, règles, gabarits.
import { describe, expect, it } from "vitest";
import type { Objet, Selection } from "../types";
import { calculerVue } from "../moteur";
import {
  afficherInstantane, ajouterObjet, ajouterRegle, ajouterSource, changements, changerDateInstantane, changerSelection, couverture, creerDocument, creerPhase, deplacerRegle,
  delier, enGabarit, GABARITS, lier, mettreAJour, regleVide, rendreAuxReglages, renommerInstantane, retablirElement, retirerSource, retoucher, supprimerElement, supprimerInstantane,
} from ".";
import { planningEssai, planningModifie } from "./essais/planningEssai";

const planning = planningEssai();
const ETAT = planning.dateEtat!;
const selection = (s: Partial<Selection>): Selection => ({ mode: "toutes", champ: null, niveau: null, filtre: null, jalons: true, ...s });
const docAvec = (s: Selection) => ajouterSource(creerDocument("Essai", GABARITS[0]), planning, { nom: "Sous-projet A", selection: s, correspondance: null, date: ETAT });
const ids = (doc: ReturnType<typeof docAvec>) => doc.graphique.elements.map((e) => e.id);
const OBJET: Omit<Objet, "id"> = { type: "texte", ancre: { type: "element", element: "s1:27", dj: 3, dy: 10 }, l: 120, h: 30, texte: "Note", styleTexte: { police: "Aptos", taille: 10, gras: false, italique: false, couleur: "#3F3F3F", alignement: "gauche" }, fond: null, contour: null, epaisseur: 1, tirets: false, opacite: 1, image: null, instantane: null };

describe("document", () => {
  it("création : premier instantané à la date donnée, titre de la page, source décrite", () => {
    const doc = docAvec(selection({ mode: "manuelle" }));
    expect(doc.instantanes).toHaveLength(1);
    expect(doc.courant).toBe("i1");
    expect(doc.instantanes[0].date).toBe(ETAT);
    expect(doc.graphique.titre.texte).toBe("Essai");
    expect(doc.sources[0]).toMatchObject({ id: "s1", nom: "Sous-projet A", fichier: "Test.mpp", format: "mpp" });
  });

  it("une deuxième source complète l'instantané courant ; la retirer efface ses éléments et ses photos", () => {
    const doc = ajouterSource(docAvec(selection({ mode: "niveau", niveau: 1 })), planning, { nom: "B", selection: selection({ mode: "niveau", niveau: 1 }), correspondance: null, date: ETAT });
    expect(Object.keys(doc.instantanes[0].plannings)).toEqual(["s1", "s2"]);
    expect(doc.graphique.elements.filter((e) => e.source === "s2")).toHaveLength(16);
    const sans = retirerSource(doc, "s2");
    expect(Object.keys(sans.instantanes[0].plannings)).toEqual(["s1"]);
    expect(sans.graphique.elements.every((e) => e.source === "s1")).toBe(true);
  });

  it("les opérations ne modifient pas le document d'origine", () => {
    const doc = docAvec(selection({ mode: "niveau", niveau: 1 }));
    const avant = JSON.stringify(doc);
    retoucher(lier(creerPhase(doc, "s1", "Phase"), "p1", "3"), "s1:1", { masque: true });
    expect(JSON.stringify(doc)).toBe(avant);
  });
});

describe("sélection", () => {
  it("R-selection : mode toutes, avec et sans jalons", () => {
    expect(docAvec(selection({})).graphique.elements).toHaveLength(39);
    expect(docAvec(selection({ jalons: false })).graphique.elements).toHaveLength(31);
    expect(docAvec(selection({})).graphique.elements.every((e) => e.auto && e.cles.length === 1)).toBe(true);
  });

  it("R-selection : mode indicateur (champ à oui)", () => {
    expect(docAvec(selection({ mode: "indicateur", champ: "critique" })).graphique.elements).toHaveLength(12);
    expect(docAvec(selection({ mode: "indicateur", champ: "critique", jalons: false })).graphique.elements).toHaveLength(10);
  });

  it("R-selection : mode filtre", () => {
    const doc = docAvec(selection({ mode: "filtre", filtre: { tous: true, conditions: [{ champ: "niveau", op: "egal", valeur: 1 }] } }));
    expect(doc.graphique.elements.map((e) => e.cles[0])).toEqual(["1", "7", "12", "17", "22", "27", "32", "35"]);
  });

  it("R-selection : mode niveau, une barre par récapitulative et un jalon par jalon", () => {
    const doc = docAvec(selection({ mode: "niveau", niveau: 1 }));
    expect(doc.graphique.elements.filter((e) => e.genre === "tache")).toHaveLength(8);
    expect(doc.graphique.elements.filter((e) => e.genre === "jalon")).toHaveLength(8);
  });

  it("R-selection : mode manuel, aucun élément automatique", () => {
    expect(docAvec(selection({ mode: "manuelle" })).graphique.elements).toHaveLength(0);
  });

  it("R-selection : changer de sélection retire les automatiques qui ne répondent plus, jamais un élément lié à la main", () => {
    let doc = lier(creerPhase(docAvec(selection({ mode: "niveau", niveau: 1 })), "s1", "Recueil"), "p1", "3");
    doc = changerSelection(doc, "s1", selection({ mode: "manuelle" }));
    expect(ids(doc)).toEqual(["p1"]);
    doc = changerSelection(doc, "s1", selection({ mode: "niveau", niveau: 1 }));
    expect(doc.graphique.elements).toHaveLength(17);
  });
});

describe("affectation", () => {
  it("une phase liée à des récapitulatives remplace leurs barres automatiques ; délier rend la barre", () => {
    let doc = docAvec(selection({ mode: "niveau", niveau: 1 }));
    doc = lier(lier(creerPhase(doc, "s1", "Avant-projet"), "p1", "1"), "p1", "7");
    expect(ids(doc)).not.toContain("s1:1");
    expect(ids(doc)).not.toContain("s1:7");
    expect(doc.graphique.elements).toHaveLength(15);
    expect(changerSelection(doc, "s1", doc.sources[0].selection).graphique.elements).toHaveLength(15);
    doc = delier(doc, "p1", "7");
    expect(ids(doc)).toContain("s1:7");
    expect(doc.graphique.elements.find((e) => e.id === "p1")!.cles).toEqual(["1"]);
  });

  it("R-couverture : une tâche est couverte par l'élément lié à elle ou à sa plus proche récapitulative", () => {
    const doc = lier(creerPhase(docAvec(selection({ mode: "manuelle" })), "s1", "APS"), "p1", "1");
    const parTache = couverture(doc, "s1");
    expect(parTache["4"]).toBe("p1");
    expect(parTache["2"]).toBe("p1");
    expect(parTache["8"]).toBeNull();
  });

  it("R-mise-a-jour : un élément automatique supprimé à la main ne revient pas à la mise à jour ; rétabli, il revient sous le même identifiant", () => {
    let doc = supprimerElement(docAvec(selection({ mode: "niveau", niveau: 1 })), "s1:22");
    expect(doc.sources[0].retirees).toEqual(["22"]);
    doc = mettreAJour(doc, { s1: planningModifie(planning, 30, 27) }, { mode: "nouveau", date: ETAT + 86_400_000, libelle: "Suite" });
    doc = changerSelection(delier(lier(creerPhase(doc, "s1", "Phase"), "p1", "3"), "p1", "3"), "s1", selection({ mode: "niveau", niveau: 1 }));
    expect(ids(doc)).not.toContain("s1:22");
    doc = retablirElement(doc, "s1", "22");
    expect(doc.sources[0].retirees).toEqual([]);
    expect(doc.graphique.elements.find((e) => e.id === "s1:22")).toMatchObject({ auto: true, cles: ["22"] });
    expect(changerSelection(supprimerElement(doc, "s1:22"), "s1", selection({})).sources[0].retirees).toEqual([]);
    expect(supprimerElement(doc, "p1").sources[0].retirees).toEqual([]);
  });

  it("supprimer un élément efface ses retouches et les objets qui lui sont rattachés", () => {
    let doc = docAvec(selection({ mode: "niveau", niveau: 1 }));
    doc = ajouterObjet(retoucher(doc, "s1:27", { majeur: true }), OBJET);
    doc = supprimerElement(doc, "s1:27");
    expect(doc.graphique.retouches["s1:27"]).toBeUndefined();
    expect(doc.graphique.objets).toHaveLength(0);
    expect(() => supprimerElement(doc, "absent")).toThrow("Phase ou jalon introuvable : absent");
  });
});

describe("instantanés", () => {
  it("R-mise-a-jour : changements listés avant validation ; retouches et objets conservés ; nouvel instantané ou remplacement", () => {
    let doc = docAvec(selection({ mode: "niveau", niveau: 1 }));
    doc = ajouterObjet(retoucher(doc, "s1:27", { style: { couleur: "#000000" } }), OBJET);
    const v2 = planningModifie(planning, 30, 27);
    v2.taches = v2.taches.map((t) => (t.cle === "3" ? { ...t, nom: "Recueil des besoins" } : t));
    const ch = changements(doc, { s1: v2 }).s1;
    expect(ch.nouvelles).toEqual([]);
    expect(ch.disparues).toEqual([]);
    expect(ch.renommees).toEqual([{ cle: "3", avant: "Recueil des besoins et programme", apres: "Recueil des besoins" }]);
    expect(ch.datees.map((d) => d.cle)).toEqual(["27", "28", "29", "30", "31", "32", "33", "34", "35", "36", "37", "38", "39"]);
    expect(ch.datees[0].fin.ecart).toBe(30);
    const nouveau = mettreAJour(doc, { s1: v2 }, { mode: "nouveau", date: ETAT + 30 * 86_400_000, libelle: "Décembre" });
    expect(nouveau.instantanes.map((i) => i.id)).toEqual(["i1", "i2"]);
    expect(nouveau.courant).toBe("i2");
    expect(nouveau.sources[0].fichier).toBe("Test-v2.mpp");
    expect(nouveau.graphique.retouches).toEqual(doc.graphique.retouches);
    expect(nouveau.graphique.objets).toEqual(doc.graphique.objets);
    expect(nouveau.instantanes[0].plannings.s1.taches.find((t) => t.cle === "27")!.fin).toBe(planning.taches.find((t) => t.cle === "27")!.fin);
    const remplace = mettreAJour(doc, { s1: v2 }, { mode: "remplacer", date: ETAT, libelle: "Remplacé" });
    expect(remplace.instantanes).toHaveLength(1);
    expect(remplace.instantanes[0].libelle).toBe("Remplacé");
    expect(remplace.graphique.retouches).toEqual(doc.graphique.retouches);
  });

  it("R-tache-disparue : l'élément sans tâche figure aux changements, ne se dessine plus, reste dans l'ancien instantané", () => {
    const doc = lier(creerPhase(docAvec(selection({ mode: "manuelle" })), "s1", "Recueil"), "p1", "3");
    const v2 = planningModifie(planning, 0, 999, ["3"]);
    const ch = changements(doc, { s1: v2 }).s1;
    expect(ch.disparues).toEqual([{ cle: "3", nom: "Recueil des besoins et programme" }]);
    expect(ch.orphelins).toEqual([{ element: "p1", nom: "Recueil" }]);
    const suite = mettreAJour(doc, { s1: v2 }, { mode: "nouveau", date: ETAT + 86_400_000, libelle: "Suite" });
    expect(suite.graphique.elements.map((e) => e.id)).toEqual(["p1"]);
    expect(calculerVue(suite).items).toHaveLength(0);
    expect(calculerVue(suite, "i1").items.map((i) => i.id)).toEqual(["p1"]);
  });

  it("liste des instantanés : ordre des dates, libellé, affichage, suppression", () => {
    let doc = mettreAJour(docAvec(selection({ mode: "niveau", niveau: 1 })), { s1: planning }, { mode: "nouveau", date: ETAT + 86_400_000, libelle: "Deux" });
    doc = renommerInstantane(doc, "i1", "Un");
    doc = changerDateInstantane(doc, "i1", ETAT + 2 * 86_400_000);
    expect(doc.instantanes.map((i) => i.libelle)).toEqual(["Deux", "Un"]);
    doc = afficherInstantane(doc, "i1");
    expect(doc.courant).toBe("i1");
    doc = supprimerInstantane(doc, "i1");
    expect(doc.courant).toBe("i2");
    expect(() => supprimerInstantane(doc, "i2")).toThrow("La dernière mise à jour ne se supprime pas");
  });
});

describe("graphique", () => {
  it("règles : ajoutées en dernier, déplacées", () => {
    let doc = ajouterRegle(ajouterRegle(docAvec(selection({ mode: "manuelle" })), regleVide("A")), regleVide("B"));
    expect(doc.graphique.regles.map((r) => `${r.id}${r.nom}`)).toEqual(["r1A", "r2B"]);
    doc = deplacerRegle(doc, "r2", 0);
    expect(doc.graphique.regles.map((r) => r.nom)).toEqual(["B", "A"]);
  });

  it("retouches : le style se complète, « rendre aux réglages » retire une propriété ou tout", () => {
    let doc = docAvec(selection({ mode: "niveau", niveau: 1 }));
    doc = retoucher(retoucher(doc, "s1:1", { style: { couleur: "#000000" }, libelle: { dx: 4, dy: 2 } }), "s1:1", { style: { gras: true } });
    expect(doc.graphique.retouches["s1:1"]).toEqual({ style: { couleur: "#000000", gras: true }, libelle: { dx: 4, dy: 2 } });
    doc = rendreAuxReglages(rendreAuxReglages(doc, "s1:1", "couleur"), "s1:1", "decalageLibelle");
    expect(doc.graphique.retouches["s1:1"]).toEqual({ style: { gras: true } });
    expect(rendreAuxReglages(doc, "s1:1").graphique.retouches["s1:1"]).toBeUndefined();
  });
});

describe("gabarits", () => {
  it("au moins huit gabarits intégrés, aux noms distincts", () => {
    expect(GABARITS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(GABARITS.map((g) => g.nom)).size).toBe(GABARITS.length);
  });

  for (const gabarit of GABARITS) {
    it(`gabarit « ${gabarit.nom} » : document valide et vue non vide sur Test`, () => {
      const doc = ajouterSource(creerDocument("Essai", gabarit), planning, { nom: "Test", selection: gabarit.selection, correspondance: null, date: ETAT });
      expect(doc.graphique.gabarit).toBe(gabarit.nom);
      expect(doc.graphique.elements.length).toBeGreaterThan(0);
      const vue = calculerVue(doc);
      expect(vue.items.length).toBeGreaterThan(0);
      expect(vue.items.every((i) => i.style.couleur.startsWith("#"))).toBe(true);
    });
  }

  it("un document enregistré comme gabarit garde ses réglages, pas ses éléments ni son titre", () => {
    const doc = ajouterRegle(docAvec(selection({ mode: "niveau", niveau: 1 })), regleVide("A"));
    const gabarit = enGabarit(doc, "Le mien", "Essai");
    expect(gabarit.integre).toBe(false);
    expect(gabarit.graphique.regles).toHaveLength(1);
    expect(gabarit.graphique.titre.texte).toBe("");
    expect("elements" in gabarit.graphique).toBe(false);
    expect(gabarit.selection.mode).toBe("niveau");
    expect(calculerVue(ajouterSource(creerDocument("Nouveau", gabarit), planning, { nom: "Test", selection: gabarit.selection, correspondance: null, date: ETAT })).items).toHaveLength(16);
  });
});

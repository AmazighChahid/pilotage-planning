// Essais de la logique du lot 9 : bilan d'une mise à jour (comptes, tri par écart), détail filtré, libellé et date proposés, message de validation, glissements d'un instantané (R-glissement).
import { describe, expect, it } from "vitest";
import { dateEtatExemple, documentExemple } from "../../exemple";
import { calculerVue } from "../../moteur";
import { afficherInstantane, ajouterJours, mettreAJour, modifierGraphique } from "../../modele";
import { miseAJourEssai } from "./exemple";
import { dateProposee, filtrerLignes, glissementsDe, instantaneDeComparaison, libellePropose, messageValidation, phraseChangements, resumerMiseAJour, texteEcart } from "./logique";

const doc = documentExemple();
const plannings = miseAJourEssai();
const date = ajouterJours(dateEtatExemple(), 31);
const resume = resumerMiseAJour(doc, plannings, { mode: "nouveau", date, libelle: "Décembre 2026" });
const bilan = resume.bilans[0];

describe("bilan d'une mise à jour", () => {
  it("R-mise-a-jour : le document d'origine n'est pas touché ; la copie porte un instantané de plus", () => {
    expect(doc.instantanes).toHaveLength(1);
    expect(resume.apres.instantanes).toHaveLength(2);
    expect(resume.bilans.map((b) => b.source)).toEqual(["s1"]);
  });

  it("comptes des tâches : 13 dates changées, 1 nouvelle, 1 disparue, 1 renommée", () => {
    expect([bilan.datees, bilan.nouvelles, bilan.disparues, bilan.renommees]).toEqual([13, 1, 1, 1]);
  });

  it("R-glissement : éléments glissés, de 30 jours, le plus fort écart d'abord", () => {
    expect(bilan.glisses.map((l) => l.element).sort()).toEqual(["s1:27", "s1:32", "s1:35", "s1:37", "s1:39"]);
    expect(bilan.glisses.every((l) => l.ecart === 30)).toBe(true);
    expect(bilan.glisses.filter((l) => l.genre === "tache")).toHaveLength(3);
  });

  it("R-selection : le jalon ajouté crée un élément, le jalon disparu retire le sien", () => {
    expect(bilan.ajoutes.map((l) => l.element)).toEqual(["s1:40"]);
    expect(bilan.retires.map((l) => l.element)).toEqual(["s1:26"]);
    expect(bilan.sansTache).toEqual([]);
  });

  it("R-tache-disparue : un élément lié à la main dont toutes les tâches disparaissent est « sans tâche »", () => {
    const sans = resumerMiseAJour(doc, { s2: { ...plannings.s1, taches: plannings.s1.taches.filter((t) => t.cle !== "1" && t.cle !== "7") } }, { mode: "nouveau", date, libelle: "x" });
    expect(sans.bilans[0].sansTache.map((l) => l.element)).toEqual(["s2:1"]);
  });

  it("tri : sur des écarts différents, le plus fort d'abord, quel qu'en soit le signe", () => {
    const decale = { s1: { ...plannings.s1, taches: plannings.s1.taches.map((t) => (t.cle === "1" && t.fin !== null ? { ...t, fin: ajouterJours(t.fin, -45) } : t)) } };
    const r = resumerMiseAJour(doc, decale, { mode: "nouveau", date, libelle: "x" });
    expect(r.bilans[0].glisses[0]).toMatchObject({ element: "s1:1", ecart: -45 });
    expect(r.lignes[0].element).toBe("s1:1");
  });

  it("détail : éléments d'abord, filtre par nature, par source, par nom ou N°", () => {
    expect(resume.lignes.slice(0, 5).every((l) => l.nature === "glisse")).toBe(true);
    expect(filtrerLignes(resume.lignes, "elements", null, "")).toHaveLength(7);
    expect(filtrerLignes(resume.lignes, "datee", null, "")).toHaveLength(13);
    expect(filtrerLignes(resume.lignes, "tout", "s2", "")).toHaveLength(0);
    expect(filtrerLignes(resume.lignes, "renommee", null, "essais et mise")[0]).toMatchObject({ ancienNom: "Essais et mise en service", nom: "Essais et mise en service industrielle" });
    expect(filtrerLignes(resume.lignes, "tout", null, "40").map((l) => l.nature).sort()).toEqual(["ajoute", "nouvelle"]);
  });

  it("remplacer : même bilan, aucun instantané de plus", () => {
    const r = resumerMiseAJour(doc, plannings, { mode: "remplacer", date, libelle: "Décembre 2026" });
    expect(r.apres.instantanes).toHaveLength(1);
    expect(r.bilans[0].glisses).toHaveLength(5);
  });
});

describe("libellé, date et message", () => {
  it("libellé proposé : le mois de la date d'état, la date entière si le mois est pris", () => {
    expect(libellePropose(date, [])).toBe("Décembre 2026");
    expect(libellePropose(date, ["Décembre 2026"])).toBe("20/12/2026");
  });

  it("date proposée : la date d'état la plus tardive, sinon la date donnée", () => {
    expect(dateProposee([plannings.s1, { ...plannings.s1, dateEtat: dateEtatExemple() }], 0)).toBe(date);
    expect(dateProposee([{ ...plannings.s1, dateEtat: null }], 42)).toBe(42);
  });

  it("message de validation : phases et jalons glissés, le plus fort écart", () => {
    expect(messageValidation(resume)).toBe("3 phases et 2 jalons ont glissé, le plus fort écart : 30 jours.");
    const seules = { ...resume, bilans: [{ ...bilan, glisses: bilan.glisses.filter((l) => l.genre === "tache") }] };
    expect(messageValidation(seules)).toBe("3 phases ont glissé, la plus forte de 30 jours.");
    expect(messageValidation({ ...resume, bilans: [{ ...bilan, glisses: [{ ...bilan.glisses[0], genre: "tache", ecart: -12 }] }] })).toBe("1 phase a glissé de 12 jours d'avance.");
    expect(messageValidation({ ...resume, bilans: [{ ...bilan, glisses: [] }] })).toBe("Mise à jour appliquée : aucune phase n'a glissé.");
  });

  it("phrase de synthèse : glissements et le plus fort, tâches nouvelles non rattachées, disparitions ; rien quand rien n'a changé", () => {
    const orphelines = new Set(calculerVue(resume.apres).nonRattachees.map((t) => `${t.source}|${t.cle}`));
    const phrase = phraseChangements(resume, "la mise à jour du 19/11/2026", orphelines, (id) => id);
    expect(phrase.startsWith("Depuis la mise à jour du 19/11/2026 : 3 phases et 2 jalons ont glissé, le plus fort écart : ")).toBe(true);
    expect(phrase).toMatch(/\(\+30\sj\)/);
    expect(phrase).toMatch(/1 tâche nouvelle, rattachée/);
    expect(phrase).toMatch(/1 tâche a disparu/);
    expect(phrase.endsWith(".")).toBe(true);
    const identique = resumerMiseAJour(doc, { s1: { ...plannings.s1, ...doc.instantanes[0].plannings.s1 } }, { mode: "nouveau", date, libelle: "x" });
    expect(phraseChangements(identique, "la mise à jour du 19/11/2026", new Set(), (id) => id)).toBe("Aucun changement depuis la mise à jour du 19/11/2026.");
  });

  it("écart signé", () => {
    expect([texteEcart(30), texteEcart(-12), texteEcart(0)]).toEqual(["+30 j", "−12 j", "0 j"]);
  });
});

describe("glissements d'un instantané", () => {
  const apres = mettreAJour(doc, plannings, { mode: "nouveau", date, libelle: "Décembre 2026" });

  it("R-glissement : par rapport au précédent par défaut, le plus fort d'abord", () => {
    expect(instantaneDeComparaison(apres)?.id).toBe(doc.courant);
    expect(glissementsDe(calculerVue(apres)).map((i) => i.precedent!.glissement)).toEqual([30, 30, 30, 30, 30]);
  });

  it("R-glissement : par rapport à l'instantané choisi ; le premier n'a rien à comparer", () => {
    const premier = afficherInstantane(apres, doc.courant);
    expect(instantaneDeComparaison(premier)).toBeNull();
    const choisi = modifierGraphique(premier, { comparerA: apres.courant });
    expect(instantaneDeComparaison(choisi)?.id).toBe(apres.courant);
    expect(glissementsDe(calculerVue(choisi)).every((i) => i.precedent!.glissement === -30)).toBe(true);
  });

  it("un élément masqué ne figure pas au tableau des glissements", () => {
    const masque = { ...apres, graphique: { ...apres.graphique, retouches: { ...apres.graphique.retouches, "s1:27": { masque: true } } } };
    expect(glissementsDe(calculerVue(masque)).map((i) => i.id)).not.toContain("s1:27");
  });
});

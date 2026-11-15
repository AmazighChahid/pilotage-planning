// Essais de la logique du panneau d'affectation : rattachement direct, hérité, par un jalon, aucun (R-couverture) ; filtre ; arbre, numéros WBS et repli ; éléments créés d'un geste ; correspondance (F11).
import { describe, expect, it } from "vitest";
import { documentExemple } from "../../exemple";
import { calculerVue } from "../../moteur";
import { planningDe } from "../../modele";
import { planningProfond } from "./essai-profond";
import { arbreTaches, avecAncetres, correspondanceCsv, filtrerLignes, lignesTaches, lignesVisibles, nouvelElement, orphelinesDessous, phaseParSousTache, replisDuNiveau } from "./logique";

const doc = documentExemple();
const lignesDe = (d = doc, source = "s1") => lignesTaches(planningDe(d, source)!.taches, d.graphique.elements.filter((e) => e.source === source));
const ligne = (lignes: ReturnType<typeof lignesDe>, cle: string) => lignes.find((l) => l.tache.cle === cle)!;

describe("tableau des tâches", () => {
  it("R-couverture : une récapitulative liée est directe, ses sous-tâches héritent, un jalon sous elle aussi", () => {
    const lignes = lignesDe();
    const aps = ligne(lignes, "1").rattachement;
    expect(aps.genre === "directe" && aps.elements.map((e) => e.id)).toEqual(["s1:1"]);
    const etudes = ligne(lignes, "4").rattachement;
    expect(etudes.genre === "heritee" && etudes.element.id).toBe("s1:1");
    const lancement = ligne(lignes, "2").rattachement;
    expect(lancement.genre === "heritee" && lancement.element.id).toBe("s1:1");
  });

  it("R-couverture : une phase liée à deux tâches est directe pour chacune", () => {
    const lignes = lignesDe(doc, "s2");
    for (const cle of ["1", "7"]) {
      const r = ligne(lignes, cle).rattachement;
      expect(r.genre === "directe" && r.elements[0].id).toBe("s2:1");
    }
  });

  it("R-couverture : sous une phase retirée, les tâches sont non rattachées et comptent comme au bilan", () => {
    const lignes = lignesDe(doc, "s4");
    expect(ligne(lignes, "24").rattachement.genre).toBe("aucun");
    expect(ligne(lignes, "24").orpheline).toBe(true);
    // La récapitulative retirée n'est pas orpheline : seules les non récapitulatives comptent.
    expect(ligne(lignes, "22").orpheline).toBe(false);
    expect(lignes.filter((l) => l.orpheline).length).toBe(calculerVue(doc).bilan.s4.nonRattachees);
  });

  it("R-couverture : une tâche couverte par un jalon seul est rattachée au jalon, pas orpheline", () => {
    const { doc: d } = nouvelElement(doc, "s4", "Jalon d'essai", "jalon", ["24"]);
    const r = ligne(lignesDe(d, "s4"), "24");
    expect(r.rattachement.genre).toBe("jalon");
    expect(r.orpheline).toBe(false);
  });

  it("filtre : un nombre cherche le début du N° unique, un texte le nom sans accents", () => {
    const lignes = lignesDe();
    expect(filtrerLignes(lignes, "28", false).map((l) => l.tache.cle)).toEqual(["28"]);
    expect(filtrerLignes(lignes, "3", false).map((l) => l.tache.cle)).toEqual(["3", "30", "31", "32", "33", "34", "35", "36", "37", "38", "39"]);
    expect(filtrerLignes(lignes, "etudes apd", false).map((l) => l.tache.cle)).toEqual(["8"]);
    expect(filtrerLignes(lignes, "  ", false).length).toBe(lignes.length);
  });

  it("filtre : « non rattachées seulement » ne garde que les orphelines, et se combine au texte", () => {
    const lignes = lignesDe(doc, "s4");
    expect(filtrerLignes(lignes, "", true).map((l) => l.tache.cle)).toEqual(["23", "24", "25", "26"]);
    expect(filtrerLignes(lignes, "livr", true).map((l) => l.tache.cle)).toEqual(["25", "26"]);
  });
});

describe("création rapide", () => {
  it("R-nature : une phase créée d'après le nom reçoit sa nature et ses tâches", () => {
    const { doc: d, id } = nouvelElement(doc, "s1", "Consultation des entreprises", "tache", ["13", "14"]);
    const e = d.graphique.elements.find((x) => x.id === id)!;
    expect(e).toMatchObject({ genre: "tache", cles: ["13", "14"], nature: "marches", auto: false });
  });

  it("une phase par sous-tâche : une par enfant direct, jalons compris, chacune liée à sa tâche", () => {
    const d = phaseParSousTache(doc, "s1", "27");
    const nouveaux = d.graphique.elements.slice(doc.graphique.elements.length);
    expect(nouveaux.map((e) => [e.cles[0], e.genre, e.nom])).toEqual([["28", "tache", "Installation de chantier"], ["29", "tache", "Génie civil"], ["30", "tache", "Montage des équipements"], ["31", "tache", "Raccordements"]]);
  });
});

describe("F11 : correspondance des activités", () => {
  it("une ligne par élément, N° uniques liés, noms des tâches, dates ; BOM et séparateur « ; »", () => {
    const csv = correspondanceCsv(doc);
    const lignes = csv.slice(1).trim().split("\r\n");
    expect(csv.startsWith("﻿")).toBe(true);
    expect(lignes[0]).toBe("Sous-projet;Phase;Genre;N° uniques liés;Tâches liées;Début;Fin");
    expect(lignes).toContain("Sous-projet B;Avant-projet (APS + APD);Phase;1, 7;Avant-projet sommaire (APS) / Avant-projet détaillé (APD);22/03/2026;09/07/2026");
    expect(lignes.length - 1).toBe(doc.graphique.elements.length);
  });
});

describe("arbre des tâches", () => {
  const profond = planningProfond().taches;
  const arbre = arbreTaches(profond);
  const wbs = (nom: string, rang = 0) => arbre.wbs.get(profond.filter((t) => t.nom === nom)[rang].cle);

  it("numéros WBS : rang parmi les tâches de même parent, dans l'ordre du planning", () => {
    expect(profond.slice(0, 5).map((t) => arbre.wbs.get(t.cle))).toEqual(["1", "1.1", "1.1.1", "1.1.1.1", "1.1.1.1.1"]);
    expect(wbs("Projet (PRO)")).toBe("2");
    expect(wbs("Plans de principe")).toBe("1.1.3");
    expect(wbs("Visa du contrôleur")).toBe("1.1.1.1.2");
    expect(arbre.profondeurMax).toBe(5);
  });

  it("planning à plat : 1, 2, 3…, aucune tâche à sous-tâches", () => {
    const plat = arbreTaches(profond.slice(0, 4).map((t) => ({ ...t, parent: null, niveau: 1 })));
    expect([...plat.wbs.values()]).toEqual(["1", "2", "3", "4"]);
    expect(plat.enfants.size).toBe(0);
    expect(plat.profondeurMax).toBe(1);
  });

  it("niveau choisi : 3 montre les niveaux 1 à 3 (52 lignes) ; 1 les quatre phases ; « Tout » les 148 tâches", () => {
    expect(lignesVisibles(arbre, replisDuNiveau(arbre, 3)).length).toBe(52);
    expect(lignesVisibles(arbre, replisDuNiveau(arbre, 1)).map((c) => arbre.wbs.get(c))).toEqual(["1", "2", "3", "4"]);
    expect(lignesVisibles(arbre, replisDuNiveau(arbre, null)).length).toBe(148);
  });

  it("replier une phase cache ses sous-tâches affichées ; le compteur dit combien elle en cache en tout", () => {
    const premiere = profond[0].cle;
    const replis = replisDuNiveau(arbre, 3);
    expect(lignesVisibles(arbre, new Set([...replis, premiere])).length).toBe(52 - 12);
    expect(arbre.descendants.get(premiere)).toBe(36);
  });

  it("filtre : les tâches qui répondent avec leurs ancêtres, quel que soit le repli ; un numéro WBS trouve la tâche et ses sous-tâches", () => {
    const lignes = lignesTaches(profond, []);
    const retenues = filtrerLignes(lignes, "visa du controleur", false).map((l) => l.tache.cle);
    const affichees = avecAncetres(arbre, retenues);
    expect(retenues.length).toBe(12);
    expect(affichees.length).toBe(12 + 4 + 12 + 12 + 12);
    expect(affichees.slice(0, 5).map((c) => arbre.wbs.get(c))).toEqual(["1", "1.1", "1.1.1", "1.1.1.1", "1.1.1.1.2"]);
    expect(filtrerLignes(lignes, "1.2", false, arbre.wbs).map((l) => arbre.wbs.get(l.tache.cle))).toEqual(["1.2", "1.2.1", "1.2.1.1", "1.2.1.1.1", "1.2.1.1.2", "1.2.1.2", "1.2.2", "1.2.2.1", "1.2.2.2", "1.2.3", "1.2.3.1", "1.2.3.2"]);
    expect(filtrerLignes(lignes, "2001", false, arbre.wbs).map((l) => l.tache.cle)).toEqual(["2001"]);
  });

  it("alerte : une récapitulative repliée compte les non rattachées cachées dessous", () => {
    const lignes = lignesTaches(profond, []);
    const dessous = orphelinesDessous(arbre, lignes.filter((l) => l.orpheline).map((l) => l.tache.cle));
    // Phase 1 : 15 sous-études sans contrôles + 6 contrôles = 21 feuilles non rattachées.
    expect(dessous.get(profond[0].cle)).toBe(21);
    const avecPhase = lignesTaches(profond, [{ id: "p1", source: "s", genre: "tache", cles: [profond[0].cle], nom: null, court: null, auto: false, nature: null }]);
    expect(orphelinesDessous(arbre, avecPhase.filter((l) => l.orpheline).map((l) => l.tache.cle)).get(profond[0].cle)).toBeUndefined();
  });
});

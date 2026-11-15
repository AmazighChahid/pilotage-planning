// Essais des composants communs, hors interface : graduations des axes, recherche, filtre, tri et export de la grille.
import { describe, expect, it } from "vitest";
import { decimalesDuPas, graduations, pasRond } from "./echelle";
import { enCsv, filtrer, indexRecherche, texteCellule, trier, type ColonneGrille, type FiltreGrille } from "./logiqueGrille";

describe("axe des valeurs", () => {
  it("graduations rondes qui couvrent les données, zéro compris", () => {
    expect(graduations(0, 87)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(graduations(0, 100)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(graduations(-12, 31)).toEqual([-20, -10, 0, 10, 20, 30, 40]);
    expect(graduations(0, 0.9)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(graduations(0, 1.1)).toEqual([0, 0.25, 0.5, 0.75, 1, 1.25]);
  });

  it("valeurs entières : jamais de graduation à virgule ; étendue nulle ouverte d'une unité", () => {
    expect(graduations(0, 3, 5, true)).toEqual([0, 1, 2, 3]);
    expect(graduations(0, 12, 5, true)).toEqual([0, 5, 10, 15]);
    expect(graduations(0, 0, 5, true)).toEqual([0, 1]);
    expect(pasRond(11, 5, true)).toBe(5);
  });

  it("décimales d'un pas", () => {
    expect([decimalesDuPas(20), decimalesDuPas(0.5), decimalesDuPas(0.25)]).toEqual([0, 1, 2]);
  });
});

interface Ligne { cle: string; nom: string; marge: number | null; critique: boolean; fin: number | null }
const LIGNES: Ligne[] = [
  { cle: "10", nom: "Études de sol", marge: 12, critique: false, fin: 3 },
  { cle: "2", nom: "Fondations ; reprise", marge: -3.5, critique: true, fin: 1 },
  { cle: "33", nom: "Charpente \"métallique\"", marge: null, critique: false, fin: null },
  { cle: "4", nom: "Réception", marge: 0, critique: true, fin: 2 },
];
const COLONNES: ColonneGrille<Ligne>[] = [
  { id: "cle", titre: "N°", largeur: 60, valeur: (l) => l.cle },
  { id: "nom", titre: "Tâche", largeur: 200, valeur: (l) => l.nom },
  { id: "marge", titre: "Marge", largeur: 80, valeur: (l) => l.marge },
  { id: "critique", titre: "Critique", largeur: 80, valeur: (l) => l.critique },
  { id: "fin", titre: "Fin", largeur: 80, valeur: (l) => l.fin, texte: (l) => (l.fin === null ? "" : `J${l.fin}`) },
];
const colonne = (id: string) => COLONNES.find((c) => c.id === id) as ColonneGrille<Ligne>;
const TOUS = LIGNES.map((_, i) => i);
const CRITIQUES: FiltreGrille<Ligne> = { id: "critiques", libelle: "Critiques", garde: (l) => l.critique };
const SANS_MARGE: FiltreGrille<Ligne> = { id: "sans", libelle: "Sans marge", garde: (l) => l.marge === null };

describe("grille", () => {
  it("texte d'une cellule : texte de la colonne, sinon valeur à la française", () => {
    expect(COLONNES.map((c) => texteCellule(c, LIGNES[1]))).toEqual(["2", "Fondations ; reprise", "-3,5", "oui", "J1"]);
    expect(COLONNES.map((c) => texteCellule(c, LIGNES[2]))).toEqual(["33", "Charpente \"métallique\"", "", "non", ""]);
  });

  it("recherche sans accents ni casse, tous les mots exigés, dans toutes les colonnes", () => {
    const index = indexRecherche(LIGNES, COLONNES);
    expect(filtrer(LIGNES, index, "etudes", [])).toEqual([0]);
    expect(filtrer(LIGNES, index, "RÉCEPTION oui", [])).toEqual([3]);
    expect(filtrer(LIGNES, index, "charpente oui", [])).toEqual([]);
    expect(filtrer(LIGNES, index, "j2", [])).toEqual([3]);
    expect(filtrer(LIGNES, null, "  ", [])).toEqual(TOUS);
  });

  it("pastilles : une ligne reste si une pastille enfoncée la garde ; recherche et pastilles se cumulent", () => {
    expect(filtrer(LIGNES, null, "", [CRITIQUES])).toEqual([1, 3]);
    expect(filtrer(LIGNES, null, "", [CRITIQUES, SANS_MARGE])).toEqual([1, 2, 3]);
    expect(filtrer(LIGNES, indexRecherche(LIGNES, COLONNES), "fondations", [CRITIQUES, SANS_MARGE])).toEqual([1]);
  });

  it("tri : nombres par grandeur, textes à la française, cellules vides à la fin dans les deux sens", () => {
    expect(trier(LIGNES, TOUS, colonne("marge"), "asc")).toEqual([1, 3, 0, 2]);
    expect(trier(LIGNES, TOUS, colonne("marge"), "desc")).toEqual([0, 3, 1, 2]);
    expect(trier(LIGNES, TOUS, colonne("cle"), "asc")).toEqual([1, 3, 0, 2]);
    expect(trier(LIGNES, TOUS, colonne("nom"), "asc")).toEqual([2, 0, 1, 3]);
    expect(trier(LIGNES, TOUS, colonne("critique"), "asc")).toEqual([1, 3, 0, 2]);
    expect(trier(LIGNES, [3, 0], colonne("fin"), "asc")).toEqual([3, 0]);
  });

  it("export CSV : titres, séparateur « ; », guillemets doublés, BOM et fins de ligne Windows", () => {
    expect(enCsv(LIGNES.slice(1, 3), COLONNES)).toBe("﻿N°;Tâche;Marge;Critique;Fin\r\n2;\"Fondations ; reprise\";-3,5;oui;J1\r\n33;\"Charpente \"\"métallique\"\"\";;non;\r\n");
  });
});

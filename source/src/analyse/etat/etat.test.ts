// Essais de la session, hors de React : pile d'annulation (cent pas, geste continu, écritures de l'outil gardées), cache des résultats dérivés.
import { describe, expect, it } from "vitest";
import { etudeExemple } from "../exemple";
import { choisirVersions, corrigerDateEtat, journaliser, renommerEtude } from "../modele";
import type { Etude } from "../types";
import type { ContexteCalcul } from "./contrat";
import { annuler, consigner, modifier, PILE, PILE_VIDE, retablir, type Pile } from "./pile";
import { resultat, type CacheResultats } from "./resultats";

const depart = (): Pile => ({ ...PILE_VIDE, etude: etudeExemple() });
const titre = (pile: Pile) => pile.etude?.titre;

describe("pile d'annulation", () => {
  it("modifier, annuler, rétablir : l'étude revient puis repart ; une nouvelle modification efface ce qui était à rétablir", () => {
    const a = modifier(depart(), (e) => renommerEtude(e, "Un"));
    const b = modifier(a, (e) => renommerEtude(e, "Deux"));
    expect([titre(b), b.passe.length]).toEqual(["Deux", 2]);
    const retour = annuler(b);
    expect([titre(retour), retour.futur.length]).toEqual(["Un", 1]);
    expect(titre(retablir(retour))).toBe("Deux");
    expect(modifier(retour, (e) => renommerEtude(e, "Trois")).futur).toEqual([]);
    expect(annuler(depart()).passe).toEqual([]);
  });

  it("une modification sans effet ne laisse aucun pas", () => {
    const pile = depart();
    expect(modifier(pile, (e) => e)).toBe(pile);
    expect(modifier(PILE_VIDE, (e) => renommerEtude(e, "Sans étude"))).toBe(PILE_VIDE);
  });

  it("cent pas d'annulation au plus : les plus anciens sortent", () => {
    let pile = depart();
    for (let n = 1; n <= PILE + 5; n++) pile = modifier(pile, (e) => renommerEtude(e, `Titre ${n}`));
    expect(pile.passe).toHaveLength(PILE);
    for (let n = 0; n < PILE + 5; n++) pile = annuler(pile);
    expect(titre(pile)).toBe("Titre 5");
  });

  it("un geste continu ne fait qu'un pas", () => {
    let pile = depart();
    const origine = titre(pile);
    for (const lettre of ["A", "At", "Ate"]) pile = modifier(pile, (e) => renommerEtude(e, lettre), "titre");
    expect(pile.passe).toHaveLength(1);
    pile = modifier(pile, (e) => renommerEtude(e, "Autre"));
    expect(pile.passe).toHaveLength(2);
    expect(titre(annuler(annuler(pile)))).toBe(origine);
  });

  it("ce que l'outil consigne ne fait pas de pas, et reste quand on annule ou rétablit", () => {
    const ligne = { quand: 1, phase: "Lecture", millisecondes: 12, lignes: 60 };
    const modifiee = modifier(depart(), (e) => renommerEtude(e, "Renommée"));
    const consignee = consigner(modifiee, (e) => journaliser(e, ligne));
    expect(consignee.passe).toHaveLength(1);
    const annulee = annuler(consignee);
    expect([titre(annulee), annulee.etude?.journal]).toEqual(["Extension de l'atelier de montage", [ligne]]);
    expect(retablir(annulee).etude?.journal).toEqual([ligne]);
  });
});

describe("résultats dérivés", () => {
  const contexte = (etude: Etude): ContexteCalcul => ({ etude, m: etude.versions.find((v) => v.id === etude.m) ?? null, m1: etude.versions.find((v) => v.id === etude.m1) ?? null, parametres: etude.parametres });
  const compteur = () => {
    let appels = 0;
    return { calcul: (c: ContexteCalcul) => ({ rang: ++appels, taches: c.m?.planning.taches.length ?? 0 }), appels: () => appels };
  };

  it("un calcul n'est fait qu'une fois tant que M, M-1 et les paramètres ne changent pas, même si le reste de l'étude change", () => {
    const cache: CacheResultats = new Map();
    const etude = etudeExemple();
    const { calcul, appels } = compteur();
    const premier = resultat(cache, "essai", contexte(etude), calcul);
    expect(resultat(cache, "essai", contexte(journaliser(renommerEtude(etude, "Autre titre"), { quand: 1, phase: "Lecture", millisecondes: 1, lignes: 1 })), calcul)).toBe(premier);
    expect(appels()).toBe(1);
    expect(premier.taches).toBe(61);
  });

  it("le calcul est refait quand M ou M-1 change, quand une date d'état est corrigée, quand un paramètre change", () => {
    const cache: CacheResultats = new Map();
    const etude = etudeExemple();
    const { calcul, appels } = compteur();
    resultat(cache, "essai", contexte(etude), calcul);
    resultat(cache, "essai", contexte(choisirVersions(etude, "v1", null)), calcul);
    expect(appels()).toBe(2);
    resultat(cache, "essai", contexte(corrigerDateEtat(etude, "v2", 0)), calcul);
    expect(appels()).toBe(3);
    resultat(cache, "essai", contexte({ ...etude, parametres: { seuil: 3 } }), calcul);
    expect(appels()).toBe(4);
  });

  it("les dépendances données refont le calcul quand elles changent ; deux clés ne se mêlent pas", () => {
    const cache: CacheResultats = new Map();
    const c = contexte(etudeExemple());
    const { calcul, appels } = compteur();
    resultat(cache, "chemin", c, calcul, ["58"]);
    resultat(cache, "chemin", c, calcul, ["58"]);
    expect(appels()).toBe(1);
    resultat(cache, "chemin", c, calcul, ["43"]);
    resultat(cache, "autre", c, calcul, ["43"]);
    expect(appels()).toBe(3);
    expect(cache.get("chemin")?.duree).toBeGreaterThanOrEqual(0);
  });
});

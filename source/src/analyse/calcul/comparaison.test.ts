// Essais de la comparaison de deux versions : statut d'écart (R-statut), liens (R-liens-modifies), deltas (R-ouvres), catégorie de retard, commentaire d'analyse, compteurs, filtres (A26).
import { describe, expect, it } from "vitest";
import type { Parametres } from "../types";
import { comparer, contraintesModifiees, dureesModifiees, nouvellesTaches, texteAnalyse, texteCategorie, texteImpactJalon, texteStatut, type LigneComparaison } from "./comparaison";
import { jour, lien, planning, type TacheDecrite } from "./essaisQualite";

// Tâche de départ : du lundi 16 au vendredi 20 novembre 2026, 5 jours, avec une ressource.
const T: TacheDecrite = { cle: "T", debut: "2026-11-16 09:00", fin: "2026-11-20 18:00", champs: { dureePrevue: 5, ressources: "Équipe" } };
const avec = (changements: Partial<TacheDecrite>): TacheDecrite => ({ ...T, ...changements, champs: { ...T.champs, ...changements.champs } });
/** Ligne de la tâche T comparée entre sa version M-1 et sa version M. */
const ligne = (m1: TacheDecrite, m: TacheDecrite, parametres: Parametres = {}): LigneComparaison => comparer(planning([m]), planning([m1]), parametres).lignes[0];

describe("statut d'écart", () => {
  it("R-statut : une tâche de M absente de M-1 est nouvelle, une tâche de M-1 absente de M est supprimée, sans complément ; M d'abord, puis les supprimées", () => {
    const c = comparer(planning([{ cle: "B" }, { cle: "N" }, { cle: "A" }]), planning([{ cle: "A" }, { cle: "S", nom: "Supprimée" }, { cle: "B" }, { cle: "S2" }]), {});
    expect(c.lignes.map((l) => [l.cle, l.statut])).toEqual([["B", "inchangee"], ["N", "nouvelle"], ["A", "inchangee"], ["S", "supprimee"], ["S2", "supprimee"]]);
    expect(c.lignes[3]).toMatchObject({ nom: "Supprimée", complements: [], retard: null, deltaDuree: null });
    expect(c.lignes[1]).toMatchObject({ complements: [], retard: null, finM1: null });
  });
  it("R-statut : glissée ou avancée quand l'écart de fin dépasse le seuil de retard ; à 5 jours, ni l'une ni l'autre", () => {
    expect(ligne(T, avec({ fin: "2026-11-30 18:00" }))).toMatchObject({ statut: "glissee", retard: 6 });
    expect(ligne(T, avec({ fin: "2026-11-27 18:00" }))).toMatchObject({ statut: "dates", retard: 5 });
    expect(ligne(avec({ fin: "2026-11-30 18:00" }), T)).toMatchObject({ statut: "avancee", retard: -6 });
    expect(ligne(avec({ fin: "2026-11-27 18:00" }), T)).toMatchObject({ statut: "dates", retard: -5 });
  });
  it("R-statut : le seuil de retard vient des paramètres", () => {
    expect(ligne(T, avec({ fin: "2026-11-24 18:00" }), { "aace.retard": 1 }).statut).toBe("glissee");
    expect(ligne(T, avec({ fin: "2026-11-30 18:00" }), { "aace.retard": 6 }).statut).toBe("dates");
  });
  it("R-statut : priorité glissée, avancement, durée, dates, début, inchangée", () => {
    const toutChange = avec({ debut: "2026-11-17 09:00", fin: "2026-11-30 18:00", avancement: 20, champs: { dureePrevue: 9 } });
    expect(ligne(T, toutChange).statut).toBe("glissee");
    expect(ligne(T, avec({ debut: "2026-11-17 09:00", fin: "2026-11-23 18:00", avancement: 20, champs: { dureePrevue: 9 } })).statut).toBe("avancement");
    expect(ligne(T, avec({ debut: "2026-11-17 09:00", fin: "2026-11-23 18:00", champs: { dureePrevue: 9 } })).statut).toBe("duree");
    expect(ligne(T, avec({ debut: "2026-11-17 09:00", fin: "2026-11-23 18:00" })).statut).toBe("dates");
    expect(ligne(T, avec({ debut: "2026-11-17 09:00" })).statut).toBe("debut");
    expect(ligne(T, avec({})).statut).toBe("inchangee");
  });
  it("R-statut : un changement d'heure seul suffit pour « dates » ou « début » ; une fin absente d'un côté donne « dates »", () => {
    expect(ligne(T, avec({ fin: "2026-11-20 17:00" }))).toMatchObject({ statut: "dates", retard: 0 });
    expect(ligne(T, avec({ debut: "2026-11-16 08:00" }))).toMatchObject({ statut: "debut", deltaDebut: 0 });
    expect(ligne(T, avec({ fin: undefined }))).toMatchObject({ statut: "dates", retard: null });
  });
  it("R-statut : liens, contrainte et criticité s'ajoutent au statut principal sans le remplacer, dans cet ordre", () => {
    const avant = avec({ liens: ["A"], champs: { critique: false, contrainte: "Dès que possible" } });
    const apres = avec({ fin: "2026-11-30 18:00", liens: ["B"], champs: { critique: true, contrainte: "Fin au plus tard le" } });
    const l = ligne(avant, apres);
    expect([l.statut, l.complements]).toEqual(["glissee", ["liens", "contrainte", "criticite"]]);
    expect(texteStatut(l)).toBe("Glissée | Liens modifiés | Contrainte modifiée | Criticité modifiée");
    expect(ligne(avant, avec({ liens: ["A"], champs: { critique: true, contrainte: "Dès que possible" } }))).toMatchObject({ statut: "inchangee", complements: ["criticite"] });
  });
  it("R-statut : une date de contrainte qui change, apparaît ou disparaît modifie la contrainte ; un critique inconnu d'un côté ne modifie pas la criticité", () => {
    const fnlt = (date: string | null) => avec({ champs: { contrainte: "Fin au plus tard le", dateContrainte: date === null ? null : jour(date) } });
    expect(ligne(fnlt("2026-11-27"), fnlt("2026-12-04")).complements).toEqual(["contrainte"]);
    expect(ligne(fnlt(null), fnlt("2026-12-04")).complements).toEqual(["contrainte"]);
    expect(ligne(fnlt("2026-11-27"), fnlt("2026-11-27")).complements).toEqual([]);
    expect(ligne(T, avec({ champs: { critique: true } })).complements).toEqual([]);
  });
  it("R-statut, SA-70 : ressources et WBS modifiés s'ajoutent au statut principal, après liens, contrainte et criticité ; l'ordre des ressources ne compte pas", () => {
    const avant = avec({ champs: { ressources: "Équipe; Grue", wbs: "1.2" } });
    const l = ligne(avant, avec({ fin: "2026-11-30 18:00", champs: { ressources: "Équipe", wbs: "1.3" } }));
    expect([l.statut, l.complements, texteStatut(l)]).toEqual(["glissee", ["ressources", "wbs"], "Glissée | Ressources modifiées | WBS modifié"]);
    expect(ligne(avant, avec({ champs: { ressources: "Grue; Équipe", wbs: "1.2" } })).complements).toEqual([]);
    expect(ligne(avant, avec({ champs: { ressources: null, wbs: "1.2" } })).complements).toEqual(["ressources"]);
    expect(ligne(avec({ liens: ["A"], champs: { critique: false, wbs: "1" } }), avec({ liens: ["B"], champs: { critique: true, ressources: "Autre", wbs: "2" } })).complements).toEqual(["liens", "criticite", "ressources", "wbs"]);
  });
  it("R-liens-modifies : mêmes prédécesseurs, types et décalages dans un autre ordre = liens égaux ; un type, un décalage ou un prédécesseur changé = liens modifiés", () => {
    const liens = [lien("A"), lien("B", "DD", 2), lien("C", "FF", -1)];
    expect(ligne(avec({ liens }), avec({ liens: [liens[2], liens[0], liens[1]] })).complements).toEqual([]);
    expect(ligne(avec({ liens }), avec({ liens: [lien("A"), lien("B", "DD", 2.0000001), lien("C", "FF", -1)] })).complements).toEqual([]);
    expect(ligne(avec({ liens }), avec({ liens: [lien("A"), lien("B", "FD", 2), lien("C", "FF", -1)] })).complements).toEqual(["liens"]);
    expect(ligne(avec({ liens }), avec({ liens: [lien("A"), lien("B", "DD", 3), lien("C", "FF", -1)] })).complements).toEqual(["liens"]);
    expect(ligne(avec({ liens }), avec({ liens: [lien("A"), lien("B", "DD", 2)] })).complements).toEqual(["liens"]);
  });
});

describe("valeurs d'une ligne", () => {
  it("R-ouvres : les écarts de début et de fin se comptent en jours ouvrés, week-ends sautés ; durée et avancement en différence", () => {
    const l = ligne(avec({ avancement: 10 }), avec({ debut: "2026-11-23 09:00", fin: "2026-12-04 18:00", avancement: 35, champs: { dureePrevue: 10 } }));
    expect(l).toMatchObject({ deltaDebut: 5, retard: 10, deltaDuree: 5, deltaAvancement: 25, dureeM1: 5, dureeM: 10, avancementM1: 10, avancementM: 35, debutM1: jour("2026-11-16 09:00"), debutM: jour("2026-11-23 09:00"), finM1: jour("2026-11-20 18:00"), finM: jour("2026-12-04 18:00") });
    expect(ligne(T, avec({})).deltaDuree).toBe(0);
  });
  it("criticité, contrainte et date de contrainte de chaque version ; tâche terminée, inactive", () => {
    const l = ligne(avec({ champs: { critique: true, contrainte: "Début au plus tôt le", dateContrainte: jour("2026-11-16") } }), avec({ avancement: 100, champs: { critique: false, contrainte: "Doit commencer le", dateContrainte: jour("2026-11-17"), inactive: true } }));
    expect(l).toMatchObject({ critiqueM1: true, critiqueM: false, contrainteM1: "Début au plus tôt le", contrainteM: "Doit commencer le", dateContrainteM1: jour("2026-11-16"), dateContrainteM: jour("2026-11-17"), terminee: true, inactive: true });
    expect(ligne(T, avec({ champs: { finReel: jour("2026-11-20 18:00") } })).terminee).toBe(true);
    expect(ligne(T, T).terminee).toBe(false);
  });
  it("le retard d'un jalon de M est son impact, dès un jour ; le retard contre la référence compare la fin réelle de M à sa fin de référence", () => {
    const jalon = avec({ jalon: true, debut: "2026-11-20 18:00", champs: { dureePrevue: 0 } });
    const glisse = ligne(jalon, avec({ jalon: true, debut: "2026-11-23 18:00", fin: "2026-11-23 18:00", champs: { dureePrevue: 0 } }));
    expect([glisse.impactJalon, texteImpactJalon(glisse)]).toEqual([1, "Jalon retardé : 1 j ouvrés"]);
    expect(ligne(jalon, jalon).impactJalon).toBeNull();
    expect(ligne(T, avec({ fin: "2026-11-23 18:00" })).impactJalon).toBeNull();
    expect(ligne(T, avec({ champs: { finRef: jour("2026-11-18 18:00"), finReel: jour("2026-11-20 18:00") } })).retardReference).toBe(2);
    expect(ligne(T, avec({ champs: { finRef: jour("2026-11-18 18:00") } })).retardReference).toBeNull();
  });
  it("la branche du WBS d'une tâche est sa récapitulative de premier niveau ; aucune pour une tâche de premier niveau", () => {
    const p = planning([{ cle: "1", nom: "Études" }, { cle: "1.1", niveau: 2 }, { cle: "1.1.1", niveau: 3 }, { cle: "2", nom: "Travaux" }]);
    const c = comparer(p, planning([]), {});
    expect(c.lignes.map((l) => [l.cle, l.recap, l.branche])).toEqual([["1", true, null], ["1.1", true, { cle: "1", nom: "Études" }], ["1.1.1", false, { cle: "1", nom: "Études" }], ["2", false, null]]);
  });
});

describe("catégorie de retard", () => {
  it("ajout et suppression de périmètre ; variation normale jusqu'au seuil compris, la même borne que le statut", () => {
    const c = comparer(planning([{ cle: "N" }]), planning([{ cle: "S" }]), {});
    expect(c.lignes.map(texteCategorie)).toEqual(["Ajout de périmètre", "Suppression de périmètre"]);
    expect(ligne(T, avec({ fin: "2026-11-27 18:00" })).categorie).toBe("normale");
    expect(ligne(avec({ fin: "2026-11-27 18:00" }), T).categorie).toBe("normale");
    expect(ligne(T, T, { "aace.retard": 0 })).toMatchObject({ categorie: "normale", statut: "inchangee" });
  });
  it("retard : toutes les causes relevées sont citées, aucune n'écrase les autres", () => {
    const avant = avec({ avancement: 30 });
    const apres = avec({ fin: "2026-11-30 18:00", avancement: 20, champs: { dureePrevue: 6, ressources: null, contrainte: "Doit finir le" } });
    const l = ligne(avant, apres);
    expect([l.categorie, l.causes]).toEqual(["retard", ["ressource", "contrainteDure", "dureeAugmentee", "regression"]]);
    expect(texteCategorie(l)).toBe("Retard : ressource non affectée, contrainte dure, durée augmentée, régression d'avancement");
  });
  it("retard sans signal : cause à investiguer ; une avance au-delà du seuil : récupération de délai, sans cause", () => {
    const retard = ligne(T, avec({ fin: "2026-11-30 18:00" }));
    expect([retard.causes, texteCategorie(retard)]).toEqual([[], "Retard : cause à investiguer"]);
    const avance = ligne(avec({ fin: "2026-11-30 18:00", champs: { ressources: null } }), avec({ champs: { ressources: null } }));
    expect([avance.categorie, avance.causes, texteCategorie(avance)]).toEqual(["recuperation", [], "Récupération de délai"]);
  });
  it("durée augmentée : au-delà du taux de hausse des paramètres, 10 % par défaut", () => {
    const apres = (duree: number) => avec({ fin: "2026-11-30 18:00", champs: { dureePrevue: duree } });
    expect(ligne(T, apres(5.5)).causes).toEqual([]);
    expect(ligne(T, apres(5.6)).causes).toEqual(["dureeAugmentee"]);
    expect(ligne(T, apres(5.6), { "ecarts.dureeAugmentee": 20 }).causes).toEqual([]);
  });
});

describe("commentaire d'analyse", () => {
  it("nouvelle tâche et tâche supprimée", () => {
    const c = comparer(planning([{ cle: "N", champs: { ressources: "Équipe" } }]), planning([{ cle: "S" }]), {});
    expect(c.lignes.map(texteAnalyse)).toEqual(["Nouvelle activité : vérifier son intégration dans la logique du réseau.", "Activité supprimée : documenter la justification (AACE 53R-06)."]);
  });
  it("une tâche glissée garde son commentaire de retard quand elle porte un complément", () => {
    const l = ligne(avec({ liens: ["A"] }), avec({ fin: "2026-11-30 18:00", liens: ["B"] }));
    expect([l.complements, l.analyse]).toEqual([["liens"], ["Retard significatif : 6 j ouvrés (seuil : 5 j)."]]);
  });
  it("retard significatif dès le seuil de retard, avec le seuil qui le déclenche ; retard critique à partir du seuil des jalons sur une tâche critique", () => {
    const critique = (fin: string) => ligne(avec({ champs: { critique: true } }), avec({ fin, champs: { critique: true } }));
    // 9 jours : entre le seuil de retard (5) et celui des jalons (10).
    expect(critique("2026-12-03 18:00").analyse).toEqual(["Retard significatif : 9 j ouvrés (seuil : 5 j)."]);
    expect(critique("2026-12-04 18:00").analyse).toEqual(["Retard critique : 10 j ouvrés sur le chemin critique (seuil : 10 j)."]);
    expect(ligne(T, avec({ fin: "2026-12-04 18:00" })).analyse).toEqual(["Retard significatif : 10 j ouvrés (seuil : 5 j)."]);
    expect(ligne(avec({ champs: { critique: true } }), avec({ fin: "2026-11-30 18:00", champs: { critique: true } }), { "aace.jalons": 6 }).analyse).toEqual(["Retard critique : 6 j ouvrés sur le chemin critique (seuil : 6 j)."]);
  });
  it("récupération d'une tâche avancée ; rien à signaler : RAS", () => {
    expect(ligne(avec({ fin: "2026-11-30 18:00" }), T).analyse).toEqual(["Récupération : 6 j ouvrés d'avance sur M-1."]);
    const l = ligne(T, T);
    expect([l.analyse, texteAnalyse(l)]).toEqual([[], "RAS"]);
  });
  it("remarques de qualité cumulées : ressource manquante, avancement supérieur à 100 %, durée longue, contrainte dure", () => {
    const l = ligne(T, avec({ avancement: 120, champs: { ressources: null, dureePrevue: 45, contrainte: "Début impératif le" } }));
    expect(l.analyse).toEqual(["Ressource manquante (DCMA #10).", "Avancement supérieur à 100 % : donnée invalide (DCMA #9).", "Durée supérieure à 44 j : à décomposer (DCMA #8).", "Contrainte dure : elle fragilise la logique du réseau (DCMA #5)."]);
    expect(ligne(T, avec({ champs: { dureePrevue: 45 } }), { "dcma.dureeLongue": 45 }).analyse).toEqual([]);
  });
  it("une récapitulative n'a ni catégorie ni commentaire, quel que soit son statut", () => {
    const m1 = planning([{ cle: "R", debut: "2026-11-16", fin: "2026-11-20" }, { cle: "A", niveau: 2 }, { cle: "L", champs: { typeActivite: "loe" } }]);
    const m = planning([{ cle: "R", debut: "2026-11-16", fin: "2026-12-04" }, { cle: "A", niveau: 2 }, { cle: "L", champs: { typeActivite: "loe" } }, { cle: "RN" }, { cle: "B", niveau: 2 }]);
    const c = comparer(m, m1, {});
    const recaps = c.lignes.filter((l) => l.recap);
    expect(recaps.map((l) => [l.cle, l.statut, l.categorie, l.analyse, texteCategorie(l), texteAnalyse(l)])).toEqual([["R", "glissee", null, [], "", ""], ["L", "inchangee", null, [], "", ""], ["RN", "nouvelle", null, [], "", ""]]);
  });
});

describe("compteurs et filtres", () => {
  const m1 = planning([
    { cle: "R", debut: "2026-11-16", fin: "2026-11-20" }, { cle: "A", niveau: 2, debut: "2026-11-16", fin: "2026-11-20" }, { cle: "B", niveau: 2, debut: "2026-11-16", fin: "2026-11-30" },
    { cle: "J1", niveau: 2, jalon: true, debut: "2026-11-20", fin: "2026-11-20" }, { cle: "J2", niveau: 2, jalon: true, debut: "2026-11-20", fin: "2026-11-20" }, { cle: "S", niveau: 2 }, { cle: "RS" }, { cle: "S2", niveau: 2 },
  ]);
  const m = planning([
    { cle: "R", debut: "2026-11-16", fin: "2026-11-30" }, { cle: "A", niveau: 2, debut: "2026-11-16", fin: "2026-11-30" }, { cle: "B", niveau: 2, debut: "2026-11-16", fin: "2026-11-20" },
    { cle: "J1", niveau: 2, jalon: true, debut: "2026-11-30", fin: "2026-11-30" }, { cle: "J2", niveau: 2, jalon: true, debut: "2026-11-20", fin: "2026-11-20" }, { cle: "N", niveau: 2 }, { cle: "JN", niveau: 2, jalon: true }, { cle: "RN" }, { cle: "N2", niveau: 2 },
  ]);
  const c = comparer(m, m1, {});
  it("les compteurs portent sur les tâches non récapitulatives et valent le registre filtré par statut", () => {
    expect(c.compteurs).toEqual({ tachesM1: 6, tachesM: 7, nouvelles: 3, supprimees: 2, glissees: 2, avancees: 1, jalons: 2, jalonsGlisses: 1 });
    const registre = (statut: string) => c.lignes.filter((l) => !l.recap && l.statut === statut).length;
    expect([registre("nouvelle"), registre("supprimee"), registre("glissee"), registre("avancee")]).toEqual([c.compteurs.nouvelles, c.compteurs.supprimees, c.compteurs.glissees, c.compteurs.avancees]);
    // Les récapitulatives gardent leur ligne et leur statut, hors compteurs.
    expect(c.lignes.filter((l) => l.recap).map((l) => [l.cle, l.statut])).toEqual([["R", "glissee"], ["RN", "nouvelle"], ["RS", "supprimee"]]);
  });
  it("A26 : nouvelles tâches, tâches dont la durée change, tâches dont la date de contrainte change", () => {
    const avant = planning([{ cle: "A", champs: { dureePrevue: 5, dateContrainte: jour("2026-11-16") } }, { cle: "B", champs: { dureePrevue: 5, dateContrainte: jour("2026-11-16") } }, { cle: "C", champs: { dureePrevue: 5 } }, { cle: "S", champs: { dureePrevue: 5, dateContrainte: jour("2026-11-16") } }]);
    const apres = planning([{ cle: "A", champs: { dureePrevue: 8, dateContrainte: jour("2026-11-16") } }, { cle: "B", champs: { dureePrevue: 5, dateContrainte: jour("2026-11-23") } }, { cle: "C", champs: { dureePrevue: 3, dateContrainte: jour("2026-11-23") } }, { cle: "N", champs: { dureePrevue: 2, dateContrainte: jour("2026-11-23") } }]);
    const e = comparer(apres, avant, {});
    expect(nouvellesTaches(e).map((l) => l.cle)).toEqual(["N"]);
    expect(dureesModifiees(e).map((l) => [l.cle, l.dureeM1, l.dureeM, l.deltaDuree])).toEqual([["A", 5, 8, 3], ["C", 5, 3, -2]]);
    expect(contraintesModifiees(e).map((l) => [l.cle, l.dateContrainteM1, l.dateContrainteM])).toEqual([["B", jour("2026-11-16"), jour("2026-11-23")], ["C", null, jour("2026-11-23")]]);
  });
  it("la comparaison d'un même couple avec les mêmes paramètres est gardée ; d'autres paramètres la refont", () => {
    const parametres = { "aace.retard": 3 };
    expect(comparer(m, m1, parametres)).toBe(comparer(m, m1, parametres));
    expect(comparer(m, m1, { "aace.retard": 3 })).not.toBe(comparer(m, m1, parametres));
  });
});

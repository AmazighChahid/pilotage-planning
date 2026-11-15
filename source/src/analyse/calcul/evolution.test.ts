// Essais de l'évolution du chemin entre M-1 et M : verdict, divergence, type d'écart par priorité, deltas, bilan, ancien chemin.
import { describe, expect, it } from "vitest";
import type { PlanningLu } from "../../types";
import { chemin } from "./chemins";
import { evolutionChemin } from "./evolution";
import { jour, lien, planning, type TacheEssai } from "./planningEssai";

// M-1 : O ← A ← B ← J, cinq jours chacune, enchaînées du lundi 5 janvier 2026 au jalon J du lundi 26.
const M1: TacheEssai[] = [
  { cle: "O", debut: "2026-01-05", fin: "2026-01-09" },
  { cle: "A", debut: "2026-01-12", fin: "2026-01-16", liens: ["O"] },
  { cle: "B", debut: "2026-01-19", fin: "2026-01-23", liens: ["A"] },
  { cle: "J", debut: "2026-01-26", jalon: true, liens: ["B"] },
];
// Planning M : celui de M-1 où des tâches sont modifiées, d'autres ajoutées après elles.
const version = (modifs: Record<string, Partial<TacheEssai>> = {}, ajouts: TacheEssai[] = [], base = M1): PlanningLu => planning([...ajouts, ...base.map((t) => ({ ...t, ...modifs[t.cle] }))]);
const evolution = (m: PlanningLu, m1: PlanningLu | null = planning(M1), parametres = {}) => evolutionChemin(chemin(m, "J", parametres), m1 && chemin(m1, "J", parametres));
const types = (m: PlanningLu, m1?: PlanningLu) => Object.fromEntries(evolution(m, m1).lignes.map((l) => [l.cle, l.type]));

describe("evolution", () => {
  it("A34 : sans changement, pas d'évolution, toutes les tâches constantes, bilan nul", () => {
    const e = evolution(version());
    expect(e.verdict).toBe("inchange");
    expect(e.divergence).toBeNull();
    expect(e.lignes.map((l) => l.type)).toEqual(["constante", "constante", "constante", "constante"]);
    expect(e.bilan).toEqual({ taches: 4, duree: 0, decalage: 0, calendrier: 0, contrainte: 0, debutPilotant: 0, total: 0, glissementFin: 0 });
    expect(e.ancienChemin).toEqual([]);
  });

  it("R-ecart-chemin : une durée allongée fait un « Evo durée », et le bilan explique le glissement de la cible", () => {
    // A dure 7 jours au lieu de 5 : B et J reculent de 2 jours ouvrés.
    const e = evolution(version({ A: { fin: "2026-01-20" }, B: { debut: "2026-01-21", fin: "2026-01-27" }, J: { debut: "2026-01-28" } }));
    expect(e.verdict).toBe("inchange");
    expect(e.lignes.map((l) => [l.cle, l.type, l.deltaDuree, l.deltaDebut, l.deltaFin])).toEqual([["J", "constante", 0, 2, 2], ["B", "constante", 0, 2, 2], ["A", "duree", 2, 0, 2], ["O", "constante", 0, 0, 0]]);
    expect(e.bilan).toMatchObject({ duree: 2, total: 2, glissementFin: 2 });
    expect(e.lignes[2]).toMatchObject({ dureeM: 7, dureeM1: 5, debutM1: jour("2026-01-12"), finM: jour("2026-01-20"), pilotantM: { cle: "O" }, pilotantM1: { cle: "O" }, pilotantChange: false });
  });

  it("A34 : un prédécesseur nouveau qui pilote fait évoluer le chemin ; divergence, lien ajouté, tâche nouvelle, ancien chemin suivi", () => {
    // N, trois jours, s'insère entre A et B ; B garde son lien vers A.
    const m = version({ B: { debut: "2026-01-22", fin: "2026-01-28", liens: ["A", "N"] }, J: { debut: "2026-01-29" } }, [{ cle: "N", debut: "2026-01-19", fin: "2026-01-21", liens: ["A"] }]);
    const e = evolution(m);
    expect(e.verdict).toBe("evolue");
    expect(e.divergence).toEqual({ rang: 2, tache: { cle: "B", nom: "B" }, pilotantM: { cle: "N", nom: "N" }, pilotantM1: { cle: "A", nom: "A" } });
    expect(e.lignes.map((l) => [l.cle, l.type])).toEqual([["J", "constante"], ["B", "ajout-lien"], ["N", "nouvelle"], ["A", "constante"], ["O", "constante"]]);
    expect(e.lignes[1]).toMatchObject({ pilotantChange: true, lienAjoute: true, lienSupprime: false, deltaDebutPilotant: 3 });
    expect(e.lignes[2]).toMatchObject({ nouvelle: true, deltaDuree: 3, deltaDebut: null, deltaFin: null, dureeM1: null });
    // Le bilan s'arrête à la tâche qui change de pilotant : son début recule de 3 jours, comme la fin de la cible.
    expect(e.bilan).toEqual({ taches: 2, duree: 0, decalage: 0, calendrier: 0, contrainte: 0, debutPilotant: 3, total: 3, glissementFin: 3 });
    expect(e.ancienChemin.map((a) => [a.cle, a.presenteM, a.pilotantM?.cle ?? null, a.deltaFin])).toEqual([["A", true, "O", 0], ["O", true, null, 0]]);
  });

  it("R-ecart-chemin : priorités « Ajout lien », « New », « Suppression lien », constante, durée, pilotant", () => {
    const n: TacheEssai = { cle: "N", debut: "2026-01-19", fin: "2026-01-21", liens: ["A"] };
    // Le lien vers l'ancien pilotant disparaît : la suppression passe devant l'ajout.
    expect(types(version({ B: { debut: "2026-01-22", fin: "2026-01-28", liens: ["N"] }, J: { debut: "2026-01-29" } }, [n]))).toMatchObject({ B: "suppression-lien", N: "nouvelle" });
    // K et A précèdent B dans les deux versions ; K finit plus tard en M et prend le pilotage : ni ajout ni suppression.
    const k = (fin: string): TacheEssai => ({ cle: "K", debut: "2026-01-05", fin });
    const avecK = (modifs: Record<string, Partial<TacheEssai>>, fin: string) => version({ B: { liens: ["A", "K"] }, ...modifs }, [k(fin)]);
    const m1 = avecK({}, "2026-01-14");
    expect(types(avecK({ B: { debut: "2026-01-21", fin: "2026-01-27", liens: ["A", "K"] }, J: { debut: "2026-01-28" } }, "2026-01-20"), m1)).toMatchObject({ J: "constante", B: "pilotant" });
    // Même changement de pilotant, mais la durée de B change aussi : la durée masque le pilotant.
    expect(types(avecK({ B: { debut: "2026-01-21", fin: "2026-01-28", liens: ["A", "K"] }, J: { debut: "2026-01-29" } }, "2026-01-20"), m1)).toMatchObject({ B: "duree" });
  });

  it("R-ecart-chemin : priorités date contrainte, calendrier, décalage ; tolérance de calendrier réglable", () => {
    // Origine ancrée par sa contrainte, qui recule de 2 jours : tout le chemin suit.
    const ancre = (jourContrainte: string, taches = M1) => taches.map((t) => (t.cle === "O" ? { ...t, champs: { dateContrainte: jour(jourContrainte) } } : t));
    const recul: Record<string, Partial<TacheEssai>> = { O: { debut: "2026-01-07", fin: "2026-01-13" }, A: { debut: "2026-01-14", fin: "2026-01-20" }, B: { debut: "2026-01-21", fin: "2026-01-27" }, J: { debut: "2026-01-28" } };
    const e = evolution(planning(ancre("2026-01-07", M1.map((t) => ({ ...t, ...recul[t.cle] })))), planning(ancre("2026-01-05")));
    expect(e.lignes[3]).toMatchObject({ cle: "O", type: "contrainte", contrainte: "decalee", deltaContrainte: 2, deltaCalendrier: 0 });
    expect(e.bilan).toMatchObject({ contrainte: 2, total: 2, glissementFin: 2 });
    expect(evolution(planning(ancre("2026-01-05")), planning(M1)).lignes[3]).toMatchObject({ type: "contrainte", contrainte: "nouvelle", deltaContrainte: 0 });
    expect(evolution(planning(M1), planning(ancre("2026-01-05"))).lignes[3]).toMatchObject({ type: "contrainte", contrainte: "supprimee" });

    // B commence 5 jours ouvrés plus tard sans que son lien change : écart de calendrier.
    const tard = version({ B: { debut: "2026-01-26", fin: "2026-01-30" }, J: { debut: "2026-02-02" } });
    expect(evolution(tard).lignes[1]).toMatchObject({ cle: "B", type: "calendrier", deltaCalendrier: 5, deltaDecalage: 0 });
    expect(evolution(tard).bilan).toMatchObject({ calendrier: 5, total: 5, glissementFin: 5 });
    // Sous la tolérance (4 jours par défaut), l'écart de calendrier vaut 0 : la tâche est constante.
    const peu = version({ B: { debut: "2026-01-21", fin: "2026-01-27" }, J: { debut: "2026-01-28" } });
    expect(evolution(peu).lignes[1]).toMatchObject({ type: "constante", deltaCalendrier: 0, deltaDebut: 2 });
    expect(evolution(peu, planning(M1), { "chemins.calendrier": 2 }).lignes[1]).toMatchObject({ type: "calendrier", deltaCalendrier: 2 });

    // Le même recul de 5 jours porté par le décalage du lien pilotant : « Evo décalage », rien au calendrier.
    const decale = version({ B: { debut: "2026-01-26", fin: "2026-01-30", liens: [lien("A", "FD", 5)] }, J: { debut: "2026-02-02" } });
    expect(evolution(decale).lignes[1]).toMatchObject({ type: "decalage", deltaDecalage: 5, deltaCalendrier: 0, decalageM: 5, decalageM1: 0 });
    expect(evolution(decale).bilan).toMatchObject({ decalage: 5, total: 5, glissementFin: 5 });
  });

  it("A34 : un jalon nouveau ajoute au chemin son écart au pilotant", () => {
    // Jalon N posé 3 jours ouvrés après la fin de A, devant B.
    const m = version({ B: { debut: "2026-01-22", fin: "2026-01-28", liens: ["N"] }, J: { debut: "2026-01-29" } }, [{ cle: "N", debut: "2026-01-21", jalon: true, liens: ["A"] }]);
    expect(evolution(m).lignes[2]).toMatchObject({ cle: "N", type: "nouvelle", deltaDuree: 0, deltaCalendrier: 3 });
  });

  it("A34 : l'ancien chemin est suivi dans M, tâche disparue comprise", () => {
    // En M, B n'est plus précédée de A mais de N ; A et O ont disparu.
    const m = planning([{ cle: "N", debut: "2026-01-12", fin: "2026-01-16" }, { cle: "B", debut: "2026-01-19", fin: "2026-01-23", liens: ["N"] }, { cle: "J", debut: "2026-01-26", jalon: true, liens: ["B"] }]);
    const e = evolution(m);
    expect(e.divergence).toMatchObject({ rang: 2, tache: { cle: "B" }, pilotantM: { cle: "N" }, pilotantM1: { cle: "A" } });
    expect(e.lignes[1]).toMatchObject({ type: "suppression-lien", pilotantM1: { cle: "A", nom: "A" } });
    expect(e.ancienChemin).toEqual([
      { cle: "A", nom: "A", debutM1: jour("2026-01-12"), finM1: jour("2026-01-16"), dureeM1: 5, presenteM: false, pilotantM: null, debutM: null, finM: null, deltaFin: null },
      { cle: "O", nom: "O", debutM1: jour("2026-01-05"), finM1: jour("2026-01-09"), dureeM1: 5, presenteM: false, pilotantM: null, debutM: null, finM: null, deltaFin: null },
    ]);
  });

  it("A34 : un chemin plus court en M est une évolution, la divergence est à sa fin", () => {
    // A perd son prédécesseur : le chemin de M s'arrête à A.
    const e = evolution(version({ A: { liens: [] } }));
    expect(e.verdict).toBe("evolue");
    expect(e.divergence).toEqual({ rang: 3, tache: { cle: "A", nom: "A" }, pilotantM: null, pilotantM1: { cle: "O", nom: "O" } });
    expect(e.lignes[2]).toMatchObject({ cle: "A", type: "suppression-lien", lienSupprime: true, lienAjoute: false });
    expect(e.ancienChemin.map((a) => a.cle)).toEqual(["O"]);
  });

  it("A34 : cible absente de M-1, cible absente de M, pas de M-1 : le verdict le dit", () => {
    const sansJ = planning(M1.filter((t) => t.cle !== "J"));
    const absente = evolution(planning(M1), sansJ);
    expect(absente).toMatchObject({ verdict: "cible-absente-m1", divergence: null, bilan: null, ancienChemin: [] });
    expect(absente.lignes.map((l) => l.type)).toEqual(["nouvelle", "constante", "constante", "constante"]);
    expect(evolution(sansJ)).toEqual({ verdict: "cible-absente-m", divergence: null, lignes: [], bilan: null, ancienChemin: [] });
    expect(evolution(planning(M1), null)).toEqual({ verdict: "sans-m1", divergence: null, lignes: [], bilan: null, ancienChemin: [] });
  });
});

// Essais de l'étude d'exemple : ce que les écrans attendent d'y trouver (trois niveaux, quatre types de lien, décalages, contraintes, marges, réel et prévu, jalons, écarts entre M-1 et M).
import { describe, expect, it } from "vitest";
import { enIso } from "../../modele";
import { analyser } from "../calcul";
import { controlerLecture, controlerVersions } from "../modele";
import { CIBLE_EXEMPLE, etudeExemple, etudeQuatreMois, planningExemple } from ".";

const m1 = planningExemple("m1");
const m = planningExemple("m");
const tache = (planning: typeof m, cle: string) => {
  const t = analyser(planning).index.get(cle);
  if (!t) throw new Error(`tâche ${cle} absente`);
  return t;
};

describe("étude d'exemple", () => {
  it("deux versions d'une soixantaine de tâches sur trois niveaux, clés uniques, dates d'état à un mois d'écart", () => {
    for (const p of [m1, m]) {
      expect(p.taches.length).toBeGreaterThanOrEqual(58);
      expect(p.taches.length).toBeLessThanOrEqual(64);
      expect(new Set(p.taches.map((t) => t.cle)).size).toBe(p.taches.length);
      expect(new Set(p.taches.map((t) => t.niveau))).toEqual(new Set([1, 2, 3]));
      expect(p.taches.every((t) => t.debut !== null && t.fin !== null && t.debut <= t.fin)).toBe(true);
      expect(controlerLecture(p, null)).toEqual({ refus: null, confirmation: null, homonyme: null, alertes: [] });
    }
    expect([enIso(m1.dateEtat as number), enIso(m.dateEtat as number)]).toEqual(["2026-09-30", "2026-10-30"]);
  });

  it("liens des quatre types, décalages positifs et négatifs, contraintes souples et dures, niveau d'effort", () => {
    const liens = m.taches.flatMap((t) => t.liens);
    expect(new Set(liens.map((l) => l.type))).toEqual(new Set(["FD", "DD", "FF", "DF"]));
    expect(liens.some((l) => l.decalage > 0)).toBe(true);
    expect(liens.some((l) => l.decalage < 0)).toBe(true);
    const taches = analyser(m).taches;
    expect(taches.filter((t) => t.contrainte !== null).map((t) => t.contrainte)).toEqual(expect.arrayContaining(["Début au plus tôt le", "Fin au plus tard le", "Doit finir le"]));
    expect(taches.filter((t) => t.contrainteDure)).toHaveLength(1);
    expect(tache(m, "45")).toMatchObject({ recap: true, nom: "Pilotage du chantier" });
    expect(m.taches.filter((t) => t.jalon).length).toBeGreaterThanOrEqual(10);
  });

  it("R-entrainement : les dates suivent les liens (FD avec décalage, DD, FF, DF)", () => {
    // Dallage : fin des fondations + 5 jours ouvrés de séchage.
    expect([enIso(tache(m1, "31").fin as number), enIso(tache(m1, "32").debut as number)]).toEqual(["2026-07-17", "2026-07-27"]);
    // Plans des réseaux : cinq jours après le début des plans de génie civil.
    expect([enIso(tache(m1, "10").debut as number), enIso(tache(m1, "11").debut as number)]).toEqual(["2026-03-02", "2026-03-09"]);
    // Contrôle en usine : il finit avec la fabrication.
    expect(enIso(tache(m1, "24").fin as number)).toBe(enIso(tache(m1, "23").fin as number));
    // Formation des opérateurs : elle finit quand la mise en service commence.
    expect(enIso(tache(m1, "50").fin as number)).toBe(enIso(tache(m1, "52").debut as number));
  });

  it("réel et prévu : tâches achevées, en cours et à venir ; marges positives, nulles et négatives ; critiques", () => {
    for (const p of [m1, m]) {
      const feuilles = analyser(p).taches.filter((t) => !t.recap);
      expect(feuilles.filter((t) => t.finReel !== null).length).toBeGreaterThan(20);
      expect(feuilles.filter((t) => t.debutReel !== null && t.finReel === null).length).toBeGreaterThan(0);
      expect(feuilles.filter((t) => t.debutReel === null).length).toBeGreaterThan(10);
      expect(feuilles.some((t) => t.critique === true)).toBe(true);
      expect(feuilles.some((t) => (t.margeTotale ?? 0) > 20)).toBe(true);
      expect(feuilles.every((t) => t.debutRef !== null || ["61", "62", "63"].includes(t.cle))).toBe(true);
    }
    expect(analyser(m).taches.some((t) => (t.margeTotale ?? 0) < 0)).toBe(true);
    expect(analyser(m1).taches.some((t) => (t.margeTotale ?? 0) < 0)).toBe(false);
    // Tâche due non achevée : sa fin est passée à la date d'état, son avancement non.
    expect(tache(m, "63")).toMatchObject({ avancement: 50, finReel: null });
    expect(tache(m, "63").fin as number).toBeLessThan(m.dateEtat as number);
  });

  it("entre M-1 et M : tâches nouvelles, supprimées, glissées, avancées ; lien et date contrainte changés", () => {
    const cles = (p: typeof m) => new Set(p.taches.map((t) => t.cle));
    expect([...cles(m)].filter((c) => !cles(m1).has(c)).sort()).toEqual(["61", "62", "63"]);
    expect([...cles(m1)].filter((c) => !cles(m).has(c)).sort()).toEqual(["59", "60"]);
    // La fabrication dure dix jours de plus : la fin de montage glisse.
    expect(tache(m, "43").fin as number).toBeGreaterThan(tache(m1, "43").fin as number);
    // Les réseaux électriques finissent plus tôt.
    expect(tache(m, "38").fin as number).toBeLessThan(tache(m1, "38").fin as number);
    expect(tache(m, "42").liens).not.toEqual(tache(m1, "42").liens);
    expect(tache(m, "55").dateContrainte).not.toBe(tache(m1, "55").dateContrainte);
  });

  it("étude : M-1 puis M, les deux plus récentes retenues, la fin de projet pour cible, aucun constat sur le couple", () => {
    const etude = etudeExemple();
    expect(etude.versions.map((v) => v.libelle)).toEqual(["Septembre 2026", "Octobre 2026"]);
    expect([etude.m, etude.m1, etude.cible]).toEqual(["v2", "v1", CIBLE_EXEMPLE]);
    expect(tache(m, CIBLE_EXEMPLE).nom).toBe("Fin de projet");
    expect(controlerVersions(etude.versions[1], etude.versions[0])).toEqual([]);
  });

  it("étude sur quatre mois : août à novembre, novembre en M, une séance 2MLA par date d'état depuis septembre, période précédente ouverte à la date d'état d'avant", () => {
    const etude = etudeQuatreMois();
    expect(etude.versions.map((v) => v.libelle)).toEqual(["Août 2026", "Septembre 2026", "Octobre 2026", "Novembre 2026"]);
    expect([etude.m, etude.m1, etude.cible]).toEqual(["v4", "v3", CIBLE_EXEMPLE]);
    expect(etude.seances.map((s) => [enIso(s.precedente), enIso(s.date), enIso(s.horizon), s.version, s.versionPrecedente])).toEqual([
      ["2026-08-31", "2026-09-30", "2026-11-30", "v2", "v1"],
      ["2026-09-30", "2026-10-30", "2026-12-30", "v3", "v2"],
      ["2026-10-30", "2026-11-30", "2027-01-30", "v4", "v3"],
    ]);
    const propose = (s: number, cle: string) => etude.seances[s].lignes.find((l) => l.cle === cle)?.propose;
    // Septembre : la couverture, plus longue qu'en août, finit en retard ; les voiries gardent leurs dates.
    expect([propose(0, "33")?.adherence, propose(0, "34")?.adherence, propose(0, "36")?.robustesse]).toEqual(["oui", "non", "oui"]);
    // Novembre : le montage démarre en avance (« oui ») mais finit plus tard (« non ») ; la réception tient sa date contrainte.
    expect([propose(2, "40")?.adherence, propose(2, "40")?.robustesse, propose(2, "55")?.robustesse]).toEqual(["oui", "non", "oui"]);
  });
});

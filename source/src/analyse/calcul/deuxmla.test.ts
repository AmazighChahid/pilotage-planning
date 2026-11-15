// Essais du 2MLA : fenêtre et périodes, lignes de la revue, propositions, tâches nouvelles, reprise et saisies (« fait » compris), bilan, Pareto, suivi, voyants, re-prévisions, colonnes ajoutées, valeurs par défaut.
import { describe, expect, it } from "vitest";
import { JOUR } from "../../types";
import type { FicheSynthese, LigneRevue, Periode, Seance2MLA } from "../types";
import { bilanSeance, CAUSES_DEFAUT, COLONNES_DEFAUT_2MLA, colonnesDisponibles, etatAvancement, fenetreSeance, ficheVide, pareto, periodeTache, reprendreSaisies, reprevisions, REGLES_VOYANTS, saisirRevue, seance, suiviTaux, trierRevue, valeursColonnes, voyantDonnees, voyantsSeance } from "./deuxmla";
import { jour, planning, type TacheEssai } from "./planningEssai";

// Réunion du mercredi 15 avril 2026 : période 1 du 31 mars au 15 avril, période 2 du 15 avril au 15 juin.
const DATES = fenetreSeance(jour("2026-04-15"), null, {});

const ligne = (cle: string, p: Periode, saisie: Partial<LigneRevue> = {}): LigneRevue => ({ cle, periode: p, nom: cle, wbs: "", debut: null, fin: null, propose: { adherence: null, robustesse: null }, adherence: null, robustesse: null, cause: null, reprevisionDebut: null, reprevisionFin: null, commentaire: "", commentairePrecedent: "", repris: [], criticite: null, revue: false, ...saisie });
const seanceDe = (id: string, date: string, lignes: LigneRevue[]): Seance2MLA => ({ id, date: jour(date), precedente: jour(date) - 15 * JOUR, horizon: jour(date) + 61 * JOUR, version: "m", versionPrecedente: null, perimetre: null, lignes, fiche: ficheVide() });

// Version précédente : quatre tâches prévues du 1er au 7 avril, trois du 11 au 20 mai, une du 10 au 20 avril.
const reel = (debut: string | null, fin: string | null) => ({ debutReel: debut && jour(debut), finReel: fin && jour(fin) });
const AVANT: TacheEssai[] = [
  ...["T1", "T2", "T3", "T4"].map((cle) => ({ cle, debut: "2026-04-01", fin: "2026-04-07" })),
  ...["U1", "U2", "U3"].map((cle) => ({ cle, debut: "2026-05-11", fin: "2026-05-20" })),
  { cle: "V", debut: "2026-04-10", fin: "2026-04-20" },
];
const M: TacheEssai[] = [
  // Finie le jeudi 9, 2 jours ouvrés après le mardi 7 : dans la tolérance.
  { cle: "T1", debut: "2026-04-01", fin: "2026-04-09", champs: reel("2026-04-01", "2026-04-09") },
  // Finie le vendredi 10 : 3 jours ouvrés de retard.
  { cle: "T2", debut: "2026-04-01", fin: "2026-04-10", champs: reel("2026-04-01", "2026-04-10") },
  // Finie en avance.
  { cle: "T3", debut: "2026-04-01", fin: "2026-04-02", champs: reel("2026-04-01", "2026-04-02") },
  // Commencée, pas finie.
  { cle: "T4", debut: "2026-04-01", fin: "2026-04-07", champs: reel("2026-04-01", null) },
  // Absente de la version précédente.
  { cle: "T5", debut: "2026-04-01", fin: "2026-04-07", champs: reel("2026-04-01", "2026-04-07") },
  { cle: "U1", debut: "2026-05-11", fin: "2026-05-22" },
  { cle: "U2", debut: "2026-05-11", fin: "2026-05-25" },
  { cle: "U3", debut: "2026-05-04", fin: "2026-05-13" },
  // Commencée le mardi 14 au lieu du vendredi 10, fin repoussée du lundi 20 au mercredi 22.
  { cle: "V", debut: "2026-04-14", fin: "2026-04-22", champs: reel("2026-04-14", null) },
];
const reponses = (lignes: LigneRevue[]) => Object.fromEntries(lignes.map((l) => [l.cle, [l.propose.adherence, l.propose.robustesse]]));

describe("deuxmla", () => {
  it("R-fenetre : période 1 de la réunion précédente à la réunion, période 2 de la réunion à l'horizon de 2 mois", () => {
    expect(DATES).toEqual({ date: jour("2026-04-15"), precedente: jour("2026-03-31"), horizon: jour("2026-06-15"), perimetre: null });
    // La réunion précédente connue l'emporte sur les 15 jours ; un quantième absent du mois d'arrivée devient son dernier jour.
    expect(fenetreSeance(jour("2026-12-31"), jour("2026-12-10"), {}, "LOT")).toEqual({ date: jour("2026-12-31"), precedente: jour("2026-12-10"), horizon: jour("2027-02-28"), perimetre: "LOT" });
    expect(fenetreSeance(jour("2026-04-15"), null, { "2mla.periodePrecedente": 30, "2mla.horizon": 3 })).toMatchObject({ precedente: jour("2026-03-16"), horizon: jour("2026-07-15") });
  });

  it("R-fenetre : une tâche entre dans la fenêtre par son début ou par sa fin", () => {
    const p = (debut: string, fin: string) => periodeTache(jour(debut), jour(fin), DATES);
    expect(p("2026-04-01", "2026-04-10")).toBe("1");
    expect(p("2026-04-10", "2026-04-20")).toBe("1,2");
    expect(p("2026-04-20", "2026-04-30")).toBe("2");
    expect(p("2026-03-01", "2026-04-02")).toBe("1");
    expect(p("2026-06-01", "2026-09-30")).toBe("2");
    // Le jour de la réunion appartient aux deux périodes ; les bornes sont comprises.
    expect(p("2026-03-01", "2026-04-15")).toBe("1,2");
    expect(p("2026-03-31", "2026-03-31")).toBe("1");
    expect(p("2026-06-15", "2026-08-01")).toBe("2");
    // Une tâche qui enjambe la fenêtre sans y commencer ni y finir n'est pas retenue.
    expect(p("2026-03-01", "2026-06-30")).toBeNull();
    expect(p("2026-01-05", "2026-03-30")).toBeNull();
    expect(periodeTache(null, null, DATES)).toBeNull();
  });

  it("A53, A63 : lignes actives et non récapitulatives de la fenêtre, triées par période, WBS, début ; revue limitée à un périmètre", () => {
    const taches: TacheEssai[] = [
      { cle: "B", nom: "Travaux" },
      { cle: "X1", niveau: 2, debut: "2026-04-20", fin: "2026-04-30" },
      { cle: "X2", niveau: 2, debut: "2026-04-01", fin: "2026-04-10" },
      { cle: "A", nom: "Études" },
      { cle: "Y1", niveau: 2, debut: "2026-04-06", fin: "2026-04-08" },
      { cle: "Y2", niveau: 2, debut: "2026-04-01", fin: "2026-04-03" },
      { cle: "Y3", niveau: 2, debut: "2026-04-10", fin: "2026-04-20" },
      { cle: "Y4", niveau: 2, debut: "2026-07-01", fin: "2026-07-10" },
      { cle: "Y5", niveau: 2, debut: "2026-04-01", fin: "2026-04-03", champs: { inactive: true } },
      { cle: "SOUS", nom: "Plans", niveau: 2 },
      { cle: "Y6", niveau: 3, debut: "2026-05-04", fin: "2026-05-06", champs: { texte1: "Lot 7" } },
    ];
    const lignes = seance(planning(taches), null, DATES, null, {});
    expect(lignes.map((l) => [l.cle, l.periode, l.wbs])).toEqual([["Y2", "1", "Études"], ["Y1", "1", "Études"], ["X2", "1", "Travaux"], ["Y3", "1,2", "Études"], ["Y6", "2", "Plans"], ["X1", "2", "Travaux"]]);
    const absente = (date: "debut" | "fin") => ({ date, reference: null, comparee: null, ecart: null, tenue: null, raison: "tacheAbsente" as const });
    expect(lignes[0]).toEqual(ligne("Y2", "1", { wbs: "Études", debut: jour("2026-04-01"), fin: jour("2026-04-03"), jugements: { tolerance: 2, adherence: [absente("debut"), absente("fin")], robustesse: [] }, realise: { avancement: null, debutReel: null, finReel: null } }));
    // Branche du WBS : la récapitulative et tout ce qu'elle contient ; valeur d'un champ : « champ=valeur ».
    expect(seance(planning(taches), null, { ...DATES, perimetre: "A" }, null, {}).map((l) => l.cle)).toEqual(["Y2", "Y1", "Y3", "Y6"]);
    expect(seance(planning(taches), null, { ...DATES, perimetre: "texte1=Lot 7" }, null, {}).map((l) => l.cle)).toEqual(["Y6"]);
    expect(() => seance(planning(taches), null, { ...DATES, perimetre: "Lot 7" }, null, {})).toThrow(/Périmètre « Lot 7 »/);
    expect(trierRevue([ligne("c", "2"), ligne("b", "1,2"), ligne("a", "1", { wbs: "Z" }), ligne("d", "1", { wbs: "A" })]).map((l) => l.cle)).toEqual(["d", "a", "b", "c"]);
  });

  it("R-adherence : « oui » si chaque date de la période 1 est tenue, date réelle contre date prévue de la version précédente, tolérance de 2 jours ouvrés", () => {
    const r = reponses(seance(planning(M), planning(AVANT), DATES, null, {}));
    expect([r.T1[0], r.T2[0], r.T3[0], r.T4[0], r.T5[0]]).toEqual(["oui", "non", "oui", "non", null]);
    // Hors période 1 : pas de proposition d'adhérence ; à cheval, seul le début est jugé.
    expect([r.U1[0], r.V[0]]).toEqual([null, "oui"]);
    expect(reponses(seance(planning(M), planning(AVANT), DATES, null, { "2mla.tolerance": 3 })).T2[0]).toBe("oui");
    expect(reponses(seance(planning(M), planning(AVANT), DATES, null, { "2mla.tolerance": 1 })).T1[0]).toBe("non");
  });

  it("R-adherence : sans version précédente, ou sans date réelle dans le planning, rien n'est proposé", () => {
    expect(Object.values(reponses(seance(planning(M), null, DATES, null, {}))).flat().every((x) => x === null)).toBe(true);
    const sansReel = reponses(seance(planning(M.map((t) => ({ ...t, champs: {} }))), planning(AVANT), DATES, null, {}));
    expect([sansReel.T1[0], sansReel.T4[0], sansReel.U2[1]]).toEqual([null, null, "non"]);
  });

  it("R-robustesse : « oui » si aucune date de la période 2 n'a reculé de plus que la tolérance depuis la version précédente", () => {
    const r = reponses(seance(planning(M), planning(AVANT), DATES, null, {}));
    expect([r.U1[1], r.U2[1], r.U3[1], r.V[1]]).toEqual(["oui", "non", "oui", "oui"]);
    expect([r.T1[1], r.T2[1]]).toEqual([null, null]);
    // La proposition devient la réponse retenue tant que rien n'est saisi.
    const u2 = seance(planning(M), planning(AVANT), DATES, null, {}).find((l) => l.cle === "U2")!;
    expect([u2.adherence, u2.robustesse]).toEqual([null, "non"]);
  });

  it("R-adherence, R-robustesse : chaque date jugée garde sa référence, la date comparée, l'écart en jours ouvrés, le jugement ou la raison de son absence", () => {
    const lignes = seance(planning(M), planning(AVANT), DATES, null, {});
    const de = (cle: string) => lignes.find((l) => l.cle === cle)!.jugements!;
    const fin = (cle: string) => de(cle).adherence.find((j) => j.date === "fin");
    // Tenue (2 jours de retard, tolérance 2), non tenue (3 jours), en avance (3 jours).
    expect(fin("T1")).toEqual({ date: "fin", reference: jour("2026-04-07"), comparee: jour("2026-04-09"), ecart: 2, tenue: true, raison: null });
    expect(fin("T2")).toMatchObject({ comparee: jour("2026-04-10"), ecart: 3, tenue: false, raison: null });
    expect(fin("T3")).toMatchObject({ comparee: jour("2026-04-02"), ecart: -3, tenue: true });
    // Sans réel : non tenue, sans écart ; tâche nouvelle : sans référence ni jugement.
    expect(fin("T4")).toEqual({ date: "fin", reference: jour("2026-04-07"), comparee: null, ecart: null, tenue: false, raison: "sansReel" });
    expect(de("T5").adherence.map((j) => [j.date, j.reference, j.tenue, j.raison])).toEqual([["debut", null, null, "tacheAbsente"], ["fin", null, null, "tacheAbsente"]]);
    expect(de("T1").tolerance).toBe(2);
    // Robustesse : date prévue de M contre celle d'avant ; à cheval, chaque date dans sa période.
    expect(de("U2").robustesse).toEqual([{ date: "debut", reference: jour("2026-05-11"), comparee: jour("2026-05-11"), ecart: 0, tenue: true, raison: null }, { date: "fin", reference: jour("2026-05-20"), comparee: jour("2026-05-25"), ecart: 3, tenue: false, raison: null }]);
    expect([de("V").adherence.map((j) => j.date), de("V").robustesse.map((j) => j.date)]).toEqual([["debut"], ["fin"]]);
    // Planning sans dates réelles : aucune adhérence jugée.
    const sansReel = seance(planning(M.map((t) => ({ ...t, champs: {} }))), planning(AVANT), DATES, null, {}).find((l) => l.cle === "T1")!;
    expect(sansReel.jugements!.adherence.map((j) => [j.tenue, j.raison])).toEqual([[null, "sansReelles"], [null, "sansReelles"]]);
  });

  it("avancement de la tâche dans la version revue : terminée à 100 % ou avec une fin réelle, en cours si elle a commencé", () => {
    const lignes = seance(planning(M), planning(AVANT), DATES, null, {});
    expect(lignes.find((l) => l.cle === "T4")!.realise).toEqual({ avancement: null, debutReel: jour("2026-04-01"), finReel: null });
    expect([etatAvancement({ avancement: 100, debutReel: null, finReel: null }), etatAvancement({ avancement: null, debutReel: 1, finReel: 2 }), etatAvancement({ avancement: 40, debutReel: null, finReel: null }), etatAvancement({ avancement: null, debutReel: 1, finReel: null }), etatAvancement({ avancement: 0, debutReel: null, finReel: null })]).toEqual(["terminee", "terminee", "enCours", "enCours", "nonCommencee"]);
  });

  it("A56 : re-prévisions et commentaire de la séance précédente repris par clé, et signalés", () => {
    const precedente = seanceDe("s0", "2026-03-31", [ligne("T1", "2", { reprevisionFin: jour("2026-04-09"), commentaire: "Attente plans" }), ligne("T2", "2", { reprevisionDebut: jour("2026-04-02") }), ligne("AUTRE", "2", { commentaire: "Sans suite" })]);
    const lignes = seance(planning(M), planning(AVANT), DATES, precedente, {});
    const de = (cle: string) => lignes.find((l) => l.cle === cle)!;
    expect(de("T1")).toMatchObject({ reprevisionDebut: null, reprevisionFin: jour("2026-04-09"), commentaire: "", commentairePrecedent: "Attente plans", repris: ["reprevisionFin", "commentaire"] });
    expect(de("T2")).toMatchObject({ reprevisionDebut: jour("2026-04-02"), commentairePrecedent: "", repris: ["reprevisionDebut"] });
    expect(de("T3")).toMatchObject({ reprevisionDebut: null, reprevisionFin: null, commentairePrecedent: "", repris: [] });
  });

  it("R-saisie : une saisie l'emporte sur la proposition et reste après un recalcul", () => {
    const precedente = seanceDe("s0", "2026-03-31", [ligne("T1", "2", { reprevisionFin: jour("2026-04-09"), commentaire: "Attente plans" }), ligne("T2", "2", { reprevisionDebut: jour("2026-04-02") })]);
    const saisies: Record<string, Parameters<typeof saisirRevue>[1]> = {
      T1: { revue: true, reprevisionFin: jour("2026-04-14") },
      T2: { adherence: "oui", commentaire: "Vu en réunion" },
      T4: { cause: "Ressources", criticite: "critique" },
    };
    const saisie = seance(planning(M), planning(AVANT), DATES, precedente, {}).map((l) => (saisies[l.cle] ? saisirRevue(l, saisies[l.cle]) : l));
    expect(saisie.find((l) => l.cle === "T1")!.repris).toEqual(["commentaire"]);

    // Recalcul sans tolérance : T1, T2 et U1 sont proposées « non » ; T3 et T4 sortent de la revue.
    const recalculees = seance(planning(M), planning(AVANT), DATES, precedente, { "2mla.tolerance": 0 }).filter((l) => l.cle !== "T3" && l.cle !== "T4");
    const apres = reprendreSaisies(recalculees, saisie);
    const de = (cle: string) => apres.find((l) => l.cle === cle);
    // Ligne revue en réunion : sa réponse est gardée, la proposition est mise à jour à côté ; sa re-prévision saisie reste.
    expect(de("T1")).toMatchObject({ adherence: "oui", propose: { adherence: "non" }, revue: true, reprevisionFin: jour("2026-04-14"), repris: ["commentaire"], commentairePrecedent: "Attente plans" });
    // Les jugements suivent le recalcul, comme la proposition ; une saisie posée ensuite les garde.
    expect(de("T1")!.jugements).toMatchObject({ tolerance: 0, adherence: [{ date: "debut", tenue: true }, { date: "fin", ecart: 2, tenue: false }] });
    expect(saisirRevue(de("T1")!, { adherence: "non" }).jugements).toBe(de("T1")!.jugements);
    // Réponse saisie contre la proposition : gardée ; re-prévision reprise et non touchée : toujours reprise.
    expect(de("T2")).toMatchObject({ adherence: "oui", propose: { adherence: "non" }, commentaire: "Vu en réunion", reprevisionDebut: jour("2026-04-02"), repris: ["reprevisionDebut"] });
    // Réponse restée à la proposition : elle suit la nouvelle proposition.
    expect(de("U1")).toMatchObject({ robustesse: "non", propose: { robustesse: "non" } });
    // Ligne sortie de la revue : gardée si elle porte une saisie, retirée sinon.
    expect(de("T4")).toMatchObject({ cause: "Ressources", criticite: "critique", adherence: "non" });
    expect(de("T3")).toBeUndefined();
    expect(apres.map((l) => l.periode)).toEqual([...apres.map((l) => l.periode)].sort((a, b) => ["1", "1,2", "2"].indexOf(a) - ["1", "1,2", "2"].indexOf(b)));
  });

  it("R-taux-2mla : taux = « oui » / (tâches de la période − « N/A ») ; tout « non » compte, avec ou sans cause", () => {
    const b = bilanSeance(seanceDe("s", "2026-04-15", [
      // Une réponse hors de sa période ne compte pas.
      ligne("a1", "1", { adherence: "oui", robustesse: "non" }),
      ligne("a2", "1", { adherence: "oui" }),
      ligne("a3", "1", { adherence: "non", cause: "Ressources", criticite: "critique" }),
      ligne("a4", "1", { adherence: "non" }),
      ligne("a5", "1", { adherence: "na" }),
      ligne("a6", "1"),
      ligne("b1", "1,2", { adherence: "oui", robustesse: "non", cause: "Ressources", criticite: "sous-critique" }),
      ligne("b2", "2", { robustesse: "oui" }),
      ligne("b3", "2", { robustesse: "non", cause: "Planning", criticite: "critique" }),
      ligne("b4", "2", { robustesse: "na" }),
    ]));
    expect(b.adherence).toEqual({ taches: 7, oui: 3, non: 2, na: 1, aRenseigner: 1, comptees: 6, taux: 0.5 });
    expect(b.robustesse).toEqual({ taches: 4, oui: 1, non: 2, na: 1, aRenseigner: 0, comptees: 3, taux: 1 / 3 });
    expect(b.causes).toEqual([{ cause: "Ressources", adherence: 1, robustesse: 1, occurrence: 2 }, { cause: "Planning", adherence: 0, robustesse: 1, occurrence: 1 }]);
    expect(b.sansCause).toBe(1);
    expect(b.criticites).toEqual([{ criticite: "critique", adherence: 1, robustesse: 1 }, { criticite: "sous-critique", adherence: 0, robustesse: 1 }, { criticite: "pas-critique", adherence: 0, robustesse: 0 }, { criticite: null, adherence: 1, robustesse: 0 }]);
    // Aucune tâche à compter : taux non mesuré.
    expect(bilanSeance(seanceDe("vide", "2026-04-15", [ligne("x", "1", { adherence: "na" })])).adherence.taux).toBeNull();
  });

  it("R-cause-serie : la cause d'une série compte une fois, sur sa première tâche ; les suivantes, « N/A », sortent du dénominateur", () => {
    const b = bilanSeance(seanceDe("s", "2026-04-15", [
      ligne("s1", "1", { adherence: "non", cause: "Interfaces" }),
      ligne("s2", "1", { adherence: "na", cause: "Interfaces" }),
      ligne("s3", "1", { adherence: "na" }),
      ligne("t", "1", { adherence: "oui" }),
    ]));
    expect(b.causes).toEqual([{ cause: "Interfaces", adherence: 1, robustesse: 0, occurrence: 1 }]);
    expect(b.adherence).toMatchObject({ taches: 4, na: 2, comptees: 2, taux: 0.5 });
  });

  it("A59, A61 : Pareto des causes sur les séances avec jauge, et suivi des taux d'une séance à l'autre", () => {
    const non = (cle: string, cause: string) => ligne(cle, "1", { adherence: "non", cause });
    const s1 = seanceDe("s1", "2026-03-01", [non("a", "Ressources"), non("b", "Ressources"), non("c", "Planning"), ligne("d", "1", { adherence: "oui" })]);
    const s2 = seanceDe("s2", "2026-03-15", [non("a", "Ressources"), ligne("d", "1", { adherence: "oui" })]);
    const s3 = seanceDe("s3", "2026-04-01", [non("a", "Planning"), non("b", "Essais"), ligne("d", "2", { robustesse: "oui" })]);
    const p = pareto([s3, s1, s2], 2);
    expect(p.seances.map((s) => s.id)).toEqual(["s1", "s2", "s3"]);
    expect(p.causes).toEqual([
      { cause: "Ressources", parSeance: [2, 1, 0], occurrence: 3, cumul: 0.5, depasse: true },
      { cause: "Planning", parSeance: [1, 0, 1], occurrence: 2, cumul: 5 / 6, depasse: false },
      { cause: "Essais", parSeance: [0, 0, 1], occurrence: 1, cumul: 1, depasse: false },
    ]);
    expect([p.total, p.jauge]).toEqual([6, 2]);
    // Les deux séances les plus récentes seulement.
    expect(pareto([s3, s1, s2], 2, 2)).toMatchObject({ seances: [{ id: "s2" }, { id: "s3" }], total: 3, causes: [{ cause: "Essais" }, { cause: "Planning" }, { cause: "Ressources" }] });
    expect(pareto([], 20)).toEqual({ seances: [], causes: [], total: 0, jauge: 20 });
    expect(suiviTaux([s3, s1, s2]).map((x) => [x.id, x.adherence.taux, x.robustesse.taux])).toEqual([["s1", 0.25, null], ["s2", 0.5, null], ["s3", 0, 1]]);
  });

  it("A60 : voyant « Qualité données planning » déduit de l'âge de la date d'état ; une couleur posée à la main l'emporte ; chaque voyant a sa règle en texte", () => {
    const couleur = (etat: string, reunion: string) => voyantDonnees(jour(etat), jour(reunion));
    expect([couleur("2026-03-15", "2026-04-15"), couleur("2026-03-15", "2026-04-16"), couleur("2026-03-15", "2026-05-15"), couleur("2026-03-15", "2026-05-16")]).toEqual(["vert", "jaune", "jaune", "rouge"]);
    expect(couleur("2026-01-31", "2026-03-01")).toBe("jaune");
    expect(voyantDonnees(null, jour("2026-04-15"))).toBeNull();
    const s = seanceDe("s", "2026-04-15", []);
    expect(voyantsSeance(s, jour("2026-04-01"))).toEqual({ donnees: "vert", preparation: null, participation: null, revue: null, compteRendu: null });
    s.fiche.voyants.donnees = "rouge";
    s.fiche.voyants.revue = "jaune";
    expect(voyantsSeance(s, jour("2026-04-01"))).toMatchObject({ donnees: "rouge", revue: "jaune" });
    expect(Object.keys(REGLES_VOYANTS)).toEqual(["donnees", "preparation", "participation", "revue", "compteRendu"]);
    expect(Object.values(REGLES_VOYANTS).every((r) => r.libelle && r.vert && r.jaune && r.rouge)).toBe(true);
  });

  it("A60 : voyants Préparation, Revue et Compte rendu déduits quand leur donnée existe ; Participation reste à la saisie ; la couleur posée à la main l'emporte", () => {
    // Réunion du 15 avril ; `revues` lignes revues sur `lignes`.
    const avec = (fiche: Partial<FicheSynthese>, revues = 0, lignes = 0) => {
      const s = seanceDe("s", "2026-04-15", Array.from({ length: lignes }, (_, i) => ligne(`l${i}`, "1", { revue: i < revues })));
      Object.assign(s.fiche, fiche);
      return voyantsSeance(s, null);
    };
    // Préparation : 3 jours avant ou plus, 1 à 2 jours, le jour même ou après.
    expect(["2026-04-10", "2026-04-12", "2026-04-13", "2026-04-14", "2026-04-15", "2026-04-16"].map((d) => avec({ supportTransmis: jour(d) }).preparation)).toEqual(["vert", "vert", "jaune", "jaune", "rouge", "rouge"]);
    // Compte rendu : à J+2 au plus, J+3 à J+4, au-delà.
    expect(["2026-04-15", "2026-04-17", "2026-04-18", "2026-04-19", "2026-04-20"].map((d) => avec({ compteRenduTransmis: jour(d) }).compteRendu)).toEqual(["vert", "vert", "jaune", "jaune", "rouge"]);
    // Revue : 95 % ou plus, 70 à 95 %, moins ; aucune ligne revue : pas de couleur.
    expect([avec({}, 20, 20).revue, avec({}, 19, 20).revue, avec({}, 18, 20).revue, avec({}, 14, 20).revue, avec({}, 13, 20).revue, avec({}, 0, 20).revue, avec({}).revue]).toEqual(["vert", "vert", "jaune", "jaune", "rouge", null, null]);
    // Donnée absente : pas de couleur ; Participation n'est jamais déduite.
    expect(avec({}, 20, 20)).toEqual({ donnees: null, preparation: null, participation: null, revue: "vert", compteRendu: null });
    // Posée à la main, la couleur l'emporte sur celle que l'outil déduit.
    const posees = avec({ supportTransmis: jour("2026-04-15"), compteRenduTransmis: jour("2026-04-30"), voyants: { donnees: null, preparation: "vert", participation: "jaune", revue: "rouge", compteRendu: null } }, 20, 20);
    expect(posees).toEqual({ donnees: null, preparation: "vert", participation: "jaune", revue: "rouge", compteRendu: "rouge" });
  });

  it("A62 : re-prévisions à reporter dans le planning, celles qui diffèrent de ses dates", () => {
    const s = seanceDe("s", "2026-04-15", [
      ligne("r1", "1", { debut: jour("2026-04-01"), fin: jour("2026-04-10"), reprevisionFin: jour("2026-04-14") }),
      ligne("r2", "1", { debut: jour("2026-04-01"), fin: jour("2026-04-10"), reprevisionDebut: jour("2026-04-01") }),
      ligne("r3", "2", { debut: jour("2026-05-04"), fin: jour("2026-05-06") }),
      ligne("r4", "2", { debut: jour("2026-05-04"), fin: jour("2026-05-06"), reprevisionDebut: jour("2026-05-01"), reprevisionFin: jour("2026-05-06") }),
    ]);
    expect(reprevisions(s)).toEqual([
      { cle: "r1", nom: "r1", wbs: "", debut: jour("2026-04-01"), fin: jour("2026-04-10"), reprevisionDebut: null, reprevisionFin: jour("2026-04-14"), ecartDebut: null, ecartFin: 2 },
      { cle: "r4", nom: "r4", wbs: "", debut: jour("2026-05-04"), fin: jour("2026-05-06"), reprevisionDebut: jour("2026-05-01"), reprevisionFin: null, ecartDebut: -1, ecartFin: null },
    ]);
  });

  it("R-nouvelle-2mla : une tâche absente de la version précédente est nouvelle, sans proposition ; sans version précédente, aucune ne l'est", () => {
    const lignes = seance(planning(M), planning(AVANT), DATES, null, {});
    expect(lignes.filter((l) => l.nouvelle).map((l) => l.cle)).toEqual(["T5"]);
    expect(lignes.find((l) => l.cle === "T5")).toMatchObject({ nouvelle: true, propose: { adherence: null, robustesse: null }, adherence: null, robustesse: null });
    // Une tâche connue ne porte pas le champ.
    expect("nouvelle" in lignes.find((l) => l.cle === "T1")!).toBe(false);
    expect(seance(planning(M), null, DATES, null, {}).some((l) => "nouvelle" in l)).toBe(false);
  });

  it("R-nouvelle-2mla : une tâche nouvelle sort des deux taux, des causes et des criticités, même avec une réponse saisie ; le bilan dit combien en sont écartées ; Pareto et suivi suivent", () => {
    const lignes = [
      ligne("a1", "1", { adherence: "oui" }),
      ligne("a2", "1", { adherence: "non", cause: "Ressources" }),
      ligne("n1", "1", { adherence: "non", cause: "Ressources", criticite: "critique", nouvelle: true }),
      ligne("n2", "1,2", { adherence: "oui", robustesse: "non", cause: "Planning", nouvelle: true }),
      ligne("n3", "2", { nouvelle: true }),
      ligne("b1", "2", { robustesse: "oui" }),
    ];
    const b = bilanSeance(seanceDe("s", "2026-04-15", lignes));
    expect(b.adherence).toEqual({ taches: 2, oui: 1, non: 1, na: 0, aRenseigner: 0, comptees: 2, taux: 0.5 });
    expect(b.robustesse).toEqual({ taches: 1, oui: 1, non: 0, na: 0, aRenseigner: 0, comptees: 1, taux: 1 });
    expect(b.causes).toEqual([{ cause: "Ressources", adherence: 1, robustesse: 0, occurrence: 1 }]);
    expect([b.sansCause, b.criticites[0].adherence, b.nouvelles]).toEqual([0, 0, 3]);
    expect(pareto([seanceDe("s", "2026-04-15", lignes)], 20).total).toBe(1);
    expect(suiviTaux([seanceDe("s", "2026-04-15", lignes)]).map((p) => [p.adherence.taux, p.robustesse.taux])).toEqual([[0.5, 1]]);
  });

  it("R-nouvelle-2mla, R-saisie : une séance enregistrée sans le champ le reçoit au recalcul, ses saisies gardées ; une tâche qui n'est plus nouvelle le perd", () => {
    const recalculees = seance(planning(M), planning(AVANT), DATES, null, {});
    const enregistrees = recalculees.map(({ nouvelle: _nouvelle, ...l }) => (l.cle === "T5" ? saisirRevue(l, { adherence: "oui" }) : l));
    const t5 = reprendreSaisies(recalculees, enregistrees).find((l) => l.cle === "T5")!;
    expect([t5.nouvelle, t5.adherence]).toEqual([true, "oui"]);
    expect(bilanSeance(seanceDe("s", "2026-04-15", [t5])).adherence.taches).toBe(0);
    const connue = reprendreSaisies(seance(planning(M), planning([...AVANT, { cle: "T5", debut: "2026-04-01", fin: "2026-04-07" }]), DATES, null, {}), [t5]).find((l) => l.cle === "T5")!;
    expect(["nouvelle" in connue, connue.adherence]).toEqual([false, "oui"]);
  });

  it("R-saisie : « fait » saisi reste après un recalcul, se retire par une saisie vide ; une ligne sortie de la fenêtre qui le porte reste", () => {
    const lignes = seance(planning(M), planning(AVANT), DATES, null, {});
    const saisies = lignes.map((l) => (l.cle === "T1" ? saisirRevue(l, { fait: true }) : l.cle === "T3" ? saisirRevue(l, { fait: false }) : l));
    expect(saisies.find((l) => l.cle === "T1")!.fait).toBe(true);
    // T3 sort de la revue au recalcul : sa déclaration « non fait » la garde.
    const apres = reprendreSaisies(lignes.filter((l) => l.cle !== "T3"), saisies);
    expect([apres.find((l) => l.cle === "T1")!.fait, apres.find((l) => l.cle === "T3")?.fait, "fait" in apres.find((l) => l.cle === "T2")!]).toEqual([true, false, false]);
    const retiree = saisirRevue(saisies.find((l) => l.cle === "T1")!, { fait: undefined });
    expect("fait" in retiree).toBe(false);
    expect(reprendreSaisies(lignes.filter((l) => l.cle !== "T1"), [retiree]).some((l) => l.cle === "T1")).toBe(false);
  });

  it("R-colonnes-2mla : colonnes offertes, champs calculés puis champs du planning sans doublon ; par défaut Avancement et Terminée", () => {
    expect(COLONNES_DEFAUT_2MLA).toEqual(["avancement", "terminee"]);
    const offertes = colonnesDisponibles(planning(M.map((t) => ({ ...t, champs: { ...t.champs, texte1: "Lot" } }))));
    expect(offertes.slice(0, 4)).toEqual([{ id: "avancement", libelle: "Avancement", type: "nombre" }, { id: "terminee", libelle: "Terminée", type: "oui-non" }, { id: "debutReel", libelle: "Début réel", type: "date" }, { id: "finReel", libelle: "Fin réelle", type: "date" }]);
    // debutReel et finReel du planning sont déjà des champs calculés : seul texte1 s'ajoute.
    expect(offertes.filter((c) => c.id.startsWith("champ:"))).toEqual([{ id: "champ:texte1", libelle: "texte1", type: "texte" }]);
    const typees = colonnesDisponibles({ ...planning([]), champs: [{ id: "echeance", titre: "Échéance", type: "date" }, { id: "indicateur3", titre: "Indicateur 3", type: "indicateur" }, { id: "duree1", titre: "Durée 1", type: "duree" }] });
    expect(typees.filter((c) => c.id.startsWith("champ:")).map((c) => [c.id, c.libelle, c.type])).toEqual([["champ:echeance", "Échéance", "date"], ["champ:indicateur3", "Indicateur 3", "oui-non"], ["champ:duree1", "Durée 1", "nombre"]]);
  });

  it("R-colonnes-2mla : valeurs lues par clé dans la version, dans l'ordre des colonnes, récapitulatives comprises ; une date est un Instant ; un champ absent est vide ; une colonne inconnue est refusée", () => {
    const p = planning([{ cle: "R", nom: "Lot" }, { cle: "T1", niveau: 2, debut: "2026-04-01", fin: "2026-04-09", champs: { ...reel("2026-04-01", "2026-04-09"), texte1: "Lot 7" } }, { cle: "T2", niveau: 2, debut: "2026-04-01", fin: "2026-04-10" }]);
    const avec = { ...p, taches: p.taches.map((t) => (t.cle === "T2" ? { ...t, avancement: 40 } : t)) };
    const v = valeursColonnes(avec, ["terminee", "finReel", "champ:texte1", "avancement", "champ:absent"]);
    expect([...v.keys()]).toEqual(["R", "T1", "T2"]);
    expect(v.get("T1")).toEqual([true, jour("2026-04-09"), "Lot 7", null, null]);
    expect(v.get("T2")).toEqual([false, null, null, 40, null]);
    expect(valeursColonnes(avec, []).get("T1")).toEqual([]);
    expect(() => valeursColonnes(avec, ["marge"])).toThrow(/Colonne 2MLA « marge » inconnue/);
  });

  it("A55, A60 : dix-neuf causes par défaut avec leur description, fiche synthèse vide", () => {
    expect(CAUSES_DEFAUT).toHaveLength(19);
    expect(new Set(CAUSES_DEFAUT.map((c) => c.code)).size).toBe(19);
    expect(CAUSES_DEFAUT.filter((c) => !c.description).map((c) => c.code)).toEqual(["Qualification", "Aléa Technique Montage"]);
    expect(ficheVide()).toEqual({ perimetre: "", participants: "", priorites: "", difficultes: "", succes: "", jalonsCles: "", voyants: { donnees: null, preparation: null, participation: null, revue: null, compteRendu: null }, supportTransmis: null, compteRenduTransmis: null });
  });
});

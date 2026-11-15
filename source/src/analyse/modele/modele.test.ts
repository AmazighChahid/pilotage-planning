// Essais du modèle de l'étude : versions, choix de M et de M-1, date d'état, paramètres, cible, journal, contrôles de lecture ; aucune opération ne modifie l'étude reçue.
import { describe, expect, it } from "vitest";
import { lireIso } from "../../modele";
import type { PlanningLu, TacheLue } from "../../types";
import { DEFINITIONS } from "../calcul";
import type { DefinitionParametre } from "../types";
import { ajouterVersion, choisirCible, clesSansCorrespondance, dateEtatLue, remplacerVersion, choisirVersions, controlerLecture, controlerVersions, corrigerDateEtat, creerEtude, empreinte, journaliser, libelleVersion, modifierParametre, modifierProjet, PLAFOND_JOURNAL, rendreParDefaut, renommerEtude, renommerVersion, retirerVersion, trierVersions, versionsParDefaut } from ".";

const jour = (texte: string): number => lireIso(texte) as number;

const tache = (cle: string, maj: Partial<TacheLue> = {}): TacheLue => ({ cle, numero: null, rang: 1, nom: `Tâche ${cle}`, niveau: 1, parent: null, recap: false, jalon: false, debut: jour("2026-01-05"), fin: jour("2026-01-16"), avancement: 0, champs: {}, liens: [], ...maj });
const planning = (fichier: string, dateEtat: string | null, taches: TacheLue[] = [tache("A"), tache("B")]): PlanningLu => ({ format: "xer", fichier, titre: "Projet d'essai", dateEtat: dateEtat === null ? null : jour(dateEtat), debut: null, fin: null, taches, champs: [], avertissements: [] });

const septembre = planning("sept.xer", "2026-09-30");
const octobre = planning("oct.xer", "2026-10-30", [tache("A"), tache("B"), tache("C")]);
const novembre = planning("nov.xer", "2026-11-27", [tache("A"), tache("C")]);

describe("versions de l'étude", () => {
  it("étude créée : vide, sans M ni M-1, paramètres par défaut", () => {
    const etude = creerEtude();
    expect(etude).toMatchObject({ version: 1, titre: "Nouvelle étude", versions: [], m: null, m1: null, parametres: {}, cible: null, journal: [] });
    expect(creerEtude("Mon étude").titre).toBe("Mon étude");
    expect(creerEtude().id).not.toBe(etude.id);
  });

  it("libellé proposé d'après la date d'état : le mois, puis le jour si le mois est pris, puis un numéro ; le nom du fichier sans date", () => {
    expect(libelleVersion(jour("2026-10-30"), "oct.xer", [])).toBe("Octobre 2026");
    expect(libelleVersion(jour("2026-10-30"), "oct.xer", ["Octobre 2026"])).toBe("30 octobre 2026");
    expect(libelleVersion(jour("2026-10-30"), "oct.xer", ["Octobre 2026", "30 octobre 2026"])).toBe("30 octobre 2026 (2)");
    expect(libelleVersion(null, "Planning lot 3.xlsx", [])).toBe("Planning lot 3");
  });

  it("ajout : la version prend la date d'état du fichier ; M et M-1 sont les deux plus récentes, quel que soit l'ordre d'ajout", () => {
    const une = ajouterVersion(creerEtude(), octobre);
    expect(une.versions).toHaveLength(1);
    expect(une.versions[0]).toMatchObject({ id: "v1", libelle: "Octobre 2026", dateEtat: jour("2026-10-30") });
    expect([une.m, une.m1]).toEqual(["v1", null]);
    const deux = ajouterVersion(une, septembre);
    expect([deux.m, deux.m1]).toEqual(["v1", "v2"]);
    const trois = ajouterVersion(deux, novembre);
    expect([trois.m, trois.m1]).toEqual(["v3", "v1"]);
  });

  it("tri : la plus récente d'abord, les versions sans date d'état en dernier", () => {
    const etude = [planning("sans.xer", null), septembre, novembre].reduce((e, p, i) => ajouterVersion(e, p, 1000 + i), creerEtude());
    expect(trierVersions(etude.versions).map((v) => v.libelle)).toEqual(["Novembre 2026", "Septembre 2026", "sans"]);
    expect(versionsParDefaut(etude.versions)).toEqual({ m: "v3", m1: "v2" });
    expect(versionsParDefaut([])).toEqual({ m: null, m1: null });
  });

  it("choix de M et de M-1 : libre, sans comparaison au besoin ; la même version deux fois est refusée", () => {
    const etude = [septembre, octobre, novembre].reduce((e, p) => ajouterVersion(e, p), creerEtude());
    expect(choisirVersions(etude, "v2", "v1")).toMatchObject({ m: "v2", m1: "v1" });
    expect(choisirVersions(etude, "v3", null)).toMatchObject({ m: "v3", m1: null });
    expect(choisirVersions(etude, "v3", "v2")).toBe(etude);
    expect(() => choisirVersions(etude, "v2", "v2")).toThrow(/même version.*Octobre 2026/);
    expect(() => choisirVersions(etude, "v9", null)).toThrow(/Version introuvable.*v9/);
  });

  it("retrait : M ou M-1 retirée, le choix revient aux deux plus récentes ; une autre version retirée ne le change pas", () => {
    const etude = [septembre, octobre, novembre].reduce((e, p) => ajouterVersion(e, p), creerEtude());
    expect(retirerVersion(etude, "v3")).toMatchObject({ m: "v2", m1: "v1" });
    const ancienne = choisirVersions(etude, "v3", "v1");
    expect(retirerVersion(ancienne, "v2")).toMatchObject({ m: "v3", m1: "v1" });
    expect(retirerVersion(retirerVersion(retirerVersion(etude, "v1"), "v2"), "v3")).toMatchObject({ versions: [], m: null, m1: null });
  });

  it("date d'état corrigée et version renommée : la version change, le planning lu reste celui du fichier", () => {
    const etude = ajouterVersion(creerEtude(), septembre);
    const corrigee = corrigerDateEtat(etude, "v1", jour("2026-10-02"));
    expect(corrigee.versions[0].dateEtat).toBe(jour("2026-10-02"));
    expect(corrigee.versions[0].planning).toBe(septembre);
    expect(corrigerDateEtat(etude, "v1", jour("2026-09-30"))).toBe(etude);
    expect(renommerVersion(etude, "v1", "Recalage de rentrée").versions[0].libelle).toBe("Recalage de rentrée");
  });

  it("titre, fiche du projet, cible", () => {
    const etude = creerEtude();
    expect(renommerEtude(etude, "Atelier").titre).toBe("Atelier");
    expect(renommerEtude(etude, etude.titre)).toBe(etude);
    expect(modifierProjet(etude, { responsable: "A. Planificateur" }).projet).toEqual({ nom: "", responsable: "A. Planificateur" });
    expect(choisirCible(etude, "58").cible).toBe("58");
    expect(choisirCible(etude, null)).toBe(etude);
  });

  it("journal : les lignes s'ajoutent, les plus récentes sont gardées", () => {
    let etude = creerEtude();
    for (let n = 0; n < PLAFOND_JOURNAL + 5; n++) etude = journaliser(etude, { quand: n, phase: `Lecture ${n}`, millisecondes: 12, lignes: 60 });
    expect(etude.journal).toHaveLength(PLAFOND_JOURNAL);
    expect(etude.journal[0].phase).toBe("Lecture 5");
  });

  it("les opérations ne modifient pas l'étude reçue ; les versions et les paramètres intouchés gardent leur identité", () => {
    const etude = ajouterVersion(ajouterVersion(creerEtude(), septembre), octobre);
    const avant = JSON.stringify(etude);
    const apres = modifierProjet(renommerEtude(corrigerDateEtat(etude, "v1", null), "Autre"), { nom: "Projet" });
    retirerVersion(etude, "v2");
    journaliser(etude, { quand: 1, phase: "Lecture", millisecondes: 1, lignes: 1 });
    expect(JSON.stringify(etude)).toBe(avant);
    expect(apres.versions[1]).toBe(etude.versions[1]);
    expect(apres.parametres).toBe(etude.parametres);
  });
});

describe("paramètres", () => {
  // La liste des paramètres est remplie par un autre lot : l'essai y pose les siens, puis les retire.
  const essai: DefinitionParametre[] = [
    { cle: "essai.seuil", groupe: "dcma", libelle: "Seuil d'essai", unite: "%", defaut: 5, note: "Essai" },
    { cle: "essai.autre", groupe: "dcma", libelle: "Autre seuil", unite: "j", defaut: 44, note: "Essai" },
    { cle: "essai.tolerance", groupe: "2mla", libelle: "Tolérance", unite: "j", defaut: 2, note: "Essai" },
  ];
  const avec = <T,>(essayer: () => T): T => {
    DEFINITIONS.push(...essai);
    try {
      return essayer();
    } finally {
      DEFINITIONS.splice(DEFINITIONS.length - essai.length, essai.length);
    }
  };

  it("R-seuils : une valeur réglée entre dans l'étude ; rendue à sa valeur par défaut, ou vidée, sa clé en sort", () => avec(() => {
    const etude = modifierParametre(creerEtude(), "essai.seuil", 8);
    expect(etude.parametres).toEqual({ "essai.seuil": 8 });
    expect(modifierParametre(etude, "essai.seuil", 8)).toBe(etude);
    expect(modifierParametre(etude, "essai.seuil", 5).parametres).toEqual({});
    expect(modifierParametre(etude, "essai.seuil", null).parametres).toEqual({});
    expect(() => modifierParametre(etude, "inconnu", 1)).toThrow(/Paramètre inconnu.*inconnu/);
  }));

  it("R-seuils : un groupe rendu à ses valeurs par défaut laisse les autres groupes ; sans groupe, tout est rendu", () => avec(() => {
    const etude = modifierParametre(modifierParametre(modifierParametre(creerEtude(), "essai.seuil", 8), "essai.autre", 30), "essai.tolerance", 3);
    expect(rendreParDefaut(etude, "dcma").parametres).toEqual({ "essai.tolerance": 3 });
    expect(rendreParDefaut(etude, "ecarts")).toBe(etude);
    expect(rendreParDefaut(etude).parametres).toEqual({});
  }));
});

describe("contrôles de lecture", () => {
  it("planning vide refusé, avec le nom du fichier", () => {
    expect(controlerLecture(planning("vide.xer", "2026-09-30", []), null).refus).toMatch(/Planning vide.*vide\.xer/);
  });

  it("planning fait de seules récapitulatives refusé", () => {
    expect(controlerLecture(planning("recap.xer", "2026-09-30", [tache("A", { recap: true })]), null).refus).toMatch(/toutes des récapitulatives/);
  });

  it("dates illisibles : refus si aucune tâche n'a ses dates, alerte avec un exemple si quelques-unes manquent", () => {
    expect(controlerLecture(planning("dates.xer", "2026-09-30", [tache("A", { debut: null }), tache("B", { fin: null })]), null).refus).toMatch(/Dates illisibles.*Tâche A.*clé A/);
    const partiel = controlerLecture(planning("dates.xer", "2026-09-30", [tache("A"), tache("B", { fin: null })]), null);
    expect(partiel.refus).toBeNull();
    expect(partiel.alertes[0]).toMatch(/1 activité sans début ou sans fin.*Tâche B/);
  });

  it("date d'état absente : alerte, sans refus", () => {
    const controle = controlerLecture(planning("sans.xer", null), null);
    expect(controle.refus).toBeNull();
    expect(controle.alertes).toEqual([expect.stringMatching(/Date d'état absente/)]);
  });

  it("fichier identique à une version de l'étude : confirmation demandée, la version nommée ; un planning différent passe", () => {
    const etude = ajouterVersion(creerEtude(), septembre);
    expect(controlerLecture(planning("copie de sept.xer", "2026-09-30"), etude).confirmation).toMatch(/identique à la version « Septembre 2026 »/);
    expect(controlerLecture(octobre, etude)).toEqual({ refus: null, confirmation: null, homonyme: null, alertes: [] });
    expect(empreinte(septembre)).not.toBe(empreinte(planning("sept.xer", "2026-09-30", [tache("A"), tache("B", { fin: jour("2026-01-19") })])));
  });

  it("SA-47 : fichier de même nom qu'une version, au contenu différent : la version est nommée pour être remplacée ; elle garde son identifiant, son libellé et son rôle", () => {
    const etude = [septembre, octobre].reduce((e, p) => ajouterVersion(e, p), creerEtude());
    const [sept, oct] = etude.versions;
    const relu = planning("OCT.xer", "2026-11-02", [tache("A"), tache("B", { fin: jour("2026-01-23") }), tache("C")]);
    const controles = controlerLecture(relu, etude);
    expect(controles.homonyme).toBe(oct.id);
    expect(controles.confirmation).toBeNull();
    // Même contenu : c'est un fichier identique, pas un remplacement.
    expect(controlerLecture(planning("oct.xer", "2026-10-30", [tache("A"), tache("B"), tache("C")]), etude).homonyme).toBeNull();
    const remplacee = remplacerVersion(renommerVersion(etude, oct.id, "Revue d'octobre"), oct.id, relu);
    const version = remplacee.versions.find((v) => v.id === oct.id);
    expect(version).toMatchObject({ id: oct.id, libelle: "Revue d'octobre", dateEtat: jour("2026-11-02"), planning: relu });
    expect([remplacee.m, remplacee.m1]).toEqual([oct.id, sept.id]);
    expect(remplacee.versions).toHaveLength(2);
    expect(() => remplacerVersion(etude, "absente", relu)).toThrow(/Version introuvable/);
  });

  it("SA-28 : un tableau sans date d'état du fichier prend celle de sa colonne « Status date » ; un fichier qui porte la sienne la garde", () => {
    const colonne = (date: string) => ({ "col:Status date": date });
    const tableau = (fichier: string, date: string): PlanningLu => ({ ...planning(fichier, null, [tache("A1", { champs: colonne(date) }), tache("A2", { champs: colonne(date) })]), format: "csv" });
    const etude = [tableau("M-1.csv", "22/10/2026"), tableau("M.csv", "19/11/2026")].reduce((e, p) => ajouterVersion(e, p), creerEtude());
    const [m1, m] = etude.versions;
    expect([m1.dateEtat, m.dateEtat]).toEqual([jour("2026-10-22"), jour("2026-11-19")]);
    expect([m1.libelle, m.libelle]).toEqual(["Octobre 2026", "Novembre 2026"]);
    expect([etude.m, etude.m1]).toEqual([m.id, m1.id]);
    expect(controlerLecture(tableau("N.csv", "17/12/2026"), null).alertes).toEqual([]);
    expect(dateEtatLue(septembre)).toBe(jour("2026-09-30"));
    expect(dateEtatLue(planning("sans.xer", null))).toBeNull();
  });

  it("SA-47 : la version garde la date du fichier source ; un remplacement prend celle du fichier relu ; sans date connue, aucun champ", () => {
    const etude = ajouterVersion(ajouterVersion(creerEtude(), septembre, 1, 1_790_000_000_000), octobre, 2);
    const [sept, oct] = etude.versions;
    expect(sept.fichierModifie).toBe(1_790_000_000_000);
    expect("fichierModifie" in oct).toBe(false);
    const relue = remplacerVersion(etude, sept.id, planning("sept.xer", "2026-09-30", [tache("A"), tache("Z")]), 1_791_000_000_000);
    expect(relue.versions[0].fichierModifie).toBe(1_791_000_000_000);
    expect("fichierModifie" in remplacerVersion(etude, sept.id, septembre).versions[0]).toBe(false);
  });

  it("couple M / M-1 : date d'état manquante, M-1 plus récente que M, même date d'état", () => {
    const etude = [septembre, octobre, planning("sans.xer", null), planning("oct-bis.xer", "2026-10-30", [tache("A"), tache("Z")])].reduce((e, p) => ajouterVersion(e, p), creerEtude());
    const [sept, oct, sans, bis] = etude.versions;
    expect(controlerVersions(oct, sept)).toEqual([]);
    expect(controlerVersions(oct, null)).toEqual([]);
    expect(controlerVersions(sept, oct)).toEqual([expect.stringMatching(/M-1 .*est plus récente que M/)]);
    expect(controlerVersions(sans, oct)[0]).toMatch(/M .*n'a pas de date d'état/);
    expect(controlerVersions(oct, bis)).toEqual([expect.stringMatching(/même date d'état \(30\/10\/2026\)/)]);
  });

  it("SA-10 : moins de la moitié des tâches de M-1 retrouvées dans M par leur clé, la comparaison est dite sans objet, formats différents nommés", () => {
    const xer = planning("M.xer", "2026-11-19", [tache("A1000"), tache("A1010"), tache("A1020")]);
    const xml: PlanningLu = { ...planning("M-1.xml", "2026-10-22", [tache("1"), tache("2"), tache("A1000")]), format: "mspdi" };
    const etude = [xml, xer].reduce((e, p) => ajouterVersion(e, p), creerEtude());
    const [m1, m] = etude.versions;
    const alerte = clesSansCorrespondance(m, m1);
    expect(alerte).toMatch(/^Seules 1 des 3 activités de M-1 se retrouvent dans M par leur clé : les deux fichiers ne sont pas du même format \(M-1 \.xml, M \.xer\)/);
    expect(alerte).toMatch(/n'a alors pas de sens/);
    expect(controlerVersions(m, m1)[0]).toBe(alerte);
    // Moitié des clés retrouvées : pas d'alerte ; sans M-1 non plus.
    const moitie = ajouterVersion(creerEtude(), planning("a.xer", "2026-10-22", [tache("A1000"), tache("Z")]));
    expect(clesSansCorrespondance(m, moitie.versions[0])).toBeNull();
    expect(clesSansCorrespondance(m, null)).toBeNull();
  });
});

describe("journal", () => {
  it("une ligne par phase : une lecture relue ou une analyse recalculée remplace la précédente", () => {
    const ligne = (phase: string, millisecondes: number) => ({ quand: millisecondes, phase, millisecondes, lignes: 60 });
    const etude = [ligne("Lecture de a.xer", 10), ligne("Analyse : comparaison", 20), ligne("Analyse : comparaison", 30)].reduce(journaliser, creerEtude());
    expect(etude.journal.map((l) => [l.phase, l.millisecondes])).toEqual([["Lecture de a.xer", 10], ["Analyse : comparaison", 30]]);
  });
});

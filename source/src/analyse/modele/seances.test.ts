// Essais des séances 2MLA de l'étude, sur l'étude d'exemple : proposition et création d'une séance, saisies gardées au recalcul (R-saisie), tâches nouvelles posées au recalcul, reprise de la séance précédente, fiche, voyants, causes, jauge, colonnes ajoutées, liste des cibles ; aucune opération ne modifie l'étude reçue.
import { describe, expect, it } from "vitest";
import { lireIso } from "../../modele";
import { JOUR } from "../../types";
import { etudeExemple, etudeQuatreMois } from "../exemple";
import type { Etude } from "../types";
import { ajouterCause, ajouterCibles, appliquerSaisies, choisirColonnes2mla, colonnes2mla, creerSeance, modifierCause, modifierFiche, modifierJauge, modifierParametre, modifierSeance, poserVoyant, prochainIdSeance, recalculerSeance, rendreCausesParDefaut, retirerCause, retirerCible, saisirLigne, seanceAJour, seanceDe, seanceProposee, seancePrecedente, supprimerSeance, usagesCause, versionsManquantes } from ".";

const jour = (texte: string): number => lireIso(texte) as number;
// Réunion du mercredi 4 novembre 2026, cinq jours après la date d'état de M (30 octobre).
const REUNION = jour("2026-11-04");
const avecSeance = (etude: Etude = etudeExemple(), date = REUNION): Etude => creerSeance(etude, seanceProposee(etude, date));

describe("séances 2MLA", () => {
  it("A52 : proposée à la date de réunion, période précédente de 15 jours, horizon à 2 mois, M revue, M-1 précédente ; ensuite la période part de la séance précédente", () => {
    const etude = etudeExemple();
    expect(seanceProposee(etude, REUNION)).toEqual({ date: REUNION, precedente: REUNION - 15 * JOUR, horizon: jour("2027-01-04"), version: etude.m, versionPrecedente: etude.m1, perimetre: null });
    const une = avecSeance(etude);
    expect(seanceProposee(une, jour("2026-11-18")).precedente).toBe(REUNION);
    expect(seancePrecedente(une, jour("2026-11-18"))?.id).toBe("s1");
    expect(seancePrecedente(une, REUNION)).toBeNull();
    expect(() => seanceProposee({ ...etude, m: null }, REUNION)).toThrow(/sans version M/);
  });

  it("A53 : créée avec ses lignes de la fenêtre et une fiche vide au nom du projet ; rangée par date ; identifiant suivant", () => {
    const etude = avecSeance(avecSeance(etudeExemple(), jour("2026-11-18")), REUNION);
    expect(etude.seances.map((s) => [s.id, s.date])).toEqual([["s2", REUNION], ["s1", jour("2026-11-18")]]);
    const s = seanceDe(etude, "s2");
    expect(s.lignes.length).toBeGreaterThan(3);
    expect(new Set(s.lignes.map((l) => l.periode))).toEqual(new Set(["1", "1,2", "2"]));
    expect(s.fiche.perimetre).toBe("Extension de l'atelier de montage");
    expect(prochainIdSeance(etude)).toBe("s3");
    expect(() => creerSeance(etude, seanceProposee(etude, REUNION), "s1")).toThrow(/déjà présente.*s1/);
    expect(() => creerSeance(etude, { ...seanceProposee(etude, REUNION), precedente: REUNION + JOUR })).toThrow(/postérieure à la réunion/);
    expect(() => seanceDe(etude, "s9")).toThrow(/introuvable.*s9/);
  });

  it("A54 : les propositions viennent de la version précédente ; sans elle, rien n'est proposé", () => {
    const etude = etudeExemple();
    const avec = seanceDe(avecSeance(etude), "s1");
    expect(avec.lignes.some((l) => l.propose.adherence !== null || l.propose.robustesse !== null)).toBe(true);
    const sans = seanceDe(creerSeance(etude, { ...seanceProposee(etude, REUNION), versionPrecedente: null }), "s1");
    expect(sans.lignes.every((l) => l.propose.adherence === null && l.propose.robustesse === null)).toBe(true);
  });

  it("A63 : limitée à une branche du WBS, la revue ne garde que ses tâches et la fiche prend le nom de la branche", () => {
    const etude = avecSeance();
    const tout = seanceDe(etude, "s1");
    const parent = etude.versions.find((v) => v.id === etude.m)!.planning.taches.find((t) => t.cle === tout.lignes[0].cle)!.parent!;
    const branche = creerSeance(etudeExemple(), { ...seanceProposee(etude, REUNION), perimetre: parent });
    const s = seanceDe(branche, "s1");
    expect(s.lignes.length).toBeGreaterThan(0);
    expect(s.lignes.length).toBeLessThan(tout.lignes.length);
    expect(s.fiche.perimetre).toBe(tout.lignes[0].wbs);
  });

  it("R-saisie : une saisie reste après un recalcul ; la séance précédente modifiée met la suivante en retard, le recalcul la remet à jour", () => {
    const deux = avecSeance(avecSeance(), jour("2026-11-18"));
    const [premiere] = seanceDe(deux, "s2").lignes.filter((l) => seanceDe(deux, "s1").lignes.some((x) => x.cle === l.cle));
    const saisie = saisirLigne(deux, "s2", premiere.cle, { cause: "Ressources", commentaire: "Équipe absente", adherence: "non", revue: true });
    expect(seanceAJour(saisie, seanceDe(saisie, "s2"))).toBe(true);
    const precedente = saisirLigne(saisie, "s1", premiere.cle, { commentaire: "Point dur relevé" });
    expect(seanceAJour(precedente, seanceDe(precedente, "s2"))).toBe(false);
    const recalculee = recalculerSeance(precedente, "s2");
    const s = seanceDe(recalculee, "s2");
    expect(seanceAJour(recalculee, s)).toBe(true);
    expect(s.lignes.find((l) => l.cle === premiere.cle)).toMatchObject({ cause: "Ressources", commentaire: "Équipe absente", commentairePrecedent: "Point dur relevé", adherence: "non", revue: true });
    // Un paramètre de la fenêtre ne change pas une séance déjà définie : son horizon est gardé.
    expect(seanceAJour(modifierParametre(saisie, "2mla.horizon", 3), seanceDe(saisie, "s2"))).toBe(true);
    // La définition change, les lignes se recalculent, la saisie reste.
    const reculee = modifierSeance(saisie, "s2", { horizon: jour("2027-03-18") });
    expect(seanceDe(reculee, "s2").lignes.length).toBeGreaterThan(seanceDe(saisie, "s2").lignes.length);
    expect(seanceDe(reculee, "s2").lignes.find((l) => l.cle === premiere.cle)?.cause).toBe("Ressources");
    // Séance enregistrée avant les jugements et l'avancement : pas en retard pour autant ; recalculée, elle les reçoit.
    const s2 = seanceDe(saisie, "s2");
    const ancienne = { ...s2, lignes: s2.lignes.map(({ jugements: _jugements, realise: _realise, ...l }) => l) };
    const avant = { ...saisie, seances: saisie.seances.map((x) => (x.id === "s2" ? ancienne : x)) };
    expect(seanceAJour(avant, ancienne)).toBe(true);
    expect(seanceDe(recalculerSeance(avant, "s2"), "s2").lignes.every((l) => l.jugements && l.realise)).toBe(true);
  });

  it("A56 : la séance suivante reprend commentaires et re-prévisions de la précédente, signalés", () => {
    const etude = avecSeance();
    const [l] = seanceDe(etude, "s1").lignes.filter((x) => x.periode !== "1");
    const saisie = saisirLigne(etude, "s1", l.cle, { commentaire: "Attendre la livraison", reprevisionFin: jour("2026-12-18") });
    const suivante = seanceDe(avecSeance(saisie, jour("2026-11-18")), "s2");
    expect(suivante.lignes.find((x) => x.cle === l.cle)).toMatchObject({ commentairePrecedent: "Attendre la livraison", reprevisionFin: jour("2026-12-18"), repris: expect.arrayContaining(["reprevisionFin", "commentaire"]) });
  });

  it("A55, A57 : plusieurs saisies d'un coup ; une ligne absente est refusée et nommée ; une seule étude rendue", () => {
    const etude = avecSeance();
    const [a, b] = seanceDe(etude, "s1").lignes;
    const apres = appliquerSaisies(etude, "s1", [{ cle: a.cle, saisie: { criticite: "critique" } }, { cle: b.cle, saisie: { robustesse: "na" } }]);
    expect(seanceDe(apres, "s1").lignes.slice(0, 2).map((l) => [l.criticite, l.robustesse])).toEqual([["critique", a.robustesse], [b.criticite, "na"]]);
    expect(() => appliquerSaisies(etude, "s1", [{ cle: "inconnue", saisie: { cause: "Qualité" } }])).toThrow(/Ligne « inconnue » absente/);
  });

  it("A60 : fiche et voyants posés à la main ; null rend la couleur à l'outil", () => {
    const etude = poserVoyant(modifierFiche(avecSeance(), "s1", { participants: "Titulaire, projet", supportTransmis: jour("2026-11-01") }), "s1", "participation", "vert");
    expect(seanceDe(etude, "s1").fiche).toMatchObject({ participants: "Titulaire, projet", supportTransmis: jour("2026-11-01"), voyants: { participation: "vert", donnees: null } });
    expect(seanceDe(poserVoyant(etude, "s1", "participation", null), "s1").fiche.voyants.participation).toBeNull();
    expect(poserVoyant(etude, "s1", "participation", "vert")).toBe(etude);
  });

  it("suppression d'une séance ; versions manquantes signalées quand une version de la séance quitte l'étude", () => {
    const etude = avecSeance();
    expect(supprimerSeance(etude, "s1").seances).toEqual([]);
    expect(() => supprimerSeance(etude, "s9")).toThrow(/introuvable/);
    const s = seanceDe(etude, "s1");
    expect(versionsManquantes(etude, s)).toEqual([]);
    expect(versionsManquantes({ ...etude, versions: etude.versions.filter((v) => v.id !== s.versionPrecedente) }, s)).toEqual([s.versionPrecedente]);
  });

  it("causes : ajout sans doublon ni code vide, renommage suivi dans les lignes, retrait sans toucher aux lignes, liste par défaut", () => {
    const etude = avecSeance();
    const [l] = seanceDe(etude, "s1").lignes;
    const portee = saisirLigne(etude, "s1", l.cle, { cause: "Logistique" });
    const ajoutee = ajouterCause(portee, { code: " Fournisseur ", description: "Retard d'un fournisseur" });
    expect(ajoutee.causes.at(-1)).toEqual({ code: "Fournisseur", description: "Retard d'un fournisseur" });
    expect(() => ajouterCause(ajoutee, { code: "fournisseur", description: "" })).toThrow(/existe déjà/);
    expect(() => ajouterCause(ajoutee, { code: "  ", description: "" })).toThrow(/code : il est vide/);
    const renommee = modifierCause(ajoutee, "Logistique", { code: "Logistique site", description: "Stockage" });
    expect(seanceDe(renommee, "s1").lignes[0].cause).toBe("Logistique site");
    expect(usagesCause(renommee, "Logistique site")).toBe(1);
    expect(() => modifierCause(renommee, "Qualité", { code: "Essais", description: "" })).toThrow(/« Essais » existe déjà/);
    const retiree = retirerCause(renommee, "Logistique site");
    expect(retiree.causes.some((c) => c.code === "Logistique site")).toBe(false);
    expect(seanceDe(retiree, "s1").lignes[0].cause).toBe("Logistique site");
    expect(rendreCausesParDefaut(retiree).causes).toHaveLength(19);
  });

  it("jauge du Pareto : au moins 1 ; liste des cibles sans doublon", () => {
    const etude = etudeExemple();
    expect(modifierJauge(etude, 12).jauge).toBe(12);
    expect(modifierJauge(etude, etude.jauge)).toBe(etude);
    expect(() => modifierJauge(etude, 0)).toThrow(/1 au moins/);
    const cibles = ajouterCibles(etude, ["58", "43", "58"]);
    expect(cibles.cibles).toEqual(["58", "43"]);
    expect(ajouterCibles(cibles, ["43"])).toBe(cibles);
    expect(retirerCible(cibles, "58").cibles).toEqual(["43"]);
  });

  it("R-nouvelle-2mla : une séance enregistrée sans le champ est en retard ; le recalcul le pose sur les tâches nouvelles et garde « fait » saisi", () => {
    const etude = etudeQuatreMois();
    const s = etude.seances[1];
    expect(s.lignes.filter((l) => l.nouvelle).map((l) => l.cle).sort()).toEqual(["61", "63"]);
    const avant: Etude = { ...etude, seances: etude.seances.map((x) => (x.id === s.id ? { ...x, lignes: x.lignes.map(({ nouvelle: _nouvelle, ...l }) => l) } : x)) };
    const saisie = saisirLigne(avant, s.id, "61", { fait: true, adherence: "non" });
    expect(seanceAJour(saisie, seanceDe(saisie, s.id))).toBe(false);
    const recalculee = recalculerSeance(saisie, s.id);
    const l61 = seanceDe(recalculee, s.id).lignes.find((l) => l.cle === "61")!;
    expect([l61.nouvelle, l61.fait, l61.adherence]).toEqual([true, true, "non"]);
    expect(seanceAJour(recalculee, seanceDe(recalculee, s.id))).toBe(true);
  });

  it("R-colonnes-2mla : colonnes choisies pour l'étude, Avancement et Terminée par défaut ; un doublon est refusé ; choisir la même liste rend la même étude", () => {
    const etude = etudeExemple();
    expect(colonnes2mla(etude)).toEqual(["avancement", "terminee"]);
    const choisie = choisirColonnes2mla(etude, ["avancement", "champ:texte1"]);
    expect([choisie.colonnes2mla, colonnes2mla(choisie)]).toEqual([["avancement", "champ:texte1"], ["avancement", "champ:texte1"]]);
    expect(choisirColonnes2mla(choisie, ["avancement", "champ:texte1"])).toBe(choisie);
    expect(colonnes2mla(choisirColonnes2mla(etude, []))).toEqual([]);
    expect(() => choisirColonnes2mla(etude, ["terminee", "avancement", "terminee"])).toThrow(/« terminee » choisie deux fois/);
    expect(etude.colonnes2mla).toBeUndefined();
  });

  it("les opérations ne modifient pas l'étude reçue", () => {
    const etude = avecSeance();
    const avant = JSON.stringify(etude);
    const [l] = seanceDe(etude, "s1").lignes;
    choisirColonnes2mla(etude, ["finReel"]);
    recalculerSeance(modifierCause(poserVoyant(saisirLigne(etude, "s1", l.cle, { cause: "Qualité", fait: true }), "s1", "revue", "rouge"), "Qualité", { code: "Qualité produit", description: "" }), "s1");
    supprimerSeance(etude, "s1");
    expect(JSON.stringify(etude)).toBe(avant);
  });
});

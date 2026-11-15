// Essais des textes de la revue 2MLA sur l'exemple sur quatre mois, séance du 30/10/2026 (Octobre 2026 comparé à Septembre 2026) : infobulle des réponses, tâches nouvelles, dates précédentes du début et de la fin, colonnes ajoutées, avancement, évolution depuis la version précédente.
import { describe, expect, it } from "vitest";
import { lireIso } from "../../../modele";
import { nombre } from "../../calcul";
import { etudeQuatreMois } from "../../exemple";
import { evolutionDe } from "../../modele";
import type { LigneRevue } from "../../types";
import { etatReponse, infobulleDate, infobulleReponse, ligneJugement, texteAvancement, texteColonne } from "./textes";

const etude = etudeQuatreMois();
const s = etude.seances[1];
const versions = { precedente: "Septembre 2026", revue: "Octobre 2026" };
const ligne = (cle: string) => s.lignes.find((l) => l.cle === cle)!;
// Jours ouvrés écrits avec une espace insécable, comme tous les nombres de l'outil.
const j = (texte: string) => texte.replace(/(\d) j\b/g, "$1 j");

describe("textes 2MLA", () => {
  it("R-adherence : l'infobulle met en tableau chaque date jugée (date prévue de la version précédente, date réelle, écart), sans autre note pour une réponse proposée", () => {
    expect(infobulleReponse(ligne("23"), "adherence", versions)).toEqual({ ...versions, mesure: "réel", lignes: [{ date: "fin", avant: "09/10/2026", apres: "23/10/2026", reel: null, ecart: j("+10 j"), ton: "defavorable" }], notes: [] });
    // À la date : « OK » ; en avance : écart négatif ; tenues toutes deux.
    expect(infobulleReponse(ligne("38"), "adherence", versions).lignes.map((l) => [l.date, l.avant, l.apres, l.ecart, l.ton])).toEqual([["debut", "30/09/2026", "30/09/2026", "OK", "favorable"], ["fin", "27/10/2026", "20/10/2026", j("−5 j"), "favorable"]]);
  });

  it("R-robustesse : l'infobulle met en tableau la date prévue de la version précédente et celle de la version revue, le recul ; la date réelle de la tâche à côté", () => {
    expect(infobulleReponse(ligne("39"), "robustesse", versions)).toEqual({ ...versions, mesure: "prévu", lignes: [{ date: "fin", avant: "27/10/2026", apres: "03/11/2026", reel: null, ecart: j("+5 j"), ton: "defavorable" }], notes: [] });
    const finie: LigneRevue = { ...ligne("39"), realise: { ...ligne("39").realise!, finReel: ligne("39").fin } };
    expect(infobulleReponse(finie, "robustesse", versions).lignes[0].reel).toBe("03/11/2026");
    expect(infobulleReponse(ligne("36"), "robustesse", versions).lignes.map((l) => [l.date, l.avant, l.apres, l.ecart])).toEqual([["debut", "02/11/2026", "02/11/2026", "OK"], ["fin", "20/11/2026", "20/11/2026", "OK"]]);
  });

  it("écart d'une date jugée : retard dans la tolérance en orange, sans date réelle en rouge, sans référence à renseigner", () => {
    const jugee = { date: "fin" as const, reference: lireIso("2026-10-07")!, comparee: lireIso("2026-10-09")!, ecart: 2, tenue: true, raison: null };
    expect(ligneJugement(jugee, null)).toMatchObject({ ecart: j("+2 j"), ton: "avertissement" });
    expect(ligneJugement({ ...jugee, comparee: null, ecart: null, tenue: false, raison: "sansReel" }, null)).toMatchObject({ apres: "—", ecart: "pas de réel", ton: "defavorable" });
    expect(ligneJugement({ ...jugee, reference: null, ecart: null, tenue: null, raison: "dateAbsente" }, null)).toMatchObject({ avant: "—", ecart: "à renseigner", ton: "neutre" });
  });

  it("R-nouvelle-2mla : une tâche nouvelle n'a pas de date de référence, une seule note dit sa réponse hors des taux, saisie comprise ; sans version précédente, l'infobulle le dit", () => {
    const absente = { ...versions, mesure: "réel", lignes: [], notes: ["Activité nouvelle, absente de Septembre 2026 : aucune date de référence, réponse hors des taux"] };
    expect(infobulleReponse(ligne("63"), "adherence", versions)).toEqual(absente);
    expect(infobulleReponse({ ...ligne("63"), adherence: "non" }, "adherence", versions)).toEqual(absente);
    const { nouvelle: _nouvelle, ...connue } = ligne("63");
    expect(infobulleReponse(connue, "adherence", { ...versions, precedente: null }).notes).toEqual(["Pas de version précédente : aucune date de référence, réponse à renseigner"]);
  });

  it("A69 : au survol du début et de la fin, la seule date de la version précédente ; rien pour une tâche nouvelle ou sans version précédente", () => {
    const e = evolutionDe(etude, s)!;
    expect([infobulleDate("fin", e.parCle.get("23")), infobulleDate("debut", e.parCle.get("36")), infobulleDate("fin", e.parCle.get("38"))]).toEqual(["09/10/2026", "02/11/2026", "27/10/2026"]);
    expect([infobulleDate("debut", e.parCle.get("63")), infobulleDate("debut", undefined)]).toEqual([null, null]);
  });

  it("R-colonnes-2mla : valeur d'une colonne ajoutée écrite selon son type", () => {
    expect([texteColonne(null, "texte"), texteColonne(true, "oui-non"), texteColonne(false, "oui-non"), texteColonne(lireIso("2026-10-09")!, "date"), texteColonne(1234.5, "nombre"), texteColonne("Lot 7", "texte")]).toEqual(["", "Oui", "Non", "09/10/2026", nombre(1234.5), "Lot 7"]);
  });

  it("R-saisie : l'infobulle dit ce que l'outil proposait quand la saisie s'en écarte, rien sinon ; une ligne calculée avant les jugements n'a que cette note", () => {
    const saisie: LigneRevue = { ...ligne("23"), adherence: "oui" };
    expect(infobulleReponse(saisie, "adherence", versions).notes).toEqual(["Saisie ; l'outil proposait Non"]);
    const { jugements: _jugements, ...ancienne } = ligne("23");
    expect(infobulleReponse(ancienne, "adherence", versions)).toMatchObject({ lignes: [], notes: [] });
    expect([etatReponse(null, null), etatReponse(null, "oui"), etatReponse("na", null), etatReponse("oui", "oui")]).toEqual([null, "À renseigner ; l'outil proposait Oui", null, null]);
  });

  it("avancement de la tâche dans la version revue : pourcentage et état", () => {
    expect([ligne("23"), ligne("63"), ligne("26")].map((l) => texteAvancement(l.realise!))).toEqual(["100 % · terminée", "50 % · en cours", "0 % · non commencée"]);
  });

  it("A23 : évolution des tâches de la séance lue dans la comparaison de l'écran Écarts ; supprimées de la fenêtre à part, hors de la revue", () => {
    const e = evolutionDe(etude, s)!;
    const statut = (cle: string) => e.parCle.get(cle)?.statut;
    expect(s.lignes.filter((l) => statut(l.cle) === "nouvelle").map((l) => l.cle).sort()).toEqual(["61", "63"]);
    expect([statut("23"), statut("39"), statut("36")]).toEqual(["glissee", "avancement", "inchangee"]);
    expect(e.supprimees.map((x) => [x.ligne.cle, x.periode])).toEqual([["59", "1"], ["60", "2"]]);
    expect(s.lignes.some((l) => l.cle === "59" || l.cle === "60")).toBe(false);
    // Séance sans version précédente : pas d'évolution.
    expect(evolutionDe(etude, { ...s, versionPrecedente: null })).toBeNull();
  });
});

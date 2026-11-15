// Essais du moteur sur Test : segments, couverture et bilan, jalons portés, cascade de style et provenance, masques, couloirs, glissements, liens, légende, natures, éléments saisis, document d'exemple.
import { describe, expect, it } from "vitest";
import { JOUR, type Selection } from "../types";
import {
  afficherInstantane, ajouterLien, ajouterNature, ajouterRegle, ajouterSource, changerNature, creerDocument, creerPhase, GABARITS, lier, masquerEntreeLegende, mettreAJour, modifierGraphique,
  modifierNature, natureProposee, NATURES, nommerCouloir, ordonnerCouloirs, nommerEntreeLegende, PALETTE, regleVide, rendreAuxReglages, retoucher, saisirValeurs, supprimerNature,
} from "../modele";
import { documentExemple } from "../exemple";
import { planningEssai, planningModifie } from "../modele/essais/planningEssai";
import { calculerVue } from ".";

const planning = planningEssai();
const ETAT = planning.dateEtat!;
const selection = (s: Partial<Selection>): Selection => ({ mode: "toutes", champ: null, niveau: null, filtre: null, jalons: true, ...s });
const RANG_0 = selection({ mode: "niveau", niveau: 1 });
const docAvec = (s: Selection) => ajouterSource(creerDocument("Essai", GABARITS[0]), planning, { nom: "Sous-projet A", selection: s, correspondance: null, date: ETAT });
const tache = (cle: string) => planning.taches.find((t) => t.cle === cle)!;

describe("moteur", () => {
  it("document sans instantané : vue vide", () => {
    expect(calculerVue(creerDocument("Vide", GABARITS[0])).items).toEqual([]);
  });

  it("R-element-segments : un segment par tâche, début le plus tôt, fin la plus tardive, avancement pondéré par les durées", () => {
    const doc = lier(lier(creerPhase(docAvec(selection({ mode: "manuelle" })), "s1", "Réalisation"), "p1", "30"), "p1", "29");
    const item = calculerVue(doc).items[0];
    const [a, b] = [tache("29"), tache("30")];
    const [da, db] = [a.fin! - a.debut!, b.fin! - b.debut!];
    expect(item.segments.map((s) => s.cle)).toEqual(["29", "30"]);
    expect(item.debut).toBe(a.debut);
    expect(item.fin).toBe(b.fin);
    expect(item.avancement).toBeCloseTo((31 * da) / (da + db), 6);
    expect(item.nom).toBe("Réalisation");
    expect(item.champs).toMatchObject({ nom: "Réalisation", debut: a.debut, fin: b.fin, source: "Sous-projet A", ancetre1: "Réalisation" });
  });

  it("R-couverture : bilan par source et liste des tâches non récapitulatives non couvertes", () => {
    const doc = lier(creerPhase(docAvec(selection({ mode: "manuelle" })), "s1", "APS"), "p1", "1");
    const vue = calculerVue(doc);
    expect(vue.bilan.s1).toEqual({ lues: 39, elements: 1, jalons: 0, nonRattachees: 26 });
    expect(vue.nonRattachees.map((t) => t.cle)).not.toContain("4");
    expect(vue.nonRattachees.map((t) => t.cle)).toContain("8");
    expect(calculerVue(docAvec(RANG_0)).bilan.s1).toEqual({ lues: 39, elements: 8, jalons: 8, nonRattachees: 0 });
  });

  it("R-jalon-porteur : en frise, un jalon se pose sur la barre qui couvre sa tâche ; pas en gantt", () => {
    const doc = docAvec(RANG_0);
    expect(calculerVue(doc).items.find((i) => i.id === "s1:6")!.porteur).toBe("s1:1");
    expect(calculerVue(doc).items.find((i) => i.id === "s1:39")!.porteur).toBe("s1:35");
    expect(calculerVue(modifierGraphique(doc, { disposition: "gantt" })).items.every((i) => i.porteur === null)).toBe(true);
    expect(calculerVue(retoucher(doc, "s1:1", { masque: true })).items.find((i) => i.id === "s1:6")!.porteur).toBeNull();
  });

  it("R-cascade-style : gabarit, puis palette, puis règles (la dernière gagne, propriété par propriété), puis retouche", () => {
    let doc = docAvec(RANG_0);
    doc = ajouterRegle(doc, { ...regleVide("En cours"), cible: "taches", filtre: { tous: true, conditions: [{ champ: "avancement", op: "inf", valeur: 100 }] }, style: { couleur: "#111111", gras: true } });
    doc = ajouterRegle(doc, { ...regleVide("Critique"), cible: "taches", filtre: { tous: true, conditions: [{ champ: "critique", op: "vrai", valeur: null }] }, style: { couleur: "#222222" } });
    doc = retoucher(doc, "s1:32", { style: { couleur: "#333333" } });
    const items = calculerVue(doc).items;
    const de = (id: string) => items.find((i) => i.id === id)!;
    expect(de("s1:1").style.couleur).toBe(PALETTE[0]);
    expect(de("s1:1").provenance).toMatchObject({ couleur: "palette", gras: "gabarit", forme: "gabarit" });
    expect(de("s1:27").style).toMatchObject({ couleur: "#222222", gras: true, forme: "arrondie" });
    expect(de("s1:27").provenance).toMatchObject({ couleur: { regle: "r2" }, gras: { regle: "r1" } });
    expect(de("s1:32").style.couleur).toBe("#333333");
    expect(de("s1:32").provenance).toMatchObject({ couleur: "retouche", gras: { regle: "r1" } });
    expect(de("s1:6").style.couleur).toBe(GABARITS[0].graphique.jalon.couleur);
  });

  it("R-provenance : chaque propriété connaît sa couche ; « rendre aux réglages » rend la couche d'en dessous", () => {
    let doc = ajouterRegle(docAvec(RANG_0), { ...regleVide("Critique"), cible: "taches", filtre: { tous: true, conditions: [{ champ: "critique", op: "vrai", valeur: null }] }, style: { couleur: "#222222" } });
    doc = retoucher(doc, "s1:27", { style: { couleur: "#333333", taille: 12 }, majeur: true });
    const de = (d: typeof doc) => calculerVue(d).items.find((i) => i.id === "s1:27")!;
    expect(de(doc).provenance).toMatchObject({ couleur: "retouche", taille: "retouche", majeur: "retouche" });
    doc = rendreAuxReglages(doc, "s1:27", "couleur");
    expect(de(doc).style.couleur).toBe("#222222");
    expect(de(doc).provenance).toMatchObject({ couleur: { regle: "r1" }, taille: "retouche" });
    doc = rendreAuxReglages(doc, "s1:27");
    expect(de(doc).provenance).toMatchObject({ couleur: { regle: "r1" }, taille: "gabarit", majeur: "gabarit" });
    expect(de(doc).majeur).toBe(false);
  });

  it("masques : raison retouche, règle ou filtre d'affichage ; une retouche rétablit", () => {
    let doc = ajouterRegle(docAvec(RANG_0), { ...regleVide("Sans études"), cible: "taches", filtre: { tous: true, conditions: [{ champ: "nom", op: "contient", valeur: "avant-projet" }] }, masquer: true });
    doc = modifierGraphique(doc, { filtre: { tous: true, conditions: [{ champ: "jalon", op: "faux", valeur: null }] } });
    doc = retoucher(retoucher(doc, "s1:12", { masque: true }), "s1:39", { masque: false });
    const de = (id: string) => calculerVue(doc).items.find((i) => i.id === id)!;
    expect(de("s1:1")).toMatchObject({ masque: true, raisonMasque: "regle", provenance: { masque: { regle: "r1" } } });
    expect(de("s1:12")).toMatchObject({ masque: true, raisonMasque: "retouche" });
    expect(de("s1:6")).toMatchObject({ masque: true, raisonMasque: "filtre" });
    expect(de("s1:39")).toMatchObject({ masque: false, raisonMasque: null, provenance: { masque: "retouche" } });
    expect(de("s1:17").masque).toBe(false);
  });

  it("R-glissement : fin affichée moins fin à l'instantané précédent ou choisi, en jours", () => {
    let doc = mettreAJour(docAvec(RANG_0), { s1: planningModifie(planning, 30, 27) }, { mode: "nouveau", date: ETAT + 30 * 86_400_000, libelle: "Suite" });
    const de = (id: string, d = doc) => calculerVue(d).items.find((i) => i.id === id)!;
    expect(de("s1:27").precedent).toEqual({ debut: tache("27").debut, fin: tache("27").fin, glissement: 30 });
    expect(de("s1:1").precedent!.glissement).toBe(0);
    expect(calculerVue(doc).dateEtat).toBe(ETAT + 30 * 86_400_000);
    doc = afficherInstantane(doc, "i1");
    expect(de("s1:27").precedent).toBeNull();
    doc = modifierGraphique(doc, { comparerA: "i2" });
    expect(de("s1:27").precedent!.glissement).toBe(-30);
  });

  it("couloirs : clé par source, ordre de la source ou alphabétique, nom saisi ; ligne par champ ou retouche", () => {
    let doc = ajouterSource(creerDocument("Deux", GABARITS[0]), planning, { nom: "Zeta", selection: RANG_0, correspondance: null, date: ETAT });
    doc = ajouterSource(doc, planning, { nom: "Alpha", selection: RANG_0, correspondance: null, date: ETAT });
    let vue = calculerVue(doc);
    expect(vue.items[0].couloirs).toEqual(["source=s1"]);
    expect(vue.nomsCouloirs).toEqual({ "source=s1": "Zeta", "source=s2": "Alpha" });
    doc = modifierGraphique(doc, { couloirs: [{ champ: "source", tri: "croissant", afficherLibelle: true }, { champ: "ancetre1", tri: "decroissant", afficherLibelle: true }], lignePar: "ancetre1" });
    doc = nommerCouloir(doc, "source=s1", "Lot Z");
    doc = retoucher(doc, "s1:7", { ligne: "à part" });
    vue = calculerVue(doc);
    expect(vue.items[0].source).toBe("s2");
    expect(vue.items[0].couloirs).toEqual(["source=s2", "source=s2/ancetre1=Réception"]);
    expect(vue.nomsCouloirs["source=s1"]).toBe("Lot Z");
    expect(vue.items.find((i) => i.id === "s1:1")!.ligne).toBe("ancetre1=Avant-projet sommaire (APS)");
    expect(vue.items.find((i) => i.id === "s1:7")!.ligne).toBe("à part");
  });

  it("ordre des items sans couloir ni tri : celui du planning", () => {
    expect(calculerVue(modifierGraphique(docAvec(selection({})), { couloirs: [] })).items.map((i) => i.id).slice(0, 4)).toEqual(["s1:1", "s1:2", "s1:3", "s1:4"]);
  });

  it("liens : prédécesseurs entre items de la vue, plus les liens tracés à la main", () => {
    const doc = ajouterLien(docAvec(selection({})), { de: "s1:1", vers: "s1:4", type: "DD", couleur: "#000000" });
    const item = calculerVue(doc).items.find((i) => i.id === "s1:4")!;
    expect(item.liens).toEqual([{ de: "s1:3", type: "FD" }, { de: "s1:1", type: "DD" }]);
  });

  it("légende : couleurs de palette, règles appliquées, symboles de jalon ; textes saisis et entrées masquées", () => {
    let doc = ajouterRegle(modifierGraphique(docAvec(RANG_0), { couleurPar: "nom" }), { ...regleVide("Critique"), cible: "taches", legende: "Chemin critique", filtre: { tous: true, conditions: [{ champ: "critique", op: "vrai", valeur: null }] }, style: { couleur: "#222222" } });
    doc = ajouterRegle(doc, { ...regleVide("Jamais"), filtre: { tous: true, conditions: [{ champ: "niveau", op: "egal", valeur: 9 }] }, style: { couleur: "#444444" } });
    let legende = calculerVue(doc).legende;
    expect(legende.filter((e) => e.cle.startsWith("couleur:"))).toHaveLength(8);
    expect(legende.find((e) => e.cle === "regle:r1")).toMatchObject({ texte: "Chemin critique", couleur: "#222222", genre: "tache" });
    expect(legende.find((e) => e.cle === "regle:r2")).toBeUndefined();
    expect(legende.find((e) => e.cle === "symbole:losange")).toMatchObject({ texte: "Jalon", genre: "jalon", symbole: "losange" });
    doc = masquerEntreeLegende(nommerEntreeLegende(doc, "symbole:losange", "Jalon clé"), "regle:r1", true);
    legende = calculerVue(doc).legende;
    expect(legende.find((e) => e.cle === "symbole:losange")!.texte).toBe("Jalon clé");
    expect(legende.find((e) => e.cle === "regle:r1")).toBeUndefined();
  });

  it("R-nature : proposée d'après le nom, couleur de la nature sans tour de palette, légende dans l'ordre des natures avec la teinte du reste", () => {
    expect(natureProposee("Consultation des entreprises", NATURES)).toBe("marches");
    expect(natureProposee("Réception", NATURES)).toBe("essais");
    expect(natureProposee("Études APS", [])).toBeNull();
    let doc = retoucher(docAvec(RANG_0), "s1:27", { style: { couleurReste: "#FFDDCC" } });
    expect(doc.graphique.elements.filter((e) => e.genre === "tache").map((e) => e.nature)).toEqual(["etudes", "etudes", "marches", "etudes", "appro", "travaux", "essais", "essais"]);
    let vue = calculerVue(doc);
    const de = (id: string) => vue.items.find((i) => i.id === id)!;
    expect(de("s1:22")).toMatchObject({ style: { couleur: "#FBAE40" }, provenance: { couleur: "palette" }, legende: "nature:appro", champs: { nature: "Approvisionnement" } });
    expect(de("s1:6").style.couleur).toBe(GABARITS[0].graphique.jalon.couleur);
    expect(vue.legende.filter((e) => e.cle.startsWith("nature:")).map((e) => [e.cle, e.texte, e.couleur])).toEqual(NATURES.map((n) => [`nature:${n.id}`, n.nom, n.couleur]));
    expect(vue.legende.find((e) => e.cle === "nature:travaux")!.couleurReste).toBe("#FFDDCC");
    expect(vue.legende.find((e) => e.cle === "nature:etudes")!.couleurReste).toBeNull();
    doc = modifierNature(changerNature(doc, "s1:27", null), "etudes", { couleur: "#000000" });
    doc = supprimerNature(ajouterNature(doc, { nom: "Divers", couleur: "#AEADBB" }), "essais");
    expect(doc.graphique.natures.map((n) => n.id)).toEqual(["etudes", "marches", "appro", "travaux", "n1"]);
    vue = calculerVue(doc);
    expect(de("s1:27")).toMatchObject({ style: { couleur: GABARITS[0].graphique.barre.couleur }, provenance: { couleur: "gabarit" }, champs: { nature: null } });
    expect(de("s1:32").legende).toBeNull();
    expect(de("s1:1").style.couleur).toBe("#000000");
    expect(vue.legende.filter((e) => e.cle.startsWith("nature:")).map((e) => e.cle)).toEqual(["nature:etudes", "nature:marches", "nature:appro"]);
    expect(creerPhase(doc, "s1", "Travaux de voirie").graphique.elements.at(-1)!.nature).toBe("travaux");
  });

  it("document d'exemple (module exemple) : quatre sources, 30 barres, phase à deux segments, 4 tâches non rattachées dans la quatrième, natures et couleurs", () => {
    const doc = documentExemple();
    const vue = calculerVue(doc);
    const barres = vue.items.filter((i) => i.genre === "tache");
    expect(doc.sources.map((s) => s.nom)).toEqual(["Sous-projet A", "Sous-projet B", "Sous-projet C", "Sous-projet D"]);
    expect(barres).toHaveLength(30);
    expect(vue.items.find((i) => i.id === "s2:1")).toMatchObject({ nom: "Avant-projet (APS + APD)", court: "Avant-projet", segments: [{ cle: "1" }, { cle: "7" }], champs: { nature: "Études" }, style: { couleur: "#4B2882" } });
    expect(vue.nonRattachees.filter((t) => t.source === "s4").map((t) => t.cle)).toEqual(["23", "24", "25", "26"]);
    expect(vue.bilan.s4.nonRattachees).toBe(4);
    const couleurs = Object.fromEntries(barres.filter((i) => i.source === "s1").map((i) => [i.nom, i.style.couleur]));
    expect(couleurs).toEqual({ "Avant-projet sommaire (APS)": "#4B2882", "Avant-projet détaillé (APD)": "#4B2882", "Dossier de consultation (DCE)": "#009CBC", "Études d'exécution": "#4B2882", Approvisionnement: "#FBAE40", Réalisation: "#F26B43", "Essais et mise en service": "#8A63C9", Réception: "#8A63C9" });
    expect(barres.filter((i) => i.source === "s4").some((i) => i.champs.nature === "Approvisionnement")).toBe(false);
    expect(vue.legende.filter((e) => e.cle.startsWith("nature:")).map((e) => e.texte)).toEqual(["Études", "Contractualisation", "Approvisionnement", "Travaux", "Essais et réception"]);
    expect(doc.graphique.objets).toHaveLength(2);
    const suite = mettreAJour(doc, { s4: planningModifie(planning, 0, 999) }, { mode: "nouveau", date: ETAT + 86_400_000, libelle: "Suite" });
    expect(suite.graphique.elements.map((e) => e.id)).not.toContain("s4:22");
  });

  it("champs de l'item, critique, référence, jalon atteint", () => {
    const items = calculerVue(docAvec(RANG_0)).items;
    const de = (id: string) => items.find((i) => i.id === id)!;
    expect(de("s1:27")).toMatchObject({ critique: true, court: "Réalisation", reference: { debut: tache("27").champs.debutRef, fin: tache("27").champs.finRef } });
    expect(de("s1:1").court).toBe("APS");
    expect(de("s1:6").atteint).toBe(true);
    expect(de("s1:39").atteint).toBe(false);
  });

  it("couloirs rangés à la main : les sources changent d'ordre ; pour un champ, les clés rangées passent d'abord", () => {
    const parSource = ordonnerCouloirs(documentExemple(), 0, ["source=s3", "source=s1"]);
    expect(parSource.sources.map((s) => s.id)).toEqual(["s3", "s1", "s2", "s4"]);
    expect(calculerVue(parSource).items[0].source).toBe("s3");
    const parNature = modifierGraphique(documentExemple(), { couloirs: [{ champ: "nature", tri: "croissant", afficherLibelle: true }] });
    const ordre = (doc: typeof parNature) => [...new Set(calculerVue(doc).items.map((i) => i.couloirs[0]))];
    const avant = ordre(parNature);
    const range = ordonnerCouloirs(parNature, 0, [avant[avant.length - 1]]);
    expect(ordre(range)).toEqual([avant[avant.length - 1], ...avant.slice(0, -1)]);
  });

  it("R-element-saisi : sans tâche, dessiné de ses valeurs, comme une tâche d'un seul segment ; hors des tâches lues et du bilan des non rattachées", () => {
    const avant = docAvec(selection({ mode: "manuelle" }));
    const v = { debut: ETAT, fin: ETAT + 40 * JOUR, avancement: 25 };
    const doc = creerPhase(creerPhase(avant, "s1", "Concertation", "tache", v), "s1", "Accord", "jalon", { debut: ETAT + 10 * JOUR, fin: ETAT + 10 * JOUR, avancement: 100 });
    const vue = calculerVue(doc);
    const [phase, jalon] = ["p1", "p2"].map((id) => vue.items.find((i) => i.id === id)!);
    expect(doc.graphique.elements.map((e) => [e.saisi, e.cles])).toEqual([[true, []], [true, []]]);
    expect(phase).toMatchObject({ genre: "tache", nom: "Concertation", debut: v.debut, fin: v.fin, avancement: 25, liens: [] });
    expect(phase.segments).toHaveLength(1);
    expect(jalon).toMatchObject({ genre: "jalon", nom: "Accord", fin: ETAT + 10 * JOUR, atteint: true });
    expect(vue.bilan.s1).toEqual({ ...calculerVue(avant).bilan.s1, elements: 1, jalons: 1 });
    expect(vue.nonRattachees).toEqual(calculerVue(avant).nonRattachees);
  });

  it("R-saisie-par-mise-a-jour : posées dans toutes les mises à jour, changées dans l'affichée seulement (glissement), reprises par une nouvelle, gardées par un remplacement", () => {
    const v = { debut: ETAT, fin: ETAT + 40 * JOUR, avancement: 0 };
    const change = { ...v, fin: v.fin + 12 * JOUR, avancement: 50 };
    let doc = mettreAJour(docAvec(RANG_0), { s1: planningModifie(planning, 0, 999) }, { mode: "nouveau", date: ETAT + 30 * JOUR, libelle: "Suite" });
    doc = creerPhase(doc, "s1", "Concertation", "tache", v);
    const id = doc.graphique.elements.at(-1)!.id;
    expect(doc.instantanes.map((i) => i.saisies?.[id])).toEqual([v, v]);
    doc = saisirValeurs(doc, id, change);
    expect(doc.instantanes.map((i) => i.saisies?.[id])).toEqual([v, change]);
    expect(calculerVue(doc).items.find((i) => i.id === id)).toMatchObject({ fin: change.fin, avancement: 50, precedent: { debut: v.debut, fin: v.fin, glissement: 12 } });
    const suite = mettreAJour(doc, { s1: planningModifie(planning, 0, 999) }, { mode: "nouveau", date: ETAT + 60 * JOUR, libelle: "Troisième" });
    expect(suite.instantanes.at(-1)!.saisies?.[id]).toEqual(change);
    expect(calculerVue(suite).items.find((i) => i.id === id)!.precedent!.glissement).toBe(0);
    const remplace = mettreAJour(doc, { s1: planningModifie(planning, 5, 1) }, { mode: "remplacer", date: ETAT + 30 * JOUR, libelle: "Suite" });
    expect(remplace.instantanes.map((i) => i.saisies?.[id])).toEqual([v, change]);
  });
});

// Essais des gabarits (F51) : application à un document qui garde éléments, retouches, objets et liens ; aller-retour d'un fichier .mpgabarit.
import { describe, expect, it } from "vitest";
import { documentExemple } from "../../exemple";
import { enGabarit, GABARITS, modifierGraphique, modifierNature } from "../../modele";
import { appliquerGabarit, gabaritEnFichier, lireGabarit } from "./logique";

describe("Gabarits", () => {
  it("F51 : appliquer un gabarit garde éléments, retouches, objets, liens, noms de couloirs et titre", () => {
    const doc = modifierGraphique(documentExemple(), { titre: { afficher: true, texte: "Mon master", sousTitre: "Sous-titre saisi", chiffres: true }, nomsCouloirs: { "source=s1": "Lot A" } });
    const gantt = GABARITS.find((g) => g.nom === "Gantt détaillé")!;
    const apres = appliquerGabarit(doc, gantt);
    const g = apres.graphique;
    expect(g.elements).toEqual(doc.graphique.elements);
    expect(g.retouches).toEqual(doc.graphique.retouches);
    expect(Object.keys(g.retouches).length).toBeGreaterThan(0);
    expect(g.objets).toEqual(doc.graphique.objets);
    expect(g.liens).toEqual(doc.graphique.liens);
    expect(g.nomsCouloirs).toEqual({ "source=s1": "Lot A" });
    expect(g.titre.texte).toBe("Mon master");
    expect(g.titre.sousTitre).toBe("Sous-titre saisi");
    expect(g.gabarit).toBe("Gantt détaillé");
    expect(g.disposition).toBe("gantt");
    expect(g.colonnes).toEqual(gantt.graphique.colonnes);
    expect(apres.sources).toEqual(doc.sources);
    expect(doc.graphique.disposition).toBe("frise");
  });

  it("F51 : les natures portées par un élément et absentes du gabarit sont gardées", () => {
    const doc = documentExemple();
    const nature = doc.graphique.elements.find((e) => e.nature !== null)!.nature!;
    const gabarit = { ...GABARITS[1], graphique: { ...GABARITS[1].graphique, natures: GABARITS[1].graphique.natures.filter((n) => n.id !== nature) } };
    const apres = appliquerGabarit(doc, gabarit);
    expect(apres.graphique.natures.map((n) => n.id)).toContain(nature);
    expect(apres.graphique.natures.at(-1)!.id).toBe(nature);
  });

  it("F51 : un gabarit enregistré puis appliqué rend les mêmes réglages", () => {
    const doc = modifierNature(modifierGraphique(documentExemple(), { hauteurLigne: 31, palette: ["#123456", "#654321"] }), "etudes", { couleur: "#0A0B0C" });
    const gabarit = enGabarit(doc, "Le mien", "Essai");
    const ailleurs = appliquerGabarit(documentExemple(), gabarit);
    expect(ailleurs.graphique.hauteurLigne).toBe(31);
    expect(ailleurs.graphique.palette).toEqual(["#123456", "#654321"]);
    expect(ailleurs.graphique.natures.find((n) => n.id === "etudes")!.couleur).toBe("#0A0B0C");
  });

  it("F51 : aller-retour d'un fichier de gabarit", () => {
    const gabarit = enGabarit(modifierGraphique(documentExemple(), { disposition: "gantt", hauteurLigne: 27 }), "Revue mensuelle", "Pour la revue du mois");
    const relu = lireGabarit(gabaritEnFichier(gabarit), "Revue mensuelle.mpgabarit");
    expect(relu).toEqual(gabarit);
  });

  it("F51 : un gabarit intégré exporté se relit comme gabarit de l'utilisateur", () => {
    const relu = lireGabarit(gabaritEnFichier(GABARITS[5]), "x.mpgabarit");
    expect(relu.integre).toBe(false);
    expect(relu.graphique).toEqual(GABARITS[5].graphique);
  });

  it("F51 : un fichier qui n'est pas un gabarit est refusé avec sa raison", () => {
    expect(() => lireGabarit("pas du JSON", "a.mpgabarit")).toThrow(/JSON illisible/);
    expect(() => lireGabarit(JSON.stringify({ format: "autre" }), "b.mpgabarit")).toThrow(/n'est pas un gabarit Master plan/);
    expect(() => lireGabarit(JSON.stringify({ format: "mpgabarit", version: 1, gabarit: { nom: "" } }), "c.mpgabarit")).toThrow(/pas de nom/);
  });

  it("F51 : un réglage absent du fichier prend celui du gabarit par défaut", () => {
    const texte = JSON.stringify({ format: "mpgabarit", version: 1, gabarit: { nom: "Partiel", graphique: { hauteurLigne: 40 } } });
    const relu = lireGabarit(texte, "p.mpgabarit");
    expect(relu.graphique.hauteurLigne).toBe(40);
    expect(relu.graphique.barre).toEqual(GABARITS[0].graphique.barre);
    expect(relu.graphique.gabarit).toBe("Partiel");
  });
});

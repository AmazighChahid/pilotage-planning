// Essais de la logique des panneaux de format : valeurs mixtes, provenance commune (R-provenance), rattachement d'un objet sans déplacement (R-ancre).
import { describe, expect, it } from "vitest";
import { documentExemple } from "../../exemple";
import { mesureApprochee, mettreEnPage } from "../../miseEnPage";
import { modifierObjet, retoucher } from "../../modele";
import { calculerVue } from "../../moteur";
import type { DocumentMP } from "../../types";
import { boiteDansScene, commun, libelleOrigine, origineCommune, origineDe, rattacher, valeurDe } from "./logique";

const scene = (d: DocumentMP) => mettreEnPage(d, calculerVue(d), mesureApprochee);
const items = (d: DocumentMP, ids: string[]) => calculerVue(d).items.filter((i) => ids.includes(i.id));

describe("valeurs mixtes du format", () => {
  it("une valeur partagée est commune, deux valeurs différentes sont mixtes", () => {
    expect(commun([12, 12, 12])).toEqual({ mixte: false, valeur: 12 });
    expect(commun(["#4B2882", "#009CBC"])).toEqual({ mixte: true });
    expect(commun([null, null])).toEqual({ mixte: false, valeur: null });
  });

  it("couleur par nature : deux phases de natures différentes ont une couleur mixte, leur hauteur est commune", () => {
    const choix = items(documentExemple(), ["s1:1", "s1:12"]);
    expect(commun(choix.map((i) => valeurDe(i, "couleur", undefined))).mixte).toBe(true);
    expect(commun(choix.map((i) => valeurDe(i, "hauteur", undefined)))).toEqual({ mixte: false, valeur: 16 });
  });

  it("R-provenance : la couleur vient de la nature, puis d'une retouche ; une provenance différente rend la sélection mixte", () => {
    const doc = documentExemple();
    const [aps] = items(doc, ["s1:1"]);
    expect(libelleOrigine(origineCommune([origineDe(aps, "couleur", undefined)]), doc)).toBe("Nature");
    const retouche = retoucher(doc, "s1:1", { style: { couleur: "#F26B43" } });
    const choix = items(retouche, ["s1:1", "s1:7"]);
    expect(libelleOrigine(origineCommune([origineDe(choix[0], "couleur", undefined)]), retouche)).toBe("Retouche");
    expect(libelleOrigine(origineCommune(choix.map((i) => origineDe(i, "couleur", undefined))), retouche)).toBe("Mixte");
  });

  it("représentation : retouchée ou « barre » du gabarit", () => {
    const doc = retoucher(documentExemple(), "s1:1", { representation: "jalonFin" });
    const r = doc.graphique.retouches["s1:1"];
    const [aps] = items(doc, ["s1:1"]);
    expect(valeurDe(aps, "representation", r)).toBe("jalonFin");
    expect(origineDe(aps, "representation", r)).toBe("retouche");
    expect(origineDe(aps, "representation", undefined)).toBe("gabarit");
  });
});

describe("R-ancre : changer de rattachement ne déplace pas l'objet", () => {
  it("encadré rattaché à un élément, puis à la page, à une période, à un autre élément : même boîte à chaque fois", () => {
    let doc = documentExemple();
    const id = doc.graphique.objets.find((o) => o.type === "encadre")!.id;
    const depart = boiteDansScene(scene(doc), id)!;
    for (const cible of [{ type: "page" }, { type: "periode" }, { type: "element", element: "s2:17" }, { type: "page" }] as const) {
      const o = doc.graphique.objets.find((x) => x.id === id)!;
      const ancre = rattacher(o, cible, scene(doc))!;
      expect(ancre.type).toBe(cible.type);
      doc = modifierObjet(doc, id, { ancre });
      const b = boiteDansScene(scene(doc), id)!;
      expect(Math.abs(b.x - depart.x) + Math.abs(b.y - depart.y)).toBeLessThan(0.01);
    }
  });

  it("un trait tracé vers la gauche garde ses deux bouts une fois rattaché à la page", () => {
    let doc = documentExemple();
    const o = { ...doc.graphique.objets[1], id: "t", type: "ligne" as const, ancre: { type: "element" as const, element: "s1:27", dj: 10, dy: 30 }, l: -60, h: 20 };
    doc = { ...doc, graphique: { ...doc.graphique, objets: [...doc.graphique.objets, o] } };
    const avant = boiteDansScene(scene(doc), "t")!;
    const ancre = rattacher(o, { type: "page" }, scene(doc))!;
    doc = modifierObjet(doc, "t", { ancre });
    expect(boiteDansScene(scene(doc), "t")).toEqual(avant);
  });

  it("un élément qui n'est pas dessiné ne peut pas porter l'objet", () => {
    const doc = documentExemple();
    const o = doc.graphique.objets.find((x) => x.type === "encadre")!;
    expect(rattacher(o, { type: "element", element: "inconnu" }, scene(doc))).toBeNull();
  });
});

// Modifications du graphique (F16, F30, F33, F35, F39) : propriétés, règles, retouches et « rendre aux réglages », objets, liens tracés, légende, natures, noms de couloirs.
import { produce } from "immer";
import type { DocumentMP, Graphique, LienManuel, Nature, Objet, Regle, Retouches, Style } from "../types";
import { ordonnerSources } from "./document";
import { nouvelId, trouver } from "./outils";

/** Propriété qu'une retouche peut fixer : une propriété du style, ou masque, majeur, ligne, décalage du libellé (`Retouches.libelle`), représentation. */
export type ProprieteRetouche = keyof Style | "masque" | "majeur" | "ligne" | "decalageLibelle" | "representation";

/** Remplace des propriétés du graphique (premier niveau). */
export function modifierGraphique(doc: DocumentMP, correctif: Partial<Graphique>): DocumentMP {
  return produce(doc, (d) => {
    Object.assign(d.graphique, correctif);
  });
}

/** Règle neuve : active, sur tous les éléments, sans condition ni style. */
export function regleVide(nom: string): Omit<Regle, "id"> {
  return { nom, active: true, cible: "tous", filtre: { tous: true, conditions: [] }, style: {}, masquer: false, majeur: false, legende: null };
}

/** Ajoute une règle en dernier : elle passe après les autres. */
export function ajouterRegle(doc: DocumentMP, regle: Omit<Regle, "id">): DocumentMP {
  return produce(doc, (d) => {
    d.graphique.regles.push({ ...regle, id: nouvelId("r", d.graphique.regles.map((r) => r.id)) });
  });
}

/** Modifie une règle. */
export function modifierRegle(doc: DocumentMP, id: string, correctif: Partial<Omit<Regle, "id">>): DocumentMP {
  return produce(doc, (d) => {
    Object.assign(trouver(d.graphique.regles, id, "Règle"), correctif);
  });
}

/** Supprime une règle. */
export function supprimerRegle(doc: DocumentMP, id: string): DocumentMP {
  trouver(doc.graphique.regles, id, "Règle");
  return produce(doc, (d) => {
    d.graphique.regles = d.graphique.regles.filter((r) => r.id !== id);
  });
}

/** Place une règle au rang donné (0 = première, appliquée avant les autres). */
export function deplacerRegle(doc: DocumentMP, id: string, rang: number): DocumentMP {
  const regle = trouver(doc.graphique.regles, id, "Règle");
  return produce(doc, (d) => {
    const autres = d.graphique.regles.filter((r) => r.id !== id);
    autres.splice(Math.max(0, Math.min(rang, autres.length)), 0, regle);
    d.graphique.regles = autres;
  });
}

/** Retouche un élément à la main : les propriétés données remplacent les précédentes, le style se complète propriété par propriété. */
export function retoucher(doc: DocumentMP, element: string, retouches: Retouches): DocumentMP {
  trouver(doc.graphique.elements, element, "Phase ou jalon");
  return produce(doc, (d) => {
    const avant = d.graphique.retouches[element] ?? {};
    d.graphique.retouches[element] = { ...avant, ...retouches, ...(retouches.style ? { style: { ...avant.style, ...retouches.style } } : {}) };
  });
}

/** Rend un élément aux réglages (R-provenance) : supprime la retouche d'une propriété, ou toutes ses retouches sans propriété. */
export function rendreAuxReglages(doc: DocumentMP, element: string, propriete?: ProprieteRetouche): DocumentMP {
  return produce(doc, (d) => {
    const r = d.graphique.retouches[element];
    if (!r) return;
    if (propriete === undefined) {
      delete d.graphique.retouches[element];
      return;
    }
    if (propriete === "decalageLibelle") delete r.libelle;
    else if (propriete === "masque" || propriete === "majeur" || propriete === "ligne" || propriete === "representation") delete r[propriete];
    else if (r.style) delete r.style[propriete];
    if (r.style && Object.keys(r.style).length === 0) delete r.style;
    if (Object.keys(r).length === 0) delete d.graphique.retouches[element];
  });
}

/** Ajoute un objet sur la page. */
export function ajouterObjet(doc: DocumentMP, objet: Omit<Objet, "id">): DocumentMP {
  return produce(doc, (d) => {
    d.graphique.objets.push({ ...objet, id: nouvelId("o", d.graphique.objets.map((o) => o.id)) });
  });
}

/** Modifie un objet. */
export function modifierObjet(doc: DocumentMP, id: string, correctif: Partial<Omit<Objet, "id">>): DocumentMP {
  return produce(doc, (d) => {
    Object.assign(trouver(d.graphique.objets, id, "Objet"), correctif);
  });
}

/** Supprime un objet. */
export function supprimerObjet(doc: DocumentMP, id: string): DocumentMP {
  trouver(doc.graphique.objets, id, "Objet");
  return produce(doc, (d) => {
    d.graphique.objets = d.graphique.objets.filter((o) => o.id !== id);
  });
}

/** Trace un lien à la main entre deux éléments. */
export function ajouterLien(doc: DocumentMP, lien: Omit<LienManuel, "id">): DocumentMP {
  return produce(doc, (d) => {
    d.graphique.liens.push({ ...lien, id: nouvelId("l", d.graphique.liens.map((l) => l.id)) });
  });
}

/** Supprime un lien tracé à la main. */
export function supprimerLien(doc: DocumentMP, id: string): DocumentMP {
  trouver(doc.graphique.liens, id, "Lien");
  return produce(doc, (d) => {
    d.graphique.liens = d.graphique.liens.filter((l) => l.id !== id);
  });
}

/** Remplace des réglages de la légende : position, titre. */
export function modifierLegende(doc: DocumentMP, correctif: Partial<Graphique["legende"]>): DocumentMP {
  return produce(doc, (d) => {
    Object.assign(d.graphique.legende, correctif);
  });
}

/** Texte saisi d'une entrée de légende ; null rend le texte calculé. */
export function nommerEntreeLegende(doc: DocumentMP, cle: string, texte: string | null): DocumentMP {
  return produce(doc, (d) => {
    if (texte === null) delete d.graphique.legende.textes[cle];
    else d.graphique.legende.textes[cle] = texte;
  });
}

/** Masque ou rétablit une entrée de légende. */
export function masquerEntreeLegende(doc: DocumentMP, cle: string, masquee: boolean): DocumentMP {
  return produce(doc, (d) => {
    const autres = d.graphique.legende.masquees.filter((c) => c !== cle);
    d.graphique.legende.masquees = masquee ? [...autres, cle] : autres;
  });
}

/** Ajoute une nature en fin de liste (R-nature). */
export function ajouterNature(doc: DocumentMP, nature: Omit<Nature, "id">): DocumentMP {
  return produce(doc, (d) => {
    d.graphique.natures.push({ ...nature, id: nouvelId("n", d.graphique.natures.map((n) => n.id)) });
  });
}

/** Modifie le nom ou la couleur d'une nature. */
export function modifierNature(doc: DocumentMP, id: string, correctif: Partial<Omit<Nature, "id">>): DocumentMP {
  return produce(doc, (d) => {
    Object.assign(trouver(d.graphique.natures, id, "Nature"), correctif);
  });
}

/** Supprime une nature ; les éléments qui la portaient passent sans nature. */
export function supprimerNature(doc: DocumentMP, id: string): DocumentMP {
  trouver(doc.graphique.natures, id, "Nature");
  return produce(doc, (d) => {
    d.graphique.natures = d.graphique.natures.filter((n) => n.id !== id);
    for (const e of d.graphique.elements) if (e.nature === id) e.nature = null;
  });
}

/** Range à la main les couloirs d'un niveau (clés de couloir, dans l'ordre voulu) : ceux qui n'y figurent pas suivent selon le tri du niveau. */
export function ordonnerCouloirs(doc: DocumentMP, niveau: number, cles: string[]): DocumentMP {
  const regroupement = doc.graphique.couloirs[niveau];
  if (!regroupement) return doc;
  // Premier niveau par source : c'est l'ordre des sources qui change, le tri passe à « ordre des sources ».
  if (niveau === 0 && regroupement.champ === "source") {
    const range = ordonnerSources(doc, cles.map((c) => c.slice("source=".length)));
    return produce(range, (d) => {
      d.graphique.couloirs[0].tri = "source";
      delete d.graphique.couloirs[0].ordre;
    });
  }
  return produce(doc, (d) => {
    d.graphique.couloirs[niveau].ordre = cles;
  });
}

/** Nom saisi d'un couloir, par sa clé ; null rend le nom calculé. */
export function nommerCouloir(doc: DocumentMP, cle: string, nom: string | null): DocumentMP {
  return produce(doc, (d) => {
    if (nom === null) delete d.graphique.nomsCouloirs[cle];
    else d.graphique.nomsCouloirs[cle] = nom;
  });
}

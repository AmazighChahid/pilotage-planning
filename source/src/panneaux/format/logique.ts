// Logique des panneaux de format, sans interface : valeur commune ou mixte d'une sélection, provenance d'une propriété (R-provenance), rattachement d'un objet sans le déplacer (R-ancre) et ce qu'il devient à la mise à jour.
import type { Ancre, Boite, DocumentMP, ItemVue, Objet, Origine, Prim, Retouches, Scene, Style } from "../../types";
import { JOUR } from "../../types";
import { formater } from "../../modele";

/** Valeur partagée par toute la sélection, ou mixte. */
export type Commun<T> = { mixte: false; valeur: T } | { mixte: true };

/** Valeur commune d'une liste non vide ; mixte dès que deux valeurs diffèrent. */
export function commun<T>(valeurs: T[]): Commun<T> {
  const [premiere, ...autres] = valeurs;
  return autres.every((v) => v === premiere) ? { mixte: false, valeur: premiere } : { mixte: true };
}

/** Propriété du format d'un élément : une propriété du style, ou masque, majeur, représentation. */
export type ProprieteFormat = keyof Style | "masque" | "majeur" | "representation";
export type Representation = NonNullable<Retouches["representation"]>;

/** Valeur d'une propriété pour un item (représentation : celle de sa retouche, « barre » par défaut). */
export function valeurDe(item: ItemVue, propriete: ProprieteFormat, retouches: Retouches | undefined): Style[keyof Style] | boolean | Representation {
  if (propriete === "masque") return retouches?.masque ?? item.masque;
  if (propriete === "majeur") return item.majeur;
  if (propriete === "representation") return retouches?.representation ?? "barre";
  return item.style[propriete];
}

/** Origine d'une propriété pour un item ; la représentation n'a que deux origines : la retouche ou le gabarit. */
export function origineDe(item: ItemVue, propriete: ProprieteFormat, retouches: Retouches | undefined): Origine {
  if (propriete === "representation") return retouches?.representation ? "retouche" : "gabarit";
  return item.provenance[propriete] ?? "gabarit";
}

const cleOrigine = (o: Origine) => (typeof o === "string" ? o : `regle:${o.regle}`);

/** Origine commune à la sélection, ou mixte. */
export function origineCommune(origines: Origine[]): Commun<Origine> {
  const c = commun(origines.map(cleOrigine));
  return c.mixte ? c : { mixte: false, valeur: origines[0] };
}

/** Libellé d'une origine : « Gabarit », « Nature » ou « Palette », « Règle « nom » », « Retouche ». */
export function libelleOrigine(o: Commun<Origine>, doc: DocumentMP): string {
  if (o.mixte) return "Mixte";
  const v = o.valeur;
  if (typeof v !== "string") return `Règle « ${doc.graphique.regles.find((r) => r.id === v.regle)?.nom ?? v.regle} »`;
  if (v === "palette") return doc.graphique.couleurPar === "nature" ? "Nature" : "Palette";
  return v === "retouche" ? "Retouche" : "Gabarit";
}

/** Boîte d'un objet dans la scène : celle de son groupe ; null s'il n'est pas dessiné. */
export function boiteDansScene(scene: Scene, id: string): Boite | null {
  const chercher = (prims: Prim[]): Boite | null => {
    for (const p of prims) {
      if (p.t !== "groupe") continue;
      if (p.id === id) return p.boite;
      const dedans = chercher(p.enfants);
      if (dedans) return dedans;
    }
    return null;
  };
  for (const calque of scene.calques) {
    const trouvee = chercher(calque.prims);
    if (trouvee) return trouvee;
  }
  return null;
}

/** Cible d'un rattachement. */
export type CibleRattachement = { type: "page" } | { type: "periode" } | { type: "element"; element: string };

/** Nouvelle ancre d'un objet pour la cible donnée, à la place qu'il occupe dans la scène (R-ancre) : le changement de rattachement ne le déplace pas. Null si l'objet ou l'élément cible n'est pas dessiné. */
export function rattacher(o: Objet, cible: CibleRattachement, scene: Scene): Ancre | null {
  const b = boiteDansScene(scene, o.id);
  if (!b) return null;
  const g = scene.geo;
  // Point d'origine de l'objet : le coin haut gauche, ou le premier bout d'un trait (sa boîte est normalisée).
  const trait = o.type === "ligne" || o.type === "fleche";
  const x = trait ? b.x - Math.min(0, o.l) : b.x, y = trait ? b.y - Math.min(0, o.h) : b.y;
  const date = (px: number) => g.t0 + ((px - g.x0) / (g.x1 - g.x0)) * (g.t1 - g.t0);
  if (cible.type === "page") return { type: "page", x, y };
  if (cible.type === "periode") return { type: "periode", debut: date(x), fin: date(x + Math.max(Math.abs(o.l), 8)), y };
  const porteur = g.items[cible.element];
  if (!porteur) return null;
  const pxJour = (g.x1 - g.x0) / ((g.t1 - g.t0) / JOUR);
  return { type: "element", element: cible.element, dj: (x - porteur.x1) / pxJour, dy: y - porteur.y };
}

/** Ce que devient l'objet à la mise à jour, selon son rattachement et son instantané (R-ancre, R-mise-a-jour). */
export function phraseRattachement(o: Objet, doc: DocumentMP, nomElement: (id: string) => string | null): string {
  const a = o.ancre;
  const date = (t: number) => formater(t, "JJ/MM/AAAA");
  const suite = a.type === "page" ? "Position fixe sur la page : à la mise à jour, il reste où il est, quel que soit l'axe."
    : a.type === "periode" ? `Rattaché à la période du ${date(a.debut)} au ${date(a.fin)} : à la mise à jour, il reste sur ces dates et suit l'axe.`
    : nomElement(a.element) !== null ? `Suit « ${nomElement(a.element)} » à chaque mise à jour ; si « ${nomElement(a.element)} » disparaît, il ne s'affiche plus.`
    : "La phase ou le jalon qu'il suit n'est pas dessiné : l'objet ne s'affiche pas.";
  const instantane = o.instantane === null ? null : doc.instantanes.find((i) => i.id === o.instantane);
  return instantane ? `${suite} Il n'appartient qu'à la mise à jour « ${instantane.libelle} ».` : `${suite} Il figure sur toutes les mises à jour.`;
}

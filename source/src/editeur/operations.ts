// Gestes de l'éditeur traduits en modifications du document, pures : dépôt d'un élément sur une ligne, ordre des couloirs, objets déplacés, rattachés, dupliqués, mis en avant ou en arrière, objet neuf ; type d'un lien tracé.
import { ajouterJours, ajouterObjet, COULEURS, modifierGraphique, modifierObjet, nouvelId, retoucher } from "../modele";
import type { DocumentMP, Geo, Objet, TypeLien, Vue } from "../types";
import { ancrer, boiteDe, deplacer, type Place, type Rattachement } from "./geometrie";

/** Préfixe des clés de couloir regroupées par source. */

/** Lignes où un élément peut être déposé : celles de son couloir, de haut en bas ; vide pour un jalon posé sur sa barre ou un jalon majeur. */
export function lignesPossibles(geo: Geo, vue: Vue, id: string): Geo["lignes"] {
  const g = geo.items[id], item = vue.items.find((i) => i.id === id);
  const origine = geo.lignes.find((l) => l.cle === g?.ligne);
  if (!g || !item || !origine || item.porteur !== null && g.ligne === geo.items[item.porteur]?.ligne) return [];
  const chemin = origine.couloirs.join("|");
  return geo.lignes.filter((l) => l.couloirs.join("|") === chemin).sort((a, b) => a.y - b.y);
}

/** Dépose un élément sur une ligne de son couloir (F21, retouche `ligne`) : il rejoint les éléments qui y sont, qui reçoivent la même clé de ligne imposée ; `aPart` : il prend une ligne à lui seul. */
export function deposerSurLigne(doc: DocumentMP, geo: Geo, vue: Vue, id: string, cible: string, aPart: boolean): DocumentMP {
  const ligne = geo.lignes.find((l) => l.cle === cible);
  if (!ligne) throw new Error(`Dépôt impossible : la ligne ${cible} n'est pas sur la page.`);
  const base = ligne.couloirs.join("|");
  if (aPart) return retoucher(doc, id, { ligne: `${base}@${id}` });
  // Les jalons posés sur une barre suivent leur porteur : ils ne reçoivent pas de clé.
  const portes = new Set(vue.items.filter((i) => i.porteur !== null && geo.items[i.id]?.ligne === geo.items[i.porteur]?.ligne).map((i) => i.id));
  const occupants = Object.entries(geo.items).filter(([autre, g]) => g.ligne === cible && autre !== id && !portes.has(autre)).map(([autre]) => autre);
  const imposee = occupants.length > 0 && occupants.every((o) => doc.graphique.retouches[o]?.ligne === cible);
  const cle = imposee ? cible : `${base}@${occupants[0] ?? id}`;
  return [...occupants, id].reduce((d, e) => (d.graphique.retouches[e]?.ligne === cle ? d : retoucher(d, e, { ligne: cle })), doc);
}

/** Déplace des objets de (dx, dy) px, chacun rendu à son rattachement (R-ancre). */
export function deplacerObjets(doc: DocumentMP, geo: Geo, ids: string[], dx: number, dy: number): DocumentMP {
  return ids.reduce((d, id) => {
    const o = d.graphique.objets.find((x) => x.id === id);
    const place = o && deplacer(o, geo, dx, dy);
    return place ? modifierObjet(d, id, place) : d;
  }, doc);
}

/** Change le rattachement d'un objet sans le déplacer. */
export function rattacher(doc: DocumentMP, geo: Geo, id: string, vers: Rattachement): DocumentMP {
  const o = doc.graphique.objets.find((x) => x.id === id);
  const b = o && boiteDe(o, geo);
  return o && b ? modifierObjet(doc, id, ancrer(o, b, vers, geo)) : doc;
}

/** Copie des objets, décalée de 12 px, avec le même rattachement ; rend le document et les identifiants des copies. */
export function dupliquerObjets(doc: DocumentMP, geo: Geo, ids: string[]): { doc: DocumentMP; copies: string[] } {
  const copies: string[] = [];
  let suite = doc;
  for (const id of ids) {
    const o = suite.graphique.objets.find((x) => x.id === id);
    const place = o && deplacer(o, geo, 12, 12);
    if (!o || !place) continue;
    copies.push(nouvelId("o", suite.graphique.objets.map((x) => x.id)));
    // L'identifiant de l'original est remplacé par ajouterObjet.
    const copie = { ...o, ...place };
    suite = ajouterObjet(suite, copie);
  }
  return { doc: suite, copies };
}

/** Change le type d'un lien tracé à la main (fin → début, début → début, fin → fin, début → fin). */
export function changerTypeLien(doc: DocumentMP, id: string, type: TypeLien): DocumentMP {
  if (!doc.graphique.liens.some((l) => l.id === id && l.type !== type)) return doc;
  return modifierGraphique(doc, { liens: doc.graphique.liens.map((l) => (l.id === id ? { ...l, type } : l)) });
}

/** Ordre de superposition : un plan vers l'avant ou l'arrière, ou tout devant, tout derrière. */
export type Plan = "avancer" | "reculer" | "premier" | "dernier";

/** Change le plan des objets donnés dans la liste des objets (la dernière est dessinée au-dessus). */
export function changerPlan(doc: DocumentMP, ids: string[], plan: Plan): DocumentMP {
  const liste = [...doc.graphique.objets];
  const choisis = liste.filter((o) => ids.includes(o.id)), autres = liste.filter((o) => !ids.includes(o.id));
  let objets: Objet[];
  if (plan === "premier") objets = [...autres, ...choisis];
  else if (plan === "dernier") objets = [...choisis, ...autres];
  else {
    objets = [...liste];
    // Chaque objet choisi passe par-dessus (ou par-dessous) son voisin non choisi.
    const ordre = plan === "avancer" ? [...objets.keys()].reverse() : [...objets.keys()];
    for (const i of ordre) {
      const j = plan === "avancer" ? i + 1 : i - 1;
      if (j < 0 || j >= objets.length || !ids.includes(objets[i].id) || ids.includes(objets[j].id)) continue;
      [objets[i], objets[j]] = [objets[j], objets[i]];
    }
  }
  return objets.every((o, i) => o === liste[i]) ? doc : modifierGraphique(doc, { objets });
}

/** Objet neuf d'un type, à sa place, avec l'apparence par défaut de son type et la police de la page. */
export function objetNeuf(type: Objet["type"], place: Place, police: string, image: string | null = null): Omit<Objet, "id"> {
  const texte = { police, taille: 11, gras: false, italique: false, couleur: COULEURS.encre, alignement: "gauche" as const };
  const commun = { ...place, texte: "", styleTexte: texte, fond: null, contour: null, epaisseur: 1.5, tirets: false, opacite: 1, image: null, instantane: null };
  switch (type) {
    case "texte": return { ...commun, type, texte: "Texte" };
    case "encadre": return { ...commun, type, texte: "Commentaire", fond: "#FFFFFF", contour: COULEURS.corail };
    case "rect": return { ...commun, type, fond: COULEURS.lavande, contour: COULEURS.violet, opacite: 0.6, styleTexte: { ...texte, alignement: "centre" } };
    case "ellipse": return { ...commun, type, fond: COULEURS.lavande, contour: COULEURS.violet, opacite: 0.6, styleTexte: { ...texte, alignement: "centre" } };
    case "ligne": return { ...commun, type, contour: COULEURS.encre };
    case "fleche": return { ...commun, type, contour: COULEURS.corail, epaisseur: 2 };
    case "bande": return { ...commun, type, texte: "Nouvelle période", styleTexte: { ...texte, taille: 10, gras: true, alignement: "centre" }, fond: COULEURS.turquoise, opacite: 0.18 };
    case "image": return { ...commun, type, image };
  }
}

/** Période d'au moins un jour entre deux abscisses, au jour près. */
export function placePeriode(geo: Geo, xa: number, xb: number): Place {
  const place = ancrer({ type: "bande" }, { x: Math.min(xa, xb), y: geo.haut, l: Math.abs(xb - xa), h: 0 }, { type: "periode" }, geo);
  if (place.ancre.type !== "periode") return place;
  return { ...place, ancre: { ...place.ancre, y: 0, fin: Math.max(place.ancre.fin, ajouterJours(place.ancre.debut, 1)) } };
}

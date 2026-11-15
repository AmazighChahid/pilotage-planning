// Menus contextuels de la page (F40) : élément, objet, lien, fond, couloir, entrée de légende ; chaque choix passe par une modification du document ou une action de la session.
import type { Actions } from "../etat";
import { changerNature, masquerEntreeLegende, modifierGraphique, nommerCouloir, rendreAuxReglages, retoucher } from "../modele";
import type { DocumentMP, Geo, Objet, Retouches, TypeLien, Vue } from "../types";
import type { ElementMenu } from "../ui";
import { boiteDe, elementSous, normaliser, type Rattachement, type Touche } from "./geometrie";
import { changerPlan, changerTypeLien, rattacher, type Plan } from "./operations";

/** Ce dont les menus ont besoin : le document et sa page, les actions, et les gestes du canevas. */
export interface ContexteMenus {
  doc: DocumentMP;
  vue: Vue;
  geo: Geo;
  actions: Actions;
  /** Ouvre l'édition sur place d'un texte. */
  editer(cible: Touche): void;
  /** Pose un objet d'un type au point donné (px de page). */
  inserer(type: Objet["type"], x: number, y: number): void;
  supprimerElements(ids: string[]): void;
  supprimerObjets(ids: string[]): void;
  /** Supprime des liens tracés à la main ; un lien lu dans le planning est laissé, avec un message. */
  supprimerLiens(ids: string[]): void;
  dupliquer(ids: string[]): void;
  /** Ajoute un encadré rattaché à l'élément et ouvre son texte. */
  encadrer(id: string): void;
  toutAfficher(): void;
}

/** Objets qui portent un texte modifiable sur place. */
export const avecTexte = (o: Objet) => o.type === "texte" || o.type === "encadre" || o.type === "rect" || o.type === "ellipse" || o.type === "bande";

/** Menu d'un ou plusieurs éléments choisis. */
export function menuElements(c: ContexteMenus, ids: string[]): ElementMenu[] {
  const { doc, vue, actions } = c;
  const items = vue.items.filter((i) => ids.includes(i.id));
  const elements = doc.graphique.elements.filter((e) => ids.includes(e.id));
  const pour = (maj: (d: DocumentMP, id: string) => DocumentMP) => () => actions.modifier((d) => ids.reduce(maj, d));
  const retouche = (r: Retouches) => pour((d, id) => retoucher(d, id, r));
  const tous = (test: (id: string) => boolean) => ids.every(test);
  const representation = (id: string) => doc.graphique.retouches[id]?.representation ?? "barre";
  const un = ids.length === 1;
  const liensDe = un ? doc.graphique.liens.filter((l) => l.de === ids[0] || l.vers === ids[0]) : [];
  return [
    { libelle: "Format…", icone: "reglages", action: () => actions.ouvrirPanneau("format") },
    { type: "sousMenu", libelle: "Nature", icone: "classement", elements: [
      ...doc.graphique.natures.map((n): ElementMenu => ({ libelle: n.nom, coche: elements.every((e) => e.nature === n.id), action: pour((d, id) => changerNature(d, id, n.id)) })),
      { type: "separateur" },
      { libelle: "Sans nature", coche: elements.every((e) => e.nature === null), action: pour((d, id) => changerNature(d, id, null)) },
    ] },
    { libelle: "Masquer", icone: "oeilBarre", action: retouche({ masque: true }) },
    { libelle: "Jalon majeur", icone: "drapeau", coche: items.every((i) => i.majeur), action: retouche({ majeur: !items.every((i) => i.majeur) }) },
    ...(items.some((i) => i.genre === "tache") ? [{ type: "sousMenu" as const, libelle: "Représentation", icone: "graphiqueBarres" as const, elements: [
      { libelle: "Barre", coche: tous((id) => representation(id) === "barre"), action: pour((d, id) => rendreAuxReglages(d, id, "representation")) },
      { libelle: "Jalon au début", coche: tous((id) => representation(id) === "jalonDebut"), action: retouche({ representation: "jalonDebut" }) },
      { libelle: "Jalon à la fin", coche: tous((id) => representation(id) === "jalonFin"), action: retouche({ representation: "jalonFin" }) },
    ] }] : []),
    { libelle: "Rendre aux réglages", icone: "actualiser", desactive: !ids.some((id) => doc.graphique.retouches[id]), action: pour((d, id) => rendreAuxReglages(d, id)) },
    { type: "separateur" },
    ...(un ? [
      { libelle: "Modifier le libellé", icone: "modifier" as const, raccourci: "F2", action: () => c.editer({ sorte: "element", id: ids[0], partie: "libelle" }) },
      { libelle: "Ajouter un encadré", icone: "commentaireAjout" as const, action: () => c.encadrer(ids[0]) },
      // Liens tracés depuis ou vers l'élément : à portée du menu même quand leur tracé passe sous des barres.
      ...(liensDe.length ? [{ type: "sousMenu" as const, libelle: "Liens tracés", icone: "lien" as const, elements: liensDe.map((l): ElementMenu => ({ libelle: `Supprimer le lien ${l.de === ids[0] ? "vers" : "depuis"} « ${nomItem(vue, l.de === ids[0] ? l.vers : l.de)} »`, icone: "supprimer", action: () => c.supprimerLiens([l.id]) })) }] : []),
      { type: "separateur" as const },
    ] : []),
    { libelle: un ? "Supprimer" : `Supprimer les ${ids.length} phases et jalons`, icone: "supprimer", raccourci: "Suppr", danger: true, action: () => c.supprimerElements(ids) },
  ];
}

/** Libellé d'un élément pour un menu. */
const nomItem = (vue: Vue, id: string) => vue.items.find((i) => i.id === id)?.nom ?? id;

/** Menu d'un ou plusieurs objets choisis. */
export function menuObjets(c: ContexteMenus, ids: string[]): ElementMenu[] {
  const { doc, vue, geo, actions } = c;
  const objets = doc.graphique.objets.filter((o) => ids.includes(o.id));
  const un = objets.length === 1 ? objets[0] : null;
  const plan = (p: Plan) => () => actions.modifier((d) => changerPlan(d, ids, p));
  const vers = (r: Rattachement) => () => actions.modifier((d) => rattacher(d, geo, un!.id, r));
  const rattachement: ElementMenu[] = [];
  if (un && un.type !== "bande") {
    const a = un.ancre, b = boiteDe(un, geo);
    const centre = b && normaliser(b);
    const dessous = centre && elementSous(geo, centre.x + centre.l / 2, centre.y + centre.h / 2, 12);
    // Éléments dessinés, par source ; une seule source : la liste à plat.
    const parSource = doc.sources.map((s) => ({ s, items: vue.items.filter((i) => i.source === s.id && geo.items[i.id]) })).filter((x) => x.items.length);
    const choixItem = (id: string): ElementMenu => ({ libelle: nomItem(vue, id), coche: a.type === "element" && a.element === id, action: vers({ type: "element", element: id }) });
    const actuel = a.type === "page" ? "la page" : a.type === "periode" ? "une période" : `« ${nomItem(vue, a.element)} »`;
    rattachement.push({ type: "sousMenu", libelle: "Rattacher à", icone: "epingle", elements: [
      { type: "titre", libelle: `Rattaché à ${actuel}` },
      { libelle: "La page (position fixe)", coche: a.type === "page", action: vers({ type: "page" }) },
      { libelle: "Une période (ses dates)", coche: a.type === "periode", action: vers({ type: "periode" }) },
      ...(dessous ? [{ libelle: `La phase ou le jalon dessous : ${nomItem(vue, dessous)}`, coche: a.type === "element" && a.element === dessous, action: vers({ type: "element", element: dessous }) }] : []),
      { type: "separateur" },
      { type: "titre", libelle: "Une phase ou un jalon, qu'il suit aux mises à jour" },
      ...(parSource.length === 1 ? parSource[0].items.map((i) => choixItem(i.id)) : parSource.map(({ s, items }): ElementMenu => ({ type: "sousMenu", libelle: s.nom, elements: items.map((i) => choixItem(i.id)) }))),
    ] });
  }
  return [
    ...(un && avecTexte(un) ? [{ libelle: "Modifier le texte", icone: "modifier" as const, raccourci: "F2", action: () => c.editer({ sorte: "objet", id: un.id }) }] : []),
    { libelle: "Format…", icone: "reglages", action: () => actions.ouvrirPanneau("objet") },
    ...rattachement,
    { type: "sousMenu", libelle: "Ordre", icone: "versions", elements: [
      { libelle: "Mettre au premier plan", action: plan("premier") },
      { libelle: "Avancer d'un plan", action: plan("avancer") },
      { libelle: "Reculer d'un plan", action: plan("reculer") },
      { libelle: "Mettre à l'arrière-plan", action: plan("dernier") },
    ] },
    { libelle: "Dupliquer", icone: "copier", raccourci: "Ctrl+D", action: () => c.dupliquer(ids) },
    { type: "separateur" },
    { libelle: un ? "Supprimer" : `Supprimer les ${ids.length} objets`, icone: "supprimer", raccourci: "Suppr", danger: true, action: () => c.supprimerObjets(ids) },
  ];
}

/** Types d'un lien, dans l'ordre du menu. */
const TYPES_LIEN: { type: TypeLien; libelle: string }[] = [
  { type: "FD", libelle: "Fin → début" },
  { type: "DD", libelle: "Début → début" },
  { type: "FF", libelle: "Fin → fin" },
  { type: "DF", libelle: "Début → fin" },
];

/** Menu d'un lien : tracé à la main, il se supprime et change de type ; lu dans le planning (prédécesseur), il ne se supprime pas, seuls les liens des plannings se masquent. */
export function menuLien(c: ContexteMenus, id: string): ElementMenu[] {
  const { doc, vue, actions } = c;
  const trace = doc.graphique.liens.find((l) => l.id === id);
  if (!trace) return [
    { type: "titre", libelle: "Lien lu dans le planning : il ne se supprime pas ici" },
    { libelle: "Masquer les liens des plannings", icone: "oeilBarre", action: () => actions.modifier((d) => modifierGraphique(d, { afficher: { ...d.graphique.afficher, liens: false } })) },
  ];
  return [
    { type: "titre", libelle: `De « ${nomItem(vue, trace.de)} » à « ${nomItem(vue, trace.vers)} »` },
    ...TYPES_LIEN.map((t): ElementMenu => ({ libelle: t.libelle, coche: trace.type === t.type, action: () => actions.modifier((d) => changerTypeLien(d, id, t.type)) })),
    { type: "separateur" },
    { libelle: "Supprimer le lien", icone: "supprimer", raccourci: "Suppr", danger: true, action: () => c.supprimerLiens([id]) },
  ];
}

/** Menu du fond de la page, au point du clic. */
export function menuFond(c: ContexteMenus, x: number, y: number): ElementMenu[] {
  return [
    { type: "titre", libelle: "Insérer ici" },
    { libelle: "Texte", icone: "texte", action: () => c.inserer("texte", x, y) },
    { libelle: "Encadré", icone: "commentaire", action: () => c.inserer("encadre", x, y) },
    { libelle: "Rectangle", icone: "rectangle", action: () => c.inserer("rect", x, y) },
    { libelle: "Ellipse", icone: "ellipse", action: () => c.inserer("ellipse", x, y) },
    { libelle: "Flèche", icone: "fleche", action: () => c.inserer("fleche", x, y) },
    { type: "separateur" },
    { libelle: "Propriétés du graphique", icone: "reglages", action: () => c.actions.ouvrirPanneau("proprietes") },
    { libelle: "Tout afficher", icone: "pleinEcran", action: c.toutAfficher },
  ];
}

/** Menu d'un libellé de couloir. */
export function menuCouloir(c: ContexteMenus, cle: string): ElementMenu[] {
  const { doc, vue, actions } = c;
  const items = vue.items.filter((i) => i.couloirs.includes(cle) && !i.masque).map((i) => i.id);
  return [
    { libelle: "Renommer", icone: "modifier", raccourci: "F2", action: () => c.editer({ sorte: "couloir", cle }) },
    ...(doc.graphique.nomsCouloirs[cle] !== undefined ? [{ libelle: "Rendre le nom calculé", icone: "actualiser" as const, action: () => actions.modifier((d) => nommerCouloir(d, cle, null)) }] : []),
    { libelle: `Masquer ses phases et jalons (${items.length})`, icone: "oeilBarre", desactive: !items.length, action: () => actions.modifier((d) => items.reduce((x, id) => retoucher(x, id, { masque: true }), d)) },
  ];
}

/** Menu d'une entrée de légende. */
export function menuLegende(c: ContexteMenus, cle: string): ElementMenu[] {
  return [
    { libelle: "Renommer l'entrée", icone: "modifier", raccourci: "F2", action: () => c.editer({ sorte: "legende", cle }) },
    { libelle: "Masquer l'entrée", icone: "oeilBarre", action: () => c.actions.modifier((d) => masquerEntreeLegende(d, cle, true)) },
  ];
}

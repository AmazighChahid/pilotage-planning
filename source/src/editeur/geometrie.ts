// Géométrie de l'éditeur, sans DOM : temps ↔ px, boîte d'un objet d'après son rattachement et rattachement d'après une boîte (R-ancre), groupes de la scène, ce que touche le pointeur.
import { ajouterJours, debutJour } from "../modele";
import { JOUR, type Ancre, type Boite, type Geo, type Instant, type NomCalque, type Objet, type Prim, type RoleGroupe, type Scene } from "../types";

/** Px de page par jour de l'axe. */
export const pxParJour = (geo: Geo) => (geo.x1 - geo.x0) / ((geo.t1 - geo.t0) / JOUR);
/** Abscisse d'un instant. */
export const xDe = (geo: Geo, t: Instant) => geo.x0 + ((t - geo.t0) / (geo.t1 - geo.t0)) * (geo.x1 - geo.x0);
/** Instant d'une abscisse. */
export const tDe = (geo: Geo, x: number): Instant => geo.t0 + ((x - geo.x0) / (geo.x1 - geo.x0)) * (geo.t1 - geo.t0);
/** Instant ramené au début du jour le plus proche. */
export const auJour = (t: Instant): Instant => debutJour(t + JOUR / 2);

/** Ce à quoi un objet se rattache, sans ses valeurs. */
export type Rattachement = { type: "page" } | { type: "periode" } | { type: "element"; element: string };
/** Ce qu'un objet garde de sa position : ancre et taille. */
export type Place = Pick<Objet, "ancre" | "l" | "h">;

/** Rattachement d'une ancre. */
export const rattachementDe = (a: Ancre): Rattachement => (a.type === "element" ? { type: "element", element: a.element } : { type: a.type });

/** Un texte ou un encadré garde sa largeur sur une période ; les autres formes s'étendent de son début à sa fin. */
const largeurLibre = (type: Objet["type"]) => type === "texte" || type === "encadre";

/** Boîte d'un objet d'après son rattachement (R-ancre), comme la mise en page la calcule, hors hauteur d'un texte qui s'agrandit à ses lignes ; un trait garde son vecteur (l, h signés). Null si l'élément porteur n'est pas dessiné. */
export function boiteDe(o: Pick<Objet, "type" | "ancre" | "l" | "h">, geo: Geo): Boite | null {
  const a = o.ancre;
  if (o.type === "bande" && a.type === "periode") return { x: xDe(geo, a.debut), y: geo.haut, l: Math.max(xDe(geo, a.fin) - xDe(geo, a.debut), 4), h: geo.bas - geo.haut };
  if (a.type === "page") return { x: a.x, y: a.y, l: o.l, h: o.h };
  if (a.type === "periode") {
    const x = xDe(geo, a.debut);
    return { x, y: a.y, l: largeurLibre(o.type) ? o.l : Math.max(xDe(geo, a.fin) - x, 8), h: o.h };
  }
  const porteur = geo.items[a.element];
  return porteur ? { x: porteur.x1 + a.dj * pxParJour(geo), y: porteur.y + a.dy, l: o.l, h: o.h } : null;
}

/** Ancre et taille d'un objet posé à `boite` avec le rattachement voulu (R-ancre) : position fixe, dates de la période (au jour), ou décalage en jours depuis le début de l'élément et en px depuis le haut de sa ligne. */
export function ancrer(o: Pick<Objet, "type">, boite: Boite, vers: Rattachement, geo: Geo): Place {
  if (vers.type === "page") return { ancre: { type: "page", x: boite.x, y: boite.y }, l: boite.l, h: boite.h };
  if (vers.type === "periode") {
    const debut = auJour(tDe(geo, boite.x));
    const fin = Math.max(ajouterJours(debut, 1), auJour(tDe(geo, boite.x + Math.abs(boite.l))));
    return { ancre: { type: "periode", debut, fin, y: boite.y }, l: boite.l, h: o.type === "bande" ? 0 : boite.h };
  }
  const porteur = geo.items[vers.element];
  if (!porteur) throw new Error(`Rattachement impossible : la phase ou le jalon ${vers.element} n'est pas dessiné sur la page.`);
  return { ancre: { type: "element", element: vers.element, dj: (boite.x - porteur.x1) / pxParJour(geo), dy: boite.y - porteur.y }, l: boite.l, h: boite.h };
}

/** Place d'un objet déplacé de (dx, dy) px, rendue à son rattachement ; null si l'objet n'est pas dessiné. Une période ne bouge qu'en largeur. */
export function deplacer(o: Pick<Objet, "type" | "ancre" | "l" | "h">, geo: Geo, dx: number, dy: number): Place | null {
  const b = boiteDe(o, geo);
  if (!b) return null;
  const place = ancrer(o, { ...b, x: b.x + dx, y: o.type === "bande" ? b.y : b.y + dy }, rattachementDe(o.ancre), geo);
  return o.type === "bande" && place.ancre.type === "periode" && o.ancre.type === "periode" ? { ...place, ancre: { ...place.ancre, y: o.ancre.y } } : place;
}

/** Élément sous un point, pour le rattachement par défaut d'un objet posé : sa barre ou son symbole, à quelques px près, la barre la plus proche en hauteur l'emporte ; null = la page. */
export function elementSous(geo: Geo, x: number, y: number, marge = 6): string | null {
  let meilleur: { id: string; d: number } | null = null;
  for (const [id, g] of Object.entries(geo.items)) {
    if (x < g.x1 - marge || x > g.x2 + marge || y < g.yb - marge || y > g.yb + g.hb + marge) continue;
    const d = Math.abs(y - (g.yb + g.hb / 2));
    if (!meilleur || d < meilleur.d) meilleur = { id, d };
  }
  return meilleur?.id ?? null;
}

/** Groupe de premier niveau d'un calque de la scène. */
export interface GroupeScene { id: string; role: RoleGroupe; boite: Boite; calque: NomCalque; prim: Extract<Prim, { t: "groupe" }> }
/** Libellé hors barre d'un élément : sa boîte et les rangs de ses textes dans le calque des textes. */
export interface Libelle { boite: Boite; rangs: number[] }
/** Ce que l'éditeur lit d'une scène : groupes du dessus vers le fond, libellés des éléments, tracés des liens (points en px de page). */
export interface IndexScene { groupes: GroupeScene[]; libelles: Map<string, Libelle>; liens: Map<string, [number, number][]> }

/** Points d'un tracé de lien : son premier chemin, fait de M et de L absolus (`miseEnPage\liens.ts`). */
const pointsDe = (g: Extract<Prim, { t: "groupe" }>): [number, number][] => {
  const chemin = g.enfants.find((p) => p.t === "chemin");
  return chemin?.t === "chemin" ? [...chemin.d.matchAll(/[ML]\s*(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]) : [];
};

const dedans = (b: Boite, x: number, y: number, marge = 0) => x >= b.x - marge && x <= b.x + b.l + marge && y >= b.y - marge && y <= b.y + b.h + marge;
const contient = (a: Boite, b: Boite, marge = 1) => b.x >= a.x - marge && b.y >= a.y - marge && b.x + b.l <= a.x + a.l + marge && b.y + b.h <= a.y + a.h + marge;
const coupe = (a: Boite, b: Boite) => a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;
/** Barre ou symbole d'un élément, d'après la géométrie. */
export const zoneBarre = (g: Geo["items"][string]): Boite => ({ x: g.x1, y: g.yb, l: g.x2 - g.x1, h: g.hb });
/** Boîte d'un texte de la scène : ligne de base en `y`, ancre au début, au milieu ou à la fin. */
const boiteTexte = (p: Extract<Prim, { t: "texte" }>): Boite => ({ x: p.ancre === "milieu" ? p.x - p.largeur / 2 : p.ancre === "fin" ? p.x - p.largeur : p.x, y: p.y - p.taille, l: p.largeur, h: p.taille * 1.3 });

/** Index d'une scène : groupes de premier niveau du dessus vers le fond, et pour chaque élément les textes hors barre posés dans sa boîte (libellé, écart). */
export function indexer(scene: Scene): IndexScene {
  const groupes: GroupeScene[] = [];
  for (const calque of scene.calques) for (const p of calque.prims) if (p.t === "groupe") groupes.push({ id: p.id, role: p.role, boite: p.boite, calque: calque.nom, prim: p });
  groupes.reverse();
  const textes = scene.calques.find((c) => c.nom === "textes")?.prims ?? [];
  const libelles = new Map<string, Libelle>();
  for (const g of groupes) {
    const zone = scene.geo.items[g.id];
    if ((g.role !== "item" && g.role !== "jalon") || !zone) continue;
    const barre = zoneBarre(zone), rangs: number[] = [];
    let boite: Boite | null = null;
    textes.forEach((p, rang) => {
      if (p.t !== "texte") return;
      const b = boiteTexte(p);
      if (!contient(g.boite, b, 1.5) || coupe(b, barre)) return;
      rangs.push(rang);
      boite = boite ? union(boite, b) : b;
    });
    if (boite) libelles.set(g.id, { boite, rangs });
  }
  const liens = new Map(groupes.filter((g) => g.role === "lien").map((g) => [g.id, pointsDe(g.prim)]));
  return { groupes, libelles, liens };
}

/** Distance d'un point à une ligne brisée. */
export const distanceTrace = (x: number, y: number, points: [number, number][]) => points.slice(1).reduce((d, [x2, y2], i) => Math.min(d, distanceSegment(x, y, points[i][0], points[i][1], x2, y2)), Infinity);

/** Plus petite boîte qui contient les deux. */
export const union = (a: Boite, b: Boite): Boite => {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, l: Math.max(a.x + a.l, b.x + b.l) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};
/** Boîte à côtés positifs (un trait a un vecteur signé). */
export const normaliser = (b: Boite): Boite => ({ x: Math.min(b.x, b.x + b.l), y: Math.min(b.y, b.y + b.h), l: Math.abs(b.l), h: Math.abs(b.h) });

/** Distance d'un point à un segment. */
export function distanceSegment(x: number, y: number, x1: number, y1: number, x2: number, y2: number): number {
  const lx = x2 - x1, ly = y2 - y1, carre = lx * lx + ly * ly;
  const t = carre ? Math.max(0, Math.min(1, ((x - x1) * lx + (y - y1) * ly) / carre)) : 0;
  return Math.hypot(x - (x1 + t * lx), y - (y1 + t * ly));
}

/** Ce que touche le pointeur. */
export type Touche =
  | { sorte: "objet"; id: string }
  | { sorte: "element"; id: string; partie: "barre" | "libelle" }
  | { sorte: "couloir"; cle: string }
  | { sorte: "legende"; cle: string }
  | { sorte: "titre"; partie: "titre" | "sousTitre" }
  | { sorte: "lien"; id: string }
  | { sorte: "fond" };

/** Ce que touche un point de la page, du dessus vers le fond : titre et légende, objets, libellés, jalons et barres, liens (à `tol` près de leur tracé, 4 px au moins), périodes (par leur étiquette, leurs bords, ou partout une fois choisies), couloirs. `tol` : tolérance en px de page ; `choisis` : objets déjà choisis. */
export function toucher(index: IndexScene, geo: Geo, objets: Objet[], x: number, y: number, tol: number, choisis: string[] = []): Touche {
  const parId = new Map(objets.map((o) => [o.id, o]));
  const surObjet = (g: GroupeScene) => {
    const o = parId.get(g.id);
    if (!o) return false;
    if (o.type === "ligne" || o.type === "fleche") {
      const b = boiteDe(o, geo);
      return !!b && distanceSegment(x, y, b.x, b.y, b.x + b.l, b.y + b.h) <= Math.max(tol, o.epaisseur / 2 + 2);
    }
    if (o.type !== "bande" || choisis.includes(o.id)) return dedans(g.boite, x, y, tol / 2);
    // Une période couvre toute la hauteur des lignes : on la prend par son étiquette sous les lignes ou par ses bords.
    return dedans(g.boite, x, y) && (y > geo.bas || Math.abs(x - g.boite.x) <= tol || Math.abs(x - g.boite.x - g.boite.l) <= tol);
  };
  for (const g of index.groupes) if (g.calque === "habillage" && dedans(g.boite, x, y)) {
    if (g.role === "legende") return { sorte: "legende", cle: g.id };
    if (g.role === "titre") return { sorte: "titre", partie: y > g.boite.y + 32 ? "sousTitre" : "titre" };
  }
  for (const g of index.groupes) if (g.calque === "objets" && surObjet(g)) return { sorte: "objet", id: g.id };
  for (const [id, l] of index.libelles) if (dedans(l.boite, x, y, 1)) return { sorte: "element", id, partie: "libelle" };
  // Un jalon majeur déjà dessiné sur sa ligne a un second groupe, « majeur:<id> » : c'est le même élément.
  for (const g of index.groupes) if ((g.calque === "jalons" || g.calque === "barres") && dedans(g.boite, x, y, tol / 2)) return { sorte: "element", id: g.id.replace(/^majeur:/, ""), partie: "barre" };
  for (const [id, points] of index.liens) if (distanceTrace(x, y, points) <= Math.max(tol, 4)) return { sorte: "lien", id };
  for (const g of index.groupes) if (g.calque === "bandes" && surObjet(g)) return { sorte: "objet", id: g.id };
  for (const g of index.groupes) if (g.role === "couloir" && dedans(g.boite, x, y)) return { sorte: "couloir", cle: g.id };
  return { sorte: "fond" };
}

/** Éléments dont la barre ou le symbole coupe une zone (rectangle de sélection) ; jalons majeurs compris. */
export const elementsDans = (geo: Geo, zone: Boite): string[] => Object.entries(geo.items).filter(([, g]) => coupe(zoneBarre(g), zone)).map(([id]) => id);
/** Objets dont la boîte coupe une zone. */
export const objetsDans = (geo: Geo, objets: Objet[], zone: Boite): string[] => objets.filter((o) => { const b = boiteDe(o, geo); return !!b && coupe(normaliser(b), zone); }).map((o) => o.id);

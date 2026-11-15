// Description des primitives d'une scène en balises SVG, sans DOM : la même pour l'écran (React) et pour l'export SVG (texte).
import type { Boite, Motif, Prim, Scene } from "../types";

/** Balise SVG décrite sans DOM : nom, attributs sous leur nom SVG, texte, enfants. */
export interface Noeud {
  balise: string;
  attrs: Record<string, string | number | undefined>;
  texte?: string;
  enfants?: Noeud[];
}

/** Réglages du dessin : préfixe des identifiants de définitions (un par SVG d'un même document) ; `pdf` : SVG pour svg2pdf, halo en deux textes (il ignore `paint-order`) et graisse ramenée à normal ou gras (ses polices n'ont pas de demi-gras). */
export interface OptionsDessin {
  prefixe: string;
  pdf: boolean;
}

// Polices de repli quand celle de la scène manque sur le poste ; Arial se lit Helvetica dans le PDF.
const repli = "'Segoe UI', Arial, sans-serif";
// Opacité du fond sous les hachures et les points.
const voileMotif = 0.22;

/** Famille de polices d'un texte : celle de la scène, puis les polices de repli. */
export const famille = (police: string) => `${police.includes(",") || police.includes("'") ? police : /\s/.test(police) ? `'${police}'` : police}, ${repli}`;

/** Épaisseur du halo d'un texte, en px de page (R-halo). */
export const epaisseurHalo = (taille: number) => Math.max(2, taille * 0.22);

/** Graisse d'un texte : `graisse` l'emporte sur `gras` ; 600 et plus se lisent gras là où le demi-gras manque. */
export const graisseDe = (p: { gras?: boolean; graisse?: number }) => p.graisse ?? (p.gras ? 700 : 400);

// Nombre écrit au centième : un SVG plus court, sans changement visible.
const n = (valeur: number) => Math.round(valeur * 100) / 100;
// Identifiant tiré du contenu : tout caractère hors lettres et chiffres est codé, deux contenus différents ne se confondent pas.
const jeton = (texte: string) => texte.replace(/[^A-Za-z0-9]/g, (c) => "_" + c.charCodeAt(0).toString(16));
const idClip = (o: OptionsDessin, b: Boite & { rx?: number }) => `${o.prefixe}c${jeton(`${n(b.x)},${n(b.y)},${n(b.l)},${n(b.h)},${b.rx ?? 0}`)}`;
const idMotif = (o: OptionsDessin, motif: Motif, couleur: string) => `${o.prefixe}m${motif[0]}${jeton(couleur)}`;
const idFleche = (o: OptionsDessin, couleur: string) => `${o.prefixe}f${jeton(couleur)}`;
const url = (id: string) => `url(#${id})`;

/** Remplissage et trait d'une forme, motif compris : `contour` vide la forme et trace son bord dans la couleur du fond. */
function peinture(o: OptionsDessin, fond: string | undefined, trait: string | undefined, ep: number | undefined, motif: Motif | undefined): Noeud["attrs"] {
  if (motif === "contour") return { fill: "none", stroke: trait ?? fond, "stroke-width": n(ep ?? 1.5) };
  const remplissage = fond && (motif === "hachures" || motif === "points") ? url(idMotif(o, motif, fond)) : (fond ?? "none");
  return { fill: remplissage, stroke: trait, "stroke-width": trait ? n(ep ?? 1) : undefined };
}

/** Balise d'une primitive ; un groupe porte son identifiant et son rôle en `data-id`, `data-role`. */
export function noeudPrim(p: Prim, o: OptionsDessin): Noeud {
  switch (p.t) {
    case "rect":
      return { balise: "rect", attrs: { x: n(p.x), y: n(p.y), width: n(Math.max(0, p.l)), height: n(Math.max(0, p.h)), rx: p.rx ? n(p.rx) : undefined, ...peinture(o, p.fond, p.trait, p.ep, p.motif), "stroke-dasharray": p.tirets, opacity: p.opacite, "clip-path": p.clip ? url(idClip(o, p.clip)) : undefined } };
    case "ellipse":
      return { balise: "ellipse", attrs: { cx: n(p.cx), cy: n(p.cy), rx: n(p.rx), ry: n(p.ry), ...peinture(o, p.fond, p.trait, p.ep, undefined), "stroke-dasharray": p.tirets, opacity: p.opacite } };
    case "ligne": {
      const fleche = url(idFleche(o, p.trait));
      return { balise: "line", attrs: { x1: n(p.x1), y1: n(p.y1), x2: n(p.x2), y2: n(p.y2), stroke: p.trait, "stroke-width": n(p.ep), "stroke-dasharray": p.tirets, "marker-start": p.fleche === "debut" || p.fleche === "deux" ? fleche : undefined, "marker-end": p.fleche === "fin" || p.fleche === "deux" ? fleche : undefined } };
    }
    case "chemin": {
      const peint = peinture(o, p.fond, p.trait, p.ep, p.motif);
      return { balise: "path", attrs: { d: p.d, ...peint, "stroke-dasharray": p.tirets, "stroke-linejoin": peint.stroke ? "round" : undefined, opacity: p.opacite } };
    }
    case "image":
      return { balise: "image", attrs: { x: n(p.x), y: n(p.y), width: n(p.l), height: n(p.h), href: p.href, preserveAspectRatio: "xMidYMid meet", opacity: p.opacite } };
    case "groupe":
      return { balise: "g", attrs: { "data-id": p.id, "data-role": p.role }, enfants: p.enfants.map((enfant) => noeudPrim(enfant, o)) };
    case "texte":
      return noeudTexte(p, o);
  }
}

/** Texte : ligne de base en `y`, ancre, rotation autour du point d'ancrage, halo, clip (porté par un groupe quand le texte tourne). */
function noeudTexte(p: Extract<Prim, { t: "texte" }>, o: OptionsDessin): Noeud {
  const clip = p.clip ? url(idClip(o, p.clip)) : undefined;
  const graisse = o.pdf ? (graisseDe(p) >= 600 ? 700 : 400) : graisseDe(p);
  const attrs: Noeud["attrs"] = { x: n(p.x), y: n(p.y), "font-family": famille(p.police), "font-size": n(p.taille), "font-weight": graisse === 400 ? undefined : graisse, "font-style": p.italique ? "italic" : undefined, fill: p.couleur, "text-anchor": p.ancre === "milieu" ? "middle" : p.ancre === "fin" ? "end" : undefined, transform: p.rotation ? `rotate(${n(p.rotation)} ${n(p.x)} ${n(p.y)})` : undefined, "clip-path": p.rotation ? undefined : clip, "xml:space": "preserve" };
  const halo = p.halo ? { stroke: p.halo, "stroke-width": n(epaisseurHalo(p.taille)), "stroke-linejoin": "round" } : null;
  let texte: Noeud;
  if (halo && o.pdf) texte = { balise: "g", attrs: { "clip-path": attrs["clip-path"] }, enfants: [{ balise: "text", attrs: { ...attrs, "clip-path": undefined, ...halo, fill: p.halo }, texte: p.texte }, { balise: "text", attrs: { ...attrs, "clip-path": undefined }, texte: p.texte }] };
  else texte = { balise: "text", attrs: halo ? { ...attrs, ...halo, "paint-order": "stroke" } : attrs, texte: p.texte };
  return p.rotation && clip ? { balise: "g", attrs: { "clip-path": clip }, enfants: [texte] } : texte;
}

/** Définitions dont la scène a besoin (clips, motifs, pointes de flèche), une seule fois chacune. */
export function definitions(scene: Scene, o: OptionsDessin): Noeud[] {
  const defs = new Map<string, Noeud>();
  const ajouter = (id: string, fabrique: () => Noeud) => {
    if (!defs.has(id)) defs.set(id, fabrique());
  };
  const clip = (b: Boite & { rx?: number }) => ajouter(idClip(o, b), () => ({ balise: "clipPath", attrs: { id: idClip(o, b) }, enfants: [{ balise: "rect", attrs: { x: n(b.x), y: n(b.y), width: n(b.l), height: n(b.h), rx: b.rx ? n(b.rx) : undefined } }] }));
  const motif = (m: Motif | undefined, couleur: string | undefined) => {
    if (!couleur || (m !== "hachures" && m !== "points")) return;
    const id = idMotif(o, m, couleur);
    const cote = m === "hachures" ? 6 : 5;
    const trace: Noeud = m === "hachures" ? { balise: "path", attrs: { d: "M-1,1 l2,-2 M0,6 l6,-6 M5,7 l2,-2", stroke: couleur, "stroke-width": 1.4 } } : { balise: "circle", attrs: { cx: 2.5, cy: 2.5, r: 1.1, fill: couleur } };
    ajouter(id, () => ({ balise: "pattern", attrs: { id, width: cote, height: cote, patternUnits: "userSpaceOnUse" }, enfants: [{ balise: "rect", attrs: { width: cote, height: cote, fill: couleur, "fill-opacity": voileMotif } }, trace] }));
  };
  const fleche = (couleur: string) => {
    const id = idFleche(o, couleur);
    ajouter(id, () => ({ balise: "marker", attrs: { id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto-start-reverse" }, enfants: [{ balise: "path", attrs: { d: "M0,0 L10,5 L0,10 z", fill: couleur } }] }));
  };
  const parcourir = (p: Prim) => {
    if (p.t === "groupe") p.enfants.forEach(parcourir);
    else if (p.t === "rect") {
      motif(p.motif, p.fond);
      if (p.clip) clip(p.clip);
    } else if (p.t === "chemin") motif(p.motif, p.fond);
    else if (p.t === "texte" && p.clip) clip(p.clip);
    else if (p.t === "ligne" && p.fleche) fleche(p.trait);
  };
  scene.calques.forEach((calque) => calque.prims.forEach(parcourir));
  return [...defs.values()];
}

/** Rectangle du fond de page, sous les calques. */
export const fondDeScene = (scene: Scene): Noeud => ({ balise: "rect", attrs: { x: 0, y: 0, width: n(scene.largeur), height: n(scene.hauteur), fill: scene.fond } });

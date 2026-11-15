// Export PowerPoint (PptxGenJS) : une diapositive par page, à la taille de la page ; une forme modifiable par primitive.
import type PptxGenJS from "pptxgenjs";
import { epaisseurHalo, graisseDe } from "../rendu/dessin";
import type { Boite, FormeBarre, Motif, Prim, Scene, Symbole } from "../types";
import { formeNative, lireChemin, pointsDe } from "./chemins";

type Diapositive = PptxGenJS.Slide;
type Trait = PptxGenJS.ShapeLineProps;
/** Ce que chaque forme d'une diapositive partage : la diapositive, la page qu'elle montre, le passage des px de page aux pouces. */
interface Contexte {
  diapo: Diapositive;
  page: Boite;
  /** Pouces par px de page. */
  pouce: number;
}

// PowerPoint refuse une diapositive de plus de 56 pouces de côté : au-delà, tout est réduit d'autant.
const coteMaximal = 56;
// Part d'un texte coupé (`clip`) qui doit rester visible pour qu'il soit gardé : des deux textes complémentaires d'un libellé bicolore, un seul reste.
const partVisible = 0.5;

/** Forme native de PowerPoint : son nom, retournée de haut en bas, tournée d'un quart de tour (hexagone pointe en haut). */
interface Native {
  nom: PptxGenJS.SHAPE_NAME;
  retournee?: boolean;
  quart?: boolean;
}
// Symboles de jalon qui ont une forme native ; coche, drapeau et goutte n'en ont pas : forme libre.
const symbolesNatifs: Partial<Record<Symbole, Native>> = { losange: { nom: "diamond" }, triangle: { nom: "triangle" }, triangleBas: { nom: "triangle", retournee: true }, rond: { nom: "ellipse" }, carre: { nom: "rect" }, etoile: { nom: "star5" }, hexagone: { nom: "hexagon", quart: true }, croix: { nom: "mathMultiply" }, fleche: { nom: "downArrow" } };
// Formes de barre qui ont une forme native ; les crochets n'en ont pas : forme libre.
const formesNatives: Partial<Record<FormeBarre, Native>> = { arrondie: { nom: "roundRect" }, rectangle: { nom: "rect" }, fine: { nom: "rect" }, chevron: { nom: "chevron" }, fleche: { nom: "rightArrow" } };

/** Couleur de la scène en couleur PowerPoint (hexadécimal sans dièse) et transparence en % ; null pour « pas de couleur ». */
function teinte(couleur: string | undefined, opacite = 1): { color: string; transparency: number } | null {
  if (!couleur || couleur === "none" || couleur === "transparent") return null;
  let hex = "000000";
  let alpha = 1;
  const court = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(couleur);
  const long = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(couleur);
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(couleur);
  if (court) hex = court.slice(1, 4).map((c) => c + c).join("");
  else if (long) {
    hex = long[1];
    if (long[2]) alpha = parseInt(long[2], 16) / 255;
  } else if (rgb) {
    hex = rgb.slice(1, 4).map((v) => Math.round(Number(v)).toString(16).padStart(2, "0")).join("");
    if (rgb[4]) alpha = rgb[4].endsWith("%") ? parseFloat(rgb[4]) / 100 : Number(rgb[4]);
  } else if (couleur === "white") hex = "FFFFFF";
  return { color: hex.toUpperCase(), transparency: Math.round(100 - alpha * opacite * 100) };
}

/** Tirets SVG (« 4 3 ») en tirets prédéfinis de PowerPoint : points, tirets, tirets longs selon la longueur du premier trait. */
function tiret(tirets: string | undefined): Trait["dashType"] {
  if (!tirets) return "solid";
  const premier = parseFloat(tirets);
  return premier <= 2 ? "sysDot" : premier >= 7 ? "lgDash" : "dash";
}

/** Trait d'une forme ; épaisseur en points. */
function trait(c: Contexte, couleur: string | undefined, ep: number, tirets?: string, opacite?: number): Trait | undefined {
  const t = teinte(couleur, opacite);
  return t ? { ...t, width: ep * c.pouce * 72, dashType: tiret(tirets) } : undefined;
}

/** Remplissage et trait d'un rectangle ou d'un chemin : hachures et points en aplat éclairci, contour en forme vide bordée de la couleur du fond. */
function peinture(c: Contexte, p: { fond?: string; trait?: string; ep?: number; tirets?: string; opacite?: number; motif?: Motif }): { fill: PptxGenJS.ShapeFillProps; line: Trait | undefined } {
  if (p.motif === "contour") return { fill: { type: "none" }, line: trait(c, p.trait ?? p.fond, p.ep ?? 1.5, p.tirets, p.opacite) };
  const voile = p.motif === "hachures" ? 0.6 : p.motif === "points" ? 0.45 : 1;
  return { fill: teinte(p.fond, (p.opacite ?? 1) * voile) ?? { type: "none" }, line: trait(c, p.trait, p.ep ?? 1, p.tirets, p.opacite) };
}

/** Intersection de deux boîtes ; largeur ou hauteur nulle quand elles ne se touchent pas. */
function inter(a: Boite, b: Boite): Boite {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, l: Math.max(0, Math.min(a.x + a.l, b.x + b.l) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) };
}

/** Boîte d'un texte d'après sa largeur mesurée : de la hauteur des capitales à celle des jambages. */
function boiteTexte(p: Extract<Prim, { t: "texte" }>): Boite {
  const gauche = p.ancre === "milieu" ? p.x - p.largeur / 2 : p.ancre === "fin" ? p.x - p.largeur : p.x;
  return { x: gauche, y: p.y - p.taille * 0.8, l: p.largeur, h: p.taille };
}

/** Boîte qui contient une primitive : elle décide de la page où la primitive va. */
function boiteDe(p: Prim): Boite {
  switch (p.t) {
    case "rect":
    case "image":
      return { x: p.x, y: p.y, l: p.l, h: p.h };
    case "ellipse":
      return { x: p.cx - p.rx, y: p.cy - p.ry, l: 2 * p.rx, h: 2 * p.ry };
    case "ligne":
      return { x: Math.min(p.x1, p.x2), y: Math.min(p.y1, p.y2), l: Math.abs(p.x2 - p.x1), h: Math.abs(p.y2 - p.y1) };
    case "texte":
      return boiteTexte(p);
    case "groupe":
      return p.boite;
    case "chemin": {
      const points = pointsDe(lireChemin(p.d));
      const xs = points.map((q) => q[0]), ys = points.map((q) => q[1]);
      return { x: Math.min(...xs), y: Math.min(...ys), l: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
  }
}

// Une primitive sur la page, bords compris (un trait horizontal n'a pas de hauteur).
const surLaPage = (b: Boite, page: Boite) => b.x <= page.x + page.l && b.x + b.l >= page.x && b.y <= page.y + page.h && b.y + b.h >= page.y;

/** Ajoute à la diapositive la forme d'une primitive (les groupes se défont : une forme par primitive, nommée d'après le groupe). */
function ajouter(c: Contexte, p: Prim, nom: string): void {
  const x = (v: number) => (v - c.page.x) * c.pouce;
  const y = (v: number) => (v - c.page.y) * c.pouce;
  const d = (v: number) => v * c.pouce;
  switch (p.t) {
    case "groupe":
      p.enfants.forEach((enfant) => ajouter(c, enfant, `${p.role} ${p.id}`));
      return;
    case "rect": {
      // Le clip et le bord de la page coupent le rectangle : il en reste l'intersection.
      const b = inter(p.clip ? inter(p, p.clip) : p, c.page);
      if (!b.l || !b.h) return;
      const rx = p.rx ?? p.clip?.rx ?? 0;
      c.diapo.addShape(rx ? "roundRect" : "rect", { objectName: nom, x: x(b.x), y: y(b.y), w: d(b.l), h: d(b.h), rectRadius: rx ? d(Math.min(rx, b.l / 2, b.h / 2)) : undefined, ...peinture(c, p) });
      return;
    }
    case "ellipse":
      c.diapo.addShape("ellipse", { objectName: nom, x: x(p.cx - p.rx), y: y(p.cy - p.ry), w: d(2 * p.rx), h: d(2 * p.ry), fill: teinte(p.fond, p.opacite) ?? { type: "none" }, line: trait(c, p.trait, p.ep ?? 1, p.tirets, p.opacite) });
      return;
    case "ligne": {
      const fleche = (bout: "debut" | "fin") => (p.fleche === bout || p.fleche === "deux" ? "triangle" : "none");
      const ligne = trait(c, p.trait, p.ep, p.tirets);
      c.diapo.addShape("line", { objectName: nom, x: x(Math.min(p.x1, p.x2)), y: y(Math.min(p.y1, p.y2)), w: d(Math.abs(p.x2 - p.x1)), h: d(Math.abs(p.y2 - p.y1)), flipH: p.x2 < p.x1, flipV: p.y2 < p.y1, line: ligne && { ...ligne, beginArrowType: fleche("debut"), endArrowType: fleche("fin") } });
      return;
    }
    case "chemin": {
      const peint = peinture(c, p);
      // Symbole ou forme déclaré avec sa boîte : la forme native posée dans la boîte.
      const declaree = p.boite && (p.symbole ? symbolesNatifs[p.symbole] : p.forme ? formesNatives[p.forme] : undefined);
      if (p.boite && declaree) {
        const b = p.boite;
        // Rayon d'une barre arrondie, profondeur de la pointe d'un chevron : le réglage de la forme, en pouces.
        const reglage = declaree.nom === "roundRect" ? Math.min(b.h / 2, Math.max(2, b.h / 5)) : declaree.nom === "chevron" ? Math.min(b.h / 2, b.l / 3) : 0;
        // Tournée d'un quart de tour autour de son centre : la forme se pose dans la boîte aux côtés échangés.
        const [l, h] = declaree.quart ? [b.h, b.l] : [b.l, b.h];
        c.diapo.addShape(declaree.nom, { objectName: nom, x: x(b.x + (b.l - l) / 2), y: y(b.y + (b.h - h) / 2), w: d(l), h: d(h), rotate: declaree.quart ? 90 : undefined, flipV: declaree.retournee, rectRadius: reglage ? d(reglage) : undefined, ...peint });
        return;
      }
      const segments = lireChemin(p.d);
      const b = boiteDe(p);
      const options = { objectName: nom, x: x(b.x), y: y(b.y), w: Math.max(d(b.l), 0.01), h: Math.max(d(b.h), 0.01), ...peint };
      // Sans déclaration : losange, triangle et rectangle reconnus d'après le tracé.
      const native = formeNative(segments);
      if (native) {
        c.diapo.addShape(native.forme, { ...options, flipV: native.retournee });
        return;
      }
      // Forme libre : points en pouces depuis le coin de la forme.
      const px = (v: number) => d(v - b.x), py = (v: number) => d(v - b.y);
      const points = segments.map((s) => (s.t === "Z" ? { close: true as const } : s.t === "M" ? { x: px(s.x), y: py(s.y), moveTo: true } : s.t === "L" ? { x: px(s.x), y: py(s.y) } : s.t === "C" ? { x: px(s.x), y: py(s.y), curve: { type: "cubic" as const, x1: px(s.x1), y1: py(s.y1), x2: px(s.x2), y2: py(s.y2) } } : { x: px(s.x), y: py(s.y), curve: { type: "quadratic" as const, x1: px(s.x1), y1: py(s.y1) } }));
      // Les types de PptxGenJS 4.0.1 omettent « custGeom », que la bibliothèque écrit pourtant.
      c.diapo.addShape("custGeom" as PptxGenJS.SHAPE_NAME, { ...options, points });
      return;
    }
    case "image":
      c.diapo.addImage({ objectName: nom, x: x(p.x), y: y(p.y), w: d(p.l), h: d(p.h), ...(p.href.startsWith("data:") ? { data: p.href } : { path: p.href }), transparency: p.opacite !== undefined ? Math.round(100 - p.opacite * 100) : undefined });
      return;
    case "texte": {
      const boite = boiteTexte(p);
      // Texte coupé : gardé seulement si la plus grande part reste visible.
      if (p.clip && inter(boite, p.clip).l < boite.l * partVisible) return;
      // Zone un peu plus large que le texte mesuré (les polices de PowerPoint diffèrent du navigateur), sans retour à la ligne.
      const l = p.largeur * 1.1 + 4, h = p.taille * 1.4;
      const gauche = p.ancre === "milieu" ? p.x - l / 2 : p.ancre === "fin" ? p.x - l : p.x;
      // Centre de la zone : ligne de base remontée d'un tiers de corps ; une rotation tourne ce centre autour du point d'ancrage.
      let cx = gauche + l / 2, cy = p.y - p.taille * 0.33;
      if (p.rotation) {
        const a = (p.rotation * Math.PI) / 180;
        [cx, cy] = [p.x + (cx - p.x) * Math.cos(a) - (cy - p.y) * Math.sin(a), p.y + (cx - p.x) * Math.sin(a) + (cy - p.y) * Math.cos(a)];
      }
      const couleur = teinte(p.couleur);
      const halo = teinte(p.halo);
      c.diapo.addText(p.texte, { objectName: nom, x: x(cx - l / 2), y: y(cy - h / 2), w: d(l), h: d(h), rotate: p.rotation, fontFace: p.police.split(",")[0].replace(/['"]/g, "").trim(), fontSize: Math.round(p.taille * c.pouce * 72 * 10) / 10, bold: graisseDe(p) >= 600, italic: p.italique, color: couleur?.color, transparency: couleur?.transparency || undefined, align: p.ancre === "milieu" ? "center" : p.ancre === "fin" ? "right" : "left", valign: "middle", margin: 0, wrap: false, isTextBox: true, glow: halo ? { size: epaisseurHalo(p.taille) * c.pouce * 72, color: halo.color, opacity: 1 } : undefined });
      return;
    }
  }
}

/** PowerPoint de la scène : une diapositive par page, chaque primitive en forme native ou libre, textes en zones de texte. */
export async function sceneEnPptx(scene: Scene, titre: string): Promise<Blob> {
  const { default: Pptx } = await import("pptxgenjs");
  const pptx = new Pptx();
  const premiere = scene.pages[0];
  const pouce = Math.min(1 / 96, coteMaximal / Math.max(premiere.l, premiere.h));
  pptx.defineLayout({ name: "MasterPlan", width: premiere.l * pouce, height: premiere.h * pouce });
  pptx.layout = "MasterPlan";
  pptx.title = titre;
  const fond = teinte(scene.fond);
  for (const page of scene.pages) {
    const diapo = pptx.addSlide();
    if (fond) diapo.background = { color: fond.color };
    const c: Contexte = { diapo, page, pouce };
    for (const calque of scene.calques) for (const p of calque.prims) if (surLaPage(boiteDe(p), page)) ajouter(c, p, calque.nom);
  }
  return (await pptx.write({ outputType: "blob" })) as Blob;
}

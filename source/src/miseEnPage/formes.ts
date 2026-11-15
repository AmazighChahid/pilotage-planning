// Géométrie des formes : douze symboles de jalon et formes de barre en polygones, découpe du réalisé, chemins SVG.
import type { FormeBarre, Symbole } from "../types";

type Point = [number, number];
const arrondi = (n: number) => Math.round(n * 100) / 100;

/** Chemin SVG fermé d'une liste de polygones. */
export const enChemin = (polygones: Point[][]) => polygones.map((p) => `M${p.map(([x, y]) => `${arrondi(x)},${arrondi(y)}`).join("L")}Z`).join("");

/** Polygone donné dans un carré [-1, 1], posé en (cx, cy) au rayon r. */
const pose = (unite: Point[], cx: number, cy: number, r: number): Point[] => unite.map(([x, y]) => [cx + x * r, cy + y * r]);

// Points des symboles dans le carré [-1, 1], y vers le bas.
const ETOILE: Point[] = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 0.45 : 1; return [Math.cos(a) * r, Math.sin(a) * r + 0.08]; });
const HEXAGONE: Point[] = Array.from({ length: 6 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 3; return [Math.cos(a) * 0.98, Math.sin(a) * 0.98]; });
const PLUS: Point[] = [[-0.3, -1], [0.3, -1], [0.3, -0.3], [1, -0.3], [1, 0.3], [0.3, 0.3], [0.3, 1], [-0.3, 1], [-0.3, 0.3], [-1, 0.3], [-1, -0.3], [-0.3, -0.3]];
const CROIX: Point[] = PLUS.map(([x, y]) => [(x - y) * 0.68, (x + y) * 0.68]);
const UNITES: Partial<Record<Symbole, Point[]>> = {
  losange: [[0, -1], [1, 0], [0, 1], [-1, 0]],
  triangle: [[0, -1], [1, 0.75], [-1, 0.75]],
  triangleBas: [[0, 1], [1, -0.75], [-1, -0.75]],
  carre: [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]],
  etoile: ETOILE,
  hexagone: HEXAGONE,
  croix: CROIX,
  coche: [[-1, 0.1], [-0.62, -0.28], [-0.3, 0.05], [0.62, -0.87], [1, -0.49], [-0.3, 0.81]],
  fleche: [[-0.32, -1], [0.32, -1], [0.32, 0], [0.85, 0], [0, 1], [-0.85, 0], [-0.32, 0]],
  drapeau: [[-0.7, 1], [-0.7, -1], [1, -1], [0.45, -0.45], [1, 0.1], [-0.45, 0.1], [-0.45, 1]],
};

/** Chemin d'un symbole centré en (cx, cy), de rayon r. */
export function cheminSymbole(symbole: Symbole, cx: number, cy: number, r: number): string {
  if (symbole === "rond") return `M${arrondi(cx - r)},${arrondi(cy)}a${arrondi(r)},${arrondi(r)} 0 1 0 ${arrondi(2 * r)},0a${arrondi(r)},${arrondi(r)} 0 1 0 ${arrondi(-2 * r)},0Z`;
  if (symbole === "goutte") return `M${arrondi(cx)},${arrondi(cy + r)}L${arrondi(cx - 0.62 * r)},${arrondi(cy + 0.07 * r)}A${arrondi(0.7 * r)},${arrondi(0.7 * r)} 0 1 1 ${arrondi(cx + 0.62 * r)},${arrondi(cy + 0.07 * r)}Z`;
  return enChemin([pose(UNITES[symbole]!, cx, cy, r)]);
}

/** Forme d'une barre : rectangle (arrondi ou non) dessiné en `rect`, ou polygones dessinés en `chemin`. */
export type GeometrieBarre =
  | { genre: "rect"; x: number; y: number; l: number; h: number; rx: number }
  | { genre: "polygones"; polygones: Point[][]; retrait: number };

/** Géométrie d'une barre de forme donnée dans la boîte (x, y, l, h) ; `retrait` = place perdue à chaque bout pour un libellé intérieur. */
export function geometrieBarre(forme: FormeBarre, x: number, y: number, l: number, h: number): GeometrieBarre {
  if (forme === "rectangle") return { genre: "rect", x, y, l, h, rx: 0 };
  if (forme === "arrondie") return { genre: "rect", x, y, l, h, rx: Math.min(h / 2, l / 2, Math.max(2, h * 0.19)) };
  if (forme === "fine") { const e = Math.max(3, h * 0.4); return { genre: "rect", x, y: y + (h - e) / 2, l, h: e, rx: e / 2 }; }
  if (forme === "chevron") { const p = Math.min(h / 2, l / 3); return { genre: "polygones", retrait: p, polygones: [[[x, y], [x + l - p, y], [x + l, y + h / 2], [x + l - p, y + h], [x, y + h], [x + p, y + h / 2]]] }; }
  if (forme === "fleche") { const p = Math.min(h * 0.6, l / 2); return { genre: "polygones", retrait: p, polygones: [[[x, y + h * 0.2], [x + l - p, y + h * 0.2], [x + l - p, y], [x + l, y + h / 2], [x + l - p, y + h], [x + l - p, y + h * 0.8], [x, y + h * 0.8]]] }; }
  // Crochets : un trait épais entre deux crochets de pleine hauteur.
  const e = Math.max(2, h * 0.3), c = Math.min(2.2, l / 4), m = y + (h - e) / 2;
  return { genre: "polygones", retrait: Infinity, polygones: [[[x, m], [x + l, m], [x + l, m + e], [x, m + e]], [[x, y], [x + c, y], [x + c, y + h], [x, y + h]], [[x + l - c, y], [x + l, y], [x + l, y + h], [x + l - c, y + h]]] };
}

/** Partie d'un polygone à gauche de l'abscisse `xf` (découpe de Sutherland-Hodgman sur un seul bord). */
function aGauche(polygone: Point[], xf: number): Point[] {
  const sortie: Point[] = [];
  polygone.forEach((a, i) => {
    const b = polygone[(i + 1) % polygone.length];
    const dedansA = a[0] <= xf, dedansB = b[0] <= xf;
    if (dedansA) sortie.push(a);
    if (dedansA !== dedansB) sortie.push([xf, a[1] + ((b[1] - a[1]) * (xf - a[0])) / (b[0] - a[0])]);
  });
  return sortie;
}

/** Polygones coupés à l'abscisse `xf` : la part réalisée d'une barre. */
export const decouper = (polygones: Point[][], xf: number) => polygones.map((p) => aGauche(p, xf)).filter((p) => p.length > 2);

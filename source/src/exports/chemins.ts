// Lecture d'un chemin SVG (attribut `d`) en segments absolus : traits, courbes de Bézier, fermetures ; les arcs deviennent des courbes.
export type Segment =
  | { t: "M"; x: number; y: number }
  | { t: "L"; x: number; y: number }
  | { t: "C"; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { t: "Q"; x1: number; y1: number; x: number; y: number }
  | { t: "Z" };

// Nombre de paramètres de chaque commande.
const arite: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** Segments absolus d'un chemin SVG. */
export function lireChemin(d: string): Segment[] {
  const jetons = d.match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const segments: Segment[] = [];
  let i = 0;
  let commande = "";
  // Point courant, début du sous-chemin, dernier point de contrôle (pour S et T).
  let x = 0, y = 0, x0 = 0, y0 = 0, cx = 0, cy = 0;
  let precedente = "";
  while (i < jetons.length) {
    if (/[A-Za-z]/.test(jetons[i])) commande = jetons[i++];
    const absolue = commande === commande.toUpperCase();
    const c = commande.toUpperCase();
    const p = jetons.slice(i, i + arite[c]).map(Number);
    i += arite[c];
    // Décalage des coordonnées d'une commande relative.
    const dx = absolue ? 0 : x, dy = absolue ? 0 : y;
    if (c === "Z") {
      segments.push({ t: "Z" });
      x = x0;
      y = y0;
    } else if (c === "M") {
      x = x0 = p[0] + dx;
      y = y0 = p[1] + dy;
      segments.push({ t: "M", x, y });
      // Les paires qui suivent un M sont des traits.
      commande = absolue ? "L" : "l";
    } else if (c === "L" || c === "H" || c === "V") {
      x = c === "V" ? x : p[0] + dx;
      y = c === "H" ? y : c === "V" ? p[0] + dy : p[1] + dy;
      segments.push({ t: "L", x, y });
    } else if (c === "C" || c === "S") {
      const reflet = precedente === "C" || precedente === "S";
      const [x1, y1] = c === "C" ? [p[0] + dx, p[1] + dy] : reflet ? [2 * x - cx, 2 * y - cy] : [x, y];
      const q = c === "C" ? p.slice(2) : p;
      cx = q[0] + dx;
      cy = q[1] + dy;
      x = q[2] + dx;
      y = q[3] + dy;
      segments.push({ t: "C", x1, y1, x2: cx, y2: cy, x, y });
    } else if (c === "Q" || c === "T") {
      const reflet = precedente === "Q" || precedente === "T";
      [cx, cy] = c === "Q" ? [p[0] + dx, p[1] + dy] : reflet ? [2 * x - cx, 2 * y - cy] : [x, y];
      x = (c === "Q" ? p[2] : p[0]) + dx;
      y = (c === "Q" ? p[3] : p[1]) + dy;
      segments.push({ t: "Q", x1: cx, y1: cy, x, y });
    } else if (c === "A") {
      const fin = { x: p[5] + dx, y: p[6] + dy };
      segments.push(...arcEnCourbes(x, y, p[0], p[1], p[2], p[3] !== 0, p[4] !== 0, fin.x, fin.y));
      x = fin.x;
      y = fin.y;
    }
    precedente = c;
  }
  return segments;
}

/** Arc elliptique du SVG en courbes de Bézier cubiques, un quart de tour au plus chacune (paramétrage par le centre, SVG 1.1 annexe F.6.5). */
function arcEnCourbes(x1: number, y1: number, rx: number, ry: number, rotation: number, grand: boolean, direct: boolean, x2: number, y2: number): Segment[] {
  if (!rx || !ry) return [{ t: "L", x: x2, y: y2 }];
  const phi = (rotation * Math.PI) / 180;
  const cos = Math.cos(phi), sin = Math.sin(phi);
  const mx = (x1 - x2) / 2, my = (y1 - y2) / 2;
  const xp = cos * mx + sin * my, yp = -sin * mx + cos * my;
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  // Rayons trop petits pour joindre les deux points : agrandis à la juste taille.
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const signe = grand === direct ? -1 : 1;
  const numerateur = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const coef = signe * Math.sqrt(Math.max(0, numerateur / (rx * rx * yp * yp + ry * ry * xp * xp)));
  const cxp = (coef * rx * yp) / ry, cyp = (-coef * ry * xp) / rx;
  const centreX = cos * cxp - sin * cyp + (x1 + x2) / 2, centreY = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const angle = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const debut = angle(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let balayage = angle((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!direct && balayage > 0) balayage -= 2 * Math.PI;
  if (direct && balayage < 0) balayage += 2 * Math.PI;
  const parts = Math.max(1, Math.ceil(Math.abs(balayage) / (Math.PI / 2)));
  const pas = balayage / parts;
  const k = (4 / 3) * Math.tan(pas / 4);
  const point = (t: number) => [centreX + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, centreY + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos];
  const tangente = (t: number) => [-rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos];
  const courbes: Segment[] = [];
  for (let j = 0; j < parts; j++) {
    const a = debut + j * pas, b = a + pas;
    const [ax, ay] = point(a), [bx, by] = point(b), [tax, tay] = tangente(a), [tbx, tby] = tangente(b);
    courbes.push({ t: "C", x1: ax + k * tax, y1: ay + k * tay, x2: bx - k * tbx, y2: by - k * tby, x: bx, y: by });
  }
  return courbes;
}

/** Points d'appui d'un chemin (extrémités et points de contrôle) : leur boîte englobe le tracé. */
export function pointsDe(segments: Segment[]): [number, number][] {
  return segments.flatMap((s): [number, number][] => (s.t === "Z" ? [] : s.t === "C" ? [[s.x1, s.y1], [s.x2, s.y2], [s.x, s.y]] : s.t === "Q" ? [[s.x1, s.y1], [s.x, s.y]] : [[s.x, s.y]]));
}

/** Forme native de PowerPoint qui redonne un polygone simple (losange, triangle pointe en haut ou en bas, rectangle) ; null sinon. */
export function formeNative(segments: Segment[]): { forme: "diamond" | "triangle" | "rect"; retournee: boolean } | null {
  if (segments.some((s) => s.t === "C" || s.t === "Q") || segments.filter((s) => s.t === "M").length !== 1) return null;
  const sommets = pointsDe(segments);
  // Le dernier sommet qui revient au premier ne compte pas.
  if (sommets.length > 1 && Math.hypot(sommets[0][0] - sommets.at(-1)![0], sommets[0][1] - sommets.at(-1)![1]) < 1e-6) sommets.pop();
  const xs = sommets.map((s) => s[0]), ys = sommets.map((s) => s[1]);
  const g = Math.min(...xs), d = Math.max(...xs), h = Math.min(...ys), b = Math.max(...ys);
  const mx = (g + d) / 2, my = (h + b) / 2;
  const tolerance = 0.03 * Math.max(d - g, b - h) + 0.01;
  // Chaque point attendu a un sommet à sa place, et il y a autant de sommets que de points attendus.
  const est = (attendus: [number, number][]) => sommets.length === attendus.length && attendus.every(([ax, ay]) => sommets.some(([sx, sy]) => Math.abs(sx - ax) <= tolerance && Math.abs(sy - ay) <= tolerance));
  if (est([[mx, h], [d, my], [mx, b], [g, my]])) return { forme: "diamond", retournee: false };
  if (est([[mx, h], [g, b], [d, b]])) return { forme: "triangle", retournee: false };
  if (est([[g, h], [d, h], [mx, b]])) return { forme: "triangle", retournee: true };
  if (est([[g, h], [d, h], [d, b], [g, b]])) return { forme: "rect", retournee: false };
  return null;
}

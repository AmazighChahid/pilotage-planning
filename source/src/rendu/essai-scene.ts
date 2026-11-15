// Scènes d'essai écrites à la main, fidèles au type Scene : chaque variante de primitive et chaque rôle de groupe ; symboles et formes déclarés ; une scène dense pour la vitesse ; une vue d'essai pour le CSV.
import { JOUR, type Boite, type DocumentMP, type FormeBarre, type Geo, type Info, type Instant, type ItemVue, type Prim, type RoleGroupe, type Scene, type Style, type Symbole, type Vue } from "../types";

// Couleurs de la page d'essai.
const violet = "#4B2882";
const lavande = "#CDBBDC";
const orange = "#FBAE40";
const turquoise = "#009CBC";
const corail = "#F26B43";
const encre = "#2A164A";
const gris = "#6B6676";
const filet = "#E4E1EA";
const blanc = "#FFFFFF";
const police = "Aptos";

/** Image d'essai : un petit logo PNG en URL de données. */
export const logoEssai = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAYCAYAAACIhL/AAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAFHSURBVFhHY/DWaPo/mDEDusBgw6MOpBST5MAcx7L/5V6FYBpdjlaYoAPTbCv+H20N/f97nQMGPtkR/L/ItRhDDzUxXgf2RmX+/7rKCcNh6HhFfvz/QJ0GDP3UwDgdOCk+HcMh+PCW8mgMM6iBsToQFK3EhBw6BqVPdLNAYouzE4nG6GZgdeD53kAMy4nBT+d6YJgFshRdHT4MUo/XgaC0hK6JFJxoWUVbB4JyJbomUnBjYC5tHUhq5kDH6BZQ3YG1fvkYmkjBoKKJpg4MM6jD0EQKRq9lqO5AEAblRnSNxGBQ0YRuFk0cSG40z0tPxjCLJuUgCO+sicRwAD58ZaI/hhnUwDgdCEqLoMYAukOwYZDj0Ms/amGcDoRhUK78sMwFw1EgDEpz2KKVmpigA2EYlDZmJKWC0wmIRk8rtMJEO3Cg8KgDKcUABKtp5gcLwLYAAAAASUVORK5CYII=";

// Largeur approchée d'un texte : la scène réelle la mesure, l'essai l'estime.
const largeur = (texte: string, taille: number, gras = false) => texte.length * taille * (gras ? 0.58 : 0.53);

/** Texte d'essai : largeur estimée, police de la page. */
function texte(x: number, y: number, contenu: string, taille: number, couleur: string, plus: Partial<Extract<Prim, { t: "texte" }>> = {}): Prim {
  return { t: "texte", x, y, texte: contenu, largeur: largeur(contenu, taille, plus.gras), police, taille, couleur, ...plus };
}

const groupe = (id: string, role: RoleGroupe, boite: Boite, enfants: Prim[], info?: Info): Prim => ({ t: "groupe", id, role, boite, enfants, info });

// Axe d'essai : janvier à juin 2026.
const t0 = Date.UTC(2026, 0, 1);
const t1 = Date.UTC(2026, 6, 1);
const x0 = 200;
const x1 = 1240;
const xDe = (instant: number) => x0 + ((instant - t0) / (t1 - t0)) * (x1 - x0);
const jour = (mois: number, j: number) => Date.UTC(2026, mois - 1, j);
const dateCourte = (instant: number) => new Date(instant).toISOString().slice(0, 10).split("-").reverse().join("/");

/** Infobulle d'un élément d'essai. */
const infoDe = (nom: string, debut: number, fin: number, avancement: number, glissement?: number): Info => ({ titre: nom, rangs: [["Source", "Programme A"], ["Début", dateCourte(debut)], ["Fin", dateCourte(fin)], ["Avancement", `${avancement} %`], ...(glissement !== undefined ? [["Glissement", `${glissement > 0 ? "+" : ""}${glissement} j`] as [string, string]] : [])] });

/** Scène de couverture : une page 16:9 qui contient chaque primitive dans chacune de ses variantes et chaque rôle de groupe. */
export function sceneCouverture(): Scene {
  const items: Geo["items"] = {};
  const lignes: Geo["lignes"] = [];
  const fond: Prim[] = [];
  const bandes: Prim[] = [];
  const barres: Prim[] = [];
  const liens: Prim[] = [];
  const jalons: Prim[] = [];
  const textes: Prim[] = [];
  const objets: Prim[] = [];
  const habillage: Prim[] = [];
  const haut = 150;
  const hLigne = 40;

  // Titre, sous-titre, filet, chiffres clés, logo.
  habillage.push(groupe("titre", "titre", { x: 24, y: 20, l: 1232, h: 70 }, [
    { t: "rect", x: 24, y: 20, l: 64, h: 4, fond: orange },
    texte(24, 56, "Programme de démonstration — rendu", 26, encre, { gras: true }),
    texte(24, 80, "Toutes les primitives, toutes les variantes", 14, gris, { italique: true }),
    texte(1180, 56, "12", 26, violet, { gras: true, ancre: "fin" }),
    texte(1180, 76, "éléments", 11, gris, { ancre: "fin" }),
    { t: "image", x: 1196, y: 30, l: 60, h: 36, href: logoEssai, opacite: 0.9 },
  ]));

  // Axe : un niveau mois (bandes violet, texte blanc centré) et un niveau semaines (filets en tirets).
  for (let m = 1; m <= 6; m++) {
    const a = xDe(jour(m, 1)), b = xDe(m === 6 ? t1 : jour(m + 1, 1));
    const nom = ["janv. 2026", "févr. 2026", "mars 2026", "avr. 2026", "mai 2026", "juin 2026"][m - 1];
    habillage.push(groupe(`axe-${m}`, "celluleAxe", { x: a, y: 110, l: b - a, h: 28 }, [
      { t: "rect", x: a + 1, y: 110, l: b - a - 2, h: 28, rx: 3, fond: m % 2 ? violet : "#5B3599" },
      texte((a + b) / 2, 129, nom, 13, blanc, { ancre: "milieu", gras: true }),
    ]));
    bandes.push({ t: "ligne", x1: a, y1: haut, x2: a, y2: 600, trait: filet, ep: 1, tirets: "1 3" });
  }

  // Couloirs : deux, libellé vertical (rotation), fond alterné, lignes zébrées.
  const couloirs: Geo["couloirs"] = [{ cle: "c1", niveau: 0, y: haut, h: 4 * hLigne, libelle: "Ingénierie" }, { cle: "c2", niveau: 0, y: haut + 4 * hLigne, h: 6 * hLigne, libelle: "Travaux" }];
  couloirs.forEach((couloir, i) => {
    fond.push(groupe(couloir.cle, "couloir", { x: 24, y: couloir.y, l: 160, h: couloir.h }, [
      { t: "rect", x: 24, y: couloir.y + 2, l: 160, h: couloir.h - 4, rx: 6, fond: i ? "#EFE8F8" : "#F6F2FC", trait: lavande, ep: 1 },
      texte(44, couloir.y + couloir.h / 2, couloir.libelle, 15, violet, { gras: true, rotation: -90, ancre: "milieu" }),
      texte(70, couloir.y + couloir.h / 2 + 5, `${couloir.h / hLigne} lignes`, 11, gris),
    ]));
  });
  for (let i = 0; i < 10; i++) {
    const y = haut + i * hLigne;
    lignes.push({ cle: `l${i}`, y, h: hLigne, couloirs: [i < 4 ? "c1" : "c2"] });
    fond.push(groupe(`l${i}`, "ligne", { x: x0, y, l: x1 - x0, h: hLigne }, [{ t: "rect", x: x0, y, l: x1 - x0, h: hLigne, fond: i % 2 ? "#F7F6FA" : blanc }]));
  }

  // Colonne de texte (disposition gantt).
  habillage.push(groupe("col-wbs", "colonne", { x: 120, y: haut, l: 70, h: 4 * hLigne }, [0, 1, 2, 3].map((i) => texte(186, haut + i * hLigne + 25, `1.${i + 1}`, 11, gris, { ancre: "fin" }))));

  // Week-ends du mois de février, et une période ombrée hachurée avec son étiquette en bas.
  for (let s = 0; s < 4; s++) {
    const a = xDe(jour(2, 7 + 7 * s));
    bandes.push({ t: "rect", x: a, y: haut, l: xDe(jour(2, 9)) - xDe(jour(2, 7)), h: 400, fond: filet, opacite: 0.6 });
  }
  const pa = xDe(jour(4, 20)), pb = xDe(jour(5, 10));
  objets.push(groupe("periode", "objet", { x: pa, y: haut, l: pb - pa, h: 400 }, [
    { t: "rect", x: pa, y: haut, l: pb - pa, h: 400, fond: orange, motif: "hachures", opacite: 0.5 },
    texte((pa + pb) / 2, 545, "Arrêt de chantier", 11, encre, { ancre: "milieu", halo: blanc }),
  ]));

  /** Barre d'essai sur une ligne : groupe, boîte, géométrie. */
  const barre = (id: string, ligne: number, debut: number, fin: number, enfants: (a: number, b: number, y: number, h: number) => Prim[], nom: string, avancement: number, glissement?: number) => {
    const a = xDe(debut), b = xDe(fin), y = haut + ligne * hLigne + 12, h = 16;
    items[id] = { x1: a, x2: b, y: haut + ligne * hLigne, yb: y, hb: h, ligne: `l${ligne}` };
    barres.push(groupe(id, "item", { x: a, y, l: b - a, h }, enfants(a, b, y, h), infoDe(nom, debut, fin, avancement, glissement)));
  };

  // 1. Barre arrondie : reste en clair, avancement coupé par la forme de la barre, libellé bicolore (deux textes coupés).
  barre("e1", 0, jour(1, 12), jour(3, 20), (a, b, y, h) => {
    const avance = a + (b - a) * 0.6;
    const forme = { x: a, y, l: b - a, h, rx: 8 };
    const nom = "Études d'exécution";
    const centre = (a + b) / 2;
    return [
      { t: "rect", x: a, y, l: b - a, h, rx: 8, fond: lavande },
      { t: "rect", x: a, y, l: avance - a, h, fond: violet, clip: forme },
      texte(centre, y + 12, nom, 11, blanc, { ancre: "milieu", gras: true, clip: { x: a, y, l: avance - a, h } }),
      texte(centre, y + 12, nom, 11, encre, { ancre: "milieu", gras: true, clip: { x: avance, y, l: b - avance, h } }),
    ];
  }, "Études d'exécution", 60);
  // 2. Barre hachurée avec bordure, libellé à droite.
  barre("e2", 1, jour(2, 2), jour(4, 10), (a, b, y, h) => [{ t: "rect", x: a, y, l: b - a, h, rx: 3, fond: turquoise, motif: "hachures", trait: turquoise, ep: 1 }, texte(b + 6, y + 12, "Approvisionnements", 11, encre)], "Approvisionnements", 20);
  // 3. Barre à points, libellé à gauche.
  barre("e3", 2, jour(3, 1), jour(5, 15), (a, b, y, h) => [{ t: "rect", x: a, y, l: b - a, h, fond: corail, motif: "points" }, texte(a - 6, y + 12, "Plans de récolement", 11, encre, { ancre: "fin" })], "Plans de récolement", 0);
  // 4. Barre en contour (motif), critique en tirets, libellé dessus avec halo.
  barre("e4", 3, jour(1, 20), jour(2, 25), (a, b, y, h) => [{ t: "rect", x: a, y, l: b - a, h, rx: 4, fond: violet, motif: "contour", ep: 2 }, { t: "rect", x: a - 2, y: y - 2, l: b - a + 4, h: h + 4, rx: 6, trait: corail, ep: 1.5, tirets: "4 3" }, texte(a, y - 4, "Synthèse critique", 11, encre, { halo: blanc, gras: true })], "Synthèse critique", 100);
  // 5. Chevron (chemin) avec opacité, libellé dedans.
  barre("e5", 4, jour(1, 5), jour(3, 1), (a, b, y, h) => [{ t: "chemin", d: `M${a},${y} L${b - 8},${y} L${b},${y + h / 2} L${b - 8},${y + h} L${a},${y + h} L${a + 8},${y + h / 2} Z`, fond: violet, opacite: 0.85, forme: "chevron", boite: { x: a, y, l: b - a, h } }, texte(a + 14, y + 12, "Terrassements", 11, blanc, { gras: true })], "Terrassements", 75);
  // 6. Flèche (chemin à bout pointu) avec trait.
  barre("e6", 5, jour(3, 5), jour(5, 30), (a, b, y, h) => [{ t: "chemin", d: `M${a},${y + 3} L${b - 10},${y + 3} L${b - 10},${y} L${b},${y + h / 2} L${b - 10},${y + h} L${b - 10},${y + h - 3} L${a},${y + h - 3} Z`, fond: turquoise, trait: encre, ep: 1, forme: "fleche", boite: { x: a, y, l: b - a, h } }, texte(a + 6, y + 12, "Gros œuvre", 11, blanc, { gras: true })], "Gros œuvre", 30);
  // 7. Crochets (chemin sans remplissage, relatif), barre fine, référence et ancienne position (glissement).
  barre("e7", 6, jour(2, 15), jour(4, 25), (a, b, y, h) => [
    { t: "rect", x: a, y: y + 5, l: b - a, h: 6, rx: 3, fond: orange },
    { t: "chemin", d: `M${a + 4},${y} h-4 v${h} h4 M${b - 4},${y} h4 v${h} h-4`, trait: encre, ep: 1.5 },
    { t: "rect", x: xDe(jour(2, 1)), y: y + h + 2, l: xDe(jour(4, 10)) - xDe(jour(2, 1)), h: 3, fond: gris, opacite: 0.7 },
    { t: "rect", x: xDe(jour(2, 1)), y: y + 3, l: xDe(jour(4, 13)) - xDe(jour(2, 1)), h: 10, rx: 3, trait: gris, ep: 1, tirets: "3 2" },
    texte(b + 6, y + 12, "+12 j", 11, corail, { gras: true, halo: blanc }),
  ], "Second œuvre", 45, 12);
  // 8. Rectangle simple, opaque, libellé dessous en italique.
  barre("e8", 7, jour(4, 1), jour(6, 20), (a, b, y, h) => [{ t: "rect", x: a, y, l: b - a, h, fond: "#5B3599" }, texte(a, y + h + 11, "Essais et mise en service", 10, gris, { italique: true })], "Essais et mise en service", 5);

  // Liens : chemin à angles droits avec flèche au bout ; traits avec flèche au début, aux deux bouts, en tirets.
  const e1 = items.e1, e2 = items.e2, e5 = items.e5;
  liens.push(groupe("lien-1", "lien", { x: e1.x2, y: e1.yb + 8, l: 20, h: e2.yb - e1.yb }, [
    { t: "chemin", d: `M${e1.x2},${e1.yb + 8} H${e1.x2 + 10} V${e2.yb - 6} H${e2.x1 - 4}`, trait: gris, ep: 1.2 },
    { t: "ligne", x1: e2.x1 - 4, y1: e2.yb - 6, x2: e2.x1 + 6, y2: e2.yb + 2, trait: gris, ep: 1.2, fleche: "fin" },
  ]));
  liens.push(groupe("lien-2", "lien", { x: e5.x2, y: e5.yb, l: 60, h: 40 }, [{ t: "ligne", x1: e5.x2 + 4, y1: e5.yb + 8, x2: e5.x2 + 60, y2: e5.yb + 48, trait: violet, ep: 1.5, fleche: "debut" }]));
  liens.push(groupe("lien-3", "lien", { x: 980, y: 640, l: 200, h: 1 }, [{ t: "ligne", x1: 980, y1: 640, x2: 1180, y2: 640, trait: corail, ep: 2, tirets: "6 3", fleche: "deux" }]));

  // Jalons : losange plein et évidé, triangles, étoile, rond, goutte (arcs), drapeau ; date dessous.
  const symboles: [string, (x: number, y: number) => Prim, number][] = [
    ["Revue de conception", (x, y) => ({ t: "chemin", d: `M${x},${y - 8} L${x + 8},${y} L${x},${y + 8} L${x - 8},${y} Z`, fond: violet }), jour(2, 10)],
    ["Jalon non atteint", (x, y) => ({ t: "chemin", d: `M${x},${y - 8} L${x + 8},${y} L${x},${y + 8} L${x - 8},${y} Z`, fond: blanc, trait: violet, ep: 2 }), jour(3, 2)],
    ["Livraison", (x, y) => ({ t: "chemin", d: `M${x},${y - 8} L${x + 8},${y + 6} L${x - 8},${y + 6} Z`, fond: turquoise }), jour(3, 25)],
    ["Réception", (x, y) => ({ t: "chemin", d: `M${x - 8},${y - 6} L${x + 8},${y - 6} L${x},${y + 8} Z`, fond: corail }), jour(4, 14)],
    ["Mise en service", (x, y) => ({ t: "chemin", d: Array.from({ length: 10 }, (_, k) => { const r = k % 2 ? 4 : 9, a = (Math.PI / 5) * k - Math.PI / 2; return `${k ? "L" : "M"}${(x + r * Math.cos(a)).toFixed(2)},${(y + r * Math.sin(a)).toFixed(2)}`; }).join(" ") + " Z", fond: orange, trait: encre, ep: 0.8 }), jour(5, 5)],
    ["Audit", (x, y) => ({ t: "ellipse", cx: x, cy: y, rx: 7, ry: 7, fond: violet, trait: blanc, ep: 1.5 }), jour(5, 25)],
    ["Point d'arrêt", (x, y) => ({ t: "chemin", d: `M${x},${y + 9} C${x - 9},${y} ${x - 7},${y - 8} ${x},${y - 8} A7,7 0 0,1 ${x},${y + 9} Z`, fond: turquoise }), jour(6, 8)],
    ["Fin de garantie", (x, y) => ({ t: "chemin", d: `M${x - 6},${y + 9} V${y - 9} L${x + 8},${y - 5} L${x - 6},${y - 1}`, fond: corail, trait: encre, ep: 1.2 }), jour(6, 24)],
  ];
  const yJalon = haut + 8 * hLigne + 18;
  symboles.forEach(([nom, symbole, instant], i) => {
    const x = xDe(instant), y = i % 2 ? yJalon + hLigne : yJalon;
    jalons.push(groupe(`j${i}`, "jalon", { x: x - 9, y: y - 9, l: 18, h: 18 }, [symbole(x, y), texte(x, y + 20, dateCourte(instant).slice(0, 5), 10, gris, { ancre: "milieu" })], { titre: nom, rangs: [["Date", dateCourte(instant)], ["Source", "Programme A"], ["État", i ? "À venir" : "Atteint"]] }));
  });

  // Date d'état : trait vertical en tirets, étiquette avec halo.
  const xEtat = xDe(jour(3, 16));
  textes.push({ t: "ligne", x1: xEtat, y1: 140, x2: xEtat, y2: 560, trait: corail, ep: 1.5, tirets: "5 3" });
  textes.push(texte(xEtat + 4, 148, "État au 16/03/2026", 10, corail, { gras: true, halo: blanc }));

  // Objets : texte tourné, rectangle en tirets, ellipse semi-transparente, image, encadré avec trait de rappel, flèche.
  objets.push(groupe("o-texte", "objet", { x: 1010, y: 160, l: 160, h: 40 }, [texte(1020, 190, "Version provisoire", 16, corail, { gras: true, rotation: -12 })]));
  objets.push(groupe("o-rect", "objet", { x: 220, y: 566, l: 180, h: 60 }, [{ t: "rect", x: 220, y: 566, l: 180, h: 60, rx: 10, fond: "#FFF2D6", trait: orange, ep: 1.5, tirets: "6 4", opacite: 0.9 }, texte(310, 601, "Zone à risque", 12, encre, { ancre: "milieu", gras: true })]));
  objets.push(groupe("o-ellipse", "objet", { x: 430, y: 566, l: 120, h: 60 }, [{ t: "ellipse", cx: 490, cy: 596, rx: 60, ry: 30, fond: turquoise, trait: encre, ep: 1, tirets: "2 2", opacite: 0.35 }]));
  objets.push(groupe("o-image", "objet", { x: 580, y: 576, l: 80, h: 48 }, [{ t: "image", x: 580, y: 576, l: 80, h: 48, href: logoEssai }]));
  objets.push(groupe("o-encadre", "objet", { x: 700, y: 562, l: 200, h: 52 }, [
    { t: "rect", x: 700, y: 562, l: 200, h: 52, rx: 4, fond: blanc, trait: violet, ep: 1 },
    texte(710, 582, "Encadré : commentaire", 12, encre, { gras: true }),
    texte(710, 602, "sur deux lignes, police & « guillemets »", 10, gris),
    { t: "ligne", x1: 800, y1: 562, x2: e5.x2 - 20, y2: e5.yb + e5.hb, trait: violet, ep: 1 },
  ]));
  objets.push(groupe("o-fleche", "objet", { x: 920, y: 576, l: 50, h: 30 }, [{ t: "ligne", x1: 920, y1: 606, x2: 970, y2: 576, trait: encre, ep: 2.5, fleche: "fin" }]));

  // Légende : pastille de barre, symbole de jalon.
  habillage.push(groupe("leg-1", "legende", { x: 24, y: 640, l: 140, h: 20 }, [{ t: "rect", x: 24, y: 644, l: 24, h: 12, rx: 3, fond: violet }, texte(56, 654, "Phase en cours", 12, encre)]));
  habillage.push(groupe("leg-2", "legende", { x: 180, y: 640, l: 140, h: 20 }, [{ t: "chemin", d: "M192,642 L200,650 L192,658 L184,650 Z", fond: violet }, texte(208, 654, "Jalon contractuel", 12, encre)]));
  habillage.push(groupe("leg-3", "legende", { x: 350, y: 640, l: 140, h: 20 }, [{ t: "rect", x: 350, y: 644, l: 24, h: 12, fond: turquoise, motif: "hachures" }, texte(382, 654, "Approvisionnement", 12, encre)]));
  // Pied de page.
  habillage.push(texte(24, 704, "Master plan — scène d'essai du lot 4", 10, gris));
  habillage.push(texte(1256, 704, "Page 1/1", 10, gris, { ancre: "fin" }));

  return {
    largeur: 1280,
    hauteur: 720,
    fond: blanc,
    calques: [
      { nom: "fond", prims: fond },
      { nom: "bandes", prims: bandes },
      { nom: "barres", prims: barres },
      { nom: "liens", prims: liens },
      { nom: "jalons", prims: jalons },
      { nom: "textes", prims: textes },
      { nom: "objets", prims: objets },
      { nom: "habillage", prims: habillage },
    ],
    geo: { t0, t1, x0, x1, haut, bas: haut + 10 * hLigne, items, lignes, couloirs },
    pages: [{ x: 0, y: 0, l: 1280, h: 720 }],
  };
}

/** Même scène découpée en deux pages (haut et bas), pour le PDF et le PowerPoint à plusieurs pages. */
export function sceneDecoupee(): Scene {
  const scene = sceneCouverture();
  return { ...scene, pages: [{ x: 0, y: 0, l: 1280, h: 360 }, { x: 0, y: 360, l: 1280, h: 360 }] };
}

// Points des symboles d'essai dans le carré [-1, 1], y vers le bas ; rond et goutte sont des arcs.
const POLYGONES: Partial<Record<Symbole, [number, number][]>> = {
  losange: [[0, -1], [1, 0], [0, 1], [-1, 0]],
  triangle: [[0, -1], [1, 0.8], [-1, 0.8]],
  triangleBas: [[0, 1], [1, -0.8], [-1, -0.8]],
  carre: [[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85]],
  etoile: Array.from({ length: 10 }, (_, k): [number, number] => { const r = k % 2 ? 0.45 : 1, a = (Math.PI / 5) * k - Math.PI / 2; return [r * Math.cos(a), r * Math.sin(a)]; }),
  hexagone: Array.from({ length: 6 }, (_, k): [number, number] => { const a = (Math.PI / 3) * k - Math.PI / 2; return [Math.cos(a), Math.sin(a)]; }),
  croix: [[-1, -0.6], [-0.6, -1], [0, -0.4], [0.6, -1], [1, -0.6], [0.4, 0], [1, 0.6], [0.6, 1], [0, 0.4], [-0.6, 1], [-1, 0.6], [-0.4, 0]],
  coche: [[-1, 0.1], [-0.6, -0.3], [-0.3, 0.05], [0.6, -0.85], [1, -0.45], [-0.3, 0.85]],
  fleche: [[-0.35, -1], [0.35, -1], [0.35, 0], [0.85, 0], [0, 1], [-0.85, 0], [-0.35, 0]],
  drapeau: [[-0.7, 1], [-0.7, -1], [1, -1], [0.45, -0.45], [1, 0.1], [-0.45, 0.1], [-0.45, 1]],
};
/** Les douze symboles de jalon, dans l'ordre de la scène d'essai. */
export const SYMBOLES: Symbole[] = ["losange", "triangle", "triangleBas", "rond", "carre", "etoile", "hexagone", "croix", "coche", "fleche", "drapeau", "goutte"];
/** Les six formes de barre, dans l'ordre de la scène d'essai. */
export const FORMES: FormeBarre[] = ["arrondie", "rectangle", "chevron", "fleche", "fine", "crochets"];
type PlusChemin = Partial<Extract<Prim, { t: "chemin" }>>;
// Coordonnée écrite au centième.
const c2 = (v: number) => Math.round(v * 100) / 100;
const polygone = (points: [number, number][]) => "M" + points.map(([x, y]) => `${c2(x)},${c2(y)}`).join(" L") + " Z";

/** Chemin d'essai d'un symbole centré en (cx, cy), de rayon r, déclaré avec sa boîte (celle du tracé). */
function symboleEssai(symbole: Symbole, cx: number, cy: number, r: number, plus: PlusChemin): Prim {
  if (symbole === "rond") return { t: "chemin", d: `M${cx - r},${cy} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0 Z`, symbole, boite: { x: cx - r, y: cy - r, l: 2 * r, h: 2 * r }, ...plus };
  if (symbole === "goutte") return { t: "chemin", d: `M${cx},${cy + r} L${c2(cx - 0.62 * r)},${c2(cy + 0.07 * r)} A${c2(0.7 * r)},${c2(0.7 * r)} 0 1 1 ${c2(cx + 0.62 * r)},${c2(cy + 0.07 * r)} Z`, symbole, boite: { x: cx - 0.7 * r, y: cy - 0.955 * r, l: 1.4 * r, h: 1.955 * r }, ...plus };
  const points = POLYGONES[symbole]!.map(([x, y]): [number, number] => [cx + x * r, cy + y * r]);
  const xs = points.map((q) => q[0]), ys = points.map((q) => q[1]);
  return { t: "chemin", d: polygone(points), symbole, boite: { x: Math.min(...xs), y: Math.min(...ys), l: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }, ...plus };
}

/** Chemin d'essai d'une forme de barre dans la boîte (x, y, l, h), déclaré avec sa boîte. */
function formeEssai(forme: FormeBarre, x: number, y: number, l: number, h: number, plus: PlusChemin): Prim {
  const boite = { x, y, l, h };
  if (forme === "arrondie") {
    const r = h / 5;
    return { t: "chemin", d: `M${x + r},${y} H${x + l - r} A${r},${r} 0 0 1 ${x + l},${y + r} V${y + h - r} A${r},${r} 0 0 1 ${x + l - r},${y + h} H${x + r} A${r},${r} 0 0 1 ${x},${y + h - r} V${y + r} A${r},${r} 0 0 1 ${x + r},${y} Z`, forme, boite, ...plus };
  }
  if (forme === "chevron") { const p = Math.min(h / 2, l / 3); return { t: "chemin", d: polygone([[x, y], [x + l - p, y], [x + l, y + h / 2], [x + l - p, y + h], [x, y + h], [x + p, y + h / 2]]), forme, boite, ...plus }; }
  if (forme === "fleche") { const p = Math.min(h * 0.6, l / 2); return { t: "chemin", d: polygone([[x, y + h * 0.25], [x + l - p, y + h * 0.25], [x + l - p, y], [x + l, y + h / 2], [x + l - p, y + h], [x + l - p, y + h * 0.75], [x, y + h * 0.75]]), forme, boite, ...plus }; }
  if (forme === "fine") { const e = h * 0.4; return { t: "chemin", d: polygone([[x, y + (h - e) / 2], [x + l, y + (h - e) / 2], [x + l, y + (h + e) / 2], [x, y + (h + e) / 2]]), forme, boite: { x, y: y + (h - e) / 2, l, h: e }, ...plus }; }
  if (forme === "crochets") { const e = h * 0.3, c = 3, m = y + (h - e) / 2; return { t: "chemin", d: [polygone([[x, m], [x + l, m], [x + l, m + e], [x, m + e]]), polygone([[x, y], [x + c, y], [x + c, y + h], [x, y + h]]), polygone([[x + l - c, y], [x + l, y], [x + l, y + h], [x + l - c, y + h]])].join(" "), forme, boite, ...plus }; }
  return { t: "chemin", d: polygone([[x, y], [x + l, y], [x + l, y + h], [x, y + h]]), forme, boite, ...plus };
}

/** Scène des symboles et des formes : les douze symboles et les six formes de barre en chemins déclarés (symbole ou forme, boîte), dans chaque motif, avec tirets ; textes de chaque graisse. */
export function sceneSymboles(): Scene {
  const jalons: Prim[] = [];
  const barres: Prim[] = [];
  const habillage: Prim[] = [texte(24, 44, "Symboles, formes de barre, motifs et graisses", 22, encre, { graisse: 600 })];
  // Une rangée par apparence : plein, contour (évidé), hachures, points en tirets.
  const apparences: [string, PlusChemin][] = [["plein", { fond: violet }], ["contour", { fond: corail, motif: "contour", ep: 2 }], ["hachures", { fond: turquoise, motif: "hachures", trait: turquoise, ep: 1 }], ["points, tirets", { fond: orange, motif: "points", trait: encre, ep: 1, tirets: "3 2" }]];
  apparences.forEach(([nom, plus], rang) => {
    const y = 100 + rang * 62;
    habillage.push(texte(24, y + 5, nom, 12, gris, { graisse: 600 }));
    SYMBOLES.forEach((symbole, i) => {
      const x = 170 + i * 92;
      jalons.push(groupe(`s-${rang}-${symbole}`, "jalon", { x: x - 15, y: y - 15, l: 30, h: 30 }, [symboleEssai(symbole, x, y, 14, plus), ...(rang === 0 ? [texte(x, y + 30, symbole, 10, gris, { ancre: "milieu" })] : [])], { titre: symbole, rangs: [["Apparence", nom]] }));
    });
  });
  // Formes de barre : une colonne par forme, une rangée par apparence.
  apparences.forEach(([nom, plus], rang) => {
    const y = 360 + rang * 44;
    habillage.push(texte(24, y + 15, nom, 12, gris, { graisse: 600 }));
    FORMES.forEach((forme, i) => {
      const x = 170 + i * 184;
      barres.push(groupe(`f-${rang}-${forme}`, "item", { x, y, l: 160, h: 22 }, [formeEssai(forme, x, y, 160, 22, plus), ...(rang === 0 ? [texte(x + 80, y - 6, forme, 10, gris, { ancre: "milieu" })] : [])], { titre: forme, rangs: [["Apparence", nom]] }));
    });
  });
  // Graisses : normale, demi-gras (600), gras (700 ou `gras`), demi-gras italique, demi-gras qui l'emporte sur `gras: false`, demi-gras avec halo.
  const graisses: [string, Partial<Extract<Prim, { t: "texte" }>>][] = [["Normale 400", {}], ["Demi-gras 600", { graisse: 600 }], ["Gras 700", { graisse: 700 }], ["gras: true", { gras: true }], ["600 italique", { graisse: 600, italique: true }], ["600 sur gras: false", { graisse: 600, gras: false }], ["600 avec halo", { graisse: 600, halo: lavande }]];
  graisses.forEach(([libelle, plus], i) => habillage.push(texte(170 + i * 155, 560, libelle, 15, encre, plus)));
  return {
    largeur: 1280,
    hauteur: 600,
    fond: blanc,
    calques: [{ nom: "barres", prims: barres }, { nom: "jalons", prims: jalons }, { nom: "habillage", prims: habillage }],
    geo: { t0, t1, x0, x1, haut: 80, bas: 540, items: {}, lignes: [], couloirs: [] },
    pages: [{ x: 0, y: 0, l: 1280, h: 600 }],
  };
}

/** Scène dense : `nombre` éléments en frise, cinq par ligne, chacun groupe avec barre, libellé et infobulle. */
export function sceneDense(nombre = 2000): Scene {
  const parLigne = 5;
  const hLigne = 22;
  const haut = 60;
  const lignesNombre = Math.ceil(nombre / parLigne);
  const hauteur = haut + lignesNombre * hLigne + 40;
  const couleurs = [violet, turquoise, corail, orange, "#5B3599"];
  const items: Geo["items"] = {};
  const lignes: Geo["lignes"] = [];
  const barres: Prim[] = [];
  const fond: Prim[] = [];
  const pas = (x1 - x0) / parLigne;
  for (let r = 0; r < lignesNombre; r++) {
    const y = haut + r * hLigne;
    lignes.push({ cle: `l${r}`, y, h: hLigne, couloirs: [] });
    if (r % 2) fond.push({ t: "rect", x: x0, y, l: x1 - x0, h: hLigne, fond: "#F7F6FA" });
  }
  for (let i = 0; i < nombre; i++) {
    const r = Math.floor(i / parLigne), k = i % parLigne;
    const a = x0 + k * pas + ((i * 37) % 40), b = x0 + (k + 1) * pas - 10 - ((i * 53) % 50);
    const y = haut + r * hLigne + 4, h = 14;
    const id = `d${i}`;
    const nom = `Tâche ${i + 1}`;
    items[id] = { x1: a, x2: b, y: haut + r * hLigne, yb: y, hb: h, ligne: `l${r}` };
    const debut = t0 + Math.round(((a - x0) / (x1 - x0)) * (t1 - t0) / JOUR) * JOUR, fin = t0 + Math.round(((b - x0) / (x1 - x0)) * (t1 - t0) / JOUR) * JOUR;
    barres.push(groupe(id, "item", { x: a, y, l: b - a, h }, [{ t: "rect", x: a, y, l: b - a, h, rx: 3, fond: couleurs[i % couleurs.length] }, texte(a + 6, y + 11, nom, 10, blanc, { gras: true })], infoDe(nom, debut, fin, (i * 7) % 101)));
  }
  return {
    largeur: 1280,
    hauteur,
    fond: blanc,
    calques: [{ nom: "fond", prims: fond }, { nom: "barres", prims: barres }, { nom: "habillage", prims: [texte(24, 36, `Scène dense : ${nombre} éléments`, 20, encre, { gras: true })] }],
    geo: { t0, t1, x0, x1, haut, bas: haut + lignesNombre * hLigne, items, lignes, couloirs: [] },
    pages: [{ x: 0, y: 0, l: 1280, h: hauteur }],
  };
}

// Style d'essai des éléments de la vue (le CSV ne le lit pas).
const styleEssai: Style = { couleur: violet, couleurReste: null, bordure: null, forme: "arrondie", motif: "plein", hauteur: 16, symbole: "losange", tailleSymbole: 14, police, taille: 11, gras: false, italique: false, couleurTexte: encre, libelle: "auto", opacite: 1 };

/** Élément de vue d'essai : barre ou jalon, ses segments, ses couloirs, son glissement. */
function itemEssai(id: string, nom: string, genre: "tache" | "jalon", cles: string[], debut: Instant, fin: Instant, avancement: number, couloirs: string[], glissement: number | null, masque = false): ItemVue {
  return { id, source: "s1", genre, nom, court: nom, segments: cles.map((cle) => ({ cle, nom, debut, fin, avancement })), debut, fin, avancement, atteint: avancement === 100, reference: null, echeance: null, critique: false, precedent: glissement === null ? null : { debut, fin: fin - glissement * JOUR, glissement }, champs: {}, style: styleEssai, provenance: {}, masque, raisonMasque: masque ? "retouche" : null, majeur: false, porteur: null, couloirs, ligne: null, liens: [], legende: null };
}

/** Vue d'essai pour le CSV : quatre éléments, dont un masqué, un nom à guillemets et point-virgule, un jalon, une phase à deux segments. */
export function vueEssai(): Vue {
  return {
    instantane: "i1",
    dateEtat: jour(3, 16),
    items: [
      itemEssai("e1", "Études d'exécution", "tache", ["12", "15"], jour(1, 12), jour(3, 20), 60.4, ["c1", "c1/a"], 12),
      itemEssai("e2", 'Lot "Gros œuvre" ; bâtiment B', "tache", ["31"], jour(3, 5), jour(5, 30), 30, ["c2"], null),
      itemEssai("e3", "Revue de conception", "jalon", ["40"], jour(2, 10), jour(2, 10), 100, ["c1"], -3),
      itemEssai("e4", "Élément masqué", "tache", ["50"], jour(4, 1), jour(6, 20), 0, ["c2"], null, true),
    ],
    nonRattachees: [],
    bilan: {},
    legende: [],
    nomsCouloirs: { c1: "Ingénierie", "c1/a": "Bureau d'études", c2: "Travaux" },
  };
}

/** Document d'essai réduit à ses sources : le CSV n'y lit que leur nom. */
export const documentEssai = (): DocumentMP => ({ sources: [{ id: "s1", nom: "Programme A", fichier: "Test.mpp", format: "mpp", selection: { mode: "toutes", champ: null, niveau: null, filtre: null, jalons: true }, correspondance: null }] }) as Partial<DocumentMP> as DocumentMP;

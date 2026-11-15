// Rapport A4 en PDF (A65) : une page A4 portrait dessinée par jsPDF, zone par zone comme la feuille de l'écran (en-tête et ses logos, identification, six tuiles, dix-huit indicateurs, risques, décisions et suivi, pied, actions correctives), texte vectoriel sélectionnable. Polices standard du PDF (Helvetica, jeu WinAnsi) : « ≤ » et « ≥ » s'écrivent dans la police Symbol ; un texte saisi trop long pour sa zone est coupé et finit par « … ».
import type { ContenuRapport, StatutIndicateur } from "../calcul";
import { texteZone, type ZoneRapport } from "../modele";
import type { SaisiesRapport } from "../types";

type Pdf = InstanceType<typeof import("jspdf").jsPDF>;
type Couleur = [number, number, number];

// Couleurs du rapport d'origine (gabarit de l'onglet Rapport) ; mêmes valeurs que les jetons --feuille-* de theme.css.
const ENCRE: Couleur = [27, 42, 74];
const ENCRE_2: Couleur = [107, 114, 128];
const BANDEAU: Couleur = [36, 54, 86];
const BLANC: Couleur = [255, 255, 255];
const LIBELLE_FOND: Couleur = [242, 244, 247];
const FILET: Couleur = [192, 73, 10];
const TRAIT: Couleur = [209, 213, 219];
const ZONE: Couleur = [248, 250, 252];
const STATUTS: Record<StatutIndicateur | "neutre", { fond: Couleur; encre: Couleur }> = {
  conforme: { fond: [220, 252, 231], encre: [22, 101, 52] },
  vigilance: { fond: [254, 243, 199], encre: [146, 64, 14] },
  alerte: { fond: [254, 226, 226], encre: [153, 27, 27] },
  nonMesure: { fond: [242, 244, 247], encre: [107, 114, 128] },
  neutre: { fond: [242, 244, 247], encre: [107, 114, 128] },
};

// Page A4 en millimètres, marges de 10 mm.
const LARGEUR = 210;
const MARGE = 10;
const UTILE = LARGEUR - 2 * MARGE;
// Millimètres par point typographique, et interligne.
const MM_PAR_PT = 0.3528;
const INTERLIGNE = 1.25;

// Caractères Unicode du jeu WinAnsi (cp1252, 0x80 à 0x9F) : jsPDF écrit les polices standard dans ce codage.
const WIN_ANSI: Record<string, string> = { "€": "\x80", "‚": "\x82", "„": "\x84", "…": "\x85", "‘": "\x91", "’": "\x92", "“": "\x93", "”": "\x94", "•": "\x95", "–": "\x96", "—": "\x97", "™": "\x99", "œ": "\x9C", "Œ": "\x8C", "Ÿ": "\x9F", " ": "\xA0", " ": " ", "−": "-" };
// Dans la police Symbol (codage propre) : ≤ en 0xA3, ≥ en 0xB3.
const SYMBOLES: Record<string, string> = { "≤": "\xA3", "≥": "\xB3" };

/** Un morceau de texte et sa police : Helvetica, ou Symbol pour ≤ et ≥. */
type Morceau = { texte: string; symbole: boolean };

/** Texte découpé en morceaux d'une même police, ramené aux jeux de caractères du PDF ; un caractère hors de ces jeux devient « ? ». */
function morceaux(texte: string): Morceau[] {
  const liste: Morceau[] = [];
  for (const c of texte) {
    const symbole = c in SYMBOLES;
    const code = symbole ? SYMBOLES[c] : WIN_ANSI[c] ?? (c.charCodeAt(0) <= 0xff ? c : "?");
    const dernier = liste[liste.length - 1];
    if (dernier && dernier.symbole === symbole) dernier.texte += code;
    else liste.push({ texte: code, symbole });
  }
  return liste;
}

interface Style { taille: number; gras?: boolean; couleur?: Couleur }

function poser(pdf: Pdf, style: Style, symbole = false): void {
  pdf.setFont(symbole ? "symbol" : "helvetica", symbole ? "normal" : style.gras ? "bold" : "normal");
  pdf.setFontSize(style.taille);
  pdf.setTextColor(...(style.couleur ?? ENCRE));
}

/** Largeur d'un texte, en millimètres, morceau par morceau. */
function largeur(pdf: Pdf, texte: string, style: Style): number {
  return morceaux(texte).reduce((somme, m) => {
    poser(pdf, style, m.symbole);
    return somme + pdf.getTextWidth(m.texte);
  }, 0);
}

/** Écrit une ligne à partir de (x, y), ligne de base ; `alignement` « centre » la centre sur x. */
function ecrire(pdf: Pdf, texte: string, x: number, y: number, style: Style, alignement: "gauche" | "centre" = "gauche"): void {
  let curseur = alignement === "centre" ? x - largeur(pdf, texte, style) / 2 : x;
  for (const m of morceaux(texte)) {
    poser(pdf, style, m.symbole);
    pdf.text(m.texte, curseur, y);
    curseur += pdf.getTextWidth(m.texte);
  }
}

/** Lignes d'un texte coupé à la largeur, mot à mot ; les sauts de ligne saisis sont gardés ; au-delà de `maximum` lignes, la dernière finit par « … ». */
export function couper(texte: string, place: number, mesurer: (t: string) => number, maximum = Infinity): string[] {
  const lignes: string[] = [];
  for (const paragraphe of texte.split(/\r?\n/)) {
    let ligne = "";
    for (let mot of paragraphe.split(" ")) {
      // Un mot plus long que la place se coupe où il déborde.
      while (mot.length > 1 && mesurer(mot) > place) {
        let n = mot.length - 1;
        while (n > 1 && mesurer(mot.slice(0, n)) > place) n--;
        if (ligne) lignes.push(ligne);
        lignes.push(mot.slice(0, n));
        ligne = "";
        mot = mot.slice(n);
      }
      const essai = ligne ? `${ligne} ${mot}` : mot;
      if (mesurer(essai) <= place || !ligne) ligne = essai;
      else {
        lignes.push(ligne);
        ligne = mot;
      }
    }
    lignes.push(ligne);
  }
  if (lignes.length <= maximum) return lignes;
  const gardees = lignes.slice(0, maximum);
  let derniere = gardees[maximum - 1];
  while (derniere && mesurer(`${derniere}…`) > place) derniere = derniere.slice(0, -1);
  gardees[maximum - 1] = `${derniere.trimEnd()}…`;
  return gardees;
}

/** Texte sur une ligne, raccourci par « … » s'il dépasse la place. */
const tenir = (pdf: Pdf, texte: string, place: number, style: Style): string => couper(texte.replace(/\s+/g, " "), place, (t) => largeur(pdf, t, style), 1)[0];

/** Paragraphe coupé à la largeur, au plus `maximum` lignes ; rend l'ordonnée sous la dernière ligne. */
function paragraphe(pdf: Pdf, texte: string, x: number, y: number, place: number, style: Style, maximum = Infinity): number {
  const pas = style.taille * MM_PAR_PT * INTERLIGNE;
  const lignes = couper(texte, place, (t) => largeur(pdf, t, style), maximum);
  lignes.forEach((ligne, i) => ecrire(pdf, ligne, x, y + style.taille * MM_PAR_PT + i * pas, style));
  return y + lignes.length * pas + style.taille * MM_PAR_PT * 0.4;
}

function rectangle(pdf: Pdf, x: number, y: number, l: number, h: number, fond: Couleur, trait?: Couleur): void {
  pdf.setFillColor(...fond);
  if (trait) {
    pdf.setDrawColor(...trait);
    pdf.setLineWidth(0.2);
  }
  pdf.rect(x, y, l, h, trait ? "FD" : "F");
}

/** Barre de section : fond bleu nuit, titre blanc ; rend l'ordonnée sous la barre. */
function bandeau(pdf: Pdf, titre: string, x: number, y: number, l: number): number {
  rectangle(pdf, x, y, l, 6, BANDEAU);
  ecrire(pdf, titre, x + 2, y + 4.2, { taille: 8, gras: true, couleur: BLANC });
  return y + 7.5;
}

/** Zone de saisie : fond clair, cadre, texte coupé à sa hauteur. */
function zone(pdf: Pdf, saisies: SaisiesRapport, cle: ZoneRapport, x: number, y: number, l: number, h: number): void {
  rectangle(pdf, x, y, l, h, ZONE, TRAIT);
  const style: Style = { taille: 7.5 };
  const lignes = Math.max(1, Math.floor((h - 2) / (style.taille * MM_PAR_PT * INTERLIGNE)));
  paragraphe(pdf, texteZone(saisies, cle), x + 1.5, y + 1, l - 3, style, lignes);
}

const libelle = (pdf: Pdf, texte: string, x: number, y: number): void => ecrire(pdf, texte, x, y, { taille: 6.5, gras: true, couleur: ENCRE_2 });

// Cadre d'un logo dans l'en-tête, en millimètres, et finesse de son image (pixels par millimètre).
const LOGO_L = 30;
const LOGO_H = 12;
const PIXELS_PAR_MM = 12;

/** Logo ramené en PNG (jsPDF ne lit pas le SVG) à la finesse voulue, avec ses dimensions dans le cadre, sans déformation. */
async function imageDeLogo(url: string): Promise<{ png: string; l: number; h: number }> {
  const image = new Image();
  image.src = url;
  await image.decode().catch((e: unknown) => {
    throw new Error(`logo illisible (${url.slice(0, 30)}…) : ${e instanceof Error ? e.message : String(e)}`);
  });
  if (!image.naturalWidth || !image.naturalHeight) throw new Error(`logo sans dimensions lisibles (${url.slice(0, 30)}…)`);
  const echelle = Math.min(LOGO_L / image.naturalWidth, LOGO_H / image.naturalHeight);
  const l = image.naturalWidth * echelle;
  const h = image.naturalHeight * echelle;
  const toile = document.createElement("canvas");
  toile.width = Math.round(l * PIXELS_PAR_MM);
  toile.height = Math.round(h * PIXELS_PAR_MM);
  toile.getContext("2d")!.drawImage(image, 0, 0, toile.width, toile.height);
  return { png: toile.toDataURL("image/png"), l, h };
}

/** Pose un logo centré dans son cadre de l'en-tête. */
async function dessinerLogo(pdf: Pdf, url: string, x: number, y: number): Promise<void> {
  const { png, l, h } = await imageDeLogo(url);
  pdf.addImage(png, "PNG", x + (LOGO_L - l) / 2, y + (LOGO_H - h) / 2, l, h);
}

/** PDF du rapport : le contenu calculé et les saisies de l'étude. */
export async function rapportEnPdf(contenu: ContenuRapport, saisies: SaisiesRapport): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  pdf.setProperties({ title: contenu.titre, subject: contenu.sousTitre, creator: "Analyse planning" });

  // En-tête : logo à gauche, titres, logo à droite ; un emplacement vide laisse sa place aux titres ; puis le filet.
  const { logoGauche, logoDroite } = saisies;
  if (logoGauche) await dessinerLogo(pdf, logoGauche, MARGE, 8.5);
  if (logoDroite) await dessinerLogo(pdf, logoDroite, MARGE + UTILE - LOGO_L, 8.5);
  const xTitre = MARGE + (logoGauche ? LOGO_L + 4 : 0);
  const placeTitre = UTILE - (logoGauche ? LOGO_L + 4 : 0) - (logoDroite ? LOGO_L + 4 : 0);
  ecrire(pdf, tenir(pdf, contenu.titre.toUpperCase(), placeTitre, { taille: 13, gras: true }), xTitre, 15, { taille: 13, gras: true });
  ecrire(pdf, tenir(pdf, contenu.sousTitre, placeTitre, { taille: 8 }), xTitre, 20, { taille: 8, couleur: ENCRE_2 });
  rectangle(pdf, MARGE, 22.5, UTILE, 1.2, FILET);

  // Identification : six champs, libellé au-dessus de la valeur.
  let y = 27;
  const champ = (UTILE - 5 * 1.5) / 6;
  contenu.identification.forEach((c, i) => {
    const x = MARGE + i * (champ + 1.5);
    rectangle(pdf, x, y, champ, 4.5, LIBELLE_FOND);
    libelle(pdf, tenir(pdf, c.libelle.toUpperCase(), champ - 2, { taille: 6.5, gras: true }), x + 1, y + 3.2);
    ecrire(pdf, tenir(pdf, c.valeur || "—", champ - 2, { taille: 8, gras: true }), x + 1, y + 9, { taille: 8, gras: true });
  });
  y += 13;

  // 1. Synthèse exécutive : six tuiles colorées par leur statut.
  y = bandeau(pdf, "1. SYNTHÈSE EXÉCUTIVE", MARGE, y, UTILE);
  const tuile = (UTILE - 5 * 2) / 6;
  contenu.tuiles.forEach((t, i) => {
    const x = MARGE + i * (tuile + 2);
    const couleurs = STATUTS[t.statut ?? "neutre"];
    rectangle(pdf, x, y, tuile, 21, couleurs.fond);
    ecrire(pdf, tenir(pdf, t.libelle.toUpperCase(), tuile - 3, { taille: 6.5, gras: true }), x + 1.5, y + 4, { taille: 6.5, gras: true, couleur: couleurs.encre });
    ecrire(pdf, tenir(pdf, t.valeur, tuile - 3, { taille: 13, gras: true }), x + 1.5, y + 11, { taille: 13, gras: true, couleur: ENCRE });
    paragraphe(pdf, t.detail, x + 1.5, y + 12.5, tuile - 3, { taille: 6, couleur: couleurs.encre }, 2);
  });
  y += 24;

  // 2. Tableau des dix-huit indicateurs à gauche, 3. risques et points durs à droite.
  const gauche = 128;
  const droite = UTILE - gauche - 4;
  const xDroite = MARGE + gauche + 4;
  const haut = y;
  y = bandeau(pdf, "2. QUALITÉ ET EXÉCUTION DU PLANNING (M-1 / M)", MARGE, y, gauche);
  const colonnes: { titre: string; l: number; lire: (i: number) => string }[] = [
    { titre: "Indicateur", l: 44, lire: (i) => contenu.indicateurs[i].libelle },
    { titre: "Réf.", l: 15, lire: (i) => contenu.indicateurs[i].reference },
    { titre: "M-1", l: 16, lire: (i) => contenu.indicateurs[i].m1 },
    { titre: "M", l: 17, lire: (i) => contenu.indicateurs[i].m },
    { titre: "Seuil", l: 19, lire: (i) => contenu.indicateurs[i].seuil },
    { titre: "Statut", l: 17, lire: (i) => contenu.indicateurs[i].texteStatut },
  ];
  const ligne = 5.1;
  rectangle(pdf, MARGE, y, gauche, ligne, LIBELLE_FOND);
  let x = MARGE;
  for (const c of colonnes) {
    libelle(pdf, c.titre, x + 1, y + 3.5);
    x += c.l;
  }
  y += ligne;
  contenu.indicateurs.forEach((l, i) => {
    x = MARGE;
    colonnes.forEach((c, j) => {
      const statut = j === colonnes.length - 1;
      if (statut) rectangle(pdf, x + 0.3, y + 0.4, c.l - 0.6, ligne - 0.8, STATUTS[l.statut].fond);
      const style: Style = { taille: 7, gras: statut || j === 3, couleur: statut ? STATUTS[l.statut].encre : ENCRE };
      if (j <= 1) ecrire(pdf, tenir(pdf, c.lire(i), c.l - 2, style), x + 1, y + 3.5, style);
      else ecrire(pdf, tenir(pdf, c.lire(i), c.l - 2, style), x + c.l / 2, y + 3.5, style, "centre");
      x += c.l;
    });
    pdf.setDrawColor(...(i === contenu.separation - 1 ? ENCRE : TRAIT));
    pdf.setLineWidth(i === contenu.separation - 1 ? 0.4 : 0.15);
    pdf.line(MARGE, y + ligne, MARGE + gauche, y + ligne);
    y += ligne;
  });
  y = paragraphe(pdf, contenu.note, MARGE, y + 0.5, gauche, { taille: 6, couleur: ENCRE_2 }, 3);
  const yRisques = bandeau(pdf, "3. RISQUES ET POINTS DURS", xDroite, haut, droite);
  zone(pdf, saisies, "risques", xDroite, yRisques, droite, y - yRisques);
  y += 2;

  // 5. Décisions demandées et suivi : trois décisions à gauche, actions engagées et prochaine revue à droite.
  y = bandeau(pdf, "5. DÉCISIONS DEMANDÉES ET SUIVI", MARGE, y, UTILE);
  libelle(pdf, "DÉCISIONS DEMANDÉES", MARGE, y + 2.5);
  libelle(pdf, "ACTIONS ENGAGÉES", xDroite - 30, y + 2.5);
  (["decision1", "decision2", "decision3"] as const).forEach((cle, i) => {
    const yD = y + 4 + i * 8;
    ecrire(pdf, String(i + 1), MARGE + 1, yD + 4.6, { taille: 8, gras: true });
    zone(pdf, saisies, cle, MARGE + 5, yD, gauche - 34 - 5, 7);
  });
  zone(pdf, saisies, "actionsEngagees", xDroite - 30, y + 4, droite + 30, 13);
  libelle(pdf, "PROCHAINE REVUE", xDroite - 30, y + 20.5);
  zone(pdf, saisies, "prochaineRevue", xDroite - 30, y + 22, droite + 30, 6);
  y += 32;

  // Pied : méthode.
  pdf.setDrawColor(...TRAIT);
  pdf.setLineWidth(0.2);
  pdf.line(MARGE, y, MARGE + UTILE, y);
  for (const p of contenu.pied) y = paragraphe(pdf, p, MARGE, y + 0.8, UTILE, { taille: 6, couleur: ENCRE_2 });
  y += 2;

  // 4. Actions correctives proposées : sous le pied, jusqu'au bas de la page.
  y = bandeau(pdf, "4. ACTIONS CORRECTIVES PROPOSÉES", MARGE, y, UTILE);
  zone(pdf, saisies, "actionsCorrectives", MARGE, y, UTILE, 297 - MARGE - y);
  return pdf.output("blob");
}

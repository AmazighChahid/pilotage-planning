// Fiche synthèse 2MLA (A60) : une page A4 paysage au format de la fiche de la trame (périmètre, date, participants, cinq voyants, taux d'adhérence et de robustesse avec leur fraction et leur définition, impact par criticité, succès, jalons clés, priorités, difficultés), écrite en SVG ; sortie en PNG (canevas) et en PDF (jsPDF + svg2pdf.js). Couleurs de document, fixes : la fiche s'imprime et s'envoie.
import { formater } from "../../modele";
import type { Instant } from "../../types";
import type { NonParCriticite, TauxSeance } from "../calcul";
import type { CouleurVoyant, Criticite } from "../types";

/** Ce que porte la fiche. */
export interface ContenuFiche {
  perimetre: string;
  participants: string;
  date: Instant;
  /** Libellé du planning revu. */
  version: string;
  voyants: { libelle: string; couleur: CouleurVoyant | null }[];
  adherence: TauxSeance;
  robustesse: TauxSeance;
  criticites: NonParCriticite[];
  succes: string;
  jalonsCles: string;
  priorites: string;
  difficultes: string;
}

/** A4 paysage à 96 px au pouce. */
export const LARGEUR_FICHE = 1123;
export const HAUTEUR_FICHE = 794;

const MARGE = 32;
const VIOLET = "#4B2882";
const VIOLET_FONCE = "#2A164A";
const LAVANDE = "#EFE8F8";
const FILET = "#CDBBDC";
const ENCRE = "#3F3F3F";
const GRIS = "#7A7585";
const TEINTES: Record<CouleurVoyant, string> = { vert: "#2E9E5B", jaune: "#F2C200", rouge: "#D93A40" };
const LIBELLES_VOYANT: Record<CouleurVoyant, string> = { vert: "Vert", jaune: "Jaune", rouge: "Rouge" };
const CRITICITES: { cle: Criticite; libelle: string }[] = [{ cle: "critique", libelle: "Critique" }, { cle: "sous-critique", libelle: "Sous-critique" }, { cle: "pas-critique", libelle: "Pas critique" }];
const POLICE = "Arial, Helvetica, sans-serif";

const echapper = (texte: string): string => texte.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const texte = (x: number, y: number, contenu: string, taille: number, options: { gras?: boolean; couleur?: string; ancre?: "start" | "middle" | "end"; italique?: boolean } = {}): string =>
  `<text x="${x}" y="${y}" font-family="${POLICE}" font-size="${taille}"${options.gras ? ' font-weight="bold"' : ""}${options.italique ? ' font-style="italic"' : ""} fill="${options.couleur ?? ENCRE}" text-anchor="${options.ancre ?? "start"}">${echapper(contenu)}</text>`;

/** Lignes d'un texte coupé à la largeur (chasse moyenne d'Arial), sauts de ligne gardés ; au-delà de `maximum` lignes, la dernière finit par « … ». */
export function couper(contenu: string, largeur: number, taille: number, maximum: number): string[] {
  const caracteres = Math.max(8, Math.floor(largeur / (taille * 0.52)));
  const lignes: string[] = [];
  for (const paragraphe of contenu.split(/\r?\n/)) {
    let courante = "";
    for (const mot of paragraphe.split(/\s+/).filter(Boolean)) {
      if (courante && (courante + " " + mot).length > caracteres) {
        lignes.push(courante);
        courante = mot;
      } else courante = courante ? `${courante} ${mot}` : mot;
    }
    lignes.push(courante);
  }
  if (lignes.length <= maximum) return lignes;
  return [...lignes.slice(0, maximum - 1), `${lignes[maximum - 1].slice(0, caracteres - 1).trimEnd()}…`];
}

/** Taux écrit comme sur la fiche : « 56 % (10/18) » ; « — » sans tâche à compter. */
export const ecrireTaux = (t: TauxSeance): string => (t.taux === null ? "—" : `${Math.round(t.taux * 100)} % (${t.oui}/${t.comptees})`);

function encadre(x: number, y: number, l: number, h: number, titre: string, contenu: string): string {
  const lignes = couper(contenu || "—", l - 28, 13, Math.floor((h - 46) / 18));
  return `<rect x="${x}" y="${y}" width="${l}" height="${h}" rx="6" fill="#FFFFFF" stroke="${FILET}"/>`
    + `<rect x="${x}" y="${y}" width="${l}" height="30" rx="6" fill="${LAVANDE}"/><rect x="${x}" y="${y + 24}" width="${l}" height="6" fill="${LAVANDE}"/>`
    + texte(x + 14, y + 20, titre, 13, { gras: true, couleur: VIOLET })
    + lignes.map((ligne, i) => texte(x + 14, y + 52 + i * 18, ligne, 13, { couleur: contenu ? ENCRE : GRIS })).join("");
}

function blocTaux(x: number, y: number, l: number, periode: string, nom: string, t: TauxSeance, definition: string): string {
  const lignes = couper(definition, l - 28, 11, 3);
  return `<rect x="${x}" y="${y}" width="${l}" height="132" rx="6" fill="#FFFFFF" stroke="${FILET}"/>`
    + texte(x + 14, y + 24, periode, 12, { gras: true, couleur: GRIS })
    + texte(x + 14, y + 50, nom, 15, { gras: true, couleur: VIOLET_FONCE })
    + texte(x + 14, y + 84, ecrireTaux(t), 28, { gras: true, couleur: VIOLET })
    + lignes.map((ligne, i) => texte(x + 14, y + 106 + i * 13, ligne, 11, { couleur: GRIS, italique: true })).join("");
}

/** SVG de la fiche, à la taille A4 paysage. */
export function ficheSvg(c: ContenuFiche): string {
  const l = LARGEUR_FICHE - 2 * MARGE;
  const parts: string[] = [`<rect width="${LARGEUR_FICHE}" height="${HAUTEUR_FICHE}" fill="#FFFFFF"/>`];
  // Bandeau : titre, périmètre, date, planning revu.
  parts.push(`<rect width="${LARGEUR_FICHE}" height="88" fill="${VIOLET}"/>`);
  parts.push(texte(MARGE, 42, "Synthèse 2MLA", 28, { gras: true, couleur: "#FFFFFF" }));
  parts.push(texte(MARGE, 70, `Périmètre : ${couper(c.perimetre || "—", 620, 15, 1)[0]}`, 15, { couleur: "#E4DCEF" }));
  parts.push(texte(LARGEUR_FICHE - MARGE, 42, `Date : ${formater(c.date, "JJ/MM/AAAA")}`, 18, { gras: true, couleur: "#FFFFFF", ancre: "end" }));
  parts.push(texte(LARGEUR_FICHE - MARGE, 70, `Planning revu : ${c.version}`, 13, { couleur: "#E4DCEF", ancre: "end" }));
  parts.push(texte(MARGE, 116, "Participants :", 13, { gras: true, couleur: VIOLET }));
  parts.push(texte(MARGE + 98, 116, couper(c.participants || "—", l - 100, 13, 1)[0], 13));

  // Cinq voyants de la qualité de la routine.
  const largeurVoyant = l / c.voyants.length;
  c.voyants.forEach((v, i) => {
    const x = MARGE + i * largeurVoyant;
    const centre = x + largeurVoyant / 2;
    parts.push(`<rect x="${x + 4}" y="136" width="${largeurVoyant - 8}" height="92" rx="6" fill="#FFFFFF" stroke="${FILET}"/>`);
    parts.push(texte(centre, 158, v.libelle, 12, { gras: true, couleur: VIOLET_FONCE, ancre: "middle" }));
    parts.push(`<circle cx="${centre}" cy="190" r="16" fill="${v.couleur ? TEINTES[v.couleur] : "#FFFFFF"}" stroke="${v.couleur ? TEINTES[v.couleur] : GRIS}" stroke-width="2"${v.couleur ? "" : ' stroke-dasharray="4 3"'}/>`);
    parts.push(texte(centre, 220, v.couleur ? LIBELLES_VOYANT[v.couleur] : "Non évalué", 11, { couleur: GRIS, ancre: "middle" }));
  });

  // Taux et impact par criticité.
  const tiers = (l - 2 * 16) / 3;
  parts.push(blocTaux(MARGE, 246, tiers, "Période précédente", "Taux d'adhérence", c.adherence, "Nombre d'activités démarrées ou terminées vs nombre d'activités prévues dans la période précédente"));
  parts.push(blocTaux(MARGE + tiers + 16, 246, tiers, "2 mois à venir", "Taux de robustesse", c.robustesse, "Nombre d'activités avec dates inchangées / total nombre d'activités prévues dans les 2 mois à venir"));
  const xc = MARGE + 2 * (tiers + 16);
  parts.push(`<rect x="${xc}" y="246" width="${tiers}" height="132" rx="6" fill="#FFFFFF" stroke="${FILET}"/>`);
  parts.push(texte(xc + 14, 270, "Impact des « Non » par criticité", 13, { gras: true, couleur: VIOLET_FONCE }));
  parts.push(texte(xc + tiers - 120, 292, "Adhérence", 11, { gras: true, couleur: GRIS, ancre: "middle" }));
  parts.push(texte(xc + tiers - 44, 292, "Robustesse", 11, { gras: true, couleur: GRIS, ancre: "middle" }));
  CRITICITES.forEach((cr, i) => {
    const y = 316 + i * 22;
    const ligne = c.criticites.find((n) => n.criticite === cr.cle);
    parts.push(texte(xc + 14, y, cr.libelle, 13));
    parts.push(texte(xc + tiers - 120, y, ligne?.adherence ? "X" : "", 14, { gras: true, couleur: TEINTES.rouge, ancre: "middle" }));
    parts.push(texte(xc + tiers - 44, y, ligne?.robustesse ? "X" : "", 14, { gras: true, couleur: TEINTES.rouge, ancre: "middle" }));
  });

  // Succès, jalons clés, priorités, difficultés.
  const moitie = (l - 16) / 2;
  const h = (HAUTEUR_FICHE - MARGE - 396 - 16) / 2;
  parts.push(encadre(MARGE, 396, moitie, h, "Succès", c.succes));
  parts.push(encadre(MARGE + moitie + 16, 396, moitie, h, "Jalons clés", c.jalonsCles));
  parts.push(encadre(MARGE, 396 + h + 16, moitie, h, "Priorités", c.priorites));
  parts.push(encadre(MARGE + moitie + 16, 396 + h + 16, moitie, h, "Difficultés", c.difficultes));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGEUR_FICHE}" height="${HAUTEUR_FICHE}" viewBox="0 0 ${LARGEUR_FICHE} ${HAUTEUR_FICHE}">${parts.join("")}</svg>`;
}

/** PNG de la fiche, à l'échelle 2 par défaut. */
export async function ficheEnPng(svg: string, echelle = 2): Promise<Blob> {
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  const toile = document.createElement("canvas");
  toile.width = LARGEUR_FICHE * echelle;
  toile.height = HAUTEUR_FICHE * echelle;
  toile.getContext("2d")!.drawImage(image, 0, 0, toile.width, toile.height);
  return new Promise((resoudre, rejeter) => toile.toBlob((blob) => (blob ? resoudre(blob) : rejeter(new Error(`Image de ${toile.width} × ${toile.height} px refusée par le navigateur.`))), "image/png"));
}

/** PDF vectoriel de la fiche, une page A4 paysage. */
export async function ficheEnPdf(svg: string): Promise<Blob> {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import("jspdf"), import("svg2pdf.js")]);
  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape", compress: true });
  const element = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
  await svg2pdf(element, pdf, { x: 0, y: 0, width: pdf.internal.pageSize.getWidth(), height: pdf.internal.pageSize.getHeight() });
  return pdf.output("blob");
}

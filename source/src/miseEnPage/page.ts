// Format de la page et découpage en pages (F37, F38) : hauteur d'un format fixe, coupures entre couloirs, à défaut entre lignes, jamais dans une ligne.
import type { Boite, Graphique } from "../types";

/** Hauteur d'une page au format choisi, en paysage, pour la largeur de la page ; null = automatique (selon le contenu). */
export function hauteurFormat(page: Graphique["page"]): number | null {
  switch (page.format) {
    case "16:9": return Math.round((page.largeur * 9) / 16);
    case "4:3": return Math.round((page.largeur * 3) / 4);
    case "A4":
    case "A3": return Math.round((page.largeur * 210) / 297);
    case "perso": return page.hauteur;
    default: return null;
  }
}

/** Pages de hauteur `hauteur` qui couvrent `total` : chacune s'arrête à la dernière coupure de couloir qui tient, sinon à la dernière coupure de ligne, sinon à sa hauteur pleine. */
export function decouperPages(largeur: number, total: number, hauteur: number, coupesCouloirs: number[], coupesLignes: number[]): Boite[] {
  const pages: Boite[] = [];
  let y = 0;
  while (total - y > hauteur) {
    // Une coupure de couloir trop haute laisserait une page presque vide : elle doit garder au moins un tiers de page.
    const couloirs = coupesCouloirs.filter((c) => c > y + hauteur / 3 && c <= y + hauteur);
    const lignes = coupesLignes.filter((c) => c > y && c <= y + hauteur);
    const suite = couloirs.length ? Math.max(...couloirs) : lignes.length ? Math.max(...lignes) : y + hauteur;
    pages.push({ x: 0, y, l: largeur, h: hauteur });
    y = suite;
  }
  pages.push({ x: 0, y, l: largeur, h: hauteur });
  return pages;
}

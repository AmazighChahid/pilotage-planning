// Pictogrammes des choix de format, tracés par la géométrie de la mise en page : formes de barre, motifs, symboles de jalon, alignement, gras, italique, tirets.
import type { ReactNode } from "react";
import { cheminSymbole, enChemin, geometrieBarre } from "../../miseEnPage/formes";
import type { FormeBarre, Motif, StyleTexte, Symbole } from "../../types";
import type { Picto } from "./controles";

// Pictogramme de 22 × 14 dans la couleur du texte.
const Cadre = ({ children }: { children: ReactNode }) => <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true" fill="currentColor">{children}</svg>;

/** Barre de la forme donnée, comme sur la page. */
function Barre({ forme }: { forme: FormeBarre }) {
  const g = geometrieBarre(forme, 2, 3, 18, 8);
  return <Cadre>{g.genre === "rect" ? <rect x={g.x} y={g.y} width={g.l} height={g.h} rx={g.rx} /> : <path d={enChemin(g.polygones)} />}</Cadre>;
}

const NOMS_FORMES: Record<FormeBarre, string> = { arrondie: "Arrondie", rectangle: "Rectangle", chevron: "Chevron", fleche: "Flèche", fine: "Fine", crochets: "Crochets" };
export const FORMES: Picto<FormeBarre>[] = (Object.keys(NOMS_FORMES) as FormeBarre[]).map((f) => ({ valeur: f, libelle: NOMS_FORMES[f], dessin: <Barre forme={f} /> }));

/** Motifs : plein, hachures, points, contour seul. */
export const MOTIFS: Picto<Motif>[] = [
  { valeur: "plein", libelle: "Plein", dessin: <Cadre><rect x="2" y="3" width="18" height="8" rx="2" /></Cadre> },
  { valeur: "hachures", libelle: "Hachures", dessin: <Cadre><rect x="2.5" y="3.5" width="17" height="7" rx="2" fill="none" stroke="currentColor" /><path d="M5 11 9 3M9 11l4-8M13 11l4-8" stroke="currentColor" strokeWidth="1.2" /></Cadre> },
  { valeur: "points", libelle: "Points", dessin: <Cadre><rect x="2.5" y="3.5" width="17" height="7" rx="2" fill="none" stroke="currentColor" />{[6, 11, 16].map((x) => <circle key={x} cx={x} cy="7" r="1.2" />)}</Cadre> },
  { valeur: "contour", libelle: "Contour", dessin: <Cadre><rect x="2.5" y="3.5" width="17" height="7" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" /></Cadre> },
];

const NOMS_SYMBOLES: Record<Symbole, string> = { losange: "Losange", triangle: "Triangle", triangleBas: "Triangle pointe en bas", rond: "Rond", carre: "Carré", etoile: "Étoile", drapeau: "Drapeau", hexagone: "Hexagone", croix: "Croix", coche: "Coche", fleche: "Flèche", goutte: "Goutte" };
/** Douze symboles de jalon. */
export const SYMBOLES: Picto<Symbole>[] = (Object.keys(NOMS_SYMBOLES) as Symbole[]).map((s) => ({ valeur: s, libelle: NOMS_SYMBOLES[s], dessin: <Cadre><path d={cheminSymbole(s, 11, 7, 5.5)} /></Cadre> }));

// Trois traits alignés à gauche, au centre ou à droite.
const traits = (x: (l: number) => number) => [14, 10, 16].map((l, i) => <rect key={i} x={x(l)} y={2.5 + i * 3.5} width={l} height="1.6" rx=".8" />);
export const ALIGNEMENTS: Picto<StyleTexte["alignement"]>[] = [
  { valeur: "gauche", libelle: "Aligné à gauche", dessin: <Cadre>{traits(() => 3)}</Cadre> },
  { valeur: "centre", libelle: "Centré", dessin: <Cadre>{traits((l) => 11 - l / 2)}</Cadre> },
  { valeur: "droite", libelle: "Aligné à droite", dessin: <Cadre>{traits((l) => 19 - l)}</Cadre> },
];

export const GRAS = <Cadre><text x="11" y="11.5" textAnchor="middle" fontSize="12" fontWeight="700">G</text></Cadre>;
export const ITALIQUE = <Cadre><text x="11" y="11.5" textAnchor="middle" fontSize="12" fontStyle="italic" fontFamily="Georgia, serif">I</text></Cadre>;
export const TIRETS = <Cadre><path d="M2 7h4M9 7h4M16 7h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></Cadre>;

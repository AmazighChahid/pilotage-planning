// Cadre commun des graphiques SVG (Barres, Courbe) : largeur suivie, axe des valeurs à graduations rondes, libellés des catégories, ligne de seuil, légende, infobulle au survol, clavier, table des données pour les lecteurs d'écran. Couleurs : --g-serie-* et jetons de theme.css, sombre et clair.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { formaterNombre } from "../../../ui";
import { decimalesDuPas, graduations } from "./echelle";

export interface SerieGraphique {
  nom: string;
  /** Une valeur par catégorie ; null : pas de mesure. */
  valeurs: (number | null)[];
  /** Teinte de la série, de 1 à 6 (--g-serie-n) ; par défaut son rang. */
  couleur?: 1 | 2 | 3 | 4 | 5 | 6;
}

export interface SeuilGraphique { valeur: number; libelle: string }

export interface ProprietesGraphique {
  /** Libellés de l'axe des catégories. */
  categories: string[];
  /** Six séries au plus : chacune garde sa teinte, quel que soit le nombre de séries affichées. */
  series: SerieGraphique[];
  /** Nom du graphique, lu par les lecteurs d'écran. */
  libelle: string;
  unite?: string;
  decimales?: number;
  /** Ligne de seuil tracée en travers du graphique, avec son libellé. */
  seuil?: SeuilGraphique;
  hauteur?: number;
  /** Bornes de l'axe des valeurs ; par défaut de zéro au maximum des données et du seuil. */
  min?: number;
  max?: number;
  /** Clic (ou Entrée) sur une catégorie : son rang. */
  onCategorie?: (rang: number) => void;
  essai?: string;
}

/** Ce que le cadre donne aux marques : la zone de tracé en px, la place de chaque catégorie, l'échelle des valeurs, la catégorie survolée. */
export interface Geometrie {
  gauche: number;
  droite: number;
  haut: number;
  bas: number;
  /** Largeur réservée à une catégorie. */
  bande: number;
  centre: (rang: number) => number;
  y: (valeur: number) => number;
  /** Ordonnée de la valeur zéro, ramenée dans la zone de tracé. */
  zero: number;
  survol: number | null;
}

const MAXIMUM_SERIES = 6;
// Largeur moyenne d'un caractère des libellés d'axe (11 px), pour réserver leur place sans les mesurer.
const CHASSE = 6.2;

export const couleurSerie = (serie: SerieGraphique, rang: number): string => `var(--g-serie-${serie.couleur ?? rang + 1})`;

export const ecrireValeur = (valeur: number | null, decimales: number, unite?: string): string => (valeur === null ? "non mesuré" : formaterNombre(valeur, { decimales, unite }));

/** Libellé raccourci à la place disponible : la fin est remplacée par « … », le libellé entier reste dans l'infobulle. */
export const raccourcir = (texte: string, place: number): string => {
  const caracteres = Math.max(3, Math.floor(place / CHASSE));
  return texte.length <= caracteres ? texte : `${texte.slice(0, caracteres - 1).trimEnd()}…`;
};

/** Largeur d'un élément, suivie à chaque redimensionnement. */
export function useLargeur<T extends HTMLElement>() {
  const zone = useRef<T>(null);
  const [largeur, setLargeur] = useState(0);
  useEffect(() => {
    if (!zone.current) return;
    const observateur = new ResizeObserver(([entree]) => setLargeur(Math.round(entree.contentRect.width)));
    observateur.observe(zone.current);
    return () => observateur.disconnect();
  }, []);
  return [zone, largeur] as const;
}

/** Bornes et graduations de l'axe des valeurs : zéro compris, sauf bornes données. */
export function axeDesValeurs({ series, seuil, min, max, decimales = 0 }: Pick<ProprietesGraphique, "series" | "seuil" | "min" | "max" | "decimales">) {
  const valeurs = series.flatMap((s) => s.valeurs.filter((v) => v !== null).map(Number));
  if (seuil) valeurs.push(seuil.valeur);
  const marques = graduations(min ?? Math.min(0, ...valeurs), max ?? Math.max(0, ...valeurs), 5, decimales === 0);
  return { marques, bas: marques[0], haut: marques[marques.length - 1], decimales: Math.max(decimales, decimalesDuPas(marques[1] - marques[0])) };
}

/** Légende : une clé par série, pavé pour des barres, trait pour des courbes ; absente pour une seule série (le titre la nomme). */
export function Legende({ series, forme }: { series: SerieGraphique[]; forme: "pave" | "trait" }) {
  if (series.length < 2) return null;
  return (
    <ul className="gq-legende">
      {series.map((s, i) => <li key={s.nom}><span className={`gq-cle ${forme}`} style={{ background: couleurSerie(s, i) }} />{s.nom}</li>)}
    </ul>
  );
}

/** Infobulle d'une catégorie : son libellé entier et la valeur de chaque série ; elle passe à gauche du point dans la moitié droite du graphique. */
export function InfobulleGraphique({ categorie, series, rang, decimales, unite, x, y, aGauche }: { categorie: string; series: SerieGraphique[]; rang: number; decimales: number; unite?: string; x: number; y: number; aGauche: boolean }) {
  return (
    <div className={`gq-bulle${aGauche ? " a-gauche" : ""}`} style={{ left: x, top: y }} role="status">
      <b>{categorie}</b>
      {series.map((s, i) => (
        <span key={s.nom} className="gq-bulle-ligne">
          <span className="gq-cle pave" style={{ background: couleurSerie(s, i) }} />
          {series.length > 1 && <span>{s.nom}</span>}
          <strong className="chiffres">{ecrireValeur(s.valeurs[rang] ?? null, decimales, unite)}</strong>
        </span>
      ))}
    </div>
  );
}

/** Table des données, pour les lecteurs d'écran : le graphique n'est jamais la seule voie vers les valeurs. */
export function TableDonnees({ categories, series, libelle, decimales, unite }: { categories: string[]; series: SerieGraphique[]; libelle: string; decimales: number; unite?: string }) {
  return (
    <table className="lecteur">
      <caption>{libelle}</caption>
      <thead><tr><th scope="col">Catégorie</th>{series.map((s) => <th key={s.nom} scope="col">{s.nom}</th>)}</tr></thead>
      <tbody>{categories.map((c, i) => <tr key={i}><th scope="row">{c}</th>{series.map((s) => <td key={s.nom}>{ecrireValeur(s.valeurs[i] ?? null, decimales, unite)}</td>)}</tr>)}</tbody>
    </table>
  );
}

/** Catégorie survolée ou atteinte au clavier (← →, Début, Fin), et ce qu'il faut poser sur la zone qui écoute. */
export function useSurvol(nombre: number, rangSous: (evenement: PointerEvent<Element>) => number | null, onCategorie?: (rang: number) => void) {
  const [survol, setSurvol] = useState<number | null>(null);
  const toucher = (evenement: KeyboardEvent<Element>) => {
    const cibles: Record<string, number> = { ArrowRight: (survol ?? -1) + 1, ArrowDown: (survol ?? -1) + 1, ArrowLeft: (survol ?? nombre) - 1, ArrowUp: (survol ?? nombre) - 1, Home: 0, End: nombre - 1 };
    if (evenement.key in cibles) {
      evenement.preventDefault();
      setSurvol(Math.min(nombre - 1, Math.max(0, cibles[evenement.key])));
    } else if (evenement.key === "Enter" && survol !== null && onCategorie) onCategorie(survol);
    else if (evenement.key === "Escape") setSurvol(null);
  };
  const ecoute = {
    tabIndex: 0,
    onPointerMove: (evenement: PointerEvent<Element>) => setSurvol(rangSous(evenement)),
    onPointerLeave: () => setSurvol(null),
    onBlur: () => setSurvol(null),
    onKeyDown: toucher,
    onClick: onCategorie ? () => { if (survol !== null) onCategorie(survol); } : undefined,
  };
  return { survol: survol !== null && survol < nombre ? survol : null, ecoute };
}

/** Cadre d'un graphique à catégories en abscisse : axes, seuil, légende, survol ; `marques` dessine les barres ou les courbes. */
export function CadreGraphique({ categories, series, libelle, unite, decimales, seuil, hauteur = 240, min, max, onCategorie, essai, legende, marques }: ProprietesGraphique & { legende: "pave" | "trait"; marques: (geometrie: Geometrie, decimales: number) => ReactNode }) {
  if (series.length > MAXIMUM_SERIES) throw new Error(`Graphique « ${libelle} » : ${series.length} séries, ${MAXIMUM_SERIES} au plus (regrouper les plus petites, ou faire plusieurs graphiques).`);
  const [zone, largeur] = useLargeur<HTMLDivElement>();
  const axe = axeDesValeurs({ series, seuil, min, max, decimales });
  const libelles = axe.marques.map((v) => formaterNombre(v, { decimales: axe.decimales }));
  const gauche = Math.min(72, Math.max(...libelles.map((l) => l.length)) * CHASSE + 12);
  const droite = largeur - (seuil ? Math.min(120, seuil.libelle.length * CHASSE + 12) : 8);
  const haut = unite ? 22 : 10;
  const bas = hauteur - 26;
  const bande = categories.length ? Math.max(0, droite - gauche) / categories.length : 0;
  const y = (valeur: number) => bas - ((valeur - axe.bas) / (axe.haut - axe.bas)) * (bas - haut);
  const centre = (rang: number) => gauche + bande * (rang + 0.5);
  const { survol, ecoute } = useSurvol(categories.length, (evenement) => {
    const x = evenement.clientX - evenement.currentTarget.getBoundingClientRect().left;
    return bande > 0 && x >= gauche && x <= droite ? Math.min(categories.length - 1, Math.floor((x - gauche) / bande)) : null;
  }, onCategorie);
  const geometrie: Geometrie = { gauche, droite, haut, bas, bande, centre, y, zero: y(Math.min(axe.haut, Math.max(axe.bas, 0))), survol };
  // Un libellé de catégorie sur `pas` quand ils ne tiennent pas côte à côte.
  const pas = Math.max(1, Math.ceil(44 / Math.max(1, bande)));
  return (
    <figure className="gq" data-essai={essai}>
      <Legende series={series} forme={legende} />
      <div ref={zone} className="gq-zone" style={{ height: hauteur }}>
        {largeur > 0 && (
          <svg className={`gq-svg${onCategorie ? " cliquable" : ""}`} width={largeur} height={hauteur} role="img" aria-label={libelle} {...ecoute}>
            {unite && <text className="gq-unite" x={gauche - 8} y={12} textAnchor="end">{unite}</text>}
            {axe.marques.map((v, i) => (
              <g key={v}>
                <line className={v === 0 ? "gq-base" : "gq-grille"} x1={gauche} x2={droite} y1={y(v)} y2={y(v)} />
                <text className="gq-graduation" x={gauche - 8} y={y(v)} dy="0.32em" textAnchor="end">{libelles[i]}</text>
              </g>
            ))}
            {survol !== null && <rect className="gq-survol" x={gauche + bande * survol} y={haut} width={bande} height={bas - haut} />}
            {marques(geometrie, axe.decimales)}
            {categories.map((c, i) => (i % pas === 0 ? <text key={i} className={`gq-categorie${survol === i ? " survolee" : ""}`} x={centre(i)} y={bas + 16} textAnchor="middle">{raccourcir(c, bande * pas - 6)}</text> : null))}
            {seuil && (
              <g className="gq-seuil">
                <line x1={gauche} x2={droite} y1={y(seuil.valeur)} y2={y(seuil.valeur)} />
                <text x={droite + 6} y={y(seuil.valeur)} dy="0.32em">{seuil.libelle}</text>
              </g>
            )}
          </svg>
        )}
        {survol !== null && <InfobulleGraphique categorie={categories[survol]} series={series} rang={survol} decimales={axe.decimales} unite={unite} x={centre(survol)} y={haut} aGauche={centre(survol) > largeur / 2} />}
      </div>
      <TableDonnees categories={categories} series={series} libelle={libelle} decimales={axe.decimales} unite={unite} />
    </figure>
  );
}

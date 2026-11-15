// Contrôle d'une propriété de style (F25, F26) : le même pour le style par défaut des barres et des jalons et pour les effets d'une règle ; noms et aperçus des formes, motifs, symboles, positions et polices.
import { POLICE } from "../../modele";
import type { FormeBarre, Motif, PositionLibelle, Style, Symbole } from "../../types";
import { ChampNombre, Liste, Segmente } from "../../ui";
import { ApercuBarre, ApercuSymbole, ChoixCouleur, Tuiles } from "./controles";

/** Nom de chaque propriété du style, dans l'ordre du réglage. */
export const NOMS_STYLE: Record<keyof Style, string> = {
  couleur: "Couleur",
  couleurReste: "Teinte du reste",
  bordure: "Bordure",
  forme: "Forme",
  motif: "Motif",
  hauteur: "Hauteur",
  symbole: "Symbole",
  tailleSymbole: "Taille du symbole",
  police: "Police",
  taille: "Taille du texte",
  gras: "Gras",
  italique: "Italique",
  couleurTexte: "Couleur du texte",
  libelle: "Position du libellé",
  opacite: "Opacité",
};
/** Propriétés montrées sur toute la largeur du panneau : les tuiles. */
export const PLEINES: (keyof Style)[] = ["forme", "motif", "symbole"];

export const FORMES: [FormeBarre, string][] = [["arrondie", "Arrondie"], ["rectangle", "Rectangle"], ["chevron", "Chevron"], ["fleche", "Flèche"], ["fine", "Fine"], ["crochets", "Crochets"]];
export const MOTIFS: [Motif, string][] = [["plein", "Plein"], ["hachures", "Hachures"], ["points", "Points"], ["contour", "Contour"]];
export const SYMBOLES: [Symbole, string][] = [["losange", "Losange"], ["triangle", "Triangle"], ["triangleBas", "Triangle pointe en bas"], ["rond", "Rond"], ["carre", "Carré"], ["etoile", "Étoile"], ["drapeau", "Drapeau"], ["hexagone", "Hexagone"], ["croix", "Croix"], ["coche", "Coche"], ["fleche", "Flèche"], ["goutte", "Goutte"]];
const POSITIONS: [PositionLibelle, string][] = [["auto", "Automatique"], ["dedans", "Dans la barre"], ["droite", "À droite"], ["gauche", "À gauche"], ["dessus", "Au-dessus"], ["dessous", "En dessous"], ["aucune", "Aucun libellé"]];
const POLICES: [string, string][] = [[POLICE, "Aptos (police de la page)"], ["Segoe UI", "Segoe UI"], ["Calibri", "Calibri"], ["Arial", "Arial"], ["Verdana", "Verdana"], ["Georgia", "Georgia"], ["Cambria", "Cambria"], ["Consolas", "Consolas"]];

export interface ProprietesControleStyle {
  cle: keyof Style;
  /** Style complet de l'aperçu : la valeur de `cle` y est lue. */
  style: Style;
  onChange: (correctif: Partial<Style>, geste?: string) => void;
  /** Palette du graphique, proposée par les choix de couleur. */
  nuancier: string[];
}

/** Le contrôle qui règle une propriété du style. */
export function ControleStyle({ cle, style, onChange, nuancier }: ProprietesControleStyle) {
  const nom = NOMS_STYLE[cle];
  switch (cle) {
    case "couleur":
      return <ChoixCouleur libelle={nom} valeur={style.couleur} nuancier={nuancier} onChange={(c) => onChange({ couleur: c ?? style.couleur })} />;
    case "couleurTexte":
      return <ChoixCouleur libelle={nom} valeur={style.couleurTexte} nuancier={nuancier} onChange={(c) => onChange({ couleurTexte: c ?? style.couleurTexte })} />;
    case "couleurReste":
      return <ChoixCouleur libelle={nom} valeur={style.couleurReste} nuancier={nuancier} vide="Éclaircie" onChange={(c) => onChange({ couleurReste: c })} />;
    case "bordure":
      return <ChoixCouleur libelle={nom} valeur={style.bordure} nuancier={nuancier} vide="Aucune" onChange={(c) => onChange({ bordure: c })} />;
    case "forme":
      return <Tuiles libelle={nom} colonnes={3} legende valeur={style.forme} onChange={(forme) => onChange({ forme })} options={FORMES.map(([valeur, libelle]) => ({ valeur, libelle, apercu: <ApercuBarre forme={valeur} motif={style.motif} couleur={style.couleur} bordure={style.bordure} largeur={48} hauteur={14} /> }))} />;
    case "motif":
      return <Tuiles libelle={nom} colonnes={4} legende valeur={style.motif} onChange={(motif) => onChange({ motif })} options={MOTIFS.map(([valeur, libelle]) => ({ valeur, libelle, apercu: <ApercuBarre forme="rectangle" motif={valeur} couleur={style.couleur} largeur={40} hauteur={14} /> }))} />;
    case "symbole":
      return <Tuiles libelle={nom} colonnes={6} valeur={style.symbole} onChange={(symbole) => onChange({ symbole })} options={SYMBOLES.map(([valeur, libelle]) => ({ valeur, libelle, apercu: <ApercuSymbole symbole={valeur} couleur={style.couleur} taille={18} /> }))} />;
    case "hauteur":
      return <ChampNombre libelle={nom} libelleMasque valeur={style.hauteur} min={2} max={60} unite="px" onChange={(n) => n !== null && onChange({ hauteur: n }, "style:hauteur")} />;
    case "tailleSymbole":
      return <ChampNombre libelle={nom} libelleMasque valeur={style.tailleSymbole} min={4} max={40} unite="px" onChange={(n) => n !== null && onChange({ tailleSymbole: n }, "style:tailleSymbole")} />;
    case "taille":
      return <ChampNombre libelle={nom} libelleMasque valeur={style.taille} min={5} max={32} pas={0.5} decimales={1} unite="px" onChange={(n) => n !== null && onChange({ taille: n }, "style:taille")} />;
    case "opacite":
      return <ChampNombre libelle={nom} libelleMasque valeur={Math.round(style.opacite * 100)} min={0} max={100} pas={5} unite="%" onChange={(n) => n !== null && onChange({ opacite: n / 100 }, "style:opacite")} />;
    case "police":
      return <Liste libelle={nom} libelleMasque valeur={style.police} onChange={(police) => onChange({ police })} options={[...POLICES, ...(POLICES.some(([p]) => p === style.police) ? [] : [[style.police, style.police] as [string, string]])].map(([valeur, libelle]) => ({ valeur, libelle }))} />;
    case "libelle":
      return <Liste libelle={nom} libelleMasque valeur={style.libelle} onChange={(libelle) => onChange({ libelle })} options={POSITIONS.map(([valeur, libelle]) => ({ valeur, libelle }))} />;
    case "gras":
      return <Segmente libelle={nom} taille="petit" valeur={style.gras ? "oui" : "non"} onChange={(v) => onChange({ gras: v === "oui" })} options={[{ valeur: "non", libelle: "Normal" }, { valeur: "oui", libelle: "Gras" }]} />;
    case "italique":
      return <Segmente libelle={nom} taille="petit" valeur={style.italique ? "oui" : "non"} onChange={(v) => onChange({ italique: v === "oui" })} options={[{ valeur: "non", libelle: "Droit" }, { valeur: "oui", libelle: "Italique" }]} />;
  }
}

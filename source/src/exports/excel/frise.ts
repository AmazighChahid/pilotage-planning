// Colonnes de la frise Excel : une par semaine, une par mois au-delà de trois ans ; bandes d'en-tête année, trimestre, mois.
import { ajouterJours, debutMois, debutPeriode, formater, tranches } from "../../modele";
import { JOUR, type Instant } from "../../types";

/** Suite de colonnes de même libellé, de la colonne `de` à la colonne `a` comprises (rangs à partir de 0). */
export interface Bande { libelle: string; de: number; a: number }
export interface Frise {
  /** Une colonne par mois au lieu d'une par semaine. */
  mensuelle: boolean;
  /** Début de chaque colonne : un lundi, ou le premier du mois. */
  colonnes: Instant[];
  /** Fin de la dernière colonne, exclue. */
  fin: Instant;
  /** Bandes des en-têtes : années, trimestres, mois. */
  bandes: [Bande[], Bande[], Bande[]];
}

// Au-delà de cette étendue, une colonne par mois.
const TROIS_ANS = 3 * 365.25 * JOUR;
// Clé et libellé de chaque niveau d'en-tête : la clé regroupe, le libellé s'affiche.
const NIVEAUX: [string, string][] = [["AAAA", "AAAA"], ["AAAA T", "T"], ["AAAA MM", "MMM"]];

/** Frise du premier jour du mois de `debut` au dernier jour du mois de `fin` ; `exercice` décale années et trimestres. */
export function frise(debut: Instant, fin: Instant, exercice: number): Frise {
  const t0 = debutMois(debut);
  const t1 = debutMois(ajouterJours(debutMois(fin), 32));
  const mensuelle = t1 - t0 > TROIS_ANS;
  const colonnes = (mensuelle ? tranches(t0, t1, "mois") : tranches(debutPeriode(t0, "semaine"), t1, "semaine")).map((t) => t.debut);
  // Une semaine appartient au mois de son jeudi : la semaine du 29 décembre au 4 janvier est en janvier.
  const repere = (c: Instant) => (mensuelle ? c : ajouterJours(c, 3));
  const bandes = NIVEAUX.map(([cle, libelle]) => {
    const liste: Bande[] = [];
    colonnes.forEach((c, i) => {
      const derniere = liste.at(-1);
      if (derniere && formater(repere(colonnes[derniere.de]), cle, exercice) === formater(repere(c), cle, exercice)) derniere.a = i;
      else liste.push({ libelle: formater(repere(c), libelle, exercice), de: i, a: i });
    });
    return liste;
  });
  return { mensuelle, colonnes, fin: mensuelle ? t1 : ajouterJours(colonnes.at(-1)!, 7), bandes: bandes as Frise["bandes"] };
}

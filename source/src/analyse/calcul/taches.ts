// Tâches d'un planning, prêtes pour l'analyse : champs du lecteur ramenés à des propriétés typées, successeurs déduits des liens, index par clé.
import type { Instant, LienLu, PlanningLu, TacheLue, TypeLien, Valeur } from "../../types";
import { citer } from "../../lecture/commun";
import { depuisColonnes, nombresIllisibles } from "./colonnesTableau";
import { dureeOuvres } from "./ouvres";

// Champs que les lecteurs ajoutent pour l'analyse (lecture/commun.ts) : dureePrevue, margeTotale, margeLibre (jours ouvrés), dateContrainte, inactive, typeActivite (« loe » pour une activité de niveau d'effort, « wbs » pour une récapitulative de WBS de P6), critiqueProjet (règle de criticité du projet P6, avant critique), calendrier, liensExternes (prédécesseurs hors du planning) ; un tableau les tire de ses colonnes (colonnesTableau.ts), avec contrainteDure.

/** Types de contrainte qui fixent une date sans égard aux liens (R-population des contraintes dures). */
export const CONTRAINTES_DURES = ["Doit commencer le", "Doit finir le", "Début impératif le", "Fin impérative le"];

export interface Successeur { vers: string; type: TypeLien; decalage: number }

export interface TacheAnalyse {
  cle: string;
  nom: string;
  rang: number;
  niveau: number;
  parent: string | null;
  /** Récapitulative, activité de niveau d'effort ou récapitulative de WBS de P6 : hors des ratios (R-population). */
  recap: boolean;
  jalon: boolean;
  debut: Instant | null;
  fin: Instant | null;
  debutReel: Instant | null;
  finReel: Instant | null;
  debutRef: Instant | null;
  finRef: Instant | null;
  /** 0 à 100. */
  avancement: number | null;
  /** Jours ouvrés : durée prévue donnée par le planning, sinon jours ouvrés du début à la fin. */
  duree: number | null;
  /** Jours ouvrés ; null : le planning ne la donne pas. */
  margeTotale: number | null;
  margeLibre: number | null;
  /** Critique du planning ; s'il ne le donne pas, déduit de la marge totale comme le fait MS Project : marge nulle ou négative et tâche non terminée ; null sans marge. */
  critique: boolean | null;
  /** Le planning donne lui-même l'indicateur critique ; faux : il est déduit de la marge, ou inconnu. */
  critiqueDonne: boolean;
  /** Libellé du type de contrainte ; null : aucune (dès que possible). */
  contrainte: string | null;
  contrainteDure: boolean;
  dateContrainte: Instant | null;
  ressources: string | null;
  inactive: boolean;
  wbs: string | null;
  /** Nom du calendrier propre à la tâche ; null : celui du projet. */
  calendrier: string | null;
  liens: LienLu[];
  /** Prédécesseurs connus hors du planning (activités d'un autre projet) : la tâche est reliée, sans lien vers une clé absente. */
  liensExternes: string[];
  successeurs: Successeur[];
  source: TacheLue;
}

export interface PlanningAnalyse {
  planning: PlanningLu;
  /** Dans l'ordre du planning. */
  taches: TacheAnalyse[];
  index: Map<string, TacheAnalyse>;
  /** Avertissements de l'analyse d'un tableau : nombres illisibles dans les colonnes qu'elle lit ; vide pour un autre planning. */
  avertissements: string[];
}

const date = (v: Valeur | undefined): Instant | null => (typeof v === "number" ? v : null);
const nombre = (v: Valeur | undefined): number | null => (typeof v === "number" ? v : null);
const texte = (v: Valeur | undefined): string | null => (typeof v === "string" && v !== "" ? v : null);

function tache(t: TacheLue): TacheAnalyse {
  const c = t.champs;
  const contrainte = texte(c.contrainte);
  const libre = contrainte === null || contrainte === "Dès que possible";
  const margeTotale = nombre(c.margeTotale);
  // Le critique selon la règle du projet (P6) l'emporte sur celui du lecteur.
  const critiqueLu = typeof c.critiqueProjet === "boolean" ? c.critiqueProjet : c.critique;
  const critiqueDonne = typeof critiqueLu === "boolean";
  return {
    cle: t.cle,
    nom: t.nom,
    rang: t.rang,
    niveau: t.niveau,
    parent: t.parent,
    recap: t.recap || c.typeActivite === "loe" || c.typeActivite === "wbs",
    jalon: t.jalon,
    debut: t.debut,
    fin: t.fin,
    debutReel: date(c.debutReel),
    finReel: date(c.finReel),
    debutRef: date(c.debutRef),
    finRef: date(c.finRef),
    avancement: t.avancement,
    duree: nombre(c.dureePrevue) ?? (t.debut !== null && t.fin !== null ? (t.jalon ? 0 : dureeOuvres(t.debut, t.fin)) : null),
    margeTotale,
    margeLibre: nombre(c.margeLibre),
    critique: critiqueDonne ? (critiqueLu as boolean) : margeTotale === null ? null : margeTotale <= 0 && (t.avancement ?? 0) < 100,
    critiqueDonne,
    contrainte: libre ? null : contrainte,
    // Un tableau peut dire lui-même si la contrainte est dure (colonne « Contrainte dure (O/N) »).
    contrainteDure: typeof c.contrainteDure === "boolean" ? c.contrainteDure : contrainte !== null && CONTRAINTES_DURES.includes(contrainte),
    dateContrainte: date(c.dateContrainte),
    ressources: texte(c.ressources),
    inactive: c.inactive === true,
    wbs: texte(c.wbs),
    calendrier: texte(c.calendrier),
    liensExternes: texte(c.liensExternes)?.split("; ") ?? [],
    liens: t.liens,
    successeurs: [],
    source: t,
  };
}

const cache = new WeakMap<PlanningLu, PlanningAnalyse>();

/** Tâches d'un planning pour l'analyse ; le résultat est gardé tant que le planning vit. */
export function analyser(planning: PlanningLu): PlanningAnalyse {
  const connu = cache.get(planning);
  if (connu) return connu;
  // Un tableau Excel ou CSV porte les champs de l'analyse dans ses colonnes.
  const tableau = planning.format === "excel" || planning.format === "csv";
  const taches = planning.taches.map((t) => tache(tableau ? depuisColonnes(t) : t));
  const index = new Map(taches.map((t) => [t.cle, t]));
  // Un lien vers une tâche absente du planning (autre projet) ne donne pas de successeur.
  for (const t of taches) for (const l of t.liens) index.get(l.de)?.successeurs.push({ vers: t.cle, type: l.type, decalage: l.decalage });
  const illisibles = tableau ? planning.taches.flatMap(nombresIllisibles) : [];
  const resultat = { planning, taches, index, avertissements: illisibles.length ? [`Nombres illisibles dans les colonnes lues par l'analyse, lus vides (${illisibles.length}) : ${citer(illisibles)}.`] : [] };
  cache.set(planning, resultat);
  return resultat;
}

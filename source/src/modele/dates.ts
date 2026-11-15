// Dates des plannings (R-dates-flottantes) : lecture et écriture ISO, libellés selon un modèle, tranches de l'axe, écarts ; seul module qui calcule des dates.
import { JOUR, type Instant, type UniteAxe } from "../types";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JOURS_COURTS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
// Jetons d'un modèle de libellé, du plus long au plus court : le premier qui correspond l'emporte.
const JETONS = ["AAAA", "MMMM", "SEM", "JJJ", "MMM", "AA", "MM", "JJ", "S", "T", "M", "J"];
// Durée d'une tranche en mois, pour les unités comptées en mois.
const MOIS_PAR_UNITE: Partial<Record<UniteAxe, number>> = { annee: 12, semestre: 6, trimestre: 3, mois: 1 };

/** Lit « AAAA-MM-JJ » ou « AAAA-MM-JJTHH:MM[:SS[.s]] » sans fuseau ; illisible : null. */
export function lireIso(texte: string): Instant | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?/.exec(texte.trim());
  if (!m) return null;
  // Date.UTC lit une année de 0 à 99 comme 19xx : l'année est posée à part pour rester celle qui est écrite.
  const date = new Date(Date.UTC(2000, +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)));
  date.setUTCFullYear(+m[1], +m[2] - 1, +m[3]);
  return date.getTime();
}

/** Écrit « AAAA-MM-JJ », ou « AAAA-MM-JJTHH:MM:SS » avec l'heure. */
export function enIso(instant: Instant, heure = false): string {
  return new Date(instant).toISOString().slice(0, heure ? 19 : 10);
}

/** Instant flottant d'une date du navigateur : l'heure locale affichée, comptée comme de l'UTC. */
export function depuisDate(date: Date): Instant {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds());
}

/** Minuit du jour de l'instant. */
export function debutJour(instant: Instant): Instant {
  return Math.floor(instant / JOUR) * JOUR;
}

/** Instant décalé de `jours` jours. */
export function ajouterJours(instant: Instant, jours: number): Instant {
  return instant + jours * JOUR;
}

/** Écart de `de` à `a`, en jours arrondis : positif si `a` est plus tard. */
export function ecartJours(de: Instant, a: Instant): number {
  return Math.round((a - de) / JOUR);
}

/** Jours de calendrier touchés par une tâche, bornes comprises ; 0 pour un jalon (début = fin). */
export function dureeJours(debut: Instant, fin: Instant): number {
  return fin <= debut ? 0 : (debutJour(fin) - debutJour(debut)) / JOUR + 1;
}

// Rang du mois dans l'exercice (0 = premier mois) et année de l'exercice, qui porte l'année de son premier mois.
function exerciceDe(instant: Instant, exercice: number): { annee: number; rang: number } {
  const d = new Date(instant);
  const mois = d.getUTCMonth();
  return { annee: mois >= exercice - 1 ? d.getUTCFullYear() : d.getUTCFullYear() - 1, rang: (mois - (exercice - 1) + 12) % 12 };
}

// Numéro de semaine ISO 8601 : la semaine 1 contient le premier jeudi de l'année.
function semaineIso(instant: Instant): number {
  const jour = debutJour(instant);
  const jeudi = jour + (3 - ((new Date(jour).getUTCDay() + 6) % 7)) * JOUR;
  return Math.floor((jeudi - Date.UTC(new Date(jeudi).getUTCFullYear(), 0, 1)) / JOUR / 7) + 1;
}

export function formater(instant: Instant, modele: string, exercice = 1): string {
  const d = new Date(instant);
  const ex = exerciceDe(instant, exercice);
  const deux = (n: number) => String(n).padStart(2, "0");
  const valeurs: Record<string, string> = {
    AAAA: String(ex.annee),
    AA: deux(ex.annee % 100),
    S: `S${Math.floor(ex.rang / 6) + 1}`,
    T: `T${Math.floor(ex.rang / 3) + 1}`,
    MMMM: MOIS[d.getUTCMonth()],
    MMM: MOIS_COURTS[d.getUTCMonth()],
    MM: deux(d.getUTCMonth() + 1),
    M: MOIS[d.getUTCMonth()][0],
    SEM: `S${deux(semaineIso(instant))}`,
    JJ: deux(d.getUTCDate()),
    J: String(d.getUTCDate()),
    JJJ: JOURS_COURTS[d.getUTCDay()],
  };
  let sortie = "";
  for (let i = 0; i < modele.length; ) {
    const jeton = JETONS.find((j) => modele.startsWith(j, i));
    sortie += jeton ? valeurs[jeton] : modele[i];
    i += jeton ? jeton.length : 1;
  }
  return sortie;
}

/** Début de la période de l'unité qui contient l'instant (semaine : lundi ; année, semestre, trimestre : selon l'exercice). */
export function debutPeriode(instant: Instant, unite: UniteAxe, exercice = 1): Instant {
  const jour = debutJour(instant);
  if (unite === "jour") return jour;
  if (unite === "semaine") return jour - ((new Date(jour).getUTCDay() + 6) % 7) * JOUR;
  const d = new Date(jour);
  const recul = unite === "mois" ? 0 : exerciceDe(instant, exercice).rang % (MOIS_PAR_UNITE[unite] ?? 1);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - recul, 1);
}

/** Premier jour du mois de l'instant. */
export function debutMois(instant: Instant): Instant {
  return debutPeriode(instant, "mois");
}

// Début de la période suivante, depuis le début d'une période.
function periodeSuivante(debut: Instant, unite: UniteAxe): Instant {
  if (unite === "jour") return debut + JOUR;
  if (unite === "semaine") return debut + 7 * JOUR;
  const d = new Date(debut);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (MOIS_PAR_UNITE[unite] ?? 1), 1);
}

/** Tranches de l'axe entre deux instants, coupées aux bornes : la première commence à `debut`, la dernière finit à `fin`. */
export function tranches(debut: Instant, fin: Instant, unite: UniteAxe, exercice = 1): { debut: Instant; fin: Instant }[] {
  const liste: { debut: Instant; fin: Instant }[] = [];
  for (let a = debutPeriode(debut, unite, exercice); a < fin; ) {
    const b = periodeSuivante(a, unite);
    liste.push({ debut: Math.max(a, debut), fin: Math.min(b, fin) });
    a = b;
  }
  return liste;
}

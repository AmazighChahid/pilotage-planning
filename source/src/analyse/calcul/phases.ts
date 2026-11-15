import { JOUR, type Instant, type PlanningLu } from "../../types";
import type { Chemin } from "./chemins";
import { analyser } from "./taches";

/** Tâche d'un chemin, telle que le Gantt la lit ; la liste va de l'origine du chemin à sa cible. */
export interface TacheDuChemin {
  cle: string;
  nom: string;
  debut: Instant;
  fin: Instant;
  /** Jours ouvrés. */
  duree: number;
  /** Jours ouvrés du lien qui la pilote, comptés dans le pilotage ; 0 à l'origine. */
  decalage: number;
  jalon: boolean;
  /** Noms de ses récapitulatives, de la plus haute au parent direct. */
  recapitulatives: string[];
  /** La même tâche dans M-1 ; null : elle n'y est pas. */
  m1: { debut: Instant; fin: Instant; duree: number } | null;
}

/** Niveau de regroupement : 0 pour le détail, 4 pour le plus regroupé ; une seule numérotation, celle que l'écran montre. */
export type Niveau = 0 | 1 | 2 | 3 | 4;
export const NIVEAUX: { niveau: Niveau; nom: string; sens: string }[] = [
  { niveau: 0, nom: "Détail", sens: "Une ligne par activité" },
  { niveau: 1, nom: "1", sens: "La récapitulative directe de chaque activité" },
  { niveau: 2, nom: "2", sens: "La deuxième récapitulative au-dessus de chaque activité" },
  { niveau: 3, nom: "3", sens: "La troisième récapitulative au-dessus de chaque activité" },
  { niveau: 4, nom: "4", sens: "La quatrième récapitulative au-dessus de chaque activité, la plus haute s'il y en a moins" },
];

export type TypeSegment = "pilotage" | "provision";
/** Suite de tâches voisines de même type dans une phase : une barre du Gantt. */
export interface Segment { type: TypeSegment; debut: Instant; fin: Instant; taches: TacheDuChemin[] }
/** Ligne du Gantt (R-phase). */
export interface Phase {
  /** Identité de la ligne : libellé, puis rang d'apparition de ce libellé sur le chemin (« Études#2 » quand la phase revient). */
  cle: string;
  nom: string;
  debut: Instant;
  fin: Instant;
  /** Début = fin : la phase se dessine en losange. */
  jalon: boolean;
  taches: TacheDuChemin[];
  /** Dans l'ordre du temps ; pilotage et provision alternent, sans limite de nombre. */
  segments: Segment[];
}

/** Libellé de phase d'une tâche : sa récapitulative de rang `niveau` au-dessus d'elle, la plus haute s'il en manque ; son nom au niveau 0 ou sans récapitulative. */
export function libellePhase(tache: TacheDuChemin, niveau: Niveau): string {
  const r = tache.recapitulatives;
  return niveau === 0 || r.length === 0 ? tache.nom : r[Math.max(0, r.length - niveau)];
}

const etendue = (taches: { debut: Instant; fin: Instant }[]) => ({ debut: Math.min(...taches.map((t) => t.debut)), fin: Math.max(...taches.map((t) => t.fin)) });

// Suites de voisins de même clé, dans l'ordre de la liste.
function suites<T>(liste: T[], cle: (x: T) => string): T[][] {
  const sortie: T[][] = [];
  let avant: string | null = null;
  for (const x of liste) {
    const c = cle(x);
    if (c === avant) sortie[sortie.length - 1].push(x);
    else sortie.push([x]);
    avant = c;
  }
  return sortie;
}

/** R-phase : une phase par suite de tâches voisines du chemin de même récapitulative au niveau choisi, dans l'ordre du temps ; ses segments alternent pilotage et provision d'après la liste des provisions ; une même phase qui revient ouvre une nouvelle ligne. */
export function phases(taches: TacheDuChemin[], niveau: Niveau, provisions: string[]): Phase[] {
  const marquees = new Set(provisions);
  const type = (t: TacheDuChemin): TypeSegment => (marquees.has(t.cle) ? "provision" : "pilotage");
  const vues = new Map<string, number>();
  return suites(taches, (t) => libellePhase(t, niveau)).map((bloc) => {
    const nom = libellePhase(bloc[0], niveau);
    const rang = (vues.get(nom) ?? 0) + 1;
    vues.set(nom, rang);
    const bornes = etendue(bloc);
    return { cle: `${nom}#${rang}`, nom, ...bornes, jalon: bornes.debut === bornes.fin, taches: bloc, segments: suites(bloc, type).map((s) => ({ type: type(s[0]), ...etendue(s), taches: s })) };
  });
}

const somme = (nombres: number[]): number => nombres.reduce((s, n) => s + n, 0);
const tachesDe = (phase: Phase, type: TypeSegment): TacheDuChemin[] => phase.segments.filter((s) => s.type === type).flatMap((s) => s.taches);

/** Jours ouvrés de provision d'une phase : durées de ses tâches marquées. */
export const provisionDe = (phase: Phase): number => somme(tachesDe(phase, "provision").map((t) => t.duree));
/** Jours ouvrés de pilotage d'une phase : durées de ses autres tâches, et décalages de leurs liens pilotants. */
export const pilotageDe = (phase: Phase): number => somme(tachesDe(phase, "pilotage").map((t) => t.duree + t.decalage));

/** Chiffres du bandeau « Planning au … ». */
export interface Chiffrage {
  /** Jours ouvrés. */
  pilotage: number;
  provision: number;
  /** Jours calendaires du début à la fin du chemin, et leur partage au prorata des jours ouvrés. */
  duree: number;
  pilotageCalendaire: number;
  provisionCalendaire: number;
  /** Jours calendaires passés et restants à la date de référence, part de la provision dans le reste (en %) ; null sans date de référence, ou sans reste. */
  passe: number | null;
  reste: number | null;
  partProvision: number | null;
}

/** Chiffrage du chemin : pilotage et provision au total, durée calendaire partagée au prorata, reste à faire à la date de référence. */
export function chiffrer(phasesDuChemin: Phase[], reference: Instant | null): Chiffrage {
  const pilotage = somme(phasesDuChemin.map(pilotageDe)), provision = somme(phasesDuChemin.map(provisionDe));
  if (!phasesDuChemin.length) return { pilotage, provision, duree: 0, pilotageCalendaire: 0, provisionCalendaire: 0, passe: null, reste: null, partProvision: null };
  const bornes = etendue(phasesDuChemin);
  const duree = (bornes.fin - bornes.debut) / JOUR;
  const part = pilotage + provision > 0 ? provision / (pilotage + provision) : 0;
  const provisionCalendaire = duree * part;
  const passe = reference === null ? null : Math.min(duree, Math.max(0, (reference - bornes.debut) / JOUR));
  const reste = passe === null ? null : duree - passe;
  return { pilotage, provision, duree, pilotageCalendaire: duree - provisionCalendaire, provisionCalendaire, passe, reste, partProvision: reste ? (100 * provisionCalendaire) / reste : null };
}

/** Séries du graphique « Provision par phase » : jours ouvrés de provision de chaque phase, dans l'ordre du temps, et leur total. */
export function provisionParPhase(phasesDuChemin: Phase[]): { phases: { cle: string; nom: string; jours: number }[]; total: number } {
  const lignes = phasesDuChemin.map((p) => ({ cle: p.cle, nom: p.nom, jours: provisionDe(p) }));
  return { phases: lignes, total: somme(lignes.map((l) => l.jours)) };
}

/** Séries du graphique « Évolution des provisions » : durée de chaque provision dans M et dans M-1 (null : absente de M-1), dans l'ordre du temps, et les totaux. */
export function evolutionProvisions(phasesDuChemin: Phase[]): { provisions: { cle: string; phase: string; nom: string; m: number; m1: number | null }[]; total: { m: number; m1: number } } {
  const provisions = phasesDuChemin.flatMap((p) => tachesDe(p, "provision").map((t) => ({ cle: t.cle, phase: p.nom, nom: t.nom, m: t.duree, m1: t.m1?.duree ?? null })));
  return { provisions, total: { m: somme(provisions.map((l) => l.m)), m1: somme(provisions.map((l) => l.m1 ?? 0)) } };
}

/** Horloge de pilotage (R-pilotage) : l'instant qu'il serait sans les provisions qui le précèdent ; un instant pris dans une provision revient au début de celle-ci. */
export function sansProvisions(phasesDuChemin: Phase[]): (instant: Instant) => Instant {
  // Provisions du chemin, réunies quand elles se touchent : aucune durée n'est retirée deux fois.
  const reunies: [Instant, Instant][] = [];
  for (const s of phasesDuChemin.flatMap((p) => p.segments).filter((x) => x.type === "provision").sort((a, b) => a.debut - b.debut)) {
    const derniere = reunies[reunies.length - 1];
    if (derniere && s.debut <= derniere[1]) derniere[1] = Math.max(derniere[1], s.fin);
    else reunies.push([s.debut, s.fin]);
  }
  return (instant) => instant - somme(reunies.map(([debut, fin]) => Math.max(0, Math.min(instant, fin) - debut)));
}

/** Le chemin tel que M-1 le datait : les tâches qui y sont, à leurs dates de M-1, dans l'ordre du chemin de M. */
export function vuDeM1(taches: TacheDuChemin[]): TacheDuChemin[] {
  return taches.flatMap((t) => (t.m1 ? [{ ...t, ...t.m1, m1: null }] : []));
}

/** Vue pilotage (R-pilotage, H11) : le chemin redaté sans ses provisions, dans M et dans M-1 ; chaque tâche est avancée du cumul des provisions qui la précèdent, une provision se réduit à son début. Ses phases se calculent ensuite sans provision : `phases(enPilotage(…), niveau, [])`. */
export function enPilotage(taches: TacheDuChemin[], niveau: Niveau, provisions: string[]): TacheDuChemin[] {
  const marquees = new Set(provisions);
  const horloge = sansProvisions(phases(taches, niveau, provisions)), horlogeM1 = sansProvisions(phases(vuDeM1(taches), niveau, provisions));
  return taches.map((t) => {
    const duree = (d: number) => (marquees.has(t.cle) ? 0 : d);
    return { ...t, debut: horloge(t.debut), fin: horloge(t.fin), duree: duree(t.duree), m1: t.m1 && { debut: horlogeM1(t.m1.debut), fin: horlogeM1(t.m1.fin), duree: duree(t.m1.duree) } };
  });
}

/** Vision M-1 d'une phase : son étendue dans M-1 et ses écarts, en jours (H10). */
export interface VisionM1 {
  debut: Instant;
  fin: Instant;
  /** Fin dans M moins fin dans M-1 : positif, la phase finit plus tard. */
  ecartFin: number;
  /** Durée dans M moins durée dans M-1 : positif, la phase s'allonge. */
  ecartDuree: number;
}

/** Vision M-1 d'une phase (A43) : étendue de ses tâches présentes dans M-1, écart de fin et écart de durée ; null : phase absente de M-1. */
export function visionM1(phase: Phase): VisionM1 | null {
  const avant = phase.taches.flatMap((t) => (t.m1 ? [t.m1] : []));
  if (!avant.length) return null;
  const { debut, fin } = etendue(avant);
  return { debut, fin, ecartFin: Math.round((phase.fin - fin) / JOUR), ecartDuree: Math.round((phase.fin - phase.debut - (fin - debut)) / JOUR) };
}

/** « 12 jours », « 1 jour », « 2,5 jours ». */
export const enJours = (duree: number): string => `${String(Math.round(duree * 10) / 10).replace(".", ",")} jour${duree >= 2 ? "s" : ""}`;

/** Commentaire d'une phase (A46) : ses tâches dans l'ordre du temps et leur durée en jours ouvrés, numérotées s'il y en a plusieurs. */
export function commentaire(phase: Phase): string {
  const ligne = (t: TacheDuChemin) => `${t.nom} : ${enJours(t.duree)}`;
  return phase.taches.length === 1 ? ligne(phase.taches[0]) : phase.taches.map((t, i) => `${i + 1}) ${ligne(t)}`).join("\n");
}

/** Tâches du Gantt d'après le chemin d'une cible (calcul/chemins.ts) : de l'origine à la cible, avec leurs dates dans M-1 ; une tâche du chemin sans date est une erreur, dite avec sa clé. */
export function depuisChemin(chemin: Chemin, m1: PlanningLu | null): TacheDuChemin[] {
  const avant = m1 ? analyser(m1).index : null;
  return [...chemin.taches].reverse().map((t) => {
    if (t.debut === null || t.fin === null) throw new Error(`Gantt du chemin de « ${chemin.cible} » : l'activité « ${t.cle} » (${t.nom}) n'a pas de date de début ou de fin dans « ${chemin.planning.fichier} ».`);
    const a = avant?.get(t.cle);
    return { cle: t.cle, nom: t.nom, debut: t.debut, fin: t.fin, duree: t.duree ?? 0, decalage: t.pilotant?.decalage ?? 0, jalon: t.jalon, recapitulatives: t.recaps.map((r) => r.nom).reverse(), m1: a && a.debut !== null && a.fin !== null ? { debut: a.debut, fin: a.fin, duree: a.duree ?? 0 } : null };
  });
}

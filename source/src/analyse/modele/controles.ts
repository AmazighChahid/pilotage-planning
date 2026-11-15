// Contrôles de lecture (A05) : ce qui refuse un planning, ce qui demande une confirmation, ce qui se signale ; chaque constat se dit en clair, avec sa cause.
import { formater } from "../../modele";
import type { PlanningLu, TacheLue } from "../../types";
import type { Etude, VersionPlanning } from "../types";
import { dateEtatLue } from "./etude";

export interface Controles {
  /** Le planning ne peut pas entrer dans l'étude : la raison. */
  refus: string | null;
  /** Le planning n'entre qu'après confirmation : la raison (fichier identique à une version). */
  confirmation: string | null;
  /** SA-47 : version de l'étude lue d'un fichier de même nom, au contenu différent ; le planning peut la remplacer. null : aucune. */
  homonyme: string | null;
  /** Constats sans conséquence sur l'ajout. */
  alertes: string[];
}

/** Empreinte d'un planning : sa date d'état et, pour chaque tâche, sa clé, son nom, ses dates et son avancement ; deux fichiers de même empreinte donnent la même analyse. */
export function empreinte(planning: PlanningLu): string {
  let h = 0x811c9dc5;
  const meler = (texte: string) => {
    for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 0x01000193) >>> 0;
  };
  meler(String(planning.dateEtat));
  for (const t of planning.taches) meler(`|${t.cle};${t.nom};${t.debut};${t.fin};${t.avancement};${t.liens.length}`);
  return `${planning.taches.length}:${h.toString(16)}`;
}

const pluriel = (n: number, un: string, plusieurs: string): string => `${n} ${n > 1 ? plusieurs : un}`;
const sansDates = (taches: TacheLue[]): TacheLue[] => taches.filter((t) => !t.recap && (t.debut === null || t.fin === null));
const alerteSansDates = (taches: TacheLue[]): string[] => (taches.length ? [`${pluriel(taches.length, "activité sans début ou sans fin", "activités sans début ou sans fin")} (première : « ${taches[0].nom} », clé ${taches[0].cle}) : elles restent hors des écarts de dates.`] : []);
const DATE_ETAT_ABSENTE = "Date d'état absente du fichier : à saisir dans la liste des versions.";

/** Contrôle un planning lu avant son entrée dans l'étude. */
export function controlerLecture(planning: PlanningLu, etude: Etude | null): Controles {
  const refuser = (refus: string): Controles => ({ refus, confirmation: null, homonyme: null, alertes: [] });
  if (planning.taches.length === 0) return refuser(`Planning vide : « ${planning.fichier} » ne contient aucune activité.`);
  const feuilles = planning.taches.filter((t) => !t.recap);
  if (feuilles.length === 0) return refuser(`Planning sans activité à analyser : les ${planning.taches.length} lignes de « ${planning.fichier} » sont toutes des récapitulatives.`);
  const incompletes = sansDates(planning.taches);
  if (incompletes.length === feuilles.length) return refuser(`Dates illisibles : aucune des ${feuilles.length} activités de « ${planning.fichier} » n'a de début et de fin (première : « ${incompletes[0].nom} », clé ${incompletes[0].cle}).`);
  const signature = empreinte(planning);
  const jumelle = etude?.versions.find((v) => empreinte(v.planning) === signature);
  const confirmation = jumelle ? `Fichier identique à la version « ${jumelle.libelle} » : mêmes activités, mêmes dates, même date d'état. Comparées, ces deux versions ne montreraient aucun écart.` : null;
  const homonyme = jumelle ? undefined : etude?.versions.find((v) => v.planning.fichier.toLowerCase() === planning.fichier.toLowerCase());
  return { refus: null, confirmation, homonyme: homonyme?.id ?? null, alertes: [...alerteSansDates(incompletes), ...(dateEtatLue(planning) === null ? [DATE_ETAT_ABSENTE] : [])] };
}

/** Constats qui restent attachés à une version de l'étude : tâches sans dates, date d'état toujours manquante. */
export const alertesDeVersion = (version: VersionPlanning): string[] => [...alerteSansDates(sansDates(version.planning.taches)), ...(version.dateEtat === null ? ["Date d'état manquante : à saisir ci-contre."] : [])];

const jour = (version: VersionPlanning): string => (version.dateEtat === null ? "sans date d'état" : formater(version.dateEtat, "JJ/MM/AAAA"));

/** Part des tâches de M-1 à retrouver dans M par leur clé pour que la comparaison ait un sens (SA-10). */
export const PART_CLES_COMMUNES = 0.5;

const extension = (fichier: string): string => fichier.match(/\.[^.]+$/)?.[0].toLowerCase() ?? "sans extension";

/** SA-10 : moins de la moitié des tâches de M-1 retrouvées dans M par leur clé ; la comparaison n'a alors pas de sens. null : assez de clés communes, ou pas de couple. */
export function clesSansCorrespondance(m: VersionPlanning | null, m1: VersionPlanning | null): string | null {
  if (!m || !m1 || m1.planning.taches.length === 0) return null;
  const cles = new Set(m.planning.taches.map((t) => t.cle));
  const total = m1.planning.taches.length;
  const communes = m1.planning.taches.filter((t) => cles.has(t.cle)).length;
  if (communes >= total * PART_CLES_COMMUNES) return null;
  const formats = m.planning.format !== m1.planning.format ? ` : les deux fichiers ne sont pas du même format (M-1 ${extension(m1.planning.fichier)}, M ${extension(m.planning.fichier)}), et un code d'activité Primavera, un N° unique MS Project ou un n° de ligne de tableau ne se correspondent pas` : "";
  return `Seules ${communes} des ${total} activités de M-1 se retrouvent dans M par leur clé${formats}. La comparaison n'a alors pas de sens : comparez deux versions du même planning, exportées dans le même format.`;
}

/** Contrôle le couple M / M-1 retenu : clés communes, dates d'état présentes, M-1 antérieure à M. */
export function controlerVersions(m: VersionPlanning | null, m1: VersionPlanning | null): string[] {
  const cles = clesSansCorrespondance(m, m1);
  const alertes: string[] = cles ? [cles] : [];
  if (m && m.dateEtat === null) alertes.push(`La version M (« ${m.libelle} ») n'a pas de date d'état : les indicateurs d'exécution ne peuvent pas se mesurer.`);
  if (m1 && m1.dateEtat === null) alertes.push(`La version M-1 (« ${m1.libelle} ») n'a pas de date d'état.`);
  if (m && m1 && m.dateEtat !== null && m1.dateEtat !== null && m1.dateEtat > m.dateEtat) alertes.push(`M-1 (« ${m1.libelle} », ${jour(m1)}) est plus récente que M (« ${m.libelle} », ${jour(m)}) : les écarts se liraient à l'envers.`);
  if (m && m1 && m.dateEtat !== null && m.dateEtat === m1.dateEtat) alertes.push(`M et M-1 portent la même date d'état (${jour(m)}).`);
  return alertes;
}

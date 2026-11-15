// Contrats d'Analyse planning : l'étude (ce que l'application enregistre), ses versions, ses paramètres, ses séances 2MLA. Les résultats des calculs sont typés par leur module (analyse/calcul).
import type { DocumentMP, Instant, PlanningLu } from "../types";

// ─────────────────────────────────────────────────────────────── Versions du planning

/** Un planning lu, à sa date d'état. */
export interface VersionPlanning {
  id: string;
  /** Nom court montré à l'écran : « Octobre 2026 », modifiable. */
  libelle: string;
  /** Date d'état : lue dans le fichier, corrigeable ; null tant qu'elle manque. */
  dateEtat: Instant | null;
  /** Horodatage de l'ajout à l'étude. */
  ajoutee: Instant;
  planning: PlanningLu;
  /** Date de dernière modification du fichier source (File.lastModified), quand le navigateur la donne (SA-47) ; absente des études enregistrées avant. */
  fichierModifie?: Instant;
}

// ─────────────────────────────────────────────────────────────── Paramètres

export type GroupeParametre = "dcma" | "aace" | "ecarts" | "chemins" | "2mla";
/** Définition d'un paramètre réglable : l'écran Paramètres se construit sur cette liste (analyse/calcul/parametres.ts). */
export interface DefinitionParametre {
  cle: string;
  groupe: GroupeParametre;
  libelle: string;
  /** « % », « j », « ratio », « points »… */
  unite: string;
  defaut: number;
  min?: number;
  max?: number;
  /** À quoi sert le paramètre : indicateur visé, pénalité. */
  note: string;
}
/** Valeurs des paramètres, par clé ; une clé absente vaut sa valeur par défaut. */
export type Parametres = Record<string, number>;

export interface Projet { nom: string; responsable: string }

// ─────────────────────────────────────────────────────────────── 2MLA

export type Reponse = "oui" | "non" | "na";
export type Periode = "1" | "2" | "1,2";
export type Criticite = "critique" | "sous-critique" | "pas-critique";
export type Voyant = "donnees" | "preparation" | "participation" | "revue" | "compteRendu";
export type CouleurVoyant = "vert" | "jaune" | "rouge";

/** Cause de retard de la liste de l'étude. */
export interface Cause { code: string; description: string }

/** Date de la tâche dont un jugement rend compte. */
export type DateJugee = "debut" | "fin";
/** Pourquoi une date n'est pas jugée : tâche absente de la version précédente, date absente de la version précédente, planning revu sans dates réelles ; « sansReel » : pas de date réelle, la date n'est pas tenue. */
export type RaisonJugement = "tacheAbsente" | "dateAbsente" | "sansReelles" | "sansReel";

/** Ce qui fonde le jugement d'une date de la tâche (R-adherence, R-robustesse). */
export interface JugementDate {
  date: DateJugee;
  /** Date prévue à la version précédente ; null : absente. */
  reference: Instant | null;
  /** Date réelle de M (adhérence) ou date prévue de M (robustesse) ; null : pas de date réelle. */
  comparee: Instant | null;
  /** Jours ouvrés de la référence à la date comparée, positif en retard ; null si l'une manque. */
  ecart: number | null;
  /** Tenue (adhérence) ou maintenue (robustesse) ; null : pas de jugement, `raison` dit pourquoi. */
  tenue: boolean | null;
  raison: RaisonJugement | null;
}

/** Jugements d'une ligne de la revue, une entrée par date de la période, et la tolérance appliquée en jours ouvrés. */
export interface JugementsRevue { tolerance: number; adherence: JugementDate[]; robustesse: JugementDate[] }

/** Avancement de la tâche dans la version revue. */
export interface RealiseRevue { avancement: number | null; debutReel: Instant | null; finReel: Instant | null }

/** Une tâche de la revue d'une séance : ce que le planning donnait à la séance, ce que l'outil propose, ce qui est saisi. */
export interface LigneRevue {
  cle: string;
  periode: Periode;
  nom: string;
  wbs: string;
  debut: Instant | null;
  fin: Instant | null;
  /** Réponses proposées par l'outil (R-adherence, R-robustesse) ; null : pas de proposition (hors période, ou version précédente absente). */
  propose: { adherence: Reponse | null; robustesse: Reponse | null };
  /** Réponses retenues : saisies, ou reprises de la proposition ; null : à renseigner. */
  adherence: Reponse | null;
  robustesse: Reponse | null;
  cause: string | null;
  reprevisionDebut: Instant | null;
  reprevisionFin: Instant | null;
  commentaire: string;
  /** Commentaire de la séance précédente pour cette tâche. */
  commentairePrecedent: string;
  /** Champs repris de la séance précédente (R-saisie) : « reprevisionDebut », « reprevisionFin », « commentaire ». */
  repris: string[];
  criticite: Criticite | null;
  /** Tâche passée en revue pendant la réunion. */
  revue: boolean;
  /** Ce qui fonde les réponses proposées ; absent des séances calculées avant le 25/11/2026. */
  jugements?: JugementsRevue;
  /** Avancement de la tâche dans la version revue ; absent des séances calculées avant le 25/11/2026. */
  realise?: RealiseRevue;
  /** R-nouvelle-2mla : tâche absente de la version précédente de la séance, hors des taux ; absent : tâche connue, ou séance sans version précédente. */
  nouvelle?: boolean;
  /** R-fait : tâche déclarée achevée (true) ou non achevée (false) par le titulaire ; absent : rien de déclaré. */
  fait?: boolean;
}

export interface FicheSynthese {
  perimetre: string;
  participants: string;
  priorites: string;
  difficultes: string;
  succes: string;
  jalonsCles: string;
  /** Couleur posée à la main ; null : celle que l'outil déduit, ou aucune. */
  voyants: Record<Voyant, CouleurVoyant | null>;
  /** Dates de transmission du support et du compte rendu, pour les voyants Préparation et Compte rendu. */
  supportTransmis: Instant | null;
  compteRenduTransmis: Instant | null;
}

export interface Seance2MLA {
  id: string;
  /** Date de la réunion. */
  date: Instant;
  /** Date de la réunion précédente : début de la période 1. */
  precedente: Instant;
  /** Fin de la période 2. */
  horizon: Instant;
  /** Version du planning revue, et version de la séance précédente (base des propositions). */
  version: string;
  versionPrecedente: string | null;
  /** Périmètre : branche du WBS retenue ; null : tout le planning. */
  perimetre: string | null;
  lignes: LigneRevue[];
  fiche: FicheSynthese;
}

// ─────────────────────────────────────────────────────────────── Gantt, historique, rapport, journal

/** Gantt gardé : le document Master plan d'un chemin (ou de plusieurs, après fusion). */
export interface GanttGarde {
  id: string;
  nom: string;
  /** Cibles dont il dessine le chemin : une seule, sauf fusion. */
  cibles: string[];
  cree: Instant;
  doc: DocumentMP;
}

/** Une ligne par couple de versions analysé (R-historique). */
export interface LigneHistorique {
  m: string;
  m1: string | null;
  periode: string;
  calculee: Instant;
  /** Valeurs par clé d'indicateur ; null : non mesuré. */
  valeurs: Record<string, number | null>;
}

/** Zones de saisie du rapport, gardées d'une analyse à l'autre. */
export interface SaisiesRapport {
  risques: string;
  actionsCorrectives: string;
  decisions: [string, string, string];
  actionsEngagees: string;
  prochaineRevue: string;
  /** Logos de l'en-tête du rapport, à gauche (projet) et à droite : image PNG, JPG ou SVG en URL de données ; absent : emplacement vide, non imprimé. */
  logoGauche?: string;
  logoDroite?: string;
}

export interface LigneJournal { quand: Instant; phase: string; millisecondes: number; lignes: number | null }

// ─────────────────────────────────────────────────────────────── Étude

export interface Etude {
  version: 1;
  id: string;
  titre: string;
  cree: Instant;
  modifie: Instant;
  projet: Projet;
  versions: VersionPlanning[];
  /** Version analysée et version de comparaison : identifiants de `versions`. */
  m: string | null;
  m1: string | null;
  parametres: Parametres;
  /** Clé de la tâche cible des chemins et du Gantt. */
  cible: string | null;
  /** Cibles de la génération en série. */
  cibles: string[];
  /** Clés des tâches marquées provision. */
  provisions: string[];
  gantts: GanttGarde[];
  causes: Cause[];
  /** Jauge du Pareto des causes, en occurrences. */
  jauge: number;
  seances: Seance2MLA[];
  rapport: SaisiesRapport;
  journal: LigneJournal[];
  /** R-colonnes-2mla : colonnes ajoutées à la revue et au fichier de préparation, identifiants de `colonnesDisponibles` dans l'ordre d'affichage ; absent : COLONNES_DEFAUT_2MLA. */
  colonnes2mla?: string[];
}

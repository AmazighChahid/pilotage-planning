// Modèle de l'étude : opérations pures (elles rendent une nouvelle étude sans modifier l'ancienne) et contrôles de lecture ; seule porte d'entrée de la session et des écrans.

// Étude et versions
export {
  TITRE_NOUVELLE_ETUDE,
  PLAFOND_JOURNAL,
  creerEtude, // (titre = "Nouvelle étude"): Etude
  versionDe, // (etude, id: string): VersionPlanning
  trierVersions, // (versions: VersionPlanning[]): VersionPlanning[]
  versionsParDefaut, // (versions: VersionPlanning[]): { m: string | null; m1: string | null }
  libelleVersion, // (dateEtat: Instant | null, fichier: string, pris: string[]): string
  dateEtatLue, // (planning: PlanningLu): Instant | null
  ajouterVersion, // (etude, planning: PlanningLu, ajoutee = Date.now(), fichierModifie: Instant | null = null): Etude
  remplacerVersion, // (etude, id: string, planning: PlanningLu, fichierModifie: Instant | null = null): Etude
  retirerVersion, // (etude, id: string): Etude
  choisirVersions, // (etude, m: string, m1: string | null): Etude
  corrigerDateEtat, // (etude, id: string, dateEtat: Instant | null): Etude
  renommerVersion, // (etude, id: string, libelle: string): Etude
  renommerEtude, // (etude, titre: string): Etude
  modifierProjet, // (etude, projet: Partial<Projet>): Etude
  modifierParametre, // (etude, cle: string, valeur: number | null): Etude
  rendreParDefaut, // (etude, groupe?: GroupeParametre): Etude
  choisirCible, // (etude, cible: string | null): Etude
  journaliser, // (etude, ligne: LigneJournal): Etude
} from "./etude";

// Contrôles de lecture (A05)
export type { Controles } from "./controles";
export {
  alertesDeVersion, // (version: VersionPlanning): string[]
  empreinte, // (planning: PlanningLu): string
  controlerLecture, // (planning: PlanningLu, etude: Etude | null): Controles
  controlerVersions, // (m: VersionPlanning | null, m1: VersionPlanning | null): string[]
  clesSansCorrespondance, // (m: VersionPlanning | null, m1: VersionPlanning | null): string | null
  PART_CLES_COMMUNES,
} from "./controles";

// Lot F — séances 2MLA, causes, jauge (A52 à A57, A60, A63) ; liste des cibles (A35)
export * from "./seances";
export * from "./cibles";

// Lot C — provisions et Gantt gardés (A42, A47)
export * from "./gantts";

// Lot E — saisies du rapport A4, nom du PDF (A64, A65)
export * from "./rapport";

// Types du lecteur .mpp repris de mpp-viewer (JavaScript) : ce qu'en lit l'adaptateur mpp.ts.
import type * as CFB from "cfb";

/** Date sans fuseau, écrite « AAAA-MM-JJTHH:MM » (secondes seulement si non nulles). */
export type DateMpp = string;
/** Durée dans son unité : DAYS, HOURS, MINUTES, WEEKS, MONTHS, ELAPSED_*, PERCENT. */
export interface DureeMpp { value: number; units: string }
export interface ChampPersoMpp { field: string; value: string | number | boolean | DureeMpp }

export interface TacheMpp {
  uid: number;
  id: number | null;
  name: string | null;
  outlineLevel: number | null;
  outlineNumber: string | null;
  wbs: string | null;
  start: DateMpp | null;
  finish: DateMpp | null;
  percentComplete: number | null;
  work: DureeMpp | null;
  summary: boolean;
  milestone: boolean;
  null: boolean;
  parentUid: number | null;
  predecessors: { uid: number; type: "FINISH_FINISH" | "FINISH_START" | "START_FINISH" | "START_START"; lag: DureeMpp | null }[];
  customFields: ChampPersoMpp[];
  actualStart: DateMpp | null;
  actualFinish: DateMpp | null;
  baselineStart: DateMpp | null;
  baselineFinish: DateMpp | null;
  deadline: DateMpp | null;
  /** Notes en RTF. */
  notes: string | null;
  cost: number | null;
  /** 0 dès que possible … 7 fin au plus tard le (ordre de ConstraintType de MPXJ). */
  constraintType: number;
  /** Durée prévue : calculée par Project, ou saisie pour une tâche planifiée à la main. */
  duration: DureeMpp | null;
  /** Marge libre enregistrée par Project ; il n'enregistre pas la marge totale. */
  freeSlack: DureeMpp | null;
  constraintDate: DateMpp | null;
  earlyStart: DateMpp | null;
  earlyFinish: DateMpp | null;
  lateStart: DateMpp | null;
  lateFinish: DateMpp | null;
  /** Faux : tâche inactive (Project 2010 et suivants). */
  active: boolean;
}

export interface ModeleMpp {
  format: string;
  applicationName: string | null;
  project: { title: string | null; start: DateMpp | null; finish: DateMpp | null; statusDate: DateMpp | null };
  tasks: TacheMpp[];
  resources: { uid: number; name: string | null }[];
  assignments: { taskUid: number; resourceUid: number | null }[];
  /** Alias des champs personnalisés, par classe puis par nom interne (TEXT1…). */
  customFieldNames: { task: Record<string, string> };
  /** `startMinutes`, `endMinutes` : début et fin de la journée de travail, en minutes depuis minuit ; 0 si le fichier ne les donne pas. */
  calendar: { minutesPerDay: number; minutesPerWeek: number; daysPerMonth: number; startMinutes: number; endMinutes: number };
  /** Champs de tâche rencontrés avec un renvoi vers une liste de valeurs dont l'entrée est introuvable : laissés vides. */
  lookupFields: string[];
}

/** Entrée d'une liste de valeurs ou d'un code hiérarchique (TBkndOutlCode). */
export interface EntreeListeMpp { uniqueId: number; guid: string | null; parentUniqueId: number; kind: "string" | "number" | "date" | "duration"; value: string | number | DureeMpp | null }

/** Ouverture du fichier : ce qu'en lisent les essais, les entrées des listes de valeurs. */
export function openProject(bytes: Uint8Array, cfb: typeof CFB): { valueLists: { byUniqueId: Map<number, EntreeListeMpp> } };

export function readMpp(bytes: Uint8Array, cfb: typeof CFB, options?: { propertiesOnly?: boolean }): ModeleMpp;

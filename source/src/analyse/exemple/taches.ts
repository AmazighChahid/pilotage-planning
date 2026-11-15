// Tâches de l'étude d'exemple : un projet fabriqué (extension d'un atelier), sur trois niveaux, décrit par ses durées et ses liens ; les dates sont calculées par exemple/index.ts. Aucune donnée réelle.
import type { TypeLien } from "../../types";

/** Prédécesseur : N° unique, type (FD par défaut), décalage en jours ouvrés (0 par défaut). */
export type LienExemple = [de: number, type?: TypeLien, decalage?: number];

/** Ce qui peut différer d'une version à l'autre. */
export interface VarianteExemple {
  duree?: number;
  liens?: LienExemple[];
  contrainte?: [type: string, date: string];
  /** Avancement déclaré, à la place de l'avancement déduit de la date d'état (tâche due non achevée). */
  avancement?: number;
  /** Notes de la tâche (SA-24). */
  notes?: string;
}

export interface TacheExemple extends VarianteExemple {
  /** N° unique. */
  n: number;
  nom: string;
  niveau: 1 | 2 | 3;
  /** Durée en jours ouvrés ; 0 : jalon ; absente : récapitulative. */
  duree?: number;
  ressources?: string;
  /** Activité de niveau d'effort : elle court du début de la première tâche à la fin de la seconde. */
  loe?: [de: number, a: number];
  /** Tâche supprimée dans M (« m1 » : présente en août et en M-1) ou nouvelle dans M (« m » : présente en M et en novembre). */
  seulement?: "m" | "m1";
  /** Ce que la version M change. */
  m?: VarianteExemple;
  /** Ce que la version M-1 change. */
  m1?: VarianteExemple;
  /** Ce que la version d'août change, par rapport à la tâche de base. */
  aout?: VarianteExemple;
  /** Ce que la version de novembre change, par rapport à M. */
  nov?: VarianteExemple;
}

export const TITRE_EXEMPLE = "Extension de l'atelier de montage";
/** Lundi du premier jour du projet. */
export const ORIGINE_EXEMPLE = "2026-01-05";
export const DATE_ETAT_AOUT = "2026-08-31T17:00";
export const DATE_ETAT_M1 = "2026-09-30T17:00";
export const DATE_ETAT_M = "2026-10-30T17:00";
export const DATE_ETAT_NOV = "2026-11-30T17:00";

const BE = "Bureau d'études", ACHATS = "Service achats", GC = "Entreprise de génie civil", LOTS = "Entreprise des lots techniques", FOURNISSEUR = "Équipementier", EXPLOITANT = "Exploitant", PROJET = "Chef de projet";

export const TACHES_EXEMPLE: TacheExemple[] = [
  { n: 1, nom: "Études", niveau: 1 },
  { n: 2, nom: "Avant-projet", niveau: 2 },
  { n: 3, nom: "Lancement du projet", niveau: 3, duree: 0 },
  { n: 4, nom: "Recueil des besoins", niveau: 3, duree: 10, liens: [[3]], ressources: PROJET },
  { n: 5, nom: "Études d'avant-projet", niveau: 3, duree: 20, liens: [[4]], ressources: BE },
  { n: 6, nom: "Estimation budgétaire", niveau: 3, duree: 5, liens: [[5]], ressources: BE },
  { n: 7, nom: "Validation de l'avant-projet", niveau: 3, duree: 0, liens: [[6]] },
  { n: 8, nom: "Études de détail", niveau: 2 },
  { n: 9, nom: "Études de sol", niveau: 3, duree: 10, liens: [[7]], ressources: BE },
  { n: 10, nom: "Plans de génie civil", niveau: 3, duree: 25, liens: [[7], [9, "DD", 5]], ressources: BE },
  { n: 11, nom: "Plans des réseaux", niveau: 3, duree: 20, liens: [[10, "DD", 5]], ressources: BE },
  { n: 12, nom: "Spécification des équipements", niveau: 3, duree: 15, liens: [[7]], ressources: BE },
  { n: 13, nom: "Dossier d'autorisation", niveau: 3, duree: 30, liens: [[10]], contrainte: ["Début au plus tôt le", "2026-04-13"], ressources: PROJET },
  { n: 14, nom: "Revue de conception", niveau: 3, duree: 0, liens: [[10], [11], [12]] },
  { n: 15, nom: "Achats", niveau: 1 },
  { n: 16, nom: "Consultation", niveau: 2 },
  { n: 17, nom: "Dossier de consultation", niveau: 3, duree: 10, liens: [[14]], ressources: ACHATS },
  { n: 18, nom: "Consultation des entreprises", niveau: 3, duree: 20, liens: [[17]], ressources: ACHATS },
  { n: 19, nom: "Analyse des offres", niveau: 3, duree: 10, liens: [[18]], ressources: ACHATS },
  { n: 20, nom: "Passation des marchés", niveau: 3, duree: 0, liens: [[19]] },
  { n: 21, nom: "Approvisionnements", niveau: 2 },
  { n: 22, nom: "Commande des équipements à long délai", niveau: 3, duree: 5, liens: [[12], [20]], ressources: ACHATS },
  { n: 23, nom: "Fabrication des équipements", niveau: 3, duree: 90, liens: [[22]], ressources: FOURNISSEUR, m: { duree: 100 }, aout: { duree: 85 } },
  { n: 24, nom: "Contrôle en usine", niveau: 3, duree: 5, liens: [[23, "FF"]], ressources: BE },
  { n: 63, nom: "Recette en usine des automates", niveau: 3, duree: 3, liens: [[23]], ressources: FOURNISSEUR, seulement: "m", avancement: 50 },
  { n: 25, nom: "Livraison sur site", niveau: 3, duree: 5, liens: [[23, "FD", 2], [24]], ressources: FOURNISSEUR, m: { liens: [[23, "FD", 2], [24], [63]] }, nov: { duree: 4 } },
  { n: 26, nom: "Équipements livrés", niveau: 3, duree: 0, liens: [[25]], contrainte: ["Fin au plus tard le", "2026-10-23"] },
  { n: 27, nom: "Travaux", niveau: 1 },
  { n: 28, nom: "Génie civil", niveau: 2 },
  { n: 29, nom: "Installation de chantier", niveau: 3, duree: 5, liens: [[20], [13]], ressources: GC },
  { n: 30, nom: "Terrassements", niveau: 3, duree: 15, liens: [[29]], ressources: GC },
  { n: 31, nom: "Fondations", niveau: 3, duree: 15, liens: [[30]], ressources: GC },
  { n: 32, nom: "Dallage", niveau: 3, duree: 10, liens: [[31, "FD", 5]], ressources: GC },
  { n: 33, nom: "Charpente métallique", niveau: 3, duree: 20, liens: [[32, "FD", -3]], ressources: GC },
  { n: 34, nom: "Couverture et bardage", niveau: 3, duree: 20, liens: [[33]], ressources: GC, m1: { avancement: 90 }, aout: { duree: 15 } },
  { n: 61, nom: "Reprise d'étanchéité de la couverture", niveau: 3, duree: 8, liens: [[34]], ressources: GC, seulement: "m" },
  { n: 35, nom: "Clos couvert", niveau: 3, duree: 0, liens: [[34]] },
  { n: 36, nom: "Voiries et abords", niveau: 3, duree: 15, contrainte: ["Début au plus tôt le", "2026-11-02"], nov: { duree: 20 } },
  { n: 37, nom: "Réseaux et équipements", niveau: 2 },
  { n: 38, nom: "Réseaux électriques", niveau: 3, duree: 20, liens: [[35]], ressources: LOTS, m: { duree: 15 } },
  { n: 39, nom: "Réseaux de fluides", niveau: 3, duree: 20, liens: [[35]], ressources: LOTS, m: { duree: 25 } },
  { n: 59, nom: "Option : pont roulant", niveau: 3, duree: 20, liens: [[35]], ressources: LOTS, seulement: "m1" },
  { n: 40, nom: "Montage des équipements", niveau: 3, duree: 25, liens: [[26], [35]], ressources: FOURNISSEUR, notes: "Montage par l'équipe du fournisseur ; levage avec le pont de l'atelier.", m: { notes: "Montage par l'équipe du fournisseur ; livraison décalée, levage reprogrammé avec une grue mobile." }, nov: { duree: 30 } },
  { n: 41, nom: "Raccordements", niveau: 3, duree: 15, liens: [[40], [38], [39]], ressources: LOTS },
  { n: 60, nom: "Nettoyage intermédiaire", niveau: 3, duree: 3, liens: [[41]], ressources: GC, seulement: "m1" },
  { n: 42, nom: "Peinture et finitions", niveau: 3, duree: 10, liens: [[34]], ressources: LOTS, m: { liens: [[34], [61]] } },
  { n: 43, nom: "Fin de montage", niveau: 3, duree: 0, liens: [[41]] },
  { n: 44, nom: "Suivi de chantier", niveau: 2 },
  { n: 45, nom: "Pilotage du chantier", niveau: 3, loe: [29, 43], ressources: PROJET },
  { n: 46, nom: "Essais et réception", niveau: 1 },
  { n: 47, nom: "Essais", niveau: 2 },
  { n: 48, nom: "Essais à vide", niveau: 3, duree: 10, liens: [[43]], ressources: FOURNISSEUR },
  { n: 49, nom: "Essais en charge", niveau: 3, duree: 10, liens: [[48]], ressources: FOURNISSEUR },
  { n: 50, nom: "Formation des opérateurs", niveau: 3, duree: 5, liens: [[48], [52, "DF"]], ressources: EXPLOITANT },
  { n: 62, nom: "Formation à la maintenance", niveau: 3, duree: 3, liens: [[50]], ressources: EXPLOITANT, seulement: "m" },
  { n: 51, nom: "Dossier des ouvrages exécutés", niveau: 3, duree: 15, liens: [[41, "FF", 5]], ressources: BE },
  { n: 52, nom: "Mise en service", niveau: 3, duree: 0, liens: [[49]] },
  { n: 53, nom: "Réception", niveau: 2 },
  { n: 54, nom: "Opérations préalables à la réception", niveau: 3, duree: 5, liens: [[52], [51], [36]], ressources: PROJET },
  { n: 55, nom: "Réception des ouvrages", niveau: 3, duree: 0, liens: [[54]], contrainte: ["Doit finir le", "2027-01-22"], m: { contrainte: ["Doit finir le", "2027-01-29"] } },
  { n: 56, nom: "Levée des réserves", niveau: 3, duree: 20, liens: [[55]], ressources: GC },
  { n: 57, nom: "Provision pour aléas", niveau: 3, duree: 15, liens: [[56]], ressources: PROJET },
  { n: 58, nom: "Fin de projet", niveau: 3, duree: 0, liens: [[57]] },
];

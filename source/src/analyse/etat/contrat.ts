// Contrat de la session de l'étude, lu par le cadre, les écrans et la palette.
import type { NomIcone } from "../../ui";
import type { Etude, Parametres, VersionPlanning } from "../types";

/** Écrans de l'application : l'accueil (sans étude), puis les entrées du rail. */
export type Ecran = "accueil" | "plannings" | "synthese" | "qualite" | "ecarts" | "chemins" | "gantt" | "2mla" | "rapport" | "parametres";

export interface Session {
  ecran: Ecran;
  /** Ce que l'écran d'arrivée doit montrer (clé d'un indicateur, onglet, clé d'une tâche…), donné à `aller` ; null : rien de demandé. */
  demande: string | null;
  /** Étude ouverte ; null à l'accueil. */
  etude: Etude | null;
  /** Version analysée et version de comparaison, résolues depuis `etude.m` et `etude.m1` ; null : non choisie. */
  m: VersionPlanning | null;
  m1: VersionPlanning | null;
  /** Nom du fichier de l'étude ; null tant qu'elle n'a pas été enregistrée. */
  fichier: string | null;
  enregistrement: "propre" | "modifie" | "enCours";
  peutAnnuler: boolean;
  peutRetablir: boolean;
  /** Clé de la tâche ouverte dans le tiroir ; null : tiroir fermé. */
  tache: string | null;
  palette: boolean;
}

export interface Actions {
  /** Toute modification de l'étude passe par ici : un pas d'annulation, étude marquée modifiée. `geste` : clé d'un geste continu (saisie d'un champ) dont les modifications successives ne font qu'un pas. */
  modifier(maj: (etude: Etude) => Etude, geste?: string): void;
  /** Écrit dans l'étude ce que l'outil tient lui-même (le journal) : sans pas d'annulation, et gardé quand on annule ou rétablit. */
  consigner(maj: (etude: Etude) => Etude): void;
  annuler(): void;
  retablir(): void;
  /** Change d'écran, par une transition de vue ; `demande` est remise à l'écran d'arrivée (`Session.demande`). */
  aller(ecran: Ecran, demande?: string): void;
  /** Ouvre une étude sur l'écran donné (les plannings par défaut) ; l'historique et les résultats dérivés repartent de zéro. */
  ouvrirEtude(etude: Etude, fichier: string | null, ecran?: Ecran): void;
  /** Retour à l'accueil. */
  fermerEtude(): void;
  /** Après une écriture réussie de l'étude. */
  marquerEnregistre(fichier: string): void;
  marquerEnCours(enCours: boolean): void;
  /** Ouvre la fiche d'une tâche dans le tiroir, par sa clé ; null le ferme. */
  ouvrirTache(cle: string | null): void;
  ouvrirPalette(ouverte: boolean): void;
  /** Étude au moment de l'appel : pour un traitement asynchrone, qui ne peut pas se fier à l'étude de son dernier affichage. */
  etudeCourante(): Etude | null;
}

/** Ce qu'un calcul dérivé reçoit : l'étude et son couple de versions. */
export interface ContexteCalcul {
  etude: Etude;
  m: VersionPlanning | null;
  m1: VersionPlanning | null;
  parametres: Parametres;
}

/** Commande qu'un écran ajoute à la palette (Ctrl+K), sous « Sur cet écran », tant qu'il est affiché. */
export interface CommandeEcran {
  /** Unique sur l'écran. */
  id: string;
  libelle: string;
  /** Précision écrite à droite du libellé. */
  detail?: string;
  /** Mots cherchés en plus du libellé. */
  cles?: string;
  icone: NomIcone;
  /** Raccourci rappelé dans la palette ; l'écran l'écoute lui-même (useRaccourci). */
  raccourci?: string;
  executer(): void;
}

// Contrat de l'état de la session, lu par les écrans, l'éditeur, les panneaux et les commandes.
import type { DocumentMP, Objet, PlanningLu, Scene, Vue } from "../types";

export type Ecran = "accueil" | "assistant" | "editeur";
export type TaillePanneau = "masque" | "tiers" | "plein";
/** Panneau ouvert à droite de la page ; null = aucun. */
export type PanneauDroit = null | "proprietes" | "format" | "objet" | "regles" | "instantanes" | "masques" | "gabarits";
/** Ce qui est choisi sur la page : des éléments (barres, jalons), des objets, un couloir, une entrée de légende ou un lien tracé à la main. */
export interface Selection { genre: "element" | "objet" | "couloir" | "legende" | "lien" | null; ids: string[] }
/** Outil de pose : un type d'objet, ou le lien tracé à la main. */
export type Pose = Objet["type"] | "lien";
export const SELECTION_VIDE: Selection = { genre: null, ids: [] };

/** Plannings lus, en attente d'une décision : assistant de création, ou mise à jour à valider sur l'écran des changements. */
export interface Attente { mode: "creation" | "miseAJour"; plannings: { fichier: string; planning: PlanningLu; source: string | null }[] }

export interface Session {
  ecran: Ecran;
  doc: DocumentMP | null;
  /** Dérivés du document, recalculés à chaque modification ; null sans document. */
  vue: Vue | null;
  scene: Scene | null;
  selection: Selection;
  /** Panneau d'affectation des tâches : masqué, sur un tiers de l'écran, ou en plein écran. */
  affectation: TaillePanneau;
  /** Source montrée dans le panneau d'affectation ; null = la première. */
  sourceAffectation: string | null;
  panneau: PanneauDroit;
  /** Onglet demandé à l'ouverture du panneau de droite (propriétés : « filtre », « couleurs »…) ; null = celui que le panneau montrait. */
  onglet: string | null;
  /** Outil en cours sur la page : type d'objet à poser, ou « lien » à tracer d'un élément à un autre ; null hors pose. */
  pose: Pose | null;
  /** Échelle d'affichage de la page ; "ajuste" = à la largeur du canevas. */
  zoom: number | "ajuste";
  /** Nom du fichier du document ; null tant qu'il n'a pas été enregistré. */
  fichier: string | null;
  enregistrement: "propre" | "modifie" | "enCours";
  peutAnnuler: boolean;
  peutRetablir: boolean;
  palette: boolean;
  attente: Attente | null;
}

export interface Actions {
  /** Toute modification du document passe par ici : un pas d'annulation, document marqué modifié, vue et scène recalculées. `geste` : clé d'un geste continu (glisser, saisie) dont les modifications successives ne font qu'un pas. */
  modifier(maj: (doc: DocumentMP) => DocumentMP, geste?: string): void;
  annuler(): void;
  retablir(): void;
  choisir(selection: Selection): void;
  aller(ecran: Ecran): void;
  /** Ouvre un document dans l'éditeur ; l'historique repart de zéro. */
  ouvrirDocument(doc: DocumentMP, fichier: string | null): void;
  /** Retour à l'accueil. */
  fermerDocument(): void;
  /** Après une écriture réussie du document. */
  marquerEnregistre(fichier: string): void;
  marquerEnCours(enCours: boolean): void;
  reglerAffectation(taille: TaillePanneau, source?: string | null): void;
  ouvrirPanneau(panneau: PanneauDroit, onglet?: string): void;
  poser(type: Pose | null): void;
  zoomer(zoom: number | "ajuste"): void;
  ouvrirPalette(ouverte: boolean): void;
  attendre(attente: Attente | null): void;
}

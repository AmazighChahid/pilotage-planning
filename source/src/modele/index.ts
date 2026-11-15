// Modèle du document : opérations pures (elles rendent un nouveau document sans modifier l'ancien), dates, champs, gabarits.

// Dates (R-dates-flottantes)
export {
  lireIso, // (texte: string): Instant | null
  enIso, // (instant: Instant, heure = false): string
  depuisDate, // (date: Date): Instant
  debutJour, // (instant: Instant): Instant
  ajouterJours, // (instant: Instant, jours: number): Instant
  ecartJours, // (de: Instant, a: Instant): number
  dureeJours, // (debut: Instant, fin: Instant): number
  formater, // (instant: Instant, modele: string, exercice = 1): string
  debutPeriode, // (instant: Instant, unite: UniteAxe, exercice = 1): Instant
  debutMois, // (instant: Instant): Instant
  tranches, // (debut: Instant, fin: Instant, unite: UniteAxe, exercice = 1): { debut: Instant; fin: Instant }[]
} from "./dates";

// Champs et conditions
export type { Fiche, ContexteFiche } from "./champs";
export {
  typeDe, // (champ: string, champs: ChampSource[]): TypeChamp
  titreDe, // (champ: string, champs: ChampSource[]): string
  champsDisponibles, // (champs: ChampSource[]): ChampSource[]
  fiche, // (tache: TacheLue, contexte?: ContexteFiche): Fiche
  valeurDe, // (tache: TacheLue, champ: string, contexte?: ContexteFiche): Valeur
  estVrai, // (valeur: Valeur): boolean
  afficherValeur, // (valeur: Valeur, type: TypeChamp): string
  evaluer, // (condition: Condition, champs: Fiche, dateEtat: Instant | null): boolean
  repond, // (filtre: Filtre, champs: Fiche, dateEtat: Instant | null): boolean
} from "./champs";

// Document et plannings
export {
  creerDocument, // (titre: string, gabarit: Gabarit): DocumentMP
  ajouterSource, // (doc, planning: PlanningLu, options: { nom; selection; correspondance; date }): DocumentMP
  retirerSource, // (doc, source: string): DocumentMP
  renommerSource, // (doc, source: string, nom: string): DocumentMP
  ordonnerSources, // (doc, ids: string[]): DocumentMP
  changerSelection, // (doc, source: string, selection: Selection): DocumentMP
} from "./document";

// Sélection (R-selection)
export {
  retenues, // (planning: PlanningFige, selection: Selection, source: string, dateEtat: Instant | null): TacheLue[]
  appliquerSelection, // (doc, source: string): DocumentMP
} from "./selection";

// Affectation (R-couverture)
export {
  creerPhase, // (doc, source: string, nom: string, genre: "tache" | "jalon" = "tache", valeurs?: ValeursSaisies): DocumentMP ; avec valeurs : phase ou jalon saisi
  saisirValeurs, // (doc, element: string, valeurs: ValeursSaisies): DocumentMP ; instantané affiché
  tachesElement, // (e: Element, inst: Instantane, index: Map<string, TacheLue>): TacheLue[] ; saisi : sa tâche faite de ses valeurs
  lier, // (doc, element: string, cle: string): DocumentMP
  delier, // (doc, element: string, cle: string): DocumentMP
  renommerElement, // (doc, element: string, nom: string | null, court?: string | null): DocumentMP
  supprimerElement, // (doc, element: string): DocumentMP ; un automatique va dans Source.retirees
  retablirElement, // (doc, source: string, cle: string): DocumentMP
  changerNature, // (doc, element: string, nature: string | null): DocumentMP
  libelleCourt, // (nom: string): string
  liaisons, // (elements: Element[]): Map<string, Element[]>
  proprietaire, // (cle: string, liees: Map<string, Element[]>, index: Map<string, TacheLue>): Element | null
  couverture, // (doc, source: string): Record<string, string | null>
} from "./affectation";

// Instantanés (R-mise-a-jour, R-tache-disparue)
export type { Changements, ChangementsSource, TacheChangee, DateChangee } from "./instantanes";
export {
  changements, // (doc, plannings: Record<string, PlanningLu>): Changements
  mettreAJour, // (doc, plannings: Record<string, PlanningLu>, options: { mode: "nouveau" | "remplacer"; date: Instant; libelle: string }): DocumentMP
  supprimerInstantane, // (doc, id: string): DocumentMP
  renommerInstantane, // (doc, id: string, libelle: string): DocumentMP
  changerDateInstantane, // (doc, id: string, date: Instant): DocumentMP
  afficherInstantane, // (doc, id: string): DocumentMP
} from "./instantanes";

// Graphique : propriétés, règles, retouches, objets, liens, légende, couloirs
export type { ProprieteRetouche } from "./graphique";
export {
  modifierGraphique, // (doc, correctif: Partial<Graphique>): DocumentMP
  regleVide, // (nom: string): Omit<Regle, "id">
  ajouterRegle, // (doc, regle: Omit<Regle, "id">): DocumentMP
  modifierRegle, // (doc, id: string, correctif: Partial<Omit<Regle, "id">>): DocumentMP
  supprimerRegle, // (doc, id: string): DocumentMP
  deplacerRegle, // (doc, id: string, rang: number): DocumentMP
  retoucher, // (doc, element: string, retouches: Retouches): DocumentMP
  rendreAuxReglages, // (doc, element: string, propriete?: ProprieteRetouche): DocumentMP
  ajouterObjet, // (doc, objet: Omit<Objet, "id">): DocumentMP
  modifierObjet, // (doc, id: string, correctif: Partial<Omit<Objet, "id">>): DocumentMP
  supprimerObjet, // (doc, id: string): DocumentMP
  ajouterLien, // (doc, lien: Omit<LienManuel, "id">): DocumentMP
  supprimerLien, // (doc, id: string): DocumentMP
  modifierLegende, // (doc, correctif: Partial<Graphique["legende"]>): DocumentMP
  nommerEntreeLegende, // (doc, cle: string, texte: string | null): DocumentMP
  masquerEntreeLegende, // (doc, cle: string, masquee: boolean): DocumentMP
  ajouterNature, // (doc, nature: Omit<Nature, "id">): DocumentMP
  modifierNature, // (doc, id: string, correctif: Partial<Omit<Nature, "id">>): DocumentMP
  supprimerNature, // (doc, id: string): DocumentMP ; ses éléments passent sans nature
  nommerCouloir, // (doc, cle: string, nom: string | null): DocumentMP
  ordonnerCouloirs, // (doc, niveau: number, cles: string[]): DocumentMP ; premier niveau par source : range les sources
} from "./graphique";

// Gabarits
export {
  COULEURS, // couleurs par défaut
  PALETTE, // palette de couleurPar
  POLICE, // police de la page
  NATURES, // Nature[] : natures par défaut, dans l'ordre de la légende
  natureProposee, // (nom: string, natures: Nature[]): string | null
  GABARITS, // Gabarit[] : huit gabarits intégrés, le premier est le défaut
  styleParDefaut, // (): Style
  enGabarit, // (doc, nom: string, description: string): Gabarit
} from "./gabarits";

// Outils
export {
  nouvelId, // (prefixe: string, existants: Iterable<string>): string
  indexer, // (taches: TacheLue[]): Map<string, TacheLue>
  figer, // (planning: PlanningLu): PlanningFige
  planningDe, // (doc, source: string, instantane = doc.courant): PlanningFige | null
} from "./outils";

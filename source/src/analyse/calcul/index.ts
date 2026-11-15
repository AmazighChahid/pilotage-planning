// Calculs d'Analyse planning : purs, sans DOM, éprouvés sous Node ; seule porte d'entrée des écrans.

// Jours ouvrés (R-ouvres)
export {
  estOuvre, // (instant: Instant): boolean
  ecartOuvres, // (de: Instant, a: Instant): number
  ajouterOuvres, // (instant: Instant, jours: number): Instant
  dureeOuvres, // (debut: Instant, fin: Instant): number
} from "./ouvres";

// Tâches prêtes pour l'analyse
export type { PlanningAnalyse, Successeur, TacheAnalyse } from "./taches";
export {
  CONTRAINTES_DURES,
  analyser, // (planning: PlanningLu): PlanningAnalyse
} from "./taches";

// Paramètres (R-seuils)
export {
  DEFINITIONS, // DefinitionParametre[]
  valeur, // (parametres: Parametres, cle: string): number
} from "./parametres";

// Lot B — liens (R-entrainement, R-pilotant, R-origine)
export type { DetailPredecesseur, LienAnalyse, Maillon } from "./liens";
export {
  dateEntrainement, // (lien: LienLu, tache: TacheAnalyse, predecesseur: TacheAnalyse): Instant | null
  liensDe, // (pa: PlanningAnalyse, tache: TacheAnalyse): LienAnalyse[]
  enDateContrainte, // (t: TacheAnalyse): boolean
  estJalon, // (t: TacheAnalyse): boolean
  lienAmont, // (pa: PlanningAnalyse, tache: TacheAnalyse): LienAnalyse | null
  chainePilotante, // (pa: PlanningAnalyse, depart: TacheAnalyse): TacheAnalyse[]
  detailPredecesseurs, // (planning: PlanningLu, cle: string): DetailPredecesseur[]
} from "./liens";

// Lot B — chemin d'une cible (R-origine, R-sous-critique)
export type { Chemin, DateContrainte, OptionsChemin, SousCritique, TacheChemin } from "./chemins";
export {
  chemin, // (planning: PlanningLu, cible: string, parametres: Parametres, options?: OptionsChemin): Chemin
} from "./chemins";

// Lot B — évolution du chemin entre M-1 et M (R-ecart-chemin)
export type { BilanEvolution, Divergence, EvolutionChemin, LigneEvolution, RefTache, TacheAncienChemin, TypeEcart, VerdictEvolution } from "./evolution";
export {
  evolutionChemin, // (m: Chemin, m1: Chemin | null): EvolutionChemin
} from "./evolution";

// Lot B — contrôles des liens
export type { CleControleLiens, ControleLiens, TacheControle } from "./controles";
export {
  controlesLiens, // (planning: PlanningLu): ControleLiens[]
} from "./controles";

// Lot B — prédécesseurs complets, logigramme
export type { AreteLogigramme, Logigramme, NoeudLogigramme, PredecesseurAmont, Predecesseurs } from "./predecesseurs";
export {
  predecesseursComplets, // (planning: PlanningLu, cles: string[]): Predecesseurs
  logigramme, // (planning: PlanningLu, cle: string): Logigramme
} from "./predecesseurs";

// Lot B — jalons M / M-1
export type { EcartJalon, JalonChemin } from "./jalons";
export {
  ecartsJalons, // (m: PlanningLu, m1: PlanningLu | null, cles: string[]): EcartJalon[]
  jalonsChemin, // (m: Chemin, m1: Chemin | null): JalonChemin[]
} from "./jalons";

// Lot B — 2MLA (R-fenetre, R-adherence, R-robustesse, R-saisie, R-taux-2mla, R-cause-serie)
export type { BilanSeance, EtatAvancement, EvolutionSeance, FenetreSeance, NonParCause, NonParCriticite, Pareto, PointSuivi, Reprevision, SaisieRevue, TauxSeance } from "./deuxmla";
export {
  fenetreSeance, // (date: Instant, precedente: Instant | null, parametres: Parametres, perimetre?: string | null): FenetreSeance
  periodeTache, // (debut: Instant | null, fin: Instant | null, dates: FenetreSeance): Periode | null
  seance, // (m: PlanningLu, m1: PlanningLu | null, dates: FenetreSeance, precedente: Seance2MLA | null, parametres: Parametres): LigneRevue[]
  etatAvancement, // (r: RealiseRevue): EtatAvancement
  evolutionSeance, // (m: PlanningLu, m1: PlanningLu, dates: FenetreSeance, parametres: Parametres): EvolutionSeance
  trierRevue, // (lignes: LigneRevue[]): LigneRevue[]
  saisirRevue, // (ligne: LigneRevue, saisie: SaisieRevue): LigneRevue
  reprendreSaisies, // (recalculees: LigneRevue[], saisies: LigneRevue[]): LigneRevue[]
  bilanSeance, // (s: Seance2MLA): BilanSeance
  pareto, // (seances: Seance2MLA[], jauge: number, nombre?: number): Pareto
  suiviTaux, // (seances: Seance2MLA[]): PointSuivi[]
  REGLES_VOYANTS, // Record<Voyant, { libelle: string; vert: string; jaune: string; rouge: string }>
  voyantDonnees, // (dateEtat: Instant | null, reunion: Instant): CouleurVoyant | null
  voyantsSeance, // (s: Seance2MLA, dateEtat: Instant | null): Record<Voyant, CouleurVoyant | null>
  reprevisions, // (s: Seance2MLA): Reprevision[]
  CAUSES_DEFAUT, // Cause[]
  ficheVide, // (): FicheSynthese
} from "./deuxmla";

// Évolutions 2MLA — colonnes ajoutées (R-colonnes-2mla)
export type { ColonneRevue } from "./deuxmla";
export {
  COLONNES_DEFAUT_2MLA, // string[] : ["avancement", "terminee"]
  colonnesDisponibles, // (planning: PlanningLu): ColonneRevue[]
  valeursColonnes, // (planning: PlanningLu, colonnes: string[]): Map<string, (string | number | boolean | null)[]>
} from "./deuxmla";

// Évolutions 2MLA — champ « Fait » (R-fait)
export type { AnterieureNonAchevee } from "./fait";
export {
  faitesDe, // (lignes: LigneRevue[], saisies?: { cle: string; saisie: SaisieRevue }[]): string[]
  anterieuresNonAchevees, // (planning: PlanningLu, faites: string[]): AnterieureNonAchevee[]
} from "./fait";

// Lot C — phases d'un chemin (R-phase, R-pilotage), provisions, vision M-1
export type { Chiffrage, Niveau, Phase, Segment, TacheDuChemin, TypeSegment, VisionM1 } from "./phases";
export {
  NIVEAUX, // { niveau: Niveau; nom: string; sens: string }[] : 0 = détail … 4 = le plus regroupé
  libellePhase, // (tache: TacheDuChemin, niveau: Niveau): string
  phases, // (taches: TacheDuChemin[], niveau: Niveau, provisions: string[]): Phase[]
  provisionDe, // (phase: Phase): number ; jours ouvrés
  pilotageDe, // (phase: Phase): number ; jours ouvrés
  chiffrer, // (phases: Phase[], reference: Instant | null): Chiffrage
  provisionParPhase, // (phases: Phase[]): { phases: { cle; nom; jours }[]; total: number }
  evolutionProvisions, // (phases: Phase[]): { provisions: { cle; phase; nom; m; m1 }[]; total: { m; m1 } }
  sansProvisions, // (phases: Phase[]): (instant: Instant) => Instant
  vuDeM1, // (taches: TacheDuChemin[]): TacheDuChemin[]
  enPilotage, // (taches: TacheDuChemin[], niveau: Niveau, provisions: string[]): TacheDuChemin[]
  visionM1, // (phase: Phase): VisionM1 | null
  enJours, // (duree: number): string
  commentaire, // (phase: Phase): string
  depuisChemin, // (chemin: Chemin, m1: PlanningLu | null): TacheDuChemin[]
} from "./phases";

// Lot C — Gantt d'un chemin (R-gantt) : document Master plan, fusion, réglages posés sur un Gantt fabriqué
export type { CheminGantt, EchelleGantt, EntreeFusion, EntreeGantt, OptionsGantt, VersionGantt } from "./gantt";
export {
  OPTIONS_GANTT, // OptionsGantt : niveau 1, sans pilotage ni vision M-1, légende affichée
  ECHELLES, // { id; nom; unites; depuis }[] : échelles de temps proposées
  COULEURS_LIGNE, // string[] : les neuf couleurs de ligne du classeur
  GRIS_PILOTAGE,
  ROUGE_PROVISION,
  ORANGE_JALON,
  CHAMP_ECART_FIN,
  CHAMP_ECART_DUREE,
  documentGantt, // (entree: EntreeGantt, options: OptionsGantt): DocumentMP
  fusionGantt, // (entree: EntreeFusion, options: OptionsGantt): { doc: DocumentMP; isoles: CheminGantt[] }
  phasesDuGantt, // (taches: TacheDuChemin[], options: { niveau; pilotage }, provisions: string[]): Phase[]
  bandeau, // (c: Chiffrage, reference: Instant, pilotage: boolean): string
  aM1, // (doc: DocumentMP): boolean
  lignesDesElements, // (doc, elements: string[]): string[]
  toutesLesLignes, // (doc): string[]
  phaseDeLigne, // (ligne: string | undefined): string | null ; clé de la phase d'une ligne du Gantt
  colorerLignes, // (doc, lignes: string[], couleur: number | null): DocumentMP
  marquerCritiques, // (doc, lignes: string[], critique: boolean): DocumentMP
  reglerVisionM1, // (doc, vision: { visionM1; ecartsFin; ecartsDuree }): DocumentMP
  reglerEchelle, // (doc, unites: EchelleGantt["unites"]): DocumentMP
  echelleDe, // (doc): string | null
  commenter, // (doc, lignes: Phase[] | null): DocumentMP
  lireOptions, // (doc): options que porte le document
  reporter, // (fabrique: DocumentMP, retouche: DocumentMP, nouveau: DocumentMP): DocumentMP
  refaireGantt, // (entree: EntreeGantt, options: OptionsGantt, precedent: { fabrique; retouche }): { fabrique: DocumentMP; doc: DocumentMP }
  retenirLignes, // (retenues: { couleurs; critiques }, doc): { couleurs; critiques } ; couleurs et traits critiques gardés d'un niveau à l'autre
} from "./gantt";

// Lot A — comparaison de deux versions (R-statut, R-liens-modifies, A23, A24, A26)
export type { CategorieRetard, CauseRetard, Comparaison, ComplementEcart, Compteurs, LigneComparaison, StatutEcart } from "./comparaison";
export {
  LIBELLES_STATUT, // Record<StatutEcart, string>
  LIBELLES_COMPLEMENT, // Record<ComplementEcart, string>
  LIBELLES_CATEGORIE, // Record<CategorieRetard, string>
  LIBELLES_CAUSE, // Record<CauseRetard, string>
  comparer, // (m: PlanningLu, m1: PlanningLu, parametres: Parametres): Comparaison
  texteStatut, // (ligne: LigneComparaison): string
  texteCategorie, // (ligne: LigneComparaison): string
  texteAnalyse, // (ligne: LigneComparaison): string
  texteImpactJalon, // (ligne: LigneComparaison): string
  nouvellesTaches, // (comparaison: Comparaison): LigneComparaison[]
  dureesModifiees, // (comparaison: Comparaison): LigneComparaison[]
  contraintesModifiees, // (comparaison: Comparaison): LigneComparaison[]
} from "./comparaison";

export {
  depuisColonnes, // (t: TacheLue): TacheLue ; appliqué par analyser() aux tableaux
  dateEtatTableau, // (planning: PlanningLu): Instant | null ; colonne « Status date » d'un tableau
  liensDuTexte, // (texte: string): LienLu[] ; « A1010FD;A1020DD+2.5 »
} from "./colonnesTableau";

// Lot A — indicateurs de qualité et d'exécution (R-population, R-indicateur, R-seuils, A16 à A20)
export type { CleIndicateur, DatesEtat, FamilleIndicateur, FormatIndicateur, Indicateur, Indicateurs, Mesure, StatutIndicateur } from "./qualite";
export {
  LIBELLES_FAMILLE, // Record<FamilleIndicateur, string>
  LIBELLES_STATUT_INDICATEUR, // Record<StatutIndicateur, string>
  mesurer, // (m: PlanningLu, m1: PlanningLu | null, dates: DatesEtat, parametres: Parametres): Indicateurs
  indicateur, // (indicateurs: Indicateurs, cle: CleIndicateur): Indicateur
  nonMesures, // (indicateurs: Indicateurs): Indicateur[]
} from "./qualite";

// Lot A — score de qualité (R-score)
export type { ClasseScore, Penalite, Score } from "./score";
export {
  LIBELLES_CLASSE, // Record<ClasseScore, string>
  noter, // (indicateurs: Indicateurs, parametres: Parametres): Score
} from "./score";

// Lot A — historique et tendance (R-historique)
export type { Tendance } from "./historique";
export {
  CLE_SCORE, // "score"
  cleCompteur, // (nom: keyof Compteurs): string
  periodeVersions, // (dateM1: Instant | null, dateM: Instant | null): string
  ligneHistorique, // (m: VersionPlanning, m1: VersionPlanning | null, indicateurs: Indicateurs, score: Score, comparaison: Comparaison | null, calculee: Instant): LigneHistorique
  historique, // (versions: VersionPlanning[], parametres: Parametres, calculee: Instant): LigneHistorique[]
  lignePrecedente, // (historique: LigneHistorique[], ligne: LigneHistorique): LigneHistorique | null
  tendances, // (historique: LigneHistorique[], ligne: LigneHistorique, indicateurs: Indicateurs): Record<string, Tendance>
} from "./historique";

// Lot A — KPI de décalage entre deux versions (A27)
export type { BrancheDecalage, ClassesDecalage, Decalages, ProfondeurDecalage } from "./decalages";
export {
  decalages, // (comparaison: Comparaison): Decalages
} from "./decalages";

// Lot A — contenu du rapport A4 (A64)
export type { ChampRapport, ContenuRapport, EntreeRapport, LigneRapport, TuileRapport } from "./rapport";
export {
  contenuRapport, // (entree: EntreeRapport): ContenuRapport
} from "./rapport";

// Lot A — nombres et dates en clair, les mêmes sur tous les postes
export {
  nombre, // (valeur: number, decimales = 0): string
  pourcent, // (part: number, decimales = 1): string
  signe, // (valeur: number, decimales = 0): string
  jours, // (valeur: number, decimales = 0): string
  date, // (instant: Instant): string
  dateHeure, // (instant: Instant): string
  moisAnnee, // (instant: Instant): string
} from "./textes";

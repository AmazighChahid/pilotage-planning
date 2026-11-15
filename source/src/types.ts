// Contrats de Master plan : le planning lu, le document, la vue calculée, la scène dessinée.

/** Instant « flottant » : l'heure écrite dans le planning, sans fuseau, en millisecondes depuis 1970 comptées comme de l'UTC. */
export type Instant = number;
export const JOUR = 86_400_000;

// ─────────────────────────────────────────────────────────────── Planning lu (module lecture)

export type FormatSource = "mpp" | "mspdi" | "xer" | "excel" | "csv";
export type TypeChamp = "texte" | "nombre" | "date" | "duree" | "indicateur";
/** Valeur d'un champ : texte, nombre (une durée se compte en jours), indicateur, date (Instant) ; null = vide. */
export type Valeur = string | number | boolean | null;
export interface ChampSource { id: string; titre: string; type: TypeChamp }
/** Fin-début, début-début, fin-fin, début-fin. */
export type TypeLien = "FD" | "DD" | "FF" | "DF";
/** Prédécesseur d'une tâche : `de` = clé du prédécesseur, `decalage` en jours. */
export interface LienLu { de: string; type: TypeLien; decalage: number }

export interface TacheLue {
  /** Identité stable dans le planning : N° unique (MS Project), code d'activité (P6), colonne clé ou n° de ligne (Excel). */
  cle: string;
  /** N° unique de MS Project ; null pour les autres sources. */
  numero: number | null;
  /** Ordre dans la source, à partir de 1. */
  rang: number;
  nom: string;
  /** Niveau hiérarchique, 1 pour le premier niveau. */
  niveau: number;
  /** Clé de la tâche récapitulative, null au premier niveau. */
  parent: string | null;
  recap: boolean;
  jalon: boolean;
  debut: Instant | null;
  fin: Instant | null;
  /** 0 à 100. */
  avancement: number | null;
  /** Tout le reste, par identifiant de champ : debutRef, finRef, debutReel, finReel, echeance, critique, wbs, notes, ressources, texte1, indicateur3… */
  champs: Record<string, Valeur>;
  liens: LienLu[];
}

export interface PlanningLu {
  format: FormatSource;
  fichier: string;
  titre: string;
  dateEtat: Instant | null;
  debut: Instant | null;
  fin: Instant | null;
  /** Dans l'ordre de la source ; la tâche projet (niveau 0) n'y figure pas. */
  taches: TacheLue[];
  /** Champs trouvés dans `TacheLue.champs`, avec le titre que leur donne le planning. */
  champs: ChampSource[];
  avertissements: string[];
}

/** Rôles à pourvoir pour lire un tableau Excel ou CSV : nom de colonne par rôle. */
export interface CorrespondanceTableau {
  feuille: string | null;
  nom: string | null;
  debut: string | null;
  fin: string | null;
  /** Colonne d'identité ; null = n° de ligne. */
  cle: string | null;
  avancement: string | null;
  /** Les valeurs sont entre 0 et 1 : à multiplier par 100. */
  avancementSur1: boolean;
  niveau: string | null;
  jalon: string | null;
  debutRef: string | null;
  finRef: string | null;
  echeance: string | null;
}

// ─────────────────────────────────────────────────────────────── Document (ce que l'app enregistre)

export type Operateur = "egal" | "different" | "contient" | "commence" | "vide" | "nonVide" | "sup" | "supEgal" | "inf" | "infEgal" | "dans" | "avant" | "apres" | "vrai" | "faux";
/** Condition sur un champ ; pour une date, `valeur` peut être un Instant ou un nombre de jours relatif à la date d'état (`relatif`). */
export interface Condition { champ: string; op: Operateur; valeur: Valeur | Valeur[]; relatif?: boolean }
/** `tous` : toutes les conditions (ET), sinon au moins une (OU). */
export interface Filtre { tous: boolean; conditions: Condition[] }

/** Tâches d'un planning retenues à l'import ; `manuelle` : seules les liaisons faites dans le panneau d'affectation. */
export interface Selection {
  mode: "toutes" | "indicateur" | "filtre" | "niveau" | "manuelle";
  /** Champ indicateur ou texte dont la valeur vaut oui (mode `indicateur`). */
  champ: string | null;
  /** Tâches récapitulatives de ce niveau (mode `niveau`). */
  niveau: number | null;
  filtre: Filtre | null;
  /** Les jalons des tâches retenues deviennent des éléments. */
  jalons: boolean;
}

/** Un planning du graphique : un sous-projet. */
export interface Source {
  id: string;
  nom: string;
  fichier: string;
  format: FormatSource;
  selection: Selection;
  /** Clés des tâches dont l'élément automatique a été supprimé à la main : la sélection ne le recrée pas, même après une mise à jour. */
  retirees: string[];
  /** Lecture d'un tableau Excel ou CSV ; null pour les autres formats. */
  correspondance: CorrespondanceTableau | null;
}

export interface PlanningFige { dateEtat: Instant | null; taches: TacheLue[]; champs: ChampSource[] }
/** Valeurs d'une phase ou d'un jalon saisi à une mise à jour (R-element-saisi) : début, fin (égale au début pour un jalon), avancement de 0 à 100. */
export interface ValeursSaisies { debut: Instant; fin: Instant; avancement: number }
/** Photo datée des plannings : une par mise à jour gardée. */
export interface Instantane {
  id: string;
  libelle: string;
  date: Instant;
  /** Horodatage de l'import, en millisecondes réelles. */
  importe: number;
  /** Par identifiant de source. */
  plannings: Record<string, PlanningFige>;
  /** Valeurs des phases et jalons saisis, par identifiant d'élément (R-saisie-par-mise-a-jour) ; absent = aucun. */
  saisies?: Record<string, ValeursSaisies>;
}

/** Élément du graphique : une barre (phase, tâche) ou un jalon, lié à une ou plusieurs tâches de son planning par leur clé. */
export interface Element {
  id: string;
  source: string;
  genre: "tache" | "jalon";
  /** Clés des tâches liées ; chaque tâche liée dessine un segment. */
  cles: string[];
  /** Nom donné dans l'app ; null = nom de la première tâche liée. */
  nom: string | null;
  /** Libellé court, écrit dans la barre ; null = déduit du nom. */
  court: string | null;
  /** Né de la sélection automatique : il disparaît si sa tâche ne répond plus à la sélection. */
  auto: boolean;
  /** Identifiant de sa nature (`Graphique.natures`) ; null = sans nature. Proposée d'après le nom à la création, modifiable dans le panneau d'affectation. */
  nature: string | null;
  /** Phase ou jalon saisi : aucune tâche, ses valeurs sont dans `Instantane.saisies` (R-element-saisi) ; absent = tiré de ses tâches. */
  saisi?: boolean;
}

/** Nature d'un élément (études, travaux…) : un nom et une couleur, au choix de l'utilisateur ; `couleurPar: "nature"` colore les barres par elle. */
export interface Nature { id: string; nom: string; couleur: string }

export type FormeBarre = "arrondie" | "rectangle" | "chevron" | "fleche" | "fine" | "crochets";
export type Motif = "plein" | "hachures" | "points" | "contour";
export type Symbole = "losange" | "triangle" | "triangleBas" | "rond" | "carre" | "etoile" | "drapeau" | "hexagone" | "croix" | "coche" | "fleche" | "goutte";
export type PositionLibelle = "auto" | "dedans" | "droite" | "gauche" | "dessus" | "dessous" | "aucune";

/** Apparence d'un élément ; les règles et les retouches en fixent une partie. */
export interface Style {
  couleur: string;
  /** Teinte du reste à faire ; null = éclaircie de `couleur`. */
  couleurReste: string | null;
  bordure: string | null;
  forme: FormeBarre;
  motif: Motif;
  /** Hauteur de la barre, en px de page. */
  hauteur: number;
  symbole: Symbole;
  /** Taille du symbole de jalon, en px de page. */
  tailleSymbole: number;
  police: string;
  taille: number;
  gras: boolean;
  italique: boolean;
  couleurTexte: string;
  libelle: PositionLibelle;
  opacite: number;
}

/** Règle de mise en forme conditionnelle ; la dernière règle active qui s'applique gagne, propriété par propriété. */
export interface Regle {
  id: string;
  nom: string;
  active: boolean;
  cible: "taches" | "jalons" | "tous";
  filtre: Filtre;
  style: Partial<Style>;
  /** Masque les éléments qui répondent à la règle. */
  masquer: boolean;
  /** Fait de l'élément un jalon majeur (ligne du haut). */
  majeur: boolean;
  /** Texte de la légende ; null = nom de la règle. */
  legende: string | null;
}

/** Retouches à la main d'un élément : elles passent après le gabarit et les règles, et survivent aux mises à jour. */
export interface Retouches {
  masque?: boolean;
  majeur?: boolean;
  style?: Partial<Style>;
  /** Clé de la ligne où l'élément a été déposé. */
  ligne?: string;
  /** Décalage du libellé posé à la main, en px de page. */
  libelle?: { dx: number; dy: number };
  representation?: "barre" | "jalonDebut" | "jalonFin";
}

export type UniteAxe = "annee" | "semestre" | "trimestre" | "mois" | "semaine" | "jour";
export interface NiveauAxe { afficher: boolean; unite: UniteAxe; format: string }
/** Regroupement en couloirs ou en lignes : "source", "ancetre1" à "ancetre9", ou un identifiant de champ. */
export interface Regroupement { champ: string; tri: "source" | "croissant" | "decroissant"; afficherLibelle: boolean; /** Clés de couloir rangées à la main (libellé glissé) : elles passent d'abord, dans cet ordre ; les autres suivent selon `tri`. */ ordre?: string[] }
export interface ColonneTexte { champ: string; titre: string; largeur: number }

export interface StyleTexte { police: string; taille: number; gras: boolean; italique: boolean; couleur: string; alignement: "gauche" | "centre" | "droite" }
/** Rattachement d'un objet : à la page, à une période de l'axe, ou à un élément qu'il suit (dj en jours depuis son début, dy en px depuis le haut de sa ligne). */
export type Ancre =
  | { type: "page"; x: number; y: number }
  | { type: "periode"; debut: Instant; fin: Instant; y: number }
  | { type: "element"; element: string; dj: number; dy: number };
/** Objet ajouté sur la page : texte, forme, période ombrée, image, trait, flèche, encadré de commentaire. */
export interface Objet {
  id: string;
  type: "texte" | "rect" | "ellipse" | "ligne" | "fleche" | "bande" | "image" | "encadre";
  ancre: Ancre;
  /** Largeur et hauteur en px de page ; pour un trait ou une flèche, le vecteur jusqu'à l'autre bout. */
  l: number;
  h: number;
  texte: string;
  styleTexte: StyleTexte;
  fond: string | null;
  contour: string | null;
  epaisseur: number;
  tirets: boolean;
  opacite: number;
  /** Image : URL de données. */
  image: string | null;
  /** Instantané auquel l'objet appartient ; null = tous. */
  instantane: string | null;
}
/** Lien tracé à la main entre deux éléments. */
export interface LienManuel { id: string; de: string; vers: string; type: TypeLien; couleur: string }

export interface Graphique {
  /** Nom du gabarit d'origine. */
  gabarit: string;
  page: { format: "auto" | "16:9" | "4:3" | "A4" | "A3" | "perso"; largeur: number; hauteur: number | null; marge: number; fond: string; zebre: boolean };
  titre: { afficher: boolean; texte: string; sousTitre: string; chiffres: boolean };
  entete: { gauche: string; centre: string; droite: string };
  pied: { gauche: string; centre: string; droite: string };
  logo: string | null;
  axe: {
    /** Bornes calculées sur les éléments quand `auto`. */
    auto: boolean;
    debut: Instant | null;
    fin: Instant | null;
    niveaux: [NiveauAxe, NiveauAxe, NiveauAxe];
    /** Répéter l'axe en bas. */
    bas: boolean;
    /** Premier mois de l'exercice, 1 à 12. */
    exercice: number;
    quadrillage: "aucun" | "niveau2" | "niveau3";
    weekends: boolean;
  };
  /** `gantt` : un élément par ligne ; `frise` : plusieurs éléments par ligne tant que barres et libellés ne se touchent pas. */
  disposition: "gantt" | "frise";
  /** Jusqu'à trois niveaux, du plus large au plus fin. */
  couloirs: Regroupement[];
  /** Champ qui aligne les éléments d'une même valeur sur une ligne (frise) ; null = rangement automatique. */
  lignePar: string | null;
  tri: { champ: string; sens: "croissant" | "decroissant" } | null;
  /** Jusqu'à cinq colonnes de texte à gauche (disposition gantt). */
  colonnes: ColonneTexte[];
  hauteurLigne: number;
  barre: Style;
  jalon: Style;
  /** Couleurs attribuées tour à tour aux valeurs de `couleurPar`. */
  palette: string[];
  /** Champ dont chaque valeur reçoit une couleur de la palette ; "nature" : la couleur de la nature de l'élément ; null = couleur du style. */
  couleurPar: string | null;
  /** Natures proposées aux éléments, dans l'ordre de la légende. */
  natures: Nature[];
  afficher: {
    avancement: boolean;
    pourcentage: boolean;
    reference: boolean;
    echeance: boolean;
    critique: boolean;
    dates: "aucune" | "fin" | "debutFin";
    datesJalons: boolean;
    jalonsMajeurs: boolean;
    jalonsSurLignes: boolean;
    liens: boolean;
    dateEtat: boolean;
    legende: boolean;
    glissements: boolean;
    /** Écart en jours écrit après le libellé d'un élément glissé ; absent = écrit. Le Gantt d'un chemin (Analyse planning) l'éteint : ses écarts se lisent par phase, en colonnes. */
    ecarts?: boolean;
  };
  /** Instantané auquel comparer pour les glissements ; null = le précédent. */
  comparerA: string | null;
  regles: Regle[];
  /** Filtre d'affichage : masque sans retirer du document. */
  filtre: Filtre | null;
  elements: Element[];
  /** Retouches par identifiant d'élément. */
  retouches: Record<string, Retouches>;
  /** Noms de couloir saisis à la main, par clé de couloir. */
  nomsCouloirs: Record<string, string>;
  objets: Objet[];
  liens: LienManuel[];
  legende: { position: "bas" | "haut" | "droite"; titre: string; textes: Record<string, string>; masquees: string[] };
}

export interface DocumentMP {
  version: 1;
  id: string;
  titre: string;
  cree: number;
  modifie: number;
  sources: Source[];
  /** Du plus ancien au plus récent. */
  instantanes: Instantane[];
  /** Instantané affiché. */
  courant: string;
  graphique: Graphique;
}

/** Gabarit : tout le graphique sauf ce qui tient aux plannings (éléments, retouches, objets, liens), plus la sélection par défaut. */
export interface Gabarit {
  nom: string;
  description: string;
  integre: boolean;
  graphique: Omit<Graphique, "elements" | "retouches" | "objets" | "liens" | "nomsCouloirs">;
  selection: Selection;
}

// ─────────────────────────────────────────────────────────────── Vue calculée (module moteur)

/** D'où vient une propriété affichée. */
export type Origine = "gabarit" | "palette" | "retouche" | { regle: string };
export interface SegmentVue { cle: string; nom: string; debut: Instant; fin: Instant; avancement: number }
export interface ItemVue {
  /** Identifiant de l'élément. */
  id: string;
  source: string;
  genre: "tache" | "jalon";
  nom: string;
  court: string;
  segments: SegmentVue[];
  debut: Instant;
  fin: Instant;
  avancement: number;
  /** Jalon : atteint. */
  atteint: boolean;
  reference: { debut: Instant; fin: Instant } | null;
  echeance: Instant | null;
  critique: boolean;
  /** Position à l'instantané de comparaison, et glissement en jours ; null s'il n'y en a pas ou si l'élément n'y était pas. */
  precedent: { debut: Instant; fin: Instant; glissement: number } | null;
  /** Champs de la première tâche liée, plus les champs calculés : source, ancetre1…, duree. */
  champs: Record<string, Valeur>;
  style: Style;
  provenance: Partial<Record<keyof Style | "masque" | "majeur", Origine>>;
  masque: boolean;
  /** Pourquoi il ne se voit pas : pour la liste des éléments masqués. */
  raisonMasque: "retouche" | "regle" | "filtre" | null;
  majeur: boolean;
  /** Jalon posé sur la ligne d'un autre élément (celui qui couvre sa tâche) ; null = il a sa propre place. */
  porteur: string | null;
  /** Clés de couloir, du plus large au plus fin. */
  couloirs: string[];
  /** Clé de ligne imposée (retouche ou champ `lignePar`) ; null = rangement automatique. */
  ligne: string | null;
  /** Prédécesseurs parmi les éléments de la vue. */
  liens: { de: string; type: TypeLien }[];
  /** Entrée de légende de l'élément. */
  legende: string | null;
}
export interface EntreeLegende { cle: string; texte: string; couleur: string; /** Teinte du reste à faire des barres de cette entrée ; absente = éclaircie de `couleur`. */ couleurReste?: string | null; genre: "tache" | "jalon"; symbole: Symbole | null }
export interface BilanSource { lues: number; elements: number; jalons: number; nonRattachees: number }
export interface Vue {
  instantane: string;
  dateEtat: Instant | null;
  items: ItemVue[];
  /** Tâches non récapitulatives couvertes par aucun élément, ni directement ni par une récapitulative. */
  nonRattachees: { source: string; cle: string; nom: string }[];
  bilan: Record<string, BilanSource>;
  legende: EntreeLegende[];
  /** Libellé de chaque clé de couloir. */
  nomsCouloirs: Record<string, string>;
}

// ─────────────────────────────────────────────────────────────── Scène (module miseEnPage → rendu, exports, éditeur)

export interface Boite { x: number; y: number; l: number; h: number }
export interface Info { titre: string; rangs: [string, string][] }
export type RoleGroupe = "item" | "jalon" | "objet" | "ligne" | "couloir" | "celluleAxe" | "legende" | "titre" | "lien" | "colonne";
/** Primitive de dessin, en px de page ; `y` d'un texte = ligne de base ; `largeur` = largeur mesurée du texte. */
export type Prim =
  | { t: "rect"; x: number; y: number; l: number; h: number; rx?: number; fond?: string; trait?: string; ep?: number; tirets?: string; opacite?: number; motif?: Motif; clip?: Boite & { rx?: number } }
  | { t: "ellipse"; cx: number; cy: number; rx: number; ry: number; fond?: string; trait?: string; ep?: number; tirets?: string; opacite?: number }
  | { t: "ligne"; x1: number; y1: number; x2: number; y2: number; trait: string; ep: number; tirets?: string; fleche?: "fin" | "debut" | "deux" }
  | { t: "chemin"; d: string; fond?: string; trait?: string; ep?: number; tirets?: string; opacite?: number; motif?: Motif; /** Ce que le chemin dessine, pour les exports qui ont une forme native : symbole de jalon ou forme de barre, avec sa boîte. */ symbole?: Symbole; forme?: FormeBarre; boite?: Boite }
  | { t: "texte"; x: number; y: number; texte: string; largeur: number; police: string; taille: number; gras?: boolean; /** Graisse précise (600 : demi-gras) ; l'emporte sur `gras`. */ graisse?: number; italique?: boolean; couleur: string; ancre?: "debut" | "milieu" | "fin"; halo?: string; rotation?: number; clip?: Boite }
  | { t: "image"; x: number; y: number; l: number; h: number; href: string; opacite?: number }
  | { t: "groupe"; id: string; role: RoleGroupe; boite: Boite; enfants: Prim[]; info?: Info };

export type NomCalque = "fond" | "bandes" | "barres" | "liens" | "jalons" | "textes" | "objets" | "habillage";
/** Géométrie utile à l'éditeur : échelle du temps, lignes des éléments, couloirs. */
export interface Geo {
  t0: Instant;
  t1: Instant;
  x0: number;
  x1: number;
  /** Haut et bas de la zone des lignes. */
  haut: number;
  bas: number;
  /** Par identifiant d'élément : étendue de sa barre, haut de sa ligne, haut et hauteur de sa barre, clé de sa ligne. */
  items: Record<string, { x1: number; x2: number; y: number; yb: number; hb: number; ligne: string }>;
  lignes: { cle: string; y: number; h: number; couloirs: string[] }[];
  couloirs: { cle: string; niveau: number; y: number; h: number; libelle: string }[];
}
export interface Scene {
  largeur: number;
  hauteur: number;
  fond: string;
  /** Du fond vers le dessus. */
  calques: { nom: NomCalque; prims: Prim[] }[];
  geo: Geo;
  /** Découpage en pages ; une seule quand la page est automatique. */
  pages: Boite[];
}
/** Mesure d'un texte en px, fournie par l'hôte : canevas dans le navigateur, table de largeurs sous Node. */
export type Mesure = (texte: string, police: string, taille: number, gras: boolean, italique: boolean) => number;

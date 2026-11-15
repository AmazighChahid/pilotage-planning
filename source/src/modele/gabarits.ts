// Gabarits (F51) : huit gabarits intégrés, originaux ; style par défaut ; natures par défaut (R-nature) ; document enregistré comme gabarit.
import type { DocumentMP, Gabarit, Graphique, Nature, Selection, Style } from "../types";

/** Couleurs par défaut. */
export const COULEURS = {
  violet: "#4B2882",
  violetFonce: "#2A164A",
  lavande: "#CDBBDC",
  orange: "#FBAE40",
  turquoise: "#009CBC",
  corail: "#F26B43",
  mauve: "#8A63C9",
  gris: "#AEADBB",
  encre: "#3F3F3F",
} as const;
/** Palette de `couleurPar` : violet, turquoise, orange, corail, mauve (lisibles par les daltoniens), puis gris. */
export const PALETTE = [COULEURS.violet, COULEURS.turquoise, COULEURS.orange, COULEURS.corail, COULEURS.mauve, COULEURS.gris];
/** Police de la page. */
export const POLICE = 'Aptos, "Segoe UI", Arial, sans-serif';

/** Natures par défaut, dans l'ordre de la légende. */
export const NATURES: Nature[] = [
  { id: "etudes", nom: "Études", couleur: COULEURS.violet },
  { id: "marches", nom: "Contractualisation", couleur: COULEURS.turquoise },
  { id: "appro", nom: "Approvisionnement", couleur: COULEURS.orange },
  { id: "travaux", nom: "Travaux", couleur: COULEURS.corail },
  { id: "essais", nom: "Essais et réception", couleur: COULEURS.mauve },
];

/** Nature proposée d'après le nom (R-nature), si elle figure dans la liste ; sinon null. */
export function natureProposee(nom: string, natures: Nature[]): string | null {
  const id = /consultation|march/i.test(nom) ? "marches" : /appro/i.test(nom) ? "appro" : /réalisation|travaux/i.test(nom) ? "travaux" : /essai|réception/i.test(nom) ? "essais" : "etudes";
  return natures.some((n) => n.id === id) ? id : null;
}

type Reglages = Gabarit["graphique"];

/** Style des barres par défaut, réglé sur la maquette validée. */
export function styleParDefaut(): Style {
  return { couleur: COULEURS.violet, couleurReste: null, bordure: null, forme: "arrondie", motif: "plein", hauteur: 16, symbole: "losange", tailleSymbole: 11, police: POLICE, taille: 10.5, gras: true, italique: false, couleurTexte: COULEURS.encre, libelle: "auto", opacite: 1 };
}

// Style des jalons : celui des barres, en violet foncé, texte plus petit.
function styleJalon(): Style {
  return { ...styleParDefaut(), couleur: COULEURS.violetFonce, taille: 9.5 };
}

// Gantt : une tâche par ligne, lignes et barres plus fines, texte maigre.
const GANTT: Partial<Reglages> = { disposition: "gantt", hauteurLigne: 20, barre: { ...styleParDefaut(), hauteur: 12, gras: false } };

// Ce qui s'affiche par défaut : pas de référence (H4), dates des jalons, date d'état, légende.
const AFFICHER: Graphique["afficher"] = { avancement: true, pourcentage: false, reference: false, echeance: false, critique: false, dates: "aucune", datesJalons: true, jalonsMajeurs: false, jalonsSurLignes: true, liens: false, dateEtat: true, legende: true, glissements: false };
// Axe par défaut : années, trimestres, mois ; bornes calculées sur les éléments.
const AXE: Graphique["axe"] = {
  auto: true,
  debut: null,
  fin: null,
  niveaux: [{ afficher: true, unite: "annee", format: "AAAA" }, { afficher: true, unite: "trimestre", format: "T" }, { afficher: true, unite: "mois", format: "MMM" }],
  bas: false,
  exercice: 1,
  quadrillage: "niveau2",
  weekends: false,
};

// Réglages communs ; chaque gabarit n'écrit que ce qui le distingue.
function reglages(nom: string, propres: Partial<Reglages>): Reglages {
  return {
    gabarit: nom,
    page: { format: "auto", largeur: 1080, hauteur: null, marge: 22, fond: "#FFFFFF", zebre: true },
    titre: { afficher: true, texte: "", sousTitre: "", chiffres: true },
    entete: { gauche: "", centre: "", droite: "" },
    pied: { gauche: "", centre: "", droite: "" },
    logo: null,
    axe: { ...AXE },
    disposition: "frise",
    couloirs: [],
    lignePar: null,
    tri: null,
    colonnes: [],
    hauteurLigne: 22,
    barre: styleParDefaut(),
    jalon: styleJalon(),
    palette: [...PALETTE],
    couleurPar: null,
    natures: structuredClone(NATURES),
    afficher: { ...AFFICHER },
    comparerA: null,
    regles: [],
    filtre: null,
    legende: { position: "bas", titre: "Légende", textes: {}, masquees: [] },
    ...propres,
  };
}

// Sélections de départ.
const RANG_0: Selection = { mode: "niveau", champ: null, niveau: 1, filtre: null, jalons: true };
const TOUTES: Selection = { mode: "toutes", champ: null, niveau: null, filtre: null, jalons: true };
const SANS_RECAP: Selection = { mode: "filtre", champ: null, niveau: null, filtre: { tous: true, conditions: [{ champ: "recap", op: "faux", valeur: null }] }, jalons: true };
const JALONS: Selection = { mode: "filtre", champ: null, niveau: null, filtre: { tous: true, conditions: [{ champ: "jalon", op: "vrai", valeur: null }] }, jalons: true };
// Couloirs de départ.
const PAR_SOURCE = { champ: "source", tri: "source", afficherLibelle: true } as const;
const PAR_PHASE = { champ: "ancetre1", tri: "source", afficherLibelle: true } as const;

// Un gabarit intégré.
function integre(nom: string, description: string, selection: Selection, propres: Partial<Reglages>): Gabarit {
  return { nom, description, integre: true, selection, graphique: reglages(nom, propres) };
}

/** Gabarits intégrés ; le premier est le défaut. */
export const GABARITS: Gabarit[] = [
  integre("Master par sous-projet", "Une frise par sous-projet : les phases de premier niveau et leurs jalons, couleur par nature, jalons majeurs, glissements.", RANG_0, {
    couloirs: [PAR_SOURCE],
    couleurPar: "nature",
    afficher: { ...AFFICHER, jalonsMajeurs: true, glissements: true },
    legende: { position: "bas", titre: "", textes: {}, masquees: [] },
  }),
  integre("Gantt simple", "Une tâche par ligne, dans l'ordre du planning, avec ses dates.", TOUTES, {
    ...GANTT,
    afficher: { ...AFFICHER, dates: "debutFin" },
  }),
  integre("Gantt détaillé", "Une tâche par ligne, regroupée par phase, avec colonnes de texte, référence et chemin critique.", TOUTES, {
    ...GANTT,
    couloirs: [PAR_PHASE],
    colonnes: [
      { champ: "numero", titre: "N°", largeur: 36 },
      { champ: "nom", titre: "Tâche", largeur: 220 },
      { champ: "debut", titre: "Début", largeur: 72 },
      { champ: "fin", titre: "Fin", largeur: 72 },
      { champ: "avancement", titre: "%", largeur: 40 },
    ],
    axe: { ...AXE, niveaux: [{ afficher: true, unite: "annee", format: "AAAA" }, { afficher: true, unite: "mois", format: "MMM" }, { afficher: true, unite: "semaine", format: "SEM" }] },
    afficher: { ...AFFICHER, pourcentage: true, reference: true, critique: true },
  }),
  integre("Jalons seuls", "Les jalons de chaque planning sur une frise, avec leur date.", JALONS, {
    couloirs: [PAR_SOURCE],
  }),
  integre("Frise par phase", "Les tâches de chaque phase sur une frise, une bande par phase, couleur par phase.", SANS_RECAP, {
    couloirs: [PAR_SOURCE, PAR_PHASE],
    couleurPar: "ancetre1",
  }),
  integre("Suivi de l'avancement", "Une tâche par ligne, avancement en pourcentage, glissements depuis la mise à jour précédente ; retards en corail, tâches finies en gris.", SANS_RECAP, {
    ...GANTT,
    couloirs: [PAR_PHASE],
    afficher: { ...AFFICHER, pourcentage: true, glissements: true },
    regles: [
      { id: "r1", nom: "Terminée", active: true, cible: "tous", filtre: { tous: true, conditions: [{ champ: "avancement", op: "supEgal", valeur: 100 }] }, style: { couleur: COULEURS.gris }, masquer: false, majeur: false, legende: null },
      { id: "r2", nom: "En retard", active: true, cible: "tous", filtre: { tous: true, conditions: [{ champ: "fin", op: "avant", valeur: 0, relatif: true }, { champ: "avancement", op: "inf", valeur: 100 }] }, style: { couleur: COULEURS.corail }, masquer: false, majeur: false, legende: null },
    ],
  }),
  integre("Couleur par champ", "Une tâche par ligne, colorée selon la phase qui la contient ; la légende nomme chaque couleur.", SANS_RECAP, {
    ...GANTT,
    couleurPar: "ancetre1",
  }),
  integre("Synthèse 16:9", "Les phases de premier niveau au format d'une diapositive, chiffres clés et légende à droite.", RANG_0, {
    page: { format: "16:9", largeur: 1280, hauteur: 720, marge: 24, fond: "#FFFFFF", zebre: true },
    couloirs: [PAR_SOURCE],
    couleurPar: "nature",
    afficher: { ...AFFICHER, jalonsMajeurs: true },
    legende: { position: "droite", titre: "Légende", textes: {}, masquees: [] },
  }),
];

/** Le document enregistré comme gabarit : tout le graphique sauf ce qui tient aux plannings ; sélection du premier planning. */
export function enGabarit(doc: DocumentMP, nom: string, description: string): Gabarit {
  const { elements, retouches, objets, liens, nomsCouloirs, ...graphique } = structuredClone(doc.graphique);
  return {
    nom,
    description,
    integre: false,
    selection: structuredClone(doc.sources[0]?.selection ?? GABARITS[0].selection),
    graphique: { ...graphique, gabarit: nom, titre: { ...graphique.titre, texte: "", sousTitre: "" }, comparerA: null },
  };
}

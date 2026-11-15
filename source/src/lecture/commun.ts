// Outils partagés par les lecteurs : dates écrites, champs et leurs titres, hiérarchie par niveau, clés uniques.
import { JOUR, type ChampSource, type Instant, type TacheLue, type TypeChamp, type Valeur } from "../types";
import { CUSTOM_FIELDS } from "./mpp/field-tables.js";

/** Instant flottant d'une date écrite « AAAA-MM-JJ », « AAAA-MM-JJTHH:MM[:SS] » ou « AAAA-MM-JJ HH:MM » ; null si vide ou illisible. */
export function instant(texte: string | null | undefined): Instant | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(texte ?? "");
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)) : null;
}

/** Définition d'un champ : titre par défaut et type. */
export type Definitions = Record<string, { titre: string; type: TypeChamp }>;

/** Champs fixes communs aux plannings MS Project et P6, avec leur titre français. */
export const CHAMPS_FIXES: Definitions = {
  debutRef: { titre: "Début de référence", type: "date" },
  finRef: { titre: "Fin de référence", type: "date" },
  debutReel: { titre: "Début réel", type: "date" },
  finReel: { titre: "Fin réelle", type: "date" },
  echeance: { titre: "Échéance", type: "date" },
  critique: { titre: "Critique", type: "indicateur" },
  wbs: { titre: "WBS", type: "texte" },
  notes: { titre: "Notes", type: "texte" },
  ressources: { titre: "Noms des ressources", type: "texte" },
  contrainte: { titre: "Type de contrainte", type: "texte" },
  travail: { titre: "Travail", type: "nombre" },
  cout: { titre: "Coût", type: "nombre" },
  // Champs lus pour Analyse planning (analyse/calcul/taches.ts) : durées et marges en jours ouvrés du planning.
  dureePrevue: { titre: "Durée", type: "duree" },
  margeTotale: { titre: "Marge totale", type: "duree" },
  margeLibre: { titre: "Marge libre", type: "duree" },
  dateContrainte: { titre: "Date de contrainte", type: "date" },
  inactive: { titre: "Inactive", type: "indicateur" },
  typeActivite: { titre: "Type d'activité", type: "texte" },
  // Critique selon la règle du projet P6 (seuil de marge, chemin directeur) : lu par l'analyse avant « critique », qui garde la règle de Master plan.
  critiqueProjet: { titre: "Critique (règle du projet)", type: "indicateur" },
  // Calendrier propre à la tâche (nom) ; absent : celui du projet.
  calendrier: { titre: "Calendrier", type: "texte" },
  // Prédécesseurs connus hors du planning (XER : activités d'un autre projet), codes joints par « ; » : la tâche est reliée sans lien vers une clé absente.
  liensExternes: { titre: "Prédécesseurs hors du planning", type: "texte" },
};

/** Éléments cités dans un message : dix au plus, joints par « ; », les autres comptés. */
export function citer(elements: string[], maximum = 10): string {
  return elements.slice(0, maximum).join(" ; ") + (elements.length > maximum ? ` ; et ${elements.length - maximum} autres` : "");
}

/** Avertissement des avancements hors de 0 à 100 %, tâches citées ; null s'il n'y en a pas. */
export function avancementsHorsBornes(taches: TacheLue[]): string | null {
  const hors = taches.filter((t) => t.avancement !== null && (t.avancement < 0 || t.avancement > 100));
  return hors.length ? `Avancement hors de 0 à 100 % : ${citer(hors.map((t) => `« ${t.cle} » (${t.avancement} %)`))}.` : null;
}

/** Types de contrainte de MS Project, dans l'ordre de ses codes (0 à 7). */
export const CONTRAINTES = ["Dès que possible", "Le plus tard possible", "Doit commencer le", "Doit finir le", "Début au plus tôt le", "Début au plus tard le", "Fin au plus tôt le", "Fin au plus tard le"];

// Champs personnalisés de MS Project : préfixe interne → identifiant, titre et type dans l'app.
const PERSO: Record<string, { id: string; titre: string; type: TypeChamp }> = {
  TEXT: { id: "texte", titre: "Texte", type: "texte" },
  NUMBER: { id: "nombre", titre: "Nombre", type: "nombre" },
  FLAG: { id: "indicateur", titre: "Indicateur", type: "indicateur" },
  DATE: { id: "date", titre: "Date", type: "date" },
  START: { id: "debut", titre: "Début", type: "date" },
  FINISH: { id: "fin", titre: "Fin", type: "date" },
  DURATION: { id: "duree", titre: "Durée", type: "duree" },
  COST: { id: "cout", titre: "Coût", type: "nombre" },
  OUTLINE_CODE: { id: "code", titre: "Code hiérarchique", type: "texte" },
};

/** Champ personnalisé de MS Project d'après son nom interne (« TEXT12 », « OUTLINE_CODE3 ») : identifiant (« texte12 », « code3 »), titre français (« Texte 12 »), type ; null pour un autre champ. */
export function champPerso(nom: string): { id: string; titre: string; type: TypeChamp } | null {
  const m = /^(TEXT|NUMBER|FLAG|DATE|START|FINISH|DURATION|COST|OUTLINE_CODE)(\d+)$/.exec(nom);
  if (!m) return null;
  const p = PERSO[m[1]];
  return { id: `${p.id}${m[2]}`, titre: `${p.titre} ${m[2]}`, type: p.type };
}

/** Champs d'un planning MS Project : champs fixes puis personnalisés, dans l'ordre de MS Project (Texte 1…30, Nombre 1…20, Coût, Date, Début, Fin, Durée, Indicateur), puis codes hiérarchiques 1…10. */
export const DEFINITIONS_MS_PROJECT: Definitions = { ...CHAMPS_FIXES };
for (const nom of [...CUSTOM_FIELDS, ...Array.from({ length: 10 }, (_, i) => `OUTLINE_CODE${i + 1}`)]) {
  const p = champPerso(nom);
  if (p) DEFINITIONS_MS_PROJECT[p.id] = { titre: p.titre, type: p.type };
}

/** Calendrier d'un planning MS Project : de quoi compter une durée en jours. */
export interface Calendrier { minutesParJour: number; minutesParSemaine: number; joursParMois: number }

/** Durée dans son unité (MINUTES, HOURS, DAYS, WEEKS, MONTHS, YEARS, ELAPSED_…) → jours ouvrés du calendrier, jours calendaires pour une durée écoulée ; pourcentage : 0 (voir decalagePourcent). */
export function enJours(valeur: number, unite: string, cal: Calendrier): number {
  const jour = cal.minutesParJour || 480;
  switch (unite) {
    case "MINUTES": return valeur / jour;
    case "HOURS": return (valeur * 60) / jour;
    case "DAYS": return valeur;
    case "WEEKS": return (valeur * (cal.minutesParSemaine || 2400)) / jour;
    case "MONTHS": return valeur * (cal.joursParMois || 20);
    case "ELAPSED_MINUTES": return valeur / 1440;
    case "ELAPSED_HOURS": return valeur / 24;
    case "ELAPSED_DAYS": return valeur;
    case "ELAPSED_WEEKS": return valeur * 7;
    case "ELAPSED_MONTHS": return valeur * 30;
    // Une année de travail compte douze mois du calendrier (minutes par an de MPXJ) ; une année écoulée, 365 jours.
    case "YEARS": return valeur * 12 * (cal.joursParMois || 20);
    case "ELAPSED_YEARS": return valeur * 365;
    default: return 0;
  }
}

/** Décalage d'un lien en pourcentage (MS Project : 50 = 50 %, valeur brute comme MPXJ) → jours : part de la durée du prédécesseur, en jours. */
export const decalagePourcent = (pourcent: number, dureePredecesseur: number | null): number => (pourcent / 100) * (dureePredecesseur ?? 0);

/** Journée de travail d'un planning : son début et sa fin, en minutes depuis minuit. */
export interface Journee { debut: number; fin: number }

/** Jours ouvrés (lundi au vendredi, sans jours fériés) écoulés à un instant ; la part du jour se compte du début à la fin de la journée de travail, si bien que la fin d'un jour vaut le début du suivant. */
function positionOuvree(instant: Instant, journee: Journee): number {
  const jour = Math.floor(instant / JOUR);
  // Le 1er janvier 1970 est un jeudi : rang 0 = lundi … 6 = dimanche.
  const rang = (((jour + 3) % 7) + 7) % 7;
  const pleins = Math.floor((jour + 3) / 7) * 5 + Math.min(rang, 5);
  const minutes = (instant - jour * JOUR) / 60_000;
  return rang < 5 ? pleins + Math.min(Math.max((minutes - journee.debut) / (journee.fin - journee.debut), 0), 1) : pleins;
}

/** Dates au plus tôt et au plus tard d'une tâche. */
export interface DatesMarge { debutTot: Instant | null; finTot: Instant | null; debutTard: Instant | null; finTard: Instant | null }

/** Marge totale en jours ouvrés d'après les dates au plus tôt et au plus tard, selon la règle de MS Project (MicrosoftSlackCalculator de MPXJ) : 0 pour « le plus tard possible », marge de fin si la tâche a commencé, sinon la plus petite des marges de début et de fin ; null si une date manque. */
export function margeParDates(d: DatesMarge, commencee: boolean, plusTardPossible: boolean, journee: Journee): number | null {
  if (d.debutTot === null || d.finTot === null || d.debutTard === null || d.finTard === null) return null;
  if (plusTardPossible) return 0;
  const fin = positionOuvree(d.finTard, journee) - positionOuvree(d.finTot, journee);
  return commencee ? fin : Math.min(positionOuvree(d.debutTard, journee) - positionOuvree(d.debutTot, journee), fin);
}

/** Parent et récapitulative de chaque tâche, d'après les niveaux dans l'ordre de la source. */
export function hierarchie(taches: TacheLue[]): void {
  const pile: TacheLue[] = [];
  for (const t of taches) {
    while (pile.length && pile[pile.length - 1].niveau >= t.niveau) pile.pop();
    const parent = pile[pile.length - 1];
    t.parent = parent ? parent.cle : null;
    if (parent) parent.recap = true;
    pile.push(t);
  }
}

/** R-identite-tache : deux tâches de même clé refusent la lecture, avec la liste des clés et des rangs. */
export function verifierCles(taches: TacheLue[]): void {
  const rangs = new Map<string, number[]>();
  for (const t of taches) rangs.set(t.cle, [...(rangs.get(t.cle) ?? []), t.rang]);
  const doublons = [...rangs].filter(([, r]) => r.length > 1);
  if (!doublons.length) return;
  // Dix clés au plus dans le message, les autres comptées.
  const liste = doublons.slice(0, 10).map(([cle, r]) => `« ${cle} » (rangs ${r.slice(0, 10).join(", ")}${r.length > 10 ? "…" : ""})`).join(" ; ") + (doublons.length > 10 ? ` ; et ${doublons.length - 10} autres` : "");
  throw new Error(`Plusieurs tâches portent la même clé : ${liste}. Chaque tâche doit avoir une clé unique pour être suivie d'une mise à jour à l'autre.`);
}

/** Champs présents dans au moins une tâche, dans l'ordre des définitions, avec le titre donné par le planning s'il y en a un. */
export function listerChamps(taches: TacheLue[], definitions: Definitions, alias: Record<string, string> = {}): ChampSource[] {
  const presents = new Set<string>();
  for (const t of taches) for (const [id, v] of Object.entries(t.champs)) if (v !== null) presents.add(id);
  return Object.entries(definitions).filter(([id]) => presents.has(id)).map(([id, d]) => ({ id, titre: alias[id] ?? d.titre, type: d.type }));
}

/** Valeur gardée seulement si elle est renseignée : texte non vide, nombre non nul, indicateur vrai. */
export const renseignee = (v: Valeur): boolean => v !== null && v !== "" && v !== 0 && v !== false;

/** Nom du fichier sans son extension : titre de secours. */
export const sansExtension = (nom: string): string => nom.replace(/\.[^.\\/]*$/, "");

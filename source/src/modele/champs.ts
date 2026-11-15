import { JOUR, type ChampSource, type Condition, type Filtre, type Instant, type TacheLue, type TypeChamp, type Valeur } from "../types";
import { debutJour, dureeJours, formater } from "./dates";

/** Tous les champs d'une tâche, à plat, par identifiant : propriétés directes, champs lus, champs calculés. */
export type Fiche = Record<string, Valeur>;
/** Ce qu'il faut pour les champs calculés `source` et `ancetre1`… : nom de la source et tâches du planning par clé. */
export interface ContexteFiche { source: string; index: Map<string, TacheLue> }

// Champs à type et titre fixes.
const FIXES: Record<string, [TypeChamp, string]> = {
  nom: ["texte", "Nom"],
  numero: ["nombre", "N° unique"],
  rang: ["nombre", "Rang"],
  niveau: ["nombre", "Niveau"],
  debut: ["date", "Début"],
  fin: ["date", "Fin"],
  avancement: ["nombre", "Avancement"],
  jalon: ["indicateur", "Jalon"],
  recap: ["indicateur", "Récapitulative"],
  duree: ["duree", "Durée"],
  debutRef: ["date", "Début de référence"],
  finRef: ["date", "Fin de référence"],
  debutReel: ["date", "Début réel"],
  finReel: ["date", "Fin réelle"],
  echeance: ["date", "Échéance"],
  critique: ["indicateur", "Critique"],
  wbs: ["texte", "WBS"],
  notes: ["texte", "Notes"],
  ressources: ["texte", "Ressources"],
  contrainte: ["texte", "Contrainte"],
  travail: ["nombre", "Travail"],
  cout: ["nombre", "Coût"],
  source: ["texte", "Sous-projet"],
  nature: ["texte", "Nature"],
};
// Familles numérotées (texte1, debut3, ancetre2…) : type et titre.
const FAMILLES: Record<string, [TypeChamp, string]> = {
  texte: ["texte", "Texte"],
  nombre: ["nombre", "Nombre"],
  indicateur: ["indicateur", "Indicateur"],
  date: ["date", "Date"],
  debut: ["date", "Début"],
  fin: ["date", "Fin"],
  duree: ["duree", "Durée"],
  cout: ["nombre", "Coût"],
  code: ["texte", "Code"],
  ancetre: ["texte", "Niveau"],
};
// Valeurs lues comme un oui.
const OUI = ["oui", "vrai", "yes", "true", "x", "1"];

// Famille et numéro d'un identifiant numéroté ; null sinon.
function famille(champ: string): { type: TypeChamp; titre: string } | null {
  const m = /^([a-z]+)(\d+)$/.exec(champ);
  const f = m ? FAMILLES[m[1]] : undefined;
  return m && f ? { type: f[0], titre: `${f[1]} ${m[2]}` } : null;
}

/** Type d'un champ : celui que donne le planning, sinon celui du tableau « Champs » ; texte par défaut. */
export function typeDe(champ: string, champs: ChampSource[]): TypeChamp {
  return champs.find((c) => c.id === champ)?.type ?? FIXES[champ]?.[0] ?? famille(champ)?.type ?? "texte";
}

/** Titre d'un champ : celui que lui donne le planning, sinon le titre français ; `col:`, `udf:`, `code:` donnent leur nom. */
export function titreDe(champ: string, champs: ChampSource[]): string {
  const prefixe = /^(col|udf|code):(.+)$/.exec(champ);
  return champs.find((c) => c.id === champ)?.titre ?? FIXES[champ]?.[1] ?? famille(champ)?.titre ?? prefixe?.[2] ?? champ;
}

/** Champs proposés au choix : ceux du tableau « Champs » à titre fixe, les niveaux d'ancêtre, puis ceux du planning. */
export function champsDisponibles(champs: ChampSource[]): ChampSource[] {
  const fixes = Object.entries(FIXES).map(([id, [type, titre]]) => ({ id, type, titre }));
  const ancetres = Array.from({ length: 9 }, (_, i) => ({ id: `ancetre${i + 1}`, type: "texte" as const, titre: `Niveau ${i + 1}` }));
  const connus = new Set([...fixes, ...ancetres].map((c) => c.id));
  return [...fixes, ...ancetres, ...champs.filter((c) => !connus.has(c.id))];
}

/** Fiche d'une tâche ; avec le contexte, `source` et `ancetreN` (nom de la tâche de niveau N parmi elle-même et ses récapitulatives). */
export function fiche(tache: TacheLue, contexte?: ContexteFiche): Fiche {
  const f: Fiche = {
    ...tache.champs,
    nom: tache.nom,
    numero: tache.numero,
    rang: tache.rang,
    niveau: tache.niveau,
    debut: tache.debut,
    fin: tache.fin,
    avancement: tache.avancement,
    jalon: tache.jalon,
    recap: tache.recap,
    duree: tache.debut !== null && tache.fin !== null ? dureeJours(tache.debut, tache.fin) : null,
  };
  if (!contexte) return f;
  f.source = contexte.source;
  for (let t: TacheLue | undefined = tache; t; t = t.parent === null ? undefined : contexte.index.get(t.parent)) f[`ancetre${t.niveau}`] = t.nom;
  return f;
}

/** Valeur d'un champ d'une tâche ; null si elle ne l'a pas. */
export function valeurDe(tache: TacheLue, champ: string, contexte?: ContexteFiche): Valeur {
  return fiche(tache, contexte)[champ] ?? null;
}

/** Indicateur à oui : vrai, 1, ou un texte « oui », « vrai », « yes », « true », « x », « 1 ». */
export function estVrai(valeur: Valeur): boolean {
  return valeur === true || valeur === 1 || (typeof valeur === "string" && OUI.includes(comparable(valeur)));
}

/** Valeur telle qu'on l'écrit : date en JJ/MM/AAAA, indicateur en Oui / Non, vide en « (vide) ». */
export function afficherValeur(valeur: Valeur, type: TypeChamp): string {
  if (valeur === null || valeur === "") return "(vide)";
  if (type === "date" && typeof valeur === "number") return formater(valeur, "JJ/MM/AAAA");
  if (type === "indicateur") return estVrai(valeur) ? "Oui" : "Non";
  if (type === "duree" && typeof valeur === "number") return `${valeur} j`;
  return String(valeur);
}

// Texte comparable : sans accents ni casse, espaces de bord retirés.
function comparable(texte: string): string {
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

// Ordre de deux valeurs non vides : nombres par valeur, le reste comme texte ; null si l'une est vide.
function ordre(a: Valeur, b: Valeur): number | null {
  if (a === null || b === null) return null;
  return typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
}

/** Une tâche répond-elle à la condition ? Une date se compare au jour près ; `relatif` : la valeur est un nombre de jours depuis la date d'état. */
export function evaluer(condition: Condition, champs: Fiche, dateEtat: Instant | null): boolean {
  const brute = champs[condition.champ] ?? null;
  const estDate = condition.relatif === true || typeDe(condition.champ, []) === "date";
  // Valeur ramenée à sa forme comparable : jour d'une date, texte sans accents ni casse.
  const net = (v: Valeur): Valeur => (estDate && typeof v === "number" ? debutJour(v) : typeof v === "string" ? comparable(v) : v);
  // Valeur attendue : un nombre de jours relatif devient une date ; sans date d'état, il ne vaut rien.
  const attendue = (v: Valeur): Valeur => (condition.relatif && typeof v === "number" ? (dateEtat === null ? null : dateEtat + v * JOUR) : v);
  const a = net(brute);
  const liste = (Array.isArray(condition.valeur) ? condition.valeur : [condition.valeur]).map((v) => net(attendue(v)));
  const b = liste[0] ?? null;
  const egal = (x: Valeur, y: Valeur) => (x === null || y === null ? x === y : ordre(x, y) === 0);
  const o = ordre(a, b);
  switch (condition.op) {
    case "egal": return egal(a, b);
    case "different": return !egal(a, b);
    case "contient": return a !== null && b !== null && String(a).includes(String(b));
    case "commence": return a !== null && b !== null && String(a).startsWith(String(b));
    case "vide": return brute === null || brute === "";
    case "nonVide": return brute !== null && brute !== "";
    case "sup": case "apres": return o !== null && o > 0;
    case "supEgal": return o !== null && o >= 0;
    case "inf": case "avant": return o !== null && o < 0;
    case "infEgal": return o !== null && o <= 0;
    case "dans": return liste.some((v) => egal(a, v));
    case "vrai": return estVrai(brute);
    case "faux": return !estVrai(brute);
  }
}

/** Une tâche répond-elle au filtre ? `tous` : toutes les conditions, sinon au moins une ; sans condition : oui. */
export function repond(filtre: Filtre, champs: Fiche, dateEtat: Instant | null): boolean {
  if (filtre.conditions.length === 0) return true;
  return filtre.tous ? filtre.conditions.every((c) => evaluer(c, champs, dateEtat)) : filtre.conditions.some((c) => evaluer(c, champs, dateEtat));
}

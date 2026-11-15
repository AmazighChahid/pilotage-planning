// Conditions des règles et du filtre (F30, F31) : opérateurs proposés selon le type du champ, valeur de départ, valeurs présentes, phrase qui décrit une condition. Pur, sans DOM.
import { afficherValeur, formater, titreDe, typeDe, type Fiche } from "../../modele";
import type { ChampSource, Condition, Filtre, Operateur, TypeChamp, Valeur } from "../../types";

/** Opérateur proposé : son libellé selon le type, et ce qu'il attend comme valeur. */
export interface OptionOperateur { op: Operateur; libelle: string; attend: "aucune" | "une" | "liste" }

// Opérateurs de chaque type, dans l'ordre du choix ; le premier est celui d'une condition neuve.
const PAR_TYPE: Record<TypeChamp, OptionOperateur[]> = {
  texte: [
    { op: "contient", libelle: "contient", attend: "une" },
    { op: "egal", libelle: "est", attend: "une" },
    { op: "different", libelle: "n'est pas", attend: "une" },
    { op: "commence", libelle: "commence par", attend: "une" },
    { op: "dans", libelle: "est parmi", attend: "liste" },
    { op: "vide", libelle: "est vide", attend: "aucune" },
    { op: "nonVide", libelle: "n'est pas vide", attend: "aucune" },
  ],
  nombre: [
    { op: "egal", libelle: "=", attend: "une" },
    { op: "different", libelle: "≠", attend: "une" },
    { op: "sup", libelle: ">", attend: "une" },
    { op: "supEgal", libelle: "≥", attend: "une" },
    { op: "inf", libelle: "<", attend: "une" },
    { op: "infEgal", libelle: "≤", attend: "une" },
    { op: "vide", libelle: "est vide", attend: "aucune" },
    { op: "nonVide", libelle: "n'est pas vide", attend: "aucune" },
  ],
  duree: [
    { op: "egal", libelle: "=", attend: "une" },
    { op: "sup", libelle: ">", attend: "une" },
    { op: "supEgal", libelle: "≥", attend: "une" },
    { op: "inf", libelle: "<", attend: "une" },
    { op: "infEgal", libelle: "≤", attend: "une" },
  ],
  date: [
    { op: "avant", libelle: "avant le", attend: "une" },
    { op: "apres", libelle: "après le", attend: "une" },
    { op: "egal", libelle: "le", attend: "une" },
    { op: "infEgal", libelle: "au plus tard le", attend: "une" },
    { op: "supEgal", libelle: "au plus tôt le", attend: "une" },
    { op: "vide", libelle: "sans date", attend: "aucune" },
    { op: "nonVide", libelle: "avec une date", attend: "aucune" },
  ],
  indicateur: [
    { op: "vrai", libelle: "est oui", attend: "aucune" },
    { op: "faux", libelle: "est non", attend: "aucune" },
  ],
};

/** Opérateurs proposés pour un type de champ. */
export const operateursPour = (type: TypeChamp): OptionOperateur[] => PAR_TYPE[type];

/** Option d'un opérateur pour un type ; celle du premier opérateur s'il n'y figure pas. */
export const optionDe = (type: TypeChamp, op: Operateur): OptionOperateur => PAR_TYPE[type].find((o) => o.op === op) ?? PAR_TYPE[type][0];

/** Condition remise d'aplomb après un changement de champ ou d'opérateur : opérateur permis par le type, valeur de la forme attendue. Une date neuve est relative à la date d'état (0 = ce jour-là). */
export function ajuster(condition: Condition, type: TypeChamp): Condition {
  const option = optionDe(type, condition.op);
  const { champ, valeur, relatif } = condition;
  if (option.attend === "aucune") return { champ, op: option.op, valeur: null };
  if (option.attend === "liste") return { champ, op: option.op, valeur: Array.isArray(valeur) ? valeur : valeur === null || valeur === "" ? [] : [valeur] };
  const une = Array.isArray(valeur) ? (valeur[0] ?? null) : valeur;
  if (type === "date") return typeof une === "number" ? { champ, op: option.op, valeur: une, ...(relatif ? { relatif: true } : {}) } : { champ, op: option.op, valeur: 0, relatif: true };
  if (type === "nombre" || type === "duree") return { champ, op: option.op, valeur: typeof une === "number" ? une : 0 };
  return { champ, op: option.op, valeur: une === null ? "" : String(une) };
}

/** Condition neuve sur un champ : son premier opérateur et une valeur de départ. */
export const conditionNeuve = (champ: string, champs: ChampSource[]): Condition => ajuster({ champ, op: operateursPour(typeDe(champ, champs))[0].op, valeur: null }, typeDe(champ, champs));

/** Valeurs distinctes d'un champ dans des fiches, triées, sans les vides. */
export function valeursPresentes(fiches: Fiche[], champ: string): Valeur[] {
  const vues = new Map<string, Valeur>();
  for (const f of fiches) {
    const v = f[champ];
    if (v !== null && v !== undefined && v !== "") vues.set(String(v), v);
  }
  return [...vues.values()].sort((a, b) => (typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "fr", { numeric: true })));
}

/** Écart relatif à la date d'état, en mots : « la date d'état », « la date d'état + 7 j », « la date d'état − 14 j ». */
export const ecartEtat = (jours: number): string => (jours === 0 ? "la date d'état" : `la date d'état ${jours > 0 ? "+" : "−"} ${Math.abs(jours)} j`);
// Opérateurs de date devant une date relative : « avant la date d'état », « au plus tard à la date d'état ».
const RELATIFS: Partial<Record<Operateur, string>> = { avant: "avant", apres: "après", egal: "à", infEgal: "au plus tard à", supEgal: "au plus tôt à" };

/** Valeur d'une condition telle qu'on la lit. */
function texteValeur(condition: Condition, type: TypeChamp): string {
  const v = condition.valeur;
  if (Array.isArray(v)) return v.length ? v.map((x) => afficherValeur(x, type)).join(", ") : "(aucune valeur)";
  if (type === "date" && typeof v === "number") return condition.relatif ? ecartEtat(v) : formater(v, "JJ/MM/AAAA");
  if (type === "texte") return `« ${v ?? ""} »`;
  return afficherValeur(v, type);
}

/** Phrase d'une condition : « Avancement ≥ 100 », « Fin avant la date d'état », « Nom contient « Essais » ». */
export function decrireCondition(condition: Condition, champs: ChampSource[]): string {
  const type = typeDe(condition.champ, champs);
  const option = optionDe(type, condition.op);
  const libelle = (condition.relatif && RELATIFS[option.op]) || option.libelle;
  return [titreDe(condition.champ, champs), libelle, option.attend === "aucune" ? "" : texteValeur(condition, type)].filter(Boolean).join(" ");
}

/** Phrase d'un filtre : ses conditions liées par « et » ou « ou » ; sans condition, « Tous les éléments ». */
export const decrireFiltre = (filtre: Filtre, champs: ChampSource[]): string => (filtre.conditions.length ? filtre.conditions.map((c) => decrireCondition(c, champs)).join(filtre.tous ? " et " : " ou ") : "Toutes les phases et tous les jalons");

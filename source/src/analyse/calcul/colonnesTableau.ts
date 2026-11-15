import { enDate } from "../../lecture/tableau";
import type { Instant, LienLu, PlanningLu, TacheLue, TypeLien, Valeur } from "../../types";

/** Titre ramené à sa forme simple, comme le lecteur de tableaux : minuscules, sans accents ni ponctuation ; « (*)Début » → « debut ». */
const simple = (texte: string): string => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const TITRES: Record<string, string[]> = {
  dureePrevue: ["duree j", "duree initiale", "duree prevue", "duree", "original duration", "planned duration", "duration"],
  debutReel: ["debut reel", "actual start"],
  finReel: ["fin reelle", "actual finish"],
  critique: ["critique o n", "critique", "critical"],
  jalon: ["jalon o n", "jalon", "milestone"],
  contrainte: ["contrainte", "contrainte principale", "type de contrainte", "primary constraint", "constraint type"],
  dateContrainte: ["date de contrainte principale", "date de contrainte", "date contrainte", "primary constraint date", "constraint date"],
  contrainteDure: ["contrainte dure o n", "contrainte dure"],
  ressources: ["ressources", "noms des ressources", "resources", "resource names"],
  predecesseurs: ["predecesseurs", "predecessors"],
  margeTotale: ["marge", "marge totale", "total float", "total slack"],
  margeLibre: ["marge libre", "free float", "free slack"],
  sommaire: ["tache sommaire", "activite sommaire", "summary"],
  typeActivite: ["type d activite", "activity type"],
  finRef: ["baseline finish", "fin de reference", "fin ref"],
  wbs: ["wbs", "code wbs", "nom wbs", "wbs code"],
  notes: ["notes"],
  dateEtat: ["status date", "date d etat", "data date", "date des donnees"],
};

const CONTRAINTES: Record<string, string | null> = {
  "aucune": null, "des que possible": null, "as soon as possible": null,
  "debut le": "Doit commencer le", "doit commencer le": "Doit commencer le", "start on": "Doit commencer le", "must start on": "Doit commencer le",
  "fin le": "Doit finir le", "doit finir le": "Doit finir le", "doit se terminer le": "Doit finir le", "finish on": "Doit finir le", "must finish on": "Doit finir le",
  "debut au plus tot le": "Début au plus tôt le", "ne peut commencer avant le": "Début au plus tôt le", "start on or after": "Début au plus tôt le", "start no earlier than": "Début au plus tôt le",
  "debut au plus tard le": "Début au plus tard le", "ne peut commencer apres le": "Début au plus tard le", "start on or before": "Début au plus tard le", "start no later than": "Début au plus tard le",
  "fin au plus tot le": "Fin au plus tôt le", "ne peut se terminer avant le": "Fin au plus tôt le", "finish on or after": "Fin au plus tôt le", "finish no earlier than": "Fin au plus tôt le",
  "fin au plus tard le": "Fin au plus tard le", "ne peut se terminer apres le": "Fin au plus tard le", "finish on or before": "Fin au plus tard le", "finish no later than": "Fin au plus tard le",
  "le plus tard possible": "Le plus tard possible", "as late as possible": "Le plus tard possible",
  "debut obligatoire le": "Début impératif le", "debut imperatif le": "Début impératif le", "mandatory start": "Début impératif le",
  "fin obligatoire le": "Fin impérative le", "fin imperative le": "Fin impérative le", "mandatory finish": "Fin impérative le",
};

const OUI = new Set(["o", "oui", "y", "yes", "vrai", "true", "x", "1"]);

/** Titre et valeur de la colonne d'un champ ; undefined si le tableau n'a pas la colonne. */
function trouver(champs: Record<string, Valeur>, champ: string): { titre: string; valeur: Valeur } | undefined {
  const titres = TITRES[champ];
  for (const [id, v] of Object.entries(champs)) if (id.startsWith("col:") && titres.includes(simple(id.slice(4)))) return { titre: id.slice(4), valeur: v };
  return undefined;
}

/** Valeur d'une colonne d'après son titre ; undefined si le tableau n'a pas la colonne. */
const colonne = (champs: Record<string, Valeur>, champ: string): Valeur | undefined => trouver(champs, champ)?.valeur;

const enOui = (v: Valeur): boolean => v === true || v === 1 || (typeof v === "string" && OUI.has(v.trim().toLowerCase()));
/** Oui / non d'une colonne ; null si la colonne manque ou si la cellule est vide. */
const ouiNon = (v: Valeur | undefined): boolean | null => (v === undefined || v === null ? null : enOui(v));
const enNombre = (v: Valeur): number | null => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v.replace(",", "."))) ? Number(v.replace(",", ".")) : null);
const enInstant = (v: Valeur): Instant | null => (typeof v === "number" ? v : typeof v === "string" ? enDate(v) : null);
const enTexte = (v: Valeur): string | null => (v === null || v === "" ? null : String(v).trim() || null);

export function liensDuTexte(texte: string): LienLu[] {
  return texte
    .split(/;|,(?=\D)/)
    .map((j) => j.trim())
    .filter((j) => j !== "" && j !== "—")
    .map((jeton) => {
      const m = /^(.+?)(FD|DD|FF|DF|FS|SS|SF)([+-]\d+(?:[.,]\d+)?)?$/i.exec(jeton);
      if (!m) return { de: jeton, type: "FD" as TypeLien, decalage: 0 };
      const type = m[2].toUpperCase();
      return { de: m[1].trim(), type: ({ FS: "FD", SS: "DD", SF: "DF" }[type] ?? type) as TypeLien, decalage: m[3] ? Number(m[3].replace(",", ".")) : 0 };
    });
}

/** Tâche d'un tableau dont les colonnes reconnues deviennent les champs de l'analyse ; un champ déjà porté par la tâche (rôle de la correspondance) l'emporte. */
export function depuisColonnes(t: TacheLue): TacheLue {
  const c = t.champs;
  const lire = (champ: string) => colonne(c, champ);
  const type = enTexte(lire("typeActivite") ?? null);
  const typeSimple = type === null ? "" : simple(type);
  const contrainteBrute = enTexte(lire("contrainte") ?? null);
  const contrainte = contrainteBrute === null ? null : simple(contrainteBrute) in CONTRAINTES ? CONTRAINTES[simple(contrainteBrute)] : contrainteBrute;
  const ajoutes: Record<string, Valeur> = {
    dureePrevue: enNombre(lire("dureePrevue") ?? null),
    debutReel: enInstant(lire("debutReel") ?? null),
    finReel: enInstant(lire("finReel") ?? null),
    critique: ouiNon(lire("critique")),
    contrainte,
    dateContrainte: enInstant(lire("dateContrainte") ?? null),
    contrainteDure: ouiNon(lire("contrainteDure")),
    ressources: enTexte(lire("ressources") ?? null),
    margeTotale: enNombre(lire("margeTotale") ?? null),
    margeLibre: enNombre(lire("margeLibre") ?? null),
    finRef: enInstant(lire("finRef") ?? null),
    wbs: enTexte(lire("wbs") ?? null),
    notes: enTexte(lire("notes") ?? null),
    typeActivite: /effort/.test(typeSimple) ? "loe" : /wbs/.test(typeSimple) ? "wbs" : null,
  };
  const champs: Record<string, Valeur> = { ...c };
  for (const [id, v] of Object.entries(ajoutes)) if (v !== null && champs[id] === undefined) champs[id] = v;
  const predecesseurs = enTexte(lire("predecesseurs") ?? null);
  const jalon = ouiNon(lire("jalon"));
  return {
    ...t,
    champs,
    liens: t.liens.length || predecesseurs === null ? t.liens : liensDuTexte(predecesseurs),
    jalon: jalon ?? (/jalon|milestone/.test(typeSimple) || t.jalon),
    recap: t.recap || ouiNon(lire("sommaire")) === true,
  };
}

/** Textes non numériques des colonnes de nombre que lit l'analyse (durée, marges) : « « Duree (j) » activité « 12 » (« abc ») » ; ils sont lus vides. */
export function nombresIllisibles(t: TacheLue): string[] {
  return ["dureePrevue", "margeTotale", "margeLibre"].flatMap((champ) => {
    const c = trouver(t.champs, champ);
    return c && typeof c.valeur === "string" && c.valeur.trim() !== "" && enNombre(c.valeur) === null ? [`« ${c.titre} » activité « ${t.cle} » (« ${c.valeur.trim()} »)`] : [];
  });
}

export function dateEtatTableau(planning: PlanningLu): Instant | null {
  if (planning.format !== "excel" && planning.format !== "csv") return null;
  for (const t of planning.taches) {
    const v = enInstant(colonne(t.champs, "dateEtat") ?? null);
    if (v !== null) return v;
  }
  return null;
}

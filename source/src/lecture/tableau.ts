// Lecteur des tableaux Excel et CSV : feuilles et en-têtes, rôles des colonnes devinés d'après leur titre, lignes → tâches ; cellules en erreur signalées.
import ExcelJS from "exceljs";
import type { CorrespondanceTableau, Instant, PlanningLu, TacheLue, TypeChamp, Valeur } from "../types";
import { CHAMPS_FIXES, citer, hierarchie, listerChamps, sansExtension, type Definitions } from "./commun";

/** Valeur d'une cellule : texte (CSV, Excel), nombre, indicateur, date (Excel) ; null = vide. */
type Cellule = string | number | boolean | Date | null;
/** `erreurs` : cellules d'Excel en erreur (#N/A, #DIV/0!…), lues vides : leur rang dans la ligne et leur texte. */
export interface Feuille { nom: string; entetes: string[]; lignes: { numero: number; cellules: Cellule[]; erreurs?: { colonne: number; texte: string }[] }[] }
export interface Fichier { nom: string; octets: Uint8Array }

/** Titre ramené à sa forme simple : minuscules, sans accents ni ponctuation. */
const simple = (texte: string): string => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const SYNONYMES: [keyof Omit<CorrespondanceTableau, "feuille" | "avancementSur1">, string[]][] = [
  ["cle", ["n unique", "numero unique", "id unique", "unique id", "uid", "id d activite", "id activite", "activity id", "code activite", "cle", "code", "n", "no", "numero", "id", "id tache"]],
  ["nom", ["nom de la tache", "nom", "tache", "task name", "name", "nom de l activite", "activite", "activity name", "libelle", "designation", "intitule", "task"]],
  // « Début planifié » seul est le début du planning ; à côté d'une colonne « Début », il reste le début de référence.
  ["debut", ["debut", "date de debut", "date debut", "start", "start date", "debut planifie"]],
  ["fin", ["fin", "date de fin", "date fin", "finish", "end", "finish date", "end date", "fin planifiee"]],
  ["avancement", ["acheve", "pourcentage acheve", "achevement", "avancement", "pourcentage d avancement", "complete", "percent complete", "progress"]],
  ["niveau", ["niveau hierarchique", "niveau", "outline level", "level"]],
  ["jalon", ["jalon", "milestone", "jalon o n"]],
  ["debutRef", ["debut de reference", "debut reference", "debut ref", "debut planifie", "baseline start"]],
  ["finRef", ["fin de reference", "fin reference", "fin ref", "fin planifiee", "baseline finish"]],
  ["echeance", ["echeance", "date d echeance", "date limite", "deadline"]],
];

/** Rôles proposés d'après les titres des colonnes, en français et en anglais ; une colonne ne sert qu'un rôle. */
export function devinerCorrespondance(entetes: string[], feuille: string | null): CorrespondanceTableau {
  const c: CorrespondanceTableau = { feuille, nom: null, debut: null, fin: null, cle: null, avancement: null, avancementSur1: false, niveau: null, jalon: null, debutRef: null, finRef: null, echeance: null };
  const prises = new Set<string>();
  for (const [role, titres] of SYNONYMES) {
    for (const titre of titres) {
      const trouve = entetes.find((e) => !prises.has(e) && simple(e) === titre);
      if (trouve !== undefined) {
        c[role] = trouve;
        prises.add(trouve);
        break;
      }
    }
  }
  return c;
}

/** Texte d'un CSV : UTF-8 (marque ou contenu valide), sinon Windows-1252. */
function decoderCsv(octets: Uint8Array): string {
  if (octets[0] === 0xef && octets[1] === 0xbb && octets[2] === 0xbf) return new TextDecoder("utf-8").decode(octets.subarray(3));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(octets);
  } catch {
    return new TextDecoder("windows-1252").decode(octets);
  }
}

/** Lignes d'un CSV, champs entre guillemets compris ; le séparateur (« ; », « , » ou tabulation) est le plus fréquent de la première ligne. */
function lignesCsv(texte: string): string[][] {
  const premiere = texte.slice(0, texte.indexOf("\n") + 1 || texte.length).replace(/"[^"]*"/g, "");
  const sep = [";", ",", "\t"].map((s) => [s, premiere.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let champ = "";
  let guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (guillemets) {
      if (c === "\"" && texte[i + 1] === "\"") { champ += "\""; i++; }
      else if (c === "\"") guillemets = false;
      else champ += c;
    } else if (c === "\"") guillemets = true;
    else if (c === sep) { ligne.push(champ); champ = ""; }
    else if (c === "\n") { ligne.push(champ.replace(/\r$/, "")); lignes.push(ligne); ligne = []; champ = ""; }
    else champ += c;
  }
  if (champ !== "" || ligne.length) lignes.push([...ligne, champ.replace(/\r$/, "")]);
  return lignes;
}

/** Valeur simple d'une cellule ExcelJS : texte enrichi, formule (son résultat), lien (son texte). */
function celluleExcel(v: ExcelJS.CellValue): Cellule {
  if (v === null || v === undefined) return null;
  if (v instanceof Date || typeof v !== "object") return v;
  if ("richText" in v) return v.richText.map((r) => r.text).join("");
  if ("result" in v) return v.result instanceof Date || typeof v.result !== "object" ? (v.result ?? null) : null;
  if ("text" in v) return typeof v.text === "string" ? v.text : null;
  return null;
}

/** Texte de l'erreur d'une cellule ExcelJS (valeur ou résultat de formule en erreur) ; null si elle n'est pas en erreur. */
function erreurExcel(v: ExcelJS.CellValue): string | null {
  if (v === null || typeof v !== "object" || v instanceof Date) return null;
  if ("error" in v) return String(v.error);
  if ("result" in v && v.result !== null && typeof v.result === "object" && "error" in v.result) return String(v.result.error);
  return null;
}

// Texte d'une cellule en erreur, tel qu'Excel l'écrit dans un CSV, en anglais ou en français.
const ERREUR_TEXTE = /^#(N\/A|NULL!|DIV\/0!|VALUE!|VALEUR!|REF!|NAME\?|NOM\?|NUM!|NOMBRE!|SPILL!|CALC!)$/;

/** En-têtes = première ligne qui a au moins deux cellules remplies ; lignes suivantes non vides. */
function feuille(nom: string, lignes: Feuille["lignes"]): Feuille {
  const vide = (c: Cellule) => c === null || (typeof c === "string" && c.trim() === "");
  const i = lignes.findIndex((l) => l.cellules.filter((c) => !vide(c)).length >= 2);
  if (i < 0) return { nom, entetes: [], lignes: [] };
  const entetes = lignes[i].cellules.map((c) => (vide(c) ? "" : String(c).replace(/\s+/g, " ").trim()));
  return { nom, entetes, lignes: lignes.slice(i + 1).filter((l) => l.cellules.some((c) => !vide(c))) };
}

/** Feuilles d'un classeur ou du CSV (une seule, au nom du fichier). */
export async function lireFeuilles(fichier: Fichier, format: "excel" | "csv"): Promise<Feuille[]> {
  if (format === "csv") return [feuille(sansExtension(fichier.nom), lignesCsv(decoderCsv(fichier.octets)).map((cellules, i) => ({ numero: i + 1, cellules })))];
  const classeur = new ExcelJS.Workbook();
  try {
    await classeur.xlsx.load(fichier.octets as unknown as ExcelJS.Buffer);
  } catch (e) {
    throw new Error("Ce classeur Excel est illisible ou endommagé : ouvrez-le dans Excel et enregistrez-le de nouveau au format .xlsx.", { cause: e });
  }
  return classeur.worksheets.map((ws) => {
    const lignes: Feuille["lignes"] = [];
    ws.eachRow({ includeEmpty: false }, (row, numero) => {
      // Les valeurs d'une ligne ExcelJS commencent à l'indice 1.
      const valeurs = row.values as ExcelJS.CellValue[];
      const cellules = Array.from({ length: Math.max(0, valeurs.length - 1) }, (_, j) => celluleExcel(valeurs[j + 1]));
      const erreurs = cellules.flatMap((_, j) => { const texte = erreurExcel(valeurs[j + 1]); return texte === null ? [] : [{ colonne: j, texte }]; });
      lignes.push(erreurs.length ? { numero, cellules, erreurs } : { numero, cellules });
    });
    return feuille(ws.name, lignes);
  });
}

/** Date d'une cellule : date Excel, « JJ/MM/AAAA [HH:MM[:SS]] » (jour de la semaine en tête toléré, année sur deux chiffres comprise) ou ISO. */
export function enDate(c: Cellule): Instant | null {
  if (c instanceof Date) return c.getTime();
  if (typeof c !== "string") return null;
  const t = c.trim();
  const fr = /^(?:\p{L}+\.?\s+)?(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/u.exec(t);
  if (fr) return Date.UTC(fr[3].length === 2 ? 2000 + +fr[3] : +fr[3], +fr[2] - 1, +fr[1], +(fr[4] ?? 0), +(fr[5] ?? 0), +(fr[6] ?? 0));
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(t);
  return iso ? Date.UTC(+iso[1], +iso[2] - 1, +iso[3], +(iso[4] ?? 0), +(iso[5] ?? 0), +(iso[6] ?? 0)) : null;
}

/** Nombre d'une cellule : « 12,5 », « 1 234 », « 45 % » ; null si vide ou illisible. */
function enNombre(c: Cellule): number | null {
  if (typeof c === "number") return c;
  if (typeof c !== "string") return null;
  const net = c.replace(/[\s  %]/g, "").replace(",", ".");
  return net !== "" && Number.isFinite(Number(net)) ? Number(net) : null;
}

const VRAI = new Set(["oui", "yes", "vrai", "true", "1", "x"]);
const BOOLEENS = new Set([...VRAI, "non", "no", "faux", "false", "0"]);
// « O » (oui) d'une colonne « Jalon (O/N) » : vrai, sans faire d'une colonne O / N une colonne d'indicateurs.
const enBooleen = (c: Cellule): boolean => c === true || (c !== null && (VRAI.has(String(c).trim().toLowerCase()) || String(c).trim().toLowerCase() === "o"));
const enTexte = (c: Cellule): string => (c === null ? "" : c instanceof Date ? c.toISOString().slice(0, 16) : String(c).trim());

/** Premières lignes de données d'une feuille, en texte et dans l'ordre des en-têtes : l'aperçu de la correspondance des colonnes. */
export const premieresLignes = (f: Feuille, nombre: number): string[][] => f.lignes.slice(0, nombre).map((l) => f.entetes.map((_, j) => { const c = l.cellules[j] ?? null; return c instanceof Date ? c.toISOString().slice(0, 10).split("-").reverse().join("/") : enTexte(c); }));

/** Type d'une colonne hors rôles, d'après toutes ses valeurs remplies. */
function typeColonne(valeurs: Cellule[]): TypeChamp {
  const remplies = valeurs.filter((v) => v !== null && enTexte(v) !== "");
  if (!remplies.length) return "texte";
  if (remplies.every((v) => enDate(v) !== null)) return "date";
  if (remplies.every((v) => enNombre(v) !== null)) return "nombre";
  if (remplies.every((v) => typeof v === "boolean" || BOOLEENS.has(enTexte(v).toLowerCase()))) return "indicateur";
  return "texte";
}

/** Valeur d'une colonne hors rôles, selon son type. */
function valeurColonne(c: Cellule, type: TypeChamp): Valeur {
  if (c === null || enTexte(c) === "") return null;
  if (type === "date") return enDate(c);
  if (type === "nombre") return enNombre(c);
  if (type === "indicateur") return enBooleen(c);
  return enTexte(c);
}

/** Tâches d'une feuille selon la correspondance des colonnes. */
export function lireFeuille(fichier: string, format: "excel" | "csv", f: Feuille, c: CorrespondanceTableau): PlanningLu {
  const index = (titre: string | null) => (titre === null ? -1 : f.entetes.indexOf(titre));
  if (index(c.nom) < 0) throw new Error(`La colonne du nom des tâches n'est pas désignée dans « ${f.nom} » : choisissez-la dans la correspondance des colonnes.`);
  if (index(c.debut) < 0) throw new Error(`La colonne de la date de début n'est pas désignée dans « ${f.nom} » : choisissez-la dans la correspondance des colonnes.`);
  const roles = new Set([c.nom, c.debut, c.fin, c.cle, c.avancement, c.niveau, c.jalon, c.debutRef, c.finRef, c.echeance].filter((r) => r !== null));
  const autres = f.entetes.map((titre, i) => ({ titre, i })).filter((x) => x.titre !== "" && !roles.has(x.titre) && f.entetes.indexOf(x.titre) === x.i).map((x) => ({ ...x, type: typeColonne(f.lignes.map((l) => l.cellules[x.i] ?? null)) }));
  const cellule = (l: Feuille["lignes"][number], titre: string | null): Cellule => (index(titre) < 0 ? null : l.cellules[index(titre)] ?? null);

  const taches: TacheLue[] = [];
  // Cellules en erreur des lignes lues : celles d'Excel (lues vides) et les textes d'erreur d'un CSV (gardés tels quels).
  const enErreur: string[] = [];
  const nonNumeriques: string[] = [];
  for (const l of f.lignes) {
    for (const e of l.erreurs ?? []) enErreur.push(`« ${f.entetes[e.colonne] || `colonne ${e.colonne + 1}`} » ligne ${l.numero} (${e.texte})`);
    l.cellules.forEach((v, j) => { if (typeof v === "string" && ERREUR_TEXTE.test(v.trim())) enErreur.push(`« ${f.entetes[j] || `colonne ${j + 1}`} » ligne ${l.numero} (${v.trim()})`); });
    const nom = enTexte(cellule(l, c.nom));
    const debut = enDate(cellule(l, c.debut));
    // Ligne sans nom ni début : ligne de séparation, écartée.
    if (nom === "" && debut === null) continue;
    let fin = enDate(cellule(l, c.fin));
    // Sans colonne jalon : une tâche qui a un début et pas de fin est un jalon.
    const jalon = c.jalon !== null ? enBooleen(cellule(l, c.jalon)) : debut !== null && fin === null;
    if (jalon && fin === null) fin = debut;
    const avancement = enNombre(cellule(l, c.avancement));
    // Texte non numérique dans une colonne de nombre (avancement, niveau) : lu vide, signalé.
    for (const titre of [c.avancement, c.niveau]) {
      const v = cellule(l, titre);
      if (v !== null && enTexte(v) !== "" && enNombre(v) === null && !(typeof v === "string" && ERREUR_TEXTE.test(v.trim()))) nonNumeriques.push(`« ${titre} » ligne ${l.numero} (« ${enTexte(v)} »)`);
    }
    const champs: Record<string, Valeur> = { debutRef: enDate(cellule(l, c.debutRef)), finRef: enDate(cellule(l, c.finRef)), echeance: enDate(cellule(l, c.echeance)) };
    for (const a of autres) champs[`col:${a.titre}`] = valeurColonne(l.cellules[a.i] ?? null, a.type);
    for (const k of Object.keys(champs)) if (champs[k] === null) delete champs[k];
    const cle = c.cle !== null ? enTexte(cellule(l, c.cle)) : "";
    taches.push({
      cle: cle || String(l.numero),
      numero: null,
      rang: taches.length + 1,
      nom,
      niveau: Math.max(1, Math.round(enNombre(cellule(l, c.niveau)) ?? 1)),
      parent: null,
      recap: false,
      jalon,
      debut,
      fin,
      avancement: avancement === null ? null : c.avancementSur1 ? avancement * 100 : avancement,
      champs,
      liens: [],
    });
  }
  hierarchie(taches);
  const definitions: Definitions = { debutRef: CHAMPS_FIXES.debutRef, finRef: CHAMPS_FIXES.finRef, echeance: CHAMPS_FIXES.echeance };
  for (const a of autres) definitions[`col:${a.titre}`] = { titre: a.titre, type: a.type };
  const alias: Record<string, string> = {};
  for (const role of ["debutRef", "finRef", "echeance"] as const) if (c[role] !== null) alias[role] = c[role];
  const debuts = taches.map((t) => t.debut).filter((d) => d !== null);
  const fins = taches.map((t) => t.fin).filter((d) => d !== null);
  return {
    format,
    fichier,
    titre: sansExtension(fichier),
    dateEtat: null,
    debut: debuts.length ? Math.min(...debuts) : null,
    fin: fins.length ? Math.max(...fins) : null,
    taches,
    champs: listerChamps(taches, definitions, alias),
    avertissements: [
      ...(enErreur.length ? [`Cellules en erreur (${enErreur.length}) : ${citer(enErreur)}.`] : []),
      ...(nonNumeriques.length ? [`Nombres illisibles, lus vides (${nonNumeriques.length}) : ${citer(nonNumeriques)}.`] : []),
    ],
  };
}

// Adaptateur du lecteur .mpp (dossier mpp/, repris de mpp-viewer) : son modèle → PlanningLu, ses erreurs → messages français.
import CFB from "cfb";
import type { LienLu, PlanningLu, TacheLue, TypeLien, Valeur } from "../types";
import { CONTRAINTES, DEFINITIONS_MS_PROJECT, champPerso, decalagePourcent, enJours, instant, listerChamps, margeParDates, sansExtension, type Calendrier, type Journee } from "./commun";
import { MppError } from "./mpp/errors.js";
import { readMpp, type DureeMpp, type ModeleMpp, type TacheMpp } from "./mpp/reader.js";

// Types de lien du lecteur → types de l'app.
const LIENS: Record<string, TypeLien> = { FINISH_START: "FD", START_START: "DD", FINISH_FINISH: "FF", START_FINISH: "DF" };

// Versions refusées, d'après le message du lecteur.
const VERSIONS: [RegExp, string][] = [[/Project 4\.0/, "Project 4.0"], [/Project 98/, "Project 98"], [/2000, 2002 or 2003/, "Project 2000, 2002 ou 2003"], [/Project 2007/, "Project 2007"]];

/** Message français d'une erreur du lecteur. */
function messageFrancais(e: MppError): string {
  switch (e.code) {
    case "password": return "Ce planning est protégé par un mot de passe : ouvrez-le dans Project, retirez le mot de passe (Fichier › Informations › Protéger) puis enregistrez-le.";
    case "unsupported-version": {
      const version = VERSIONS.find(([motif]) => motif.test(e.message))?.[1];
      return version ? `Ce planning est au format de ${version}, que Master plan ne lit pas : ouvrez-le dans Project et enregistrez-le au format actuel (Project 2010 ou ultérieur).` : "Ce format de Project n'est pas lu : ouvrez le planning dans Project et enregistrez-le au format actuel.";
    }
    case "not-ole":
    case "not-mpp": return "Ce fichier n'est pas un planning MS Project (.mpp), ou il est endommagé.";
    default: return "Ce planning MS Project est endommagé ou d'une structure non lue : ouvrez-le dans Project et enregistrez-le de nouveau.";
  }
}

/** Texte brut de notes en RTF : groupes d'en-tête écartés, paragraphes en sauts de ligne, caractères codés rendus. */
export function texteRtf(rtf: string): string {
  if (!rtf.startsWith("{\\rtf")) return rtf.trim();
  const ignores = new Set(["fonttbl", "colortbl", "stylesheet", "info", "pict", "header", "footer", "listtable", "listoverridetable", "generator"]);
  const cp1252 = new TextDecoder("windows-1252");
  const pile: boolean[] = [];
  let ignore = false;
  let texte = "";
  for (let i = 0; i < rtf.length; i++) {
    const c = rtf[i];
    if (c === "{") { pile.push(ignore); continue; }
    if (c === "}") { ignore = pile.pop() ?? false; continue; }
    if (c === "\r" || c === "\n") continue;
    if (c !== "\\") { if (!ignore) texte += c; continue; }
    const suivant = rtf[i + 1];
    // Symboles échappés : barre, accolades.
    if (suivant === "\\" || suivant === "{" || suivant === "}") { if (!ignore) texte += suivant; i++; continue; }
    // Destination facultative « \* » : tout le groupe est ignoré.
    if (suivant === "*") { ignore = true; i++; continue; }
    // Caractère codé « \'e9 » dans la page de code Windows-1252.
    if (suivant === "'") { if (!ignore) texte += cp1252.decode(new Uint8Array([parseInt(rtf.slice(i + 2, i + 4), 16)])); i += 3; continue; }
    const m = /^([a-z]+)(-?\d+)? ?/.exec(rtf.slice(i + 1));
    if (!m) { i++; continue; }
    i += m[0].length;
    const mot = m[1];
    if (ignores.has(mot)) ignore = true;
    else if (ignore) continue;
    else if (mot === "par" || mot === "line") texte += "\n";
    else if (mot === "tab") texte += "\t";
    // Caractère Unicode « \u233 » suivi de son substitut d'un caractère.
    else if (mot === "u" && m[2]) { texte += String.fromCharCode((Number(m[2]) + 65536) % 65536); i++; }
  }
  return texte.replace(/\n+$/, "").trim();
}

/** Valeur d'un champ personnalisé : une durée en jours, le reste tel quel. */
const valeurPerso = (v: string | number | boolean | DureeMpp, cal: Calendrier): Valeur => (typeof v === "object" ? enJours(v.value, v.units, cal) : v);

/** Durée du lecteur en jours ; null si elle manque. */
const jours = (d: DureeMpp | null, cal: Calendrier): number | null => (d ? enJours(d.value, d.units, cal) : null);

function tacheLue(t: TacheMpp, rang: number, cal: Calendrier, journee: Journee, ressources: Map<number, string[]>, durees: Map<number, number | null>): TacheLue {
  const champs: Record<string, Valeur> = {
    debutRef: instant(t.baselineStart),
    finRef: instant(t.baselineFinish),
    debutReel: instant(t.actualStart),
    finReel: instant(t.actualFinish),
    echeance: instant(t.deadline),
    wbs: t.wbs,
    notes: t.notes ? texteRtf(t.notes) || null : null,
    ressources: ressources.get(t.uid)?.join("; ") ?? null,
    contrainte: CONTRAINTES[t.constraintType] ?? null,
    travail: t.work?.value || null,
    cout: t.cost || null,
    dureePrevue: jours(t.duration, cal),
    // Project n'enregistre pas la marge totale : elle se déduit des dates au plus tôt et au plus tard.
    margeTotale: margeParDates({ debutTot: instant(t.earlyStart), finTot: instant(t.earlyFinish), debutTard: instant(t.lateStart), finTard: instant(t.lateFinish) }, t.actualStart !== null, t.constraintType === 1, journee),
    margeLibre: jours(t.freeSlack, cal),
    dateContrainte: instant(t.constraintDate),
    inactive: t.active ? null : true,
  };
  // Champs personnalisés renseignés : le lecteur ne rend que ceux qui ont une valeur.
  for (const { field, value } of t.customFields) {
    const p = champPerso(field);
    if (p) champs[p.id] = p.type === "date" ? instant(value as string) : valeurPerso(value, cal);
  }
  for (const id of Object.keys(champs)) if (champs[id] === null) delete champs[id];
  // Un décalage en pourcentage se compte sur la durée du prédécesseur.
  const decalage = (p: TacheMpp["predecessors"][number]): number => (!p.lag ? 0 : p.lag.units.endsWith("PERCENT") ? decalagePourcent(p.lag.value, durees.get(p.uid) ?? null) : enJours(p.lag.value, p.lag.units, cal));
  const liens: LienLu[] = t.predecessors.map((p) => ({ de: String(p.uid), type: LIENS[p.type] ?? "FD", decalage: decalage(p) }));
  return {
    cle: String(t.uid),
    numero: t.uid,
    rang,
    nom: t.name ?? "",
    niveau: t.outlineLevel ?? 1,
    parent: t.parentUid ? String(t.parentUid) : null,
    recap: t.summary,
    jalon: t.milestone,
    debut: instant(t.start),
    fin: instant(t.finish),
    avancement: t.percentComplete,
    champs,
    liens,
  };
}

/** Lit un .mpp (Project 2010 à 365). */
export function lireMpp(nom: string, octets: Uint8Array): PlanningLu {
  let modele: ModeleMpp;
  try {
    modele = readMpp(octets, CFB);
  } catch (e) {
    if (e instanceof MppError) throw new Error(messageFrancais(e));
    throw e;
  }
  const cal: Calendrier = { minutesParJour: modele.calendar.minutesPerDay, minutesParSemaine: modele.calendar.minutesPerWeek, joursParMois: modele.calendar.daysPerMonth };
  // Journée de travail du projet ; sans ses heures, la journée entière.
  const journee: Journee = { debut: modele.calendar.startMinutes, fin: modele.calendar.endMinutes || 1440 };
  const noms = new Map(modele.resources.map((r) => [r.uid, r.name]));
  const ressources = new Map<number, string[]>();
  for (const a of modele.assignments) {
    const n = a.resourceUid === null ? null : noms.get(a.resourceUid);
    if (n && !ressources.get(a.taskUid)?.includes(n)) ressources.set(a.taskUid, [...(ressources.get(a.taskUid) ?? []), n]);
  }
  // La tâche projet (N° unique 0) et les lignes vides n'y figurent pas.
  // Durée de chaque tâche en jours, pour les décalages en pourcentage.
  const durees = new Map(modele.tasks.map((t) => [t.uid, jours(t.duration, cal)]));
  const taches = modele.tasks.filter((t) => t.uid !== 0 && !t.null).map((t, i) => tacheLue(t, i + 1, cal, journee, ressources, durees));
  const alias: Record<string, string> = {};
  for (const [field, a] of Object.entries(modele.customFieldNames.task)) {
    const p = champPerso(field);
    if (p) alias[p.id] = a;
  }
  const avertissements: string[] = [];
  const listes = modele.lookupFields.map((f) => champPerso(f)).filter((p) => p !== null).map((p) => alias[p.id] ?? p.titre);
  if (listes.length) avertissements.push(`Champs à liste de valeurs non lus, laissés vides : ${listes.join(", ")}.`);
  return {
    format: "mpp",
    fichier: nom,
    titre: modele.project.title || sansExtension(nom),
    dateEtat: instant(modele.project.statusDate),
    debut: instant(modele.project.start),
    fin: instant(modele.project.finish),
    taches,
    champs: listerChamps(taches, DEFINITIONS_MS_PROJECT, alias),
    avertissements,
  };
}

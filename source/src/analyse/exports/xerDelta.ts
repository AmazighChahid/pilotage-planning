import { instant, sansExtension } from "../../lecture/commun";
import { projetsDuXer } from "../../lecture/xer";
import { formater } from "../../modele";
import { JOUR, type Instant, type PlanningLu } from "../../types";
import { reprevisions } from "../calcul";
import type { Seance2MLA } from "../types";

/** Rubrique de carnet de P6 (MEMOTYPE) qui reçoit les commentaires : reprise si le XER source la porte, déclarée sinon. */
export const RUBRIQUE_2MLA = "2MLA";
/** Contrainte posée pour un début re-prévu : « Début au plus tôt le » (Start On or After). */
export const CONTRAINTE_DEBUT = "CS_MSOA";

// Blocs sans lesquels P6 ne rattache pas une activité : le fichier est refusé s'ils manquent.
const OBLIGATOIRES = ["PROJECT", "PROJWBS", "TASK"];
const SI_PRESENTS = ["OBS", "SCHEDOPTIONS", "CALENDAR"];
// Champs d'un export P6, pour un bloc absent du source.
const CHAMPS_MEMOTYPE = ["memo_type_id", "seq_num", "eps_flag", "proj_flag", "wbs_flag", "task_flag", "memo_type"];
const CHAMPS_TASKMEMO = ["memo_id", "task_id", "memo_type_id", "proj_id", "task_memo"];

/** Bloc d'un XER : nom, champs du `%F`, valeurs brutes de chaque `%R` (guillemets doublés gardés). */
interface Bloc { nom: string; champs: string[]; lignes: string[][] }

/** Activité écrite dans TASK : contrainte de début et fin prévue posées (texte P6), commentaire écrit en mémo. */
export interface TacheEcrite { cle: string; nom: string; debut: string | null; fin: string | null; memo: boolean }
/** Re-prévision ou commentaire non reporté, avec sa raison. */
export interface RefusDelta { cle: string; raison: string }
export interface DeltaXer {
  /** Fichier à importer (Windows-1252, CRLF) ; null : refusé, `motif` dit pourquoi. */
  octets: Uint8Array | null;
  texte: string;
  motif: string | null;
  ecrites: TacheEcrite[];
  /** Clés des activités dont le commentaire est écrit dans TASKMEMO. */
  memos: string[];
  refusees: RefusDelta[];
  avertissements: string[];
  /** Lignes `%R` écrites par bloc, dans l'ordre du fichier. */
  blocs: { nom: string; lignes: number }[];
}

// Codage Windows-1252 : table inverse du décodeur.
const CP1252 = new Map([...new TextDecoder("windows-1252").decode(Uint8Array.from({ length: 256 }, (_, i) => i))].map((c, i) => [c, i]));
/** Premier caractère que Windows-1252 ne code pas ; null s'il n'y en a aucun. */
const hors1252 = (texte: string): string | null => [...texte].find((c) => !CP1252.has(c)) ?? null;

/** Blocs d'un XER dans l'ordre du fichier, et sa ligne ERMHDR. */
function lireBlocs(texte: string): { entete: string; blocs: Bloc[] } {
  const lignes = texte.split("\n").map((l) => (l.endsWith("\r") ? l.slice(0, -1) : l));
  const blocs: Bloc[] = [];
  for (const ligne of lignes.slice(1)) {
    const champs = ligne.split("\t");
    if (champs[0] === "%T") blocs.push({ nom: champs[1], champs: [], lignes: [] });
    else if (champs[0] === "%F") blocs[blocs.length - 1].champs = champs.slice(1);
    else if (champs[0] === "%R") blocs[blocs.length - 1].lignes.push(champs.slice(1));
  }
  return { entete: lignes[0], blocs };
}

/** Valeur brute d'un champ d'une ligne ; champ absent → "". */
const lire = (b: Bloc, ligne: string[], champ: string): string => ligne[b.champs.indexOf(champ)] ?? "";
/** Ligne `%R` d'un bloc faite de valeurs par champ ; champ non donné → vide. */
const ligneDe = (b: Bloc, valeurs: Record<string, string>): string[] => b.champs.map((c) => valeurs[c] ?? "");
/** Date au format du XER : « AAAA-MM-JJ HH:MM ». */
const texteP6 = (i: Instant): string => new Date(i).toISOString().slice(0, 16).replace("T", " ");
/** Jour de la re-prévision à l'heure de la date du planning (une fin à 0 h finirait la veille) ; sans date au planning, la re-prévision telle quelle. */
const aLHeure = (reprevision: Instant, planning: Instant | null): Instant => (planning === null ? reprevision : Math.floor(reprevision / JOUR) * JOUR + (((planning % JOUR) + JOUR) % JOUR));
const champXer = (texte: string): string => texte.replace(/"/g, "\"\"").replace(/\r\n|\r|\n/g, "\x7f\x7f").replace(/\t/g, " ");
/** Prochain identifiant d'un champ numérique : plus grand du bloc + 1. */
const suivant = (b: Bloc | undefined, champ: string): number => Math.max(0, ...(b?.lignes ?? []).map((l) => Number(lire(b!, l, champ))).filter(Number.isFinite)) + 1;

/** Nom du fichier delta : « <nom du XER source> delta 2MLA <date de réunion AAAA-MM-JJ>.xer ». */
export function nomDelta(fichier: string, seance: Seance2MLA): string {
  return `${sansExtension(fichier)} delta 2MLA ${formater(seance.date, "AAAA-MM-JJ")}.xer`;
}

/** A75 : XER delta d'une séance, fabriqué depuis le XER source (`octets`) de sa version revue (`revue`, planning lu de la version). */
export function xerDelta(octets: Uint8Array, seance: Seance2MLA, revue: PlanningLu): DeltaXer {
  // Projets du fichier : refuse un fichier qui n'est pas un XER (en-tête ERMHDR absent).
  const projets = projetsDuXer(octets);
  const utf8 = octets[0] === 0xef && octets[1] === 0xbb && octets[2] === 0xbf;
  const { entete, blocs } = lireBlocs(new TextDecoder(utf8 ? "utf-8" : "windows-1252").decode(utf8 ? octets.subarray(3) : octets));
  const bloc = (nom: string): Bloc | undefined => blocs.find((b) => b.nom === nom);
  const refusees: RefusDelta[] = [];
  const refuser = (motif: string): DeltaXer => ({ octets: null, texte: "", motif, ecrites: [], memos: [], refusees, avertissements: [], blocs: [] });

  // R-xer-delta : le XER déposé doit être celui de la version revue (blocs indispensables, même projet, même date d'état, toutes les tâches de la séance).
  const manquants = OBLIGATOIRES.filter((n) => !bloc(n));
  if (manquants.length) return refuser(`Blocs indispensables absents du XER : ${manquants.join(", ")}.`);
  const projet = projets.find((p) => p.nom === revue.titre);
  if (!projet) return refuser(`Ce XER porte ${projets.map((p) => `« ${p.nom} »`).join(", ")} ; la version revue est « ${revue.titre} ».`);
  const PROJECT = bloc("PROJECT")!, PROJWBS = bloc("PROJWBS")!, TASK = bloc("TASK")!;
  const etat = instant(lire(PROJECT, PROJECT.lignes.find((l) => lire(PROJECT, l, "proj_id") === projet.id)!, "last_recalc_date"));
  if (etat !== revue.dateEtat) return refuser(`Ce XER est à la date d'état ${etat === null ? "(aucune)" : texteP6(etat)} ; la version revue, à ${revue.dateEtat === null ? "(aucune)" : texteP6(revue.dateEtat)}.`);
  const activites = new Map(TASK.lignes.filter((l) => lire(TASK, l, "proj_id") === projet.id).map((l) => [lire(TASK, l, "task_code"), l]));
  const absentes = seance.lignes.filter((l) => !activites.has(l.cle));
  for (const l of absentes) refusees.push({ cle: l.cle, raison: "absente du XER déposé" });
  if (absentes.length) return refuser(`Ce XER n'est pas celui de la version revue : ${absentes.length} activité${absentes.length > 1 ? "s" : ""} de la séance absente${absentes.length > 1 ? "s" : ""} (${absentes.slice(0, 10).map((l) => l.cle).join(", ")}${absentes.length > 10 ? "…" : ""}).`);

  // Re-prévisions (A62) : début en contrainte « Début au plus tôt le » d'une activité non commencée, fin en fin prévue (expect_end_date).
  const ecrites = new Map<string, TacheEcrite>();
  const modifiees = new Map<string, Record<string, string>>();
  const ecrire = (cle: string): TacheEcrite => ecrites.get(cle) ?? ecrites.set(cle, { cle, nom: lire(TASK, activites.get(cle)!, "task_name"), debut: null, fin: null, memo: false }).get(cle)!;
  for (const r of reprevisions(seance)) {
    const ligne = activites.get(r.cle)!;
    const statut = lire(TASK, ligne, "status_code");
    const contrainte = lire(TASK, ligne, "cstr_type");
    const commencee = lire(TASK, ligne, "act_start_date");
    if (statut === "TK_Complete") {
      refusees.push({ cle: r.cle, raison: "terminée dans le XER : re-prévision non reportée" });
      continue;
    }
    const champs: Record<string, string> = {};
    if (r.reprevisionDebut !== null) {
      if (statut === "TK_Active" || commencee) refusees.push({ cle: r.cle, raison: `commencée le ${commencee.slice(0, 10) || "(date réelle vide)"} : début réel, re-prévision du début non reportée` });
      else if (contrainte && contrainte !== CONTRAINTE_DEBUT) refusees.push({ cle: r.cle, raison: `contrainte ${contrainte} déjà posée : re-prévision du début à reporter à la main dans P6` });
      else Object.assign(champs, { cstr_type: CONTRAINTE_DEBUT, cstr_date: texteP6(aLHeure(r.reprevisionDebut, r.debut)) });
    }
    if (r.reprevisionFin !== null) champs.expect_end_date = texteP6(aLHeure(r.reprevisionFin, r.fin));
    if (!Object.keys(champs).length) continue;
    modifiees.set(r.cle, champs);
    Object.assign(ecrire(r.cle), { debut: champs.cstr_date ?? null, fin: champs.expect_end_date ?? null });
  }

  // Commentaires de la séance : un mémo de la rubrique 2MLA par activité, texte brut daté de la réunion.
  const textes = new Map<string, string>();
  for (const l of seance.lignes) {
    if (!l.commentaire.trim()) continue;
    const texte = `${RUBRIQUE_2MLA} du ${formater(seance.date, "JJ/MM/AAAA")} : ${l.commentaire.trim()}`;
    const hors = hors1252(texte);
    if (hors !== null) refusees.push({ cle: l.cle, raison: `commentaire : caractère « ${hors} » hors de Windows-1252, mémo non écrit` });
    else {
      textes.set(l.cle, texte);
      ecrire(l.cle).memo = true;
    }
  }
  if (!ecrites.size) return refuser("Rien à reporter : aucune re-prévision ni aucun commentaire accepté.");

  // TASK : lignes entières du source, dans son ordre, seuls les champs re-prévus changés ; une activité seulement commentée est déclarée inchangée (règle des références du XER).
  const lignesTache = TASK.lignes.filter((l) => lire(TASK, l, "proj_id") === projet.id && ecrites.has(lire(TASK, l, "task_code")));
  const task: Bloc = { ...TASK, lignes: lignesTache.map((l) => { const champs = modifiees.get(lire(TASK, l, "task_code")) ?? {}; return TASK.champs.map((c, i) => champs[c] ?? l[i]); }) };
  const parents = new Map(PROJWBS.lignes.map((l) => [lire(PROJWBS, l, "wbs_id"), lire(PROJWBS, l, "parent_wbs_id")]));
  const retenus = new Set(PROJWBS.lignes.filter((l) => lire(PROJWBS, l, "proj_node_flag") === "Y").map((l) => lire(PROJWBS, l, "wbs_id")));
  for (const l of lignesTache) for (let w: string | undefined = lire(TASK, l, "wbs_id"); w && !retenus.has(w); w = parents.get(w)) retenus.add(w);
  const projwbs: Bloc = { ...PROJWBS, lignes: PROJWBS.lignes.filter((l) => retenus.has(lire(PROJWBS, l, "wbs_id"))) };
  const CALENDAR = bloc("CALENDAR");
  const calendar = CALENDAR && CALENDAR.champs.includes("proj_id") ? { ...CALENDAR, lignes: CALENDAR.lignes.filter((l) => lire(CALENDAR, l, "proj_id") === projet.id) } : CALENDAR;

  // MEMOTYPE et TASKMEMO : rubrique 2MLA reprise ou déclarée (identifiant au-delà du plus grand), un mémo neuf par commentaire.
  const avertissements: string[] = [];
  const MEMOTYPE = bloc("MEMOTYPE"), TASKMEMO = bloc("TASKMEMO");
  const memotype: Bloc = MEMOTYPE ? { ...MEMOTYPE, lignes: [...MEMOTYPE.lignes] } : { nom: "MEMOTYPE", champs: CHAMPS_MEMOTYPE, lignes: [] };
  const rubrique = memotype.lignes.find((l) => lire(memotype, l, "memo_type") === RUBRIQUE_2MLA);
  const idRubrique = rubrique ? lire(memotype, rubrique, "memo_type_id") : String(suivant(MEMOTYPE, "memo_type_id"));
  if (!rubrique) memotype.lignes.push(ligneDe(memotype, { memo_type_id: idRubrique, seq_num: "0", eps_flag: "N", proj_flag: "N", wbs_flag: "N", task_flag: "Y", memo_type: RUBRIQUE_2MLA }));
  const taskmemo: Bloc = { nom: "TASKMEMO", champs: TASKMEMO?.champs ?? CHAMPS_TASKMEMO, lignes: [] };
  const premierMemo = suivant(TASKMEMO, "memo_id");
  const dejaNotees: string[] = [];
  for (const l of lignesTache) {
    const cle = lire(TASK, l, "task_code");
    const texte = textes.get(cle);
    if (texte === undefined) continue;
    const id = lire(TASK, l, "task_id");
    if (TASKMEMO?.lignes.some((m) => lire(TASKMEMO, m, "task_id") === id && lire(TASKMEMO, m, "memo_type_id") === idRubrique)) dejaNotees.push(cle);
    taskmemo.lignes.push(ligneDe(taskmemo, { memo_id: String(premierMemo + taskmemo.lignes.length), task_id: id, memo_type_id: idRubrique, proj_id: projet.id, task_memo: champXer(texte) }));
  }
  const memos = lignesTache.map((l) => lire(TASK, l, "task_code")).filter((c) => textes.has(c));

  // Avertissements : ce que P6 fera autrement que le fichier ne le dit.
  if (!bloc("OBS")) avertissements.push("Bloc OBS absent du XER source : P6 peut refuser l'import (« PROJWBS row has blank obs_id ») ; exporter le projet de P6 avec son OBS.");
  const SCHEDOPTIONS = bloc("SCHEDOPTIONS");
  const finPrevue = SCHEDOPTIONS?.lignes.find((l) => lire(SCHEDOPTIONS, l, "proj_id") === projet.id);
  if ([...ecrites.values()].some((e) => e.fin !== null) && (!finPrevue || lire(SCHEDOPTIONS!, finPrevue, "sched_use_expect_end_flag") !== "Y")) avertissements.push("Option de planification « Utiliser les dates de fin prévues » non cochée dans le XER : la cocher avant de planifier (F9), sinon les fins re-prévues restent sans effet.");
  if (dejaNotees.length) avertissements.push(`Mémo ${RUBRIQUE_2MLA} déjà présent dans P6 pour ${dejaNotees.join(", ")} : P6 garde l'ancien texte en mise à jour ; le supprimer dans P6 avant l'import pour écrire le nouveau.`);

  // Ordre du source ; MEMOTYPE absent inséré avant PROJECT, TASKMEMO absent juste après TASK.
  const remplaces = new Map<string, Bloc | undefined>([["PROJWBS", projwbs], ["TASK", task], ["CALENDAR", calendar]]);
  if (memos.length) remplaces.set("MEMOTYPE", memotype).set("TASKMEMO", taskmemo);
  const ordre: Bloc[] = [];
  for (const b of blocs) {
    if (b.nom === "PROJECT" && memos.length && !MEMOTYPE) ordre.push(memotype);
    if (remplaces.has(b.nom)) ordre.push(remplaces.get(b.nom)!);
    else if (b.nom === "PROJECT" || SI_PRESENTS.includes(b.nom)) ordre.push(b);
    if (b.nom === "TASK" && memos.length && !TASKMEMO) ordre.push(taskmemo);
  }
  const ecrits = ordre.filter((b) => b.lignes.length);
  const lignes = [entete, ...ecrits.flatMap((b) => [`%T\t${b.nom}`, `%F\t${b.champs.join("\t")}`, ...b.lignes.map((l) => `%R\t${l.join("\t")}`)]), "%E"];
  const texte = lignes.join("\r\n") + "\r\n";
  return { octets: enWindows1252(texte), texte, motif: null, ecrites: [...ecrites.values()], memos, refusees, avertissements, blocs: ecrits.map((b) => ({ nom: b.nom, lignes: b.lignes.length })) };
}

/** Octets Windows-1252 d'un texte ; un caractère hors du jeu est une erreur, citée avec sa ligne. */
function enWindows1252(texte: string): Uint8Array {
  const hors = hors1252(texte);
  if (hors !== null) throw new Error(`Caractère « ${hors} » (U+${hors.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}) hors de Windows-1252, ligne ${texte.slice(0, texte.indexOf(hors)).split("\r\n").length} du XER delta.`);
  return Uint8Array.from(texte, (c) => CP1252.get(c)!);
}

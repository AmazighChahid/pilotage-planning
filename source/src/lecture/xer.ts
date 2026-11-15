// Lecteur du XER de Primavera P6 : le projet choisi (à défaut le premier exporté), nœuds WBS en récapitulatives, activités, liens, notes, UDF et codes d'activité ; liste des projets exportés ; lignes et valeurs illisibles signalées.
import type { LienLu, PlanningLu, TacheLue, TypeChamp, TypeLien, Valeur } from "../types";
import { CHAMPS_FIXES, citer, instant, listerChamps, sansExtension, type Definitions } from "./commun";

/** Ligne d'une table : valeur par nom de colonne. */
type Ligne = Record<string, string>;

// Types de lien P6 → types de l'app.
const LIENS: Record<string, TypeLien> = { PR_FS: "FD", PR_SS: "DD", PR_FF: "FF", PR_SF: "DF" };
// Types de contrainte P6 → libellés de l'app ; vide = dès que possible.
const CONTRAINTES: Record<string, string> = {
  CS_ALAP: "Le plus tard possible", CS_MSO: "Doit commencer le", CS_MEO: "Doit finir le", CS_MSOA: "Début au plus tôt le",
  CS_MSOB: "Début au plus tard le", CS_MEOA: "Fin au plus tôt le", CS_MEOB: "Fin au plus tard le", CS_MANDSTART: "Début impératif le", CS_MANDFIN: "Fin impérative le",
};
// Type de donnée d'un UDF → type de champ.
const TYPES_UDF: Record<string, TypeChamp> = { FT_INT: "nombre", FT_FLOAT_2_DECIMALS: "nombre", FT_MONEY: "nombre", FT_START_DATE: "date", FT_END_DATE: "date", FT_STATICTYPE: "texte", FT_TEXT: "texte" };

/** Tables du fichier : `%T` ouvre une table, `%F` nomme ses colonnes, `%R` donne une ligne ; le n° de ligne du fichier de chaque ligne lue, et les lignes dont le nombre de champs n'est pas celui de leur table. */
function tables(texte: string): { t: Record<string, Ligne[]>; numeros: Map<Ligne, number>; mauvaises: string[] } {
  const t: Record<string, Ligne[]> = {};
  const numeros = new Map<Ligne, number>();
  const mauvaises: string[] = [];
  let table = "";
  let colonnes: string[] = [];
  let courante: Ligne[] = [];
  texte.split("\n").forEach((brute, i) => {
    const ligne = brute.endsWith("\r") ? brute.slice(0, -1) : brute;
    const champs = ligne.split("\t");
    if (champs[0] === "%T") {
      table = champs[1];
      t[table] = courante = [];
    } else if (champs[0] === "%F") colonnes = champs.slice(1);
    else if (champs[0] === "%R") {
      // Une ligne au mauvais nombre de champs est complétée de vides ou tronquée, et signalée.
      if (champs.length - 1 !== colonnes.length) mauvaises.push(`${table} ligne ${i + 1} (${champs.length - 1} champs pour ${colonnes.length})`);
      // Guillemets doublés à la lecture : « "" » → « " ».
      const lue: Ligne = Object.fromEntries(colonnes.map((c, j) => [c, (champs[j + 1] ?? "").replace(/""/g, "\"")]));
      courante.push(lue);
      numeros.set(lue, i + 1);
    }
  });
  return { t, numeros, mauvaises };
}

// Colonnes lues comme nombre ou comme date, par table : une valeur illisible y est signalée.
const COLONNES_LUES: Record<string, { nombres: string[]; dates: string[] }> = {
  PROJECT: { nombres: ["critical_drtn_hr_cnt"], dates: ["last_recalc_date", "plan_start_date", "scd_end_date"] },
  CALENDAR: { nombres: ["day_hr_cnt"], dates: [] },
  PROJWBS: { nombres: ["seq_num"], dates: [] },
  TASK: { nombres: ["target_drtn_hr_cnt", "remain_drtn_hr_cnt", "phys_complete_pct", "act_work_qty", "remain_work_qty", "total_float_hr_cnt", "free_float_hr_cnt"], dates: ["act_start_date", "act_end_date", "restart_date", "reend_date", "early_start_date", "early_end_date", "target_start_date", "target_end_date", "cstr_date"] },
  TASKPRED: { nombres: ["lag_hr_cnt"], dates: [] },
  UDFVALUE: { nombres: ["udf_number"], dates: ["udf_date"] },
};

/** Valeurs illisibles des colonnes lues : « TASK.target_drtn_hr_cnt ligne 12 (« abc ») ». */
function illisibles(t: Record<string, Ligne[]>, numeros: Map<Ligne, number>): string[] {
  const resultat: string[] = [];
  for (const [table, { nombres, dates }] of Object.entries(COLONNES_LUES)) {
    for (const ligne of t[table] ?? []) {
      for (const c of nombres) if (ligne[c] && !Number.isFinite(Number(ligne[c]))) resultat.push(`${table}.${c} ligne ${numeros.get(ligne)} (« ${ligne[c]} »)`);
      for (const c of dates) if (ligne[c] && instant(ligne[c]) === null) resultat.push(`${table}.${c} ligne ${numeros.get(ligne)} (« ${ligne[c]} »)`);
    }
  }
  return resultat;
}

// Entités HTML des notes P6.
const ENTITES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" };

/** Texte brut d'une note P6 (HTML, sauts de ligne codés par deux caractères 0x7F) : balises retirées, entités rendues. */
export function texteMemo(html: string): string {
  const texte = html
    .replace(/\x7f\x7f/g, "\n")
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#\d+|[a-z]+);/gi, (m, e: string) => (e.startsWith("#") ? String.fromCharCode(Number(e.slice(1))) : ENTITES[e.toLowerCase()] ?? m));
  return texte.split("\n").map((l) => l.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Date P6 « AAAA-MM-JJ HH:MM » ; vide → null. */
const date = (texte: string | undefined) => instant(texte);
/** Nombre P6 ; vide ou illisible → null (une valeur illisible est signalée par illisibles). */
const nombre = (texte: string | undefined): number | null => (texte === undefined || texte === "" || !Number.isFinite(Number(texte)) ? null : Number(texte));
/** Tri naturel des codes : « A10 » après « A9 ». */
const naturel = (a: string, b: string) => a.localeCompare(b, "fr", { numeric: true });

/** Tables d'un XER et ses projets à lire : les projets exportés (export_flag = Y) ; à défaut, toutes les lignes PROJECT. */
function ouvrir(octets: Uint8Array): { t: Record<string, Ligne[]>; candidats: Ligne[]; numeros: Map<Ligne, number>; mauvaises: string[] } {
  // Windows-1252 par défaut ; UTF-8 si le fichier commence par sa marque.
  const utf8 = octets[0] === 0xef && octets[1] === 0xbb && octets[2] === 0xbf;
  const texte = new TextDecoder(utf8 ? "utf-8" : "windows-1252").decode(utf8 ? octets.subarray(3) : octets);
  if (!texte.startsWith("ERMHDR")) throw new Error("Ce fichier n'est pas un export XER de Primavera P6 (en-tête ERMHDR absent).");
  const { t, numeros, mauvaises } = tables(texte);
  const projets = t.PROJECT ?? [];
  if (!projets.length) throw new Error("Ce fichier XER ne contient aucun projet.");
  const exportes = projets.filter((p) => p.export_flag === "Y");
  return { t, candidats: exportes.length ? exportes : projets, numeros, mauvaises };
}

/** Projet d'un XER : son identifiant (proj_id), son code, son nom (celui de son nœud WBS), son nombre d'activités. */
export interface ProjetXer { id: string; code: string; nom: string; activites: number }

/** Projets exportés d'un XER, dans l'ordre du fichier : à choisir quand il y en a plusieurs (troisième argument de lireXer). */
export function projetsDuXer(octets: Uint8Array): ProjetXer[] {
  const { t, candidats } = ouvrir(octets);
  return candidats.map((p) => ({
    id: p.proj_id,
    code: p.proj_short_name,
    nom: (t.PROJWBS ?? []).find((w) => w.proj_id === p.proj_id && w.proj_node_flag === "Y")?.wbs_name || p.proj_short_name,
    activites: (t.TASK ?? []).filter((a) => a.proj_id === p.proj_id).length,
  }));
}

/** Lit un XER ; `choisi` : identifiant (proj_id) du projet à lire quand le fichier en exporte plusieurs, à défaut le premier, avec un avertissement. */
export function lireXer(nom: string, octets: Uint8Array, choisi?: string): PlanningLu {
  const { t, candidats, numeros, mauvaises } = ouvrir(octets);
  const projet = choisi === undefined ? candidats[0] : candidats.find((p) => p.proj_id === choisi);
  if (!projet) throw new Error(`Le projet « ${choisi} » n'est pas exporté dans ce fichier XER ; projets exportés : ${candidats.map((p) => `« ${p.proj_id} » (${p.proj_short_name})`).join(", ")}.`);
  const id = projet.proj_id;
  const avertissements: string[] = [];
  if (choisi === undefined && candidats.length > 1) avertissements.push(`Le fichier contient ${candidats.length} projets : seul « ${projet.proj_short_name} » est lu ; ignorés : ${candidats.slice(1).map((p) => `« ${p.proj_short_name} »`).join(", ")}.`);
  if (mauvaises.length) avertissements.push(`Lignes qui n'ont pas le nombre de champs de leur table, complétées de vides ou tronquées (${mauvaises.length}) : ${citer(mauvaises)}.`);
  const valeursIllisibles = illisibles(t, numeros);
  if (valeursIllisibles.length) avertissements.push(`Valeurs illisibles, lues vides (${valeursIllisibles.length}) : ${citer(valeursIllisibles)}.`);

  // Heures par jour du calendrier du projet, pour compter les décalages en jours.
  const calendrier = (t.CALENDAR ?? []).find((c) => c.clndr_id === projet.clndr_id) ?? (t.CALENDAR ?? []).find((c) => c.default_flag === "Y");
  const heuresParJour = nombre(calendrier?.day_hr_cnt) || 8;
  // Heures par jour du calendrier de chaque activité, pour sa durée, ses marges et ses décalages ; à défaut, celles du projet.
  const heuresCalendrier = new Map((t.CALENDAR ?? []).map((c) => [c.clndr_id, nombre(c.day_hr_cnt)]));
  const heuresActivite = new Map((t.TASK ?? []).map((a) => [a.task_id, heuresCalendrier.get(a.clndr_id) || heuresParJour]));
  // Calendrier des décalages de lien, option de planification du projet : celui du prédécesseur par défaut, comme P6.
  const calendrierDecalage = (t.SCHEDOPTIONS ?? []).find((o) => o.proj_id === id)?.sched_calendar_on_relationship_lag ?? "rcal_Predecessor";
  const heuresDecalage = (p: Ligne): number => (calendrierDecalage === "rcal_Successor" ? heuresActivite.get(p.task_id)! : calendrierDecalage === "rcal_24Hour" ? 24 : calendrierDecalage === "rcal_ProjDefault" ? heuresParJour : heuresActivite.get(p.pred_task_id)!);
  // Critique selon la règle du projet (critiqueProjet), quand elle diffère de celle de Master plan (marge ≤ 0) : seuil de marge en heures, ou chemin directeur.
  const seuilCritique = nombre(projet.critical_drtn_hr_cnt) ?? 0;
  const cheminDirecteur = projet.critical_path_type === "CT_DrivPath";
  // Nom de chaque calendrier, pour le calendrier de l'activité.
  const nomsCalendrier = new Map((t.CALENDAR ?? []).map((c) => [c.clndr_id, c.clndr_name]));
  // Notes des activités : une par carnet, dans l'ordre du fichier.
  const notes = new Map<string, string[]>();
  for (const m of t.TASKMEMO ?? []) {
    const texte = texteMemo(m.task_memo ?? "");
    if (texte) notes.set(m.task_id, [...(notes.get(m.task_id) ?? []), texte]);
  }

  // Arbre WBS : le nœud projet est le projet lui-même, ses descendants deviennent des récapitulatives.
  const wbs = (t.PROJWBS ?? []).filter((w) => w.proj_id === id);
  const racine = wbs.find((w) => w.proj_node_flag === "Y");
  const enfantsWbs = new Map<string, Ligne[]>();
  for (const w of wbs) if (w !== racine) enfantsWbs.set(w.parent_wbs_id, [...(enfantsWbs.get(w.parent_wbs_id) ?? []), w]);
  for (const liste of enfantsWbs.values()) liste.sort((a, b) => Number(a.seq_num) - Number(b.seq_num) || naturel(a.wbs_short_name, b.wbs_short_name));
  const activites = (t.TASK ?? []).filter((a) => a.proj_id === id);
  const activitesWbs = new Map<string, Ligne[]>();
  for (const a of activites) activitesWbs.set(a.wbs_id, [...(activitesWbs.get(a.wbs_id) ?? []), a]);
  for (const liste of activitesWbs.values()) liste.sort((a, b) => naturel(a.task_code, b.task_code));

  // Champs propres à P6 : ressources affectées, UDF d'activité, codes d'activité.
  const nomsRessources = new Map((t.RSRC ?? []).map((r) => [r.rsrc_id, r.rsrc_name]));
  const ressources = new Map<string, string[]>();
  for (const a of t.TASKRSRC ?? []) {
    const n = nomsRessources.get(a.rsrc_id);
    if (n && !ressources.get(a.task_id)?.includes(n)) ressources.set(a.task_id, [...(ressources.get(a.task_id) ?? []), n]);
  }
  const definitions: Definitions = { ...CHAMPS_FIXES };
  const udf = new Map<string, { id: string; type: TypeChamp }>();
  for (const u of t.UDFTYPE ?? []) {
    if (u.table_name !== "TASK") continue;
    const type = TYPES_UDF[u.logical_data_type] ?? "texte";
    udf.set(u.udf_type_id, { id: `udf:${u.udf_type_label}`, type });
    definitions[`udf:${u.udf_type_label}`] = { titre: u.udf_type_label, type };
  }
  const valeursUdf = new Map<string, Record<string, Valeur>>();
  for (const v of t.UDFVALUE ?? []) {
    const u = udf.get(v.udf_type_id);
    if (!u) continue;
    const valeur = u.type === "date" ? date(v.udf_date) : u.type === "nombre" ? nombre(v.udf_number) : v.udf_text || null;
    valeursUdf.set(v.fk_id, { ...valeursUdf.get(v.fk_id), [u.id]: valeur });
  }
  const typesCode = new Map((t.ACTVTYPE ?? []).map((c) => [c.actv_code_type_id, c.actv_code_type]));
  for (const nomType of typesCode.values()) definitions[`code:${nomType}`] = { titre: nomType, type: "texte" };
  const codes = new Map((t.ACTVCODE ?? []).map((c) => [c.actv_code_id, c.short_name]));
  const codesTache = new Map<string, Record<string, Valeur>>();
  for (const c of t.TASKACTV ?? []) {
    const type = typesCode.get(c.actv_code_type_id);
    if (type) codesTache.set(c.task_id, { ...codesTache.get(c.task_id), [`code:${type}`]: codes.get(c.actv_code_id) ?? null });
  }

  const taches: TacheLue[] = [];
  const cleTache = new Map(activites.map((a) => [a.task_id, a.task_code]));
  const predecesseurs = new Map<string, Ligne[]>();
  // Un lien vers une activité d'un autre projet n'est pas un lien du planning : il est compté dans les avertissements et gardé sur la tâche (liensExternes), sous le code de l'activité si le fichier la contient, sinon sous son task_id.
  const externes: string[] = [];
  const codesFichier = new Map((t.TASK ?? []).map((a) => [a.task_id, a.task_code]));
  const liensExternes = new Map<string, string[]>();
  for (const p of t.TASKPRED ?? []) {
    if (!cleTache.has(p.task_id)) continue;
    if (cleTache.has(p.pred_task_id)) predecesseurs.set(p.task_id, [...(predecesseurs.get(p.task_id) ?? []), p]);
    else {
      externes.push(`« ${cleTache.get(p.task_id)} »`);
      liensExternes.set(p.task_id, [...(liensExternes.get(p.task_id) ?? []), codesFichier.get(p.pred_task_id) ?? p.pred_task_id]);
    }
  }
  if (externes.length) avertissements.push(`Liens vers une activité d'un autre projet, écartés (${externes.length}) ; activités qui les portent : ${citer(externes)}.`);
  // Durée prévue de chaque activité, en heures, pour l'avancement des récapitulatives.
  const durees = new Map<string, number>();

  const activite = (a: Ligne, niveau: number, parent: string | null, code: string): TacheLue => {
    const jalon = a.task_type === "TT_Mile" || a.task_type === "TT_FinMile";
    const debut = date(a.act_start_date) ?? date(a.restart_date) ?? date(a.early_start_date) ?? date(a.target_start_date);
    let fin = date(a.act_end_date) ?? date(a.reend_date) ?? date(a.early_end_date) ?? date(a.target_end_date);
    if (a.task_type === "TT_Mile") fin = debut;
    const prevue = nombre(a.target_drtn_hr_cnt) ?? 0;
    const reste = nombre(a.remain_drtn_hr_cnt) ?? prevue;
    let avancement: number;
    if (a.complete_pct_type === "CP_Phys") avancement = nombre(a.phys_complete_pct) ?? 0;
    else if (a.complete_pct_type === "CP_Units") {
      const fait = nombre(a.act_work_qty) ?? 0;
      const total = fait + (nombre(a.remain_work_qty) ?? 0);
      avancement = total ? (fait / total) * 100 : 0;
    } else avancement = a.status_code === "TK_Complete" ? 100 : a.status_code === "TK_NotStart" || !prevue ? 0 : ((prevue - reste) / prevue) * 100;
    durees.set(a.task_code, prevue);
    const marge = nombre(a.total_float_hr_cnt);
    const margeLibre = nombre(a.free_float_hr_cnt);
    const heuresJour = heuresCalendrier.get(a.clndr_id) || heuresParJour;
    const travail = (nombre(a.act_work_qty) ?? 0) + (nombre(a.remain_work_qty) ?? 0);
    const champs: Record<string, Valeur> = {
      debutReel: date(a.act_start_date),
      finReel: date(a.act_end_date),
      critique: a.status_code === "TK_Complete" ? false : marge === null ? null : marge <= 0,
      critiqueProjet: a.status_code === "TK_Complete" || !(cheminDirecteur || seuilCritique !== 0) ? null : cheminDirecteur ? a.driving_path_flag === "Y" : marge === null ? null : marge <= seuilCritique,
      notes: notes.get(a.task_id)?.join("\n\n") ?? null,
      calendrier: nomsCalendrier.get(a.clndr_id) || null,
      liensExternes: liensExternes.get(a.task_id)?.join("; ") ?? null,
      wbs: code,
      ressources: ressources.get(a.task_id)?.join("; ") ?? null,
      contrainte: CONTRAINTES[a.cstr_type] ?? "Dès que possible",
      travail: travail || null,
      dureePrevue: nombre(a.target_drtn_hr_cnt) === null ? null : prevue / heuresJour,
      margeTotale: marge === null ? null : marge / heuresJour,
      margeLibre: margeLibre === null ? null : margeLibre / heuresJour,
      dateContrainte: date(a.cstr_date),
      // Activité de niveau d'effort ou récapitulative de WBS : hors des ratios de l'analyse.
      typeActivite: a.task_type === "TT_LOE" ? "loe" : a.task_type === "TT_WBS" ? "wbs" : null,
      ...valeursUdf.get(a.task_id),
      ...codesTache.get(a.task_id),
    };
    for (const k of Object.keys(champs)) if (champs[k] === null) delete champs[k];
    const liens: LienLu[] = (predecesseurs.get(a.task_id) ?? []).map((p) => ({ de: cleTache.get(p.pred_task_id)!, type: LIENS[p.pred_type] ?? "FD", decalage: (nombre(p.lag_hr_cnt) ?? 0) / heuresDecalage(p) }));
    return { cle: a.task_code, numero: null, rang: 0, nom: a.task_name, niveau, parent, recap: false, jalon, debut, fin, avancement, champs, liens };
  };

  // Parcours en profondeur : nœud WBS, ses activités triées par code, puis ses nœuds enfants (ordre de MPXJ).
  const parcourir = (w: Ligne, niveau: number, parent: string | null, codeParent: string): TacheLue[] => {
    const code = codeParent ? `${codeParent}.${w.wbs_short_name}` : w.wbs_short_name;
    const noeud: TacheLue = { cle: code, numero: null, rang: 0, nom: w.wbs_name, niveau, parent, recap: true, jalon: false, debut: null, fin: null, avancement: null, champs: { wbs: code }, liens: [] };
    taches.push(noeud);
    const descendants: TacheLue[] = [];
    for (const a of activitesWbs.get(w.wbs_id) ?? []) {
      const tache = activite(a, niveau + 1, code, code);
      taches.push(tache);
      descendants.push(tache);
    }
    for (const enfant of enfantsWbs.get(w.wbs_id) ?? []) descendants.push(...parcourir(enfant, niveau + 1, code, code));
    // Dates et avancement du nœud : celles de ses activités, avancement pondéré par leur durée prévue.
    const feuilles = descendants.filter((d) => !d.recap);
    const debuts = feuilles.map((d) => d.debut).filter((d) => d !== null);
    const fins = feuilles.map((d) => d.fin).filter((d) => d !== null);
    noeud.debut = debuts.length ? Math.min(...debuts) : null;
    noeud.fin = fins.length ? Math.max(...fins) : null;
    const poids = feuilles.reduce((s, d) => s + (durees.get(d.cle) ?? 0), 0);
    // Critique si une de ses activités l'est, comme dans MPXJ.
    if (feuilles.some((d) => "critique" in d.champs)) noeud.champs.critique = feuilles.some((d) => d.champs.critique === true);
    noeud.avancement = feuilles.length ? (poids ? feuilles.reduce((s, d) => s + (d.avancement ?? 0) * (durees.get(d.cle) ?? 0), 0) / poids : feuilles.reduce((s, d) => s + (d.avancement ?? 0), 0) / feuilles.length) : null;
    return [noeud, ...descendants];
  };

  const codeRacine = racine?.wbs_short_name ?? "";
  // Activités rattachées au nœud projet : au premier niveau.
  for (const a of racine ? activitesWbs.get(racine.wbs_id) ?? [] : activites) taches.push(activite(a, 1, null, codeRacine));
  for (const w of racine ? enfantsWbs.get(racine.wbs_id) ?? [] : []) parcourir(w, 1, null, codeRacine);
  taches.forEach((tache, i) => (tache.rang = i + 1));

  const fins = taches.map((x) => x.fin).filter((x) => x !== null);
  return {
    format: "xer",
    fichier: nom,
    titre: racine?.wbs_name || projet.proj_short_name || sansExtension(nom),
    dateEtat: date(projet.last_recalc_date),
    debut: date(projet.plan_start_date),
    fin: date(projet.scd_end_date) ?? (fins.length ? Math.max(...fins) : null),
    taches,
    champs: listerChamps(taches, definitions),
    avertissements,
  };
}

// Gros planning d'essai de charge, fabriqué en code et jamais gardé : XER P6 de plusieurs versions mensuelles d'un même planning (15 000 activités, WBS sur quatre niveaux, 25 000 liens des quatre types, jalons, niveaux d'effort, contraintes, dates réelles, marges), noms inventés, déterministe pour une graine donnée.
// Sans import : Node le charge tel quel (essais\jeu-essai\analyse\gros.mjs), Vitest aussi (calcul\charge.test.ts).

export interface OptionsGros {
  /** Activités de la version la plus ancienne, niveaux d'effort compris. */
  activites: number;
  /** Versions fabriquées, une par mois ; la dernière est datée du 19/11/2026. */
  versions: number;
  graine: number;
  /** Activités ajoutées et supprimées à chaque nouvelle version. */
  ajoutees: number;
  supprimees: number;
}

export const GROS_DEFAUT: OptionsGros = { activites: 15_000, versions: 2, graine: 26, ajoutees: 300, supprimees: 200 };

/** Une version fabriquée : son nom (« M-1 », « M »), sa date d'état, le texte de son XER et ce qu'il contient. */
export interface VersionGrosse {
  nom: string;
  dateEtat: string;
  xer: string;
  compte: { activites: number; liens: number; parType: Record<TypeLienP6, number>; decales: number; jalons: number; niveauxEffort: number; contraintes: number; terminees: number; enCours: number; wbs: number; ajoutees: number; supprimees: number };
}

type TypeLienP6 = "PR_FS" | "PR_SS" | "PR_FF" | "PR_SF";
type Genre = "tache" | "jalon" | "loe";
type GenreContrainte = "CS_MSOA" | "CS_MSO" | "CS_MEOB";

interface Activite {
  code: string;
  id: number;
  nom: string;
  /** Rang de la feuille de WBS. */
  wbs: number;
  /** Ordre topologique : tout lien va d'un ordre plus petit vers un plus grand. */
  ordre: number;
  genre: Genre;
  /** Jours ouvrés. */
  duree: number;
  contrainte: { genre: GenreContrainte; jour: number } | null;
  ressource: number | null;
}

interface Lien { de: string; vers: string; type: TypeLienP6; decalage: number }

/** Ce qui était réel à la version précédente : début, et fin si l'activité était finie (jours ouvrés). */
interface Reel { debut: number; fin: number | null }

interface Modele { activites: Activite[]; liens: Lien[] }

const JOUR = 86_400_000;
const HEURES_JOUR = 7;
/** Lundi 8 janvier 2024 : jour ouvré 0. */
const ORIGINE = Date.UTC(2024, 0, 8);
/** Date d'état de la dernière version ; les précédentes reculent de quatre semaines chacune. */
const DERNIERE_DATE_ETAT = Date.UTC(2026, 10, 19, 17);

// Tirage déterministe (mulberry32).
function tirage(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

// ─────────────────────────────────────────────────────────────── Jours ouvrés et dates

/** Instant d'un jour ouvré, à l'heure donnée. */
const instantDe = (jour: number, heure: number): number => ORIGINE + (Math.floor(jour / 5) * 7 + (((jour % 5) + 5) % 5)) * JOUR + heure * 3_600_000;
/** Jour ouvré d'un instant (un samedi ou un dimanche compte comme le vendredi qui précède). */
const jourDe = (instant: number): number => {
  const jours = Math.floor((instant - ORIGINE) / JOUR);
  return Math.floor(jours / 7) * 5 + Math.min(jours % 7, 4);
};
const ecrire = (instant: number): string => new Date(instant).toISOString().slice(0, 16).replace("T", " ");
const debutDe = (jour: number): string => ecrire(instantDe(jour, 9));
/** Fin d'une activité qui finit au début du jour `fin` : 18 h du jour ouvré qui précède. */
const finDe = (fin: number): string => ecrire(instantDe(fin - 1, 18));

// ─────────────────────────────────────────────────────────────── Noms inventés

const ZONES = ["Bâtiment principal", "Bâtiment annexe", "Utilités", "Réseaux enterrés", "Infrastructures", "Contrôle-commande"];
const METIERS = ["Études", "Approvisionnements", "Génie civil", "Montage", "Essais"];
const LOTS = ["Lot A", "Lot B"];
const ACTIONS = ["Rédiger", "Vérifier", "Commander", "Fabriquer", "Livrer", "Poser", "Raccorder", "Contrôler", "Régler", "Réceptionner"];
const OBJETS = ["supports", "tuyauteries", "câbles", "armoires", "massifs", "charpentes", "vannes", "capteurs", "gaines", "pompes"];
const EQUIPES = ["Équipe études", "Équipe achats", "Équipe génie civil", "Équipe montage", "Équipe essais"];

// ─────────────────────────────────────────────────────────────── Planning de départ

const SEQUENCES = 10;
const NIVEAUX_EFFORT_PAR = 4;

/** Planning de la version la plus ancienne : un flux par lot de rang 3, chaque flux coupé en dix séquences (feuilles du WBS) qui finissent par un jalon. */
function depart(o: OptionsGros, hasard: () => number): Modele {
  const flux = ZONES.length * METIERS.length * LOTS.length;
  const feuilles = flux * SEQUENCES;
  const niveauxEffort = Math.floor(feuilles / NIVEAUX_EFFORT_PAR);
  const parFlux = (o.activites - niveauxEffort) / flux;
  const activites: Activite[] = [];
  const liens: Lien[] = [];
  const entier = (de: number, a: number): number => de + Math.floor(hasard() * (a - de + 1));
  const duree = (): number => { const t = hasard(); return t < 0.65 ? entier(1, 3) : t < 0.9 ? entier(4, 8) : t < 0.985 ? entier(9, 25) : entier(45, 70); };
  // Activités des flux, position par position : l'ordre (position, flux) est topologique pour les liens qui remontent les positions.
  const longueurs = Array.from({ length: flux }, (_, f) => Math.floor(parFlux * (f + 1)) - Math.floor(parFlux * f));
  const parPosition: (Activite | undefined)[][] = [];
  let numero = 0;
  for (let f = 0; f < flux; f++) {
    for (let p = 0; p < longueurs[f]; p++) {
      const sequence = Math.min(SEQUENCES - 1, Math.floor((p * SEQUENCES) / longueurs[f]));
      const derniereDeSequence = Math.min(SEQUENCES - 1, Math.floor(((p + 1) * SEQUENCES) / longueurs[f])) !== sequence || p === longueurs[f] - 1;
      numero++;
      const a: Activite = { code: `A${String(numero).padStart(5, "0")}`, id: numero, nom: derniereDeSequence ? `Fin de séquence ${sequence + 1} - ${METIERS[Math.floor(f / LOTS.length) % METIERS.length]} ${f + 1}` : `${ACTIONS[entier(0, ACTIONS.length - 1)]} ${OBJETS[entier(0, OBJETS.length - 1)]} ${f + 1}.${p + 1}`, wbs: f * SEQUENCES + sequence, ordre: p * flux + f, genre: derniereDeSequence ? "jalon" : "tache", duree: derniereDeSequence ? 0 : duree(), contrainte: null, ressource: derniereDeSequence || hasard() < 0.08 ? null : entier(0, 39) };
      activites.push(a);
      (parPosition[p] ??= [])[f] = a;
      // Lien du flux : fin-début, parfois début-début ou fin-fin décalé.
      if (p > 0) {
        const t = hasard();
        liens.push({ de: parPosition[p - 1][f]!.code, vers: a.code, type: t < 0.92 ? "PR_FS" : t < 0.97 ? "PR_SS" : "PR_FF", decalage: t < 0.92 ? 0 : entier(1, 4) });
      }
    }
  }
  // Liens croisés : depuis une activité d'un autre flux, quelques positions plus tôt ; environ 0,7 par activité, pour 25 000 liens en tout.
  for (const a of activites) {
    const p = Math.floor(a.ordre / flux);
    const f = a.ordre % flux;
    const nombre = hasard() < 0.6 ? 1 : hasard() < 0.15 ? 2 : 0;
    for (let k = 0; k < nombre && p > 2; k++) {
      const autre = (f + entier(1, flux - 1)) % flux;
      const source = parPosition[Math.max(0, p - entier(4, 15))]?.[autre];
      if (!source) continue;
      const t = hasard();
      const type: TypeLienP6 = t < 0.75 ? "PR_FS" : t < 0.87 ? "PR_SS" : t < 0.97 ? "PR_FF" : "PR_SF";
      const d = hasard();
      liens.push({ de: source.code, vers: a.code, type, decalage: d < 0.7 ? 0 : d < 0.9 ? entier(1, 10) : -entier(1, 3) });
    }
  }
  // Niveaux d'effort : une séquence sur quatre, du début de sa première activité à la fin de son jalon.
  for (let w = 0; w < feuilles && activites.length < o.activites; w += NIVEAUX_EFFORT_PAR) {
    const membres = activites.filter((a) => a.wbs === w && a.genre !== "loe");
    if (!membres.length) continue;
    const premiere = membres[0], derniere = membres[membres.length - 1];
    const loe: Activite = { code: `L${String(w / NIVEAUX_EFFORT_PAR + 1).padStart(4, "0")}`, id: o.activites + w + 1, nom: `Pilotage de la séquence ${(w % SEQUENCES) + 1} du flux ${Math.floor(w / SEQUENCES) + 1}`, wbs: w, ordre: derniere.ordre + 0.5, genre: "loe", duree: 0, contrainte: null, ressource: entier(0, 39) };
    activites.push(loe);
    liens.push({ de: premiere.code, vers: loe.code, type: "PR_SS", decalage: 0 }, { de: derniere.code, vers: loe.code, type: "PR_FF", decalage: 0 });
  }
  activites.sort((a, b) => a.ordre - b.ordre);
  // Contraintes posées d'après un premier calcul sans elles : début au plus tôt (2 %), doit commencer (0,3 %), fin au plus tard sur un jalon sur cinquante (parfois avant sa fin : marge négative).
  const dates = calculer({ activites, liens }, new Map(), 0, 0, () => 1).dates;
  for (const a of activites) {
    if (a.genre === "loe") continue;
    const d = dates.get(a.code)!;
    const t = hasard();
    if (a.genre === "jalon" && t < 0.02) a.contrainte = { genre: "CS_MEOB", jour: d.fin + entier(-5, 120) };
    else if (a.genre === "tache" && t < 0.02) a.contrainte = { genre: "CS_MSOA", jour: d.debut + entier(0, 10) };
    else if (a.genre === "tache" && t < 0.023) a.contrainte = { genre: "CS_MSO", jour: d.debut + entier(20, 60) };
  }
  return { activites, liens };
}

// ─────────────────────────────────────────────────────────────── Calcul des dates

interface Dates { debut: number; fin: number; tardDebut: number; tardFin: number; margeTotale: number; margeLibre: number }

/** Passage avant puis arrière, en jours ouvrés (un début au matin du jour, une fin au matin du jour qui suit la dernière journée de travail). Ce qui était réel garde ses dates ; ce qui ne l'était pas ne commence pas avant la date d'état précédente ; après la première version, un démarrage entre les deux dates d'état prend parfois du retard. */
function calculer(m: Modele, reels: Map<string, Reel>, precedente: number, etat: number, hasard: () => number): { dates: Map<string, Dates>; fin: number } {
  const entrants = new Map<string, Lien[]>(), sortants = new Map<string, Lien[]>();
  for (const l of m.liens) {
    (entrants.get(l.vers) ?? entrants.set(l.vers, []).get(l.vers)!).push(l);
    (sortants.get(l.de) ?? sortants.set(l.de, []).get(l.de)!).push(l);
  }
  const dates = new Map<string, Dates>();
  const tot = (l: Lien, duree: number): number => {
    const p = dates.get(l.de)!;
    return l.type === "PR_FS" ? p.fin + l.decalage : l.type === "PR_SS" ? p.debut + l.decalage : l.type === "PR_FF" ? p.fin + l.decalage - duree : p.debut + l.decalage - duree;
  };
  for (const a of m.activites) {
    const reel = reels.get(a.code);
    const amont = entrants.get(a.code) ?? [];
    let debut: number, fin: number;
    if (a.genre === "loe") {
      debut = Math.max(0, ...amont.filter((l) => l.type === "PR_SS").map((l) => tot(l, 0)));
      fin = Math.max(debut, ...amont.filter((l) => l.type === "PR_FF").map((l) => tot(l, 0)));
    } else if (reel) {
      debut = reel.debut;
      fin = reel.fin ?? debut + a.duree;
    } else {
      debut = Math.max(0, precedente, ...amont.map((l) => tot(l, a.duree)));
      if (a.contrainte?.genre === "CS_MSOA") debut = Math.max(debut, a.contrainte.jour);
      if (a.contrainte?.genre === "CS_MSO") debut = Math.max(precedente, a.contrainte.jour);
      if (precedente > 0 && debut >= precedente && debut < etat && hasard() < 0.25) debut += 1 + Math.floor(hasard() * 4);
      fin = debut + a.duree;
    }
    dates.set(a.code, { debut, fin, tardDebut: 0, tardFin: 0, margeTotale: 0, margeLibre: 0 });
  }
  const finProjet = Math.max(...[...dates.values()].map((d) => d.fin));
  for (let i = m.activites.length - 1; i >= 0; i--) {
    const a = m.activites[i];
    const d = dates.get(a.code)!;
    const aval = sortants.get(a.code) ?? [];
    let tardFin = finProjet;
    let libre = aval.length ? Infinity : finProjet - d.fin;
    for (const l of aval) {
      const s = dates.get(l.vers)!;
      tardFin = Math.min(tardFin, l.type === "PR_FS" ? s.tardDebut - l.decalage : l.type === "PR_SS" ? s.tardDebut - l.decalage + a.duree : l.type === "PR_FF" ? s.tardFin - l.decalage : s.tardFin - l.decalage + a.duree);
      libre = Math.min(libre, l.type === "PR_FS" ? s.debut - d.fin - l.decalage : l.type === "PR_SS" ? s.debut - d.debut - l.decalage : l.type === "PR_FF" ? s.fin - d.fin - l.decalage : s.fin - d.debut - l.decalage);
    }
    if (a.contrainte?.genre === "CS_MEOB") tardFin = Math.min(tardFin, a.contrainte.jour);
    d.tardFin = tardFin;
    d.tardDebut = tardFin - (d.fin - d.debut);
    d.margeTotale = tardFin - d.fin;
    d.margeLibre = Math.max(0, libre);
  }
  return { dates, fin: finProjet };
}

// ─────────────────────────────────────────────────────────────── Évolution d'une version à la suivante

interface Changements { ajoutees: number; supprimees: number }

/** Version suivante : glissements en chaîne, durées changées, liens retirés, ajoutés ou redécalés, contraintes déplacées, activités ajoutées et supprimées, parmi ce qui n'a pas commencé. */
function evoluer(m: Modele, reels: Map<string, Reel>, o: OptionsGros, hasard: () => number, rang: number): { modele: Modele; changements: Changements } {
  const entier = (de: number, a: number): number => de + Math.floor(hasard() * (a - de + 1));
  const activites = m.activites.map((a) => ({ ...a, contrainte: a.contrainte && { ...a.contrainte } }));
  let liens = m.liens.map((l) => ({ ...l }));
  const libres = activites.filter((a) => !reels.has(a.code) && a.genre === "tache");
  const prendre = <T,>(n: number, parmi: T[]): T[] => {
    const choisies = new Set<T>();
    while (choisies.size < Math.min(n, parmi.length)) choisies.add(parmi[entier(0, parmi.length - 1)]);
    return [...choisies];
  };
  // Glissements en chaîne : activités en cours ou proches de la date d'état allongées de 30 à 100 %.
  const proches = activites.filter((a) => a.genre === "tache" && reels.get(a.code)?.fin === null);
  for (const a of prendre(40, proches.length > 40 ? proches : libres)) a.duree += Math.max(3, Math.round(a.duree * (0.3 + hasard() * 0.7)));
  // Durées changées, dans les deux sens.
  for (const a of prendre(Math.round(activites.length * 0.02), libres)) a.duree = Math.max(1, a.duree + (hasard() < 0.6 ? entier(1, 5) : -entier(1, 5)));
  // Contraintes de début au plus tôt déplacées.
  for (const a of libres.filter((x) => x.contrainte?.genre === "CS_MSOA").slice(0, 20)) a.contrainte!.jour += entier(5, 20);
  // Liens croisés retirés, ajoutés, redécalés, vers des activités qui n'ont pas commencé.
  const parCode = new Map(activites.map((a) => [a.code, a]));
  const entrants = new Map<string, number>();
  for (const l of liens) entrants.set(l.vers, (entrants.get(l.vers) ?? 0) + 1);
  // Un lien croisé seulement (pas celui du flux), vers une activité qui garde un autre prédécesseur.
  const retirables = liens.filter((l) => !reels.has(l.vers) && parCode.get(l.vers)!.genre === "tache" && Math.abs(parCode.get(l.de)!.ordre - parCode.get(l.vers)!.ordre) > 1 && entrants.get(l.vers)! > 1);
  const retires = new Set(prendre(150, retirables));
  liens = liens.filter((l) => !retires.has(l));
  const ordonnees = [...activites].sort((a, b) => a.ordre - b.ordre);
  for (let k = 0; k < 200; k++) {
    const vers = libres[entier(0, libres.length - 1)];
    const rangVers = ordonnees.indexOf(vers);
    const de = ordonnees[Math.max(0, rangVers - entier(30, 400))];
    if (de.genre !== "loe" && de !== vers) liens.push({ de: de.code, vers: vers.code, type: hasard() < 0.85 ? "PR_FS" : "PR_SS", decalage: hasard() < 0.7 ? 0 : entier(1, 5) });
  }
  for (const l of prendre(100, liens.filter((x) => !reels.has(x.vers)))) l.decalage += entier(1, 5);
  // Activités supprimées : non commencées, ni jalon ni niveau d'effort ; chaque successeur reprend leur premier prédécesseur, par un lien du même type.
  const supprimees = new Set(prendre(o.supprimees, libres).map((a) => a.code));
  for (const code of supprimees) {
    const amont = liens.filter((l) => l.vers === code && !supprimees.has(l.de));
    const aval = liens.filter((l) => l.de === code);
    liens = liens.filter((l) => l.vers !== code && l.de !== code);
    for (const s of aval) for (const p of amont.slice(0, 1)) liens.push({ de: p.de, vers: s.vers, type: s.type, decalage: s.decalage });
  }
  const gardees = activites.filter((a) => !supprimees.has(a.code));
  // Activités ajoutées : insérées sur un lien fin-début d'un flux, entre deux activités qui n'ont pas commencé.
  const fluxEntrant = new Map(liens.filter((l) => l.type === "PR_FS" && parCode.get(l.de)!.genre !== "loe").map((l) => [l.vers, l]));
  const insertions = prendre(o.ajoutees, gardees.filter((a) => a.genre === "tache" && !reels.has(a.code) && fluxEntrant.has(a.code)));
  const premierId = Math.max(...activites.map((a) => a.id)) + 1;
  insertions.forEach((vers, i) => {
    const lien = fluxEntrant.get(vers.code)!;
    const de = parCode.get(lien.de)!;
    const nouvelle: Activite = { code: `N${rang}${String(i + 1).padStart(4, "0")}`, id: premierId + i, nom: `${ACTIONS[entier(0, ACTIONS.length - 1)]} ${OBJETS[entier(0, OBJETS.length - 1)]} complémentaires ${i + 1}`, wbs: vers.wbs, ordre: (de.ordre + vers.ordre) / 2, genre: "tache", duree: entier(2, 10), contrainte: null, ressource: entier(0, 39) };
    gardees.push(nouvelle);
    parCode.set(nouvelle.code, nouvelle);
    lien.de = nouvelle.code;
    liens.push({ de: de.code, vers: nouvelle.code, type: "PR_FS", decalage: 0 });
  });
  // Un lien en double (mêmes extrémités et type) n'en fait qu'un.
  const vus = new Set<string>();
  liens = liens.filter((l) => { const c = `${l.de}|${l.vers}|${l.type}`; if (vus.has(c)) return false; vus.add(c); return true; });
  gardees.sort((a, b) => a.ordre - b.ordre);
  return { modele: { activites: gardees, liens }, changements: { ajoutees: gardees.length - (activites.length - supprimees.size), supprimees: supprimees.size } };
}

// ─────────────────────────────────────────────────────────────── Écriture du XER

const COLONNES = {
  CURRTYPE: "curr_id decimal_digit_cnt curr_symbol decimal_symbol digit_group_symbol pos_curr_fmt_type neg_curr_fmt_type curr_type curr_short_name group_digit_cnt base_exch_rate",
  PROJECT: "proj_id fy_start_month_num rsrc_self_add_flag allow_complete_flag rsrc_multi_assign_flag checkout_flag project_flag step_complete_flag cost_qty_recalc_flag batch_sum_flag name_sep_char def_complete_pct_type proj_short_name acct_id orig_proj_id source_proj_id base_type_id clndr_id sum_base_proj_id task_code_base task_code_step priority_num wbs_max_sum_level strgy_priority_num last_checksum critical_drtn_hr_cnt def_cost_per_qty last_recalc_date plan_start_date plan_end_date scd_end_date add_date last_tasksum_date fcst_start_date def_duration_type task_code_prefix guid def_qty_type add_by_name web_local_root_path proj_url def_rate_type add_act_remain_flag act_this_per_link_flag def_task_type act_pct_link_flag critical_path_type task_code_prefix_flag def_rollup_dates_flag use_project_baseline_flag rem_target_link_flag reset_planned_flag allow_neg_act_flag sum_assign_level last_fin_dates_id fintmpl_id last_baseline_update_date cr_external_key apply_actuals_date last_schedule_date location_id loaded_scope_level export_flag new_fin_dates_id baselines_to_export baseline_names_to_export next_data_date close_period_flag sum_refresh_date trsrcsum_loaded sumtask_loaded",
  CALENDAR: "clndr_id default_flag clndr_name proj_id base_clndr_id last_chng_date clndr_type day_hr_cnt week_hr_cnt month_hr_cnt year_hr_cnt rsrc_private clndr_data",
  SCHEDOPTIONS: "schedoptions_id proj_id sched_outer_depend_type sched_open_critical_flag sched_lag_early_start_flag sched_retained_logic sched_setplantoforecast sched_float_type sched_calendar_on_relationship_lag sched_use_expect_end_flag sched_progress_override level_float_thrs_cnt level_outer_assign_flag level_outer_assign_priority level_over_alloc_pct level_within_float_flag level_keep_sched_date_flag level_all_rsrc_flag sched_use_project_end_date_for_float enable_multiple_longest_path_calc limit_multiple_longest_path_calc max_multiple_longest_path use_total_float_multiple_longest_paths key_activity_for_multiple_longest_paths LevelPriorityList",
  PROJWBS: "wbs_id proj_id obs_id seq_num est_wt proj_node_flag sum_data_flag status_code wbs_short_name wbs_name phase_id parent_wbs_id ev_user_pct ev_etc_user_value orig_cost indep_remain_total_cost ann_dscnt_rate_pct dscnt_period_type indep_remain_work_qty anticip_start_date anticip_end_date ev_compute_type ev_etc_compute_type guid tmpl_guid plan_open_state",
  RSRC: "rsrc_id parent_rsrc_id clndr_id role_id shift_id user_id pobs_id guid rsrc_seq_num email_addr employee_code office_phone other_phone rsrc_name rsrc_short_name rsrc_title_name def_qty_per_hr cost_qty_type ot_factor active_flag auto_compute_act_flag def_cost_qty_link_flag ot_flag curr_id unit_id rsrc_type location_id rsrc_notes load_tasks_flag level_flag last_checksum",
  RSRCRATE: "rsrc_rate_id rsrc_id max_qty_per_hr cost_per_qty start_date shift_period_id cost_per_qty2 cost_per_qty3 cost_per_qty4 cost_per_qty5",
  TASK: "task_id proj_id wbs_id clndr_id phys_complete_pct rev_fdbk_flag est_wt lock_plan_flag auto_compute_act_flag complete_pct_type task_type duration_type status_code task_code task_name rsrc_id total_float_hr_cnt free_float_hr_cnt remain_drtn_hr_cnt act_work_qty remain_work_qty target_work_qty target_drtn_hr_cnt target_equip_qty act_equip_qty remain_equip_qty cstr_date act_start_date act_end_date late_start_date late_end_date expect_end_date early_start_date early_end_date restart_date reend_date target_start_date target_end_date rem_late_start_date rem_late_end_date cstr_type priority_type suspend_date resume_date float_path float_path_order guid tmpl_guid cstr_date2 cstr_type2 driving_path_flag act_this_per_work_qty act_this_per_equip_qty external_early_start_date external_late_end_date create_date update_date create_user update_user location_id",
  TASKPRED: "task_pred_id task_id pred_task_id proj_id pred_proj_id pred_type lag_hr_cnt comments float_path aref arls",
  TASKRSRC: "taskrsrc_id task_id proj_id cost_qty_link_flag role_id acct_id rsrc_id pobs_id skill_level remain_qty target_qty remain_qty_per_hr target_lag_drtn_hr_cnt target_qty_per_hr act_ot_qty act_reg_qty relag_drtn_hr_cnt ot_factor cost_per_qty target_cost act_reg_cost act_ot_cost remain_cost act_start_date act_end_date restart_date reend_date target_start_date target_end_date rem_late_start_date rem_late_end_date rollup_dates_flag target_crv remain_crv actual_crv ts_pend_act_end_flag guid rate_type act_this_per_cost act_this_per_qty curv_id rsrc_type cost_per_qty_source_type create_user create_date has_rsrchours taskrsrc_sum_id",
};
type Table = keyof typeof COLONNES;
type Valeurs = Record<string, string | number>;

const CALENDRIER_P6 = "(0||CalendarData()((0||DaysOfWeek()((0||1()())(0||2()((0||0(f|12:00|s|09:00)())(0||1(f|18:00|s|14:00)())))(0||3()((0||0(f|12:00|s|09:00)())(0||1(f|18:00|s|14:00)())))(0||4()((0||0(f|12:00|s|09:00)())(0||1(f|18:00|s|14:00)())))(0||5()((0||0(f|12:00|s|09:00)())(0||1(f|18:00|s|14:00)())))(0||6()((0||0(f|12:00|s|09:00)())(0||1(f|18:00|s|14:00)())))(0||7()())))(0||Exceptions()())))";

/** Une table du XER : `%T`, `%F`, puis une ligne `%R` par enregistrement, chaque champ à sa colonne. */
function table(nom: Table, lignes: Valeurs[]): string[] {
  const colonnes = COLONNES[nom].split(" ");
  return [`%T\t${nom}`, `%F\t${colonnes.join("\t")}`, ...lignes.map((v) => `%R\t${colonnes.map((c) => String(v[c] ?? "")).join("\t")}`)];
}

const GUID = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
/** Identifiant global d'un enregistrement, tiré de son numéro : 22 caractères comme ceux de P6. */
function guid(n: number): string {
  let x = Math.imul(n + 1, 2_654_435_761) >>> 0;
  let texte = "";
  for (let i = 0; i < 22; i++) {
    x = Math.imul(x ^ (x >>> 13), 0x5bd1e995) >>> 0;
    texte += GUID[x & 63];
  }
  return texte;
}

/** Le XER d'une version : tables dans l'ordre d'un export de P6, lignes en CRLF, `%E` final. */
function ecrireXer(m: Modele, dates: Map<string, Dates>, etat: number, finProjet: number): string {
  const etatTexte = ecrire(instantDe(etat - 1, 17));
  const wbs: Valeurs[] = [{ wbs_id: 1, proj_id: 1, seq_num: 0, est_wt: 1, proj_node_flag: "Y", sum_data_flag: "Y", status_code: "WS_Open", wbs_short_name: "GP", wbs_name: "Gros planning d'essai", ev_user_pct: 6, ev_etc_user_value: 0.88, orig_cost: "0.0000", indep_remain_total_cost: "0.0000", indep_remain_work_qty: 0, ev_compute_type: "EC_Cmp_pct", ev_etc_compute_type: "EE_PF_cpi", guid: guid(1) }];
  const noeud = (id: number, parent: number, rang: number, court: string, nom: string): void => { wbs.push({ ...wbs[0], wbs_id: id, seq_num: rang, proj_node_flag: "N", wbs_short_name: court, wbs_name: nom, parent_wbs_id: parent, guid: guid(id) }); };
  // Identifiants : zone 10+z, métier 100+…, lot 1000+…, séquence 10000 + rang de la feuille.
  ZONES.forEach((zone, z) => {
    noeud(10 + z, 1, z + 1, String(z + 1), zone);
    METIERS.forEach((metier, k) => {
      const idMetier = 100 + z * METIERS.length + k;
      noeud(idMetier, 10 + z, k + 1, String(k + 1), metier);
      LOTS.forEach((lot, l) => {
        const flux = (z * METIERS.length + k) * LOTS.length + l;
        noeud(1000 + flux, idMetier, l + 1, String(l + 1), lot);
        for (let s = 0; s < SEQUENCES; s++) noeud(10_000 + flux * SEQUENCES + s, 1000 + flux, s + 1, String(s + 1).padStart(2, "0"), `Séquence ${s + 1}`);
      });
    });
  });
  const ids = new Map(m.activites.map((a) => [a.code, a.id]));
  const taches = m.activites.map((a): Valeurs => {
    const d = dates.get(a.code)!;
    const finie = d.fin <= etat && d.debut < etat;
    const commencee = d.debut < etat;
    const duree = d.fin - d.debut;
    const reste = finie ? 0 : commencee ? d.fin - etat : duree;
    const debut = a.genre === "jalon" ? finDe(d.fin) : debutDe(d.debut);
    const fin = finDe(d.fin);
    const type = a.genre === "jalon" ? "TT_FinMile" : a.genre === "loe" ? "TT_LOE" : a.ressource === null ? "TT_Task" : "TT_Rsrc";
    return {
      task_id: a.id, proj_id: 1, wbs_id: 10_000 + a.wbs, clndr_id: 1, phys_complete_pct: finie ? 100 : 0, rev_fdbk_flag: "N", est_wt: 1, lock_plan_flag: "N", auto_compute_act_flag: "Y", complete_pct_type: "CP_Drtn", task_type: type, duration_type: "DT_FixedRate",
      status_code: finie ? "TK_Complete" : commencee ? "TK_Active" : "TK_NotStart", task_code: a.code, task_name: a.nom,
      total_float_hr_cnt: finie ? "" : d.margeTotale * HEURES_JOUR, free_float_hr_cnt: finie ? "" : d.margeLibre * HEURES_JOUR, remain_drtn_hr_cnt: reste * HEURES_JOUR,
      act_work_qty: 0, remain_work_qty: 0, target_work_qty: 0, target_drtn_hr_cnt: duree * HEURES_JOUR, target_equip_qty: 0, act_equip_qty: 0, remain_equip_qty: 0,
      cstr_date: a.contrainte ? (a.contrainte.genre === "CS_MEOB" ? finDe(a.contrainte.jour) : debutDe(a.contrainte.jour)) : "", cstr_type: a.contrainte?.genre ?? "",
      act_start_date: commencee ? debut : "", act_end_date: finie ? fin : "",
      late_start_date: finie ? debut : a.genre === "jalon" ? finDe(d.tardFin) : debutDe(d.tardDebut), late_end_date: finie ? fin : finDe(d.tardFin),
      early_start_date: commencee && !finie ? debutDe(etat) : debut, early_end_date: fin, restart_date: commencee && !finie ? debutDe(etat) : "", reend_date: commencee && !finie ? fin : "",
      target_start_date: debut, target_end_date: fin, priority_type: "PT_Normal", guid: guid(a.id), driving_path_flag: "N", act_this_per_work_qty: 0, act_this_per_equip_qty: 0, create_date: "2026-11-21 08:00",
    };
  });
  let numeroLien = 0;
  const liens = m.liens.map((l): Valeurs => ({ task_pred_id: ++numeroLien, task_id: ids.get(l.vers)!, pred_task_id: ids.get(l.de)!, proj_id: 1, pred_proj_id: 1, pred_type: l.type, lag_hr_cnt: l.decalage * HEURES_JOUR }));
  const affectees = m.activites.filter((a) => a.ressource !== null);
  const affectations = affectees.map((a, i): Valeurs => ({ taskrsrc_id: i + 1, task_id: a.id, proj_id: 1, cost_qty_link_flag: "Y", rsrc_id: a.ressource! + 1, remain_qty: 0, target_qty: 0, remain_qty_per_hr: 1, target_lag_drtn_hr_cnt: 0, target_qty_per_hr: 1, act_ot_qty: 0, act_reg_qty: 0, cost_per_qty: "0.0000", target_cost: "0.0000", act_reg_cost: "0.0000", act_ot_cost: "0.0000", remain_cost: "0.0000", rollup_dates_flag: "Y", ts_pend_act_end_flag: "N", guid: guid(100_000 + i), rate_type: "COST_PER_QTY", act_this_per_cost: "0.0000", act_this_per_qty: 0, rsrc_type: "RT_Labor", cost_per_qty_source_type: "ST_Rsrc", create_date: "2026-11-21 08:00" }));
  const ressources = Array.from({ length: 40 }, (_, r): Valeurs => ({ rsrc_id: r + 1, clndr_id: 1, guid: guid(200_000 + r), rsrc_seq_num: r + 1, rsrc_name: `${EQUIPES[r % EQUIPES.length]} ${String(Math.floor(r / EQUIPES.length) + 1).padStart(2, "0")}`, rsrc_short_name: `RESSOURCE-${r + 1}`, def_qty_per_hr: 1, cost_qty_type: "QT_Hour", active_flag: "Y", auto_compute_act_flag: "Y", def_cost_qty_link_flag: "Y", ot_flag: "N", curr_id: 1, rsrc_type: "RT_Labor" }));
  return [
    "ERMHDR\t20.12\t2026-11-21\tProject\tadmin\tadmin\tdbxDatabaseNoName\tProject Management\tUSD",
    ...table("CURRTYPE", [{ curr_id: 1, decimal_digit_cnt: 2, curr_symbol: "$", decimal_symbol: ".", digit_group_symbol: ",", pos_curr_fmt_type: "#1.1", neg_curr_fmt_type: "(#1.1)", curr_type: "US Dollar", curr_short_name: "USD", group_digit_cnt: 3, base_exch_rate: 1 }]),
    ...table("PROJECT", [{ proj_id: 1, fy_start_month_num: 1, rsrc_self_add_flag: "Y", allow_complete_flag: "Y", rsrc_multi_assign_flag: "Y", checkout_flag: "N", project_flag: "Y", step_complete_flag: "N", cost_qty_recalc_flag: "N", batch_sum_flag: "Y", name_sep_char: ".", def_complete_pct_type: "CP_Drtn", proj_short_name: "GROS-PLANNING", clndr_id: 1, task_code_base: 1000, task_code_step: 10, priority_num: 10, wbs_max_sum_level: 0, strgy_priority_num: 100, critical_drtn_hr_cnt: 0, def_cost_per_qty: "0.0000", last_recalc_date: etatTexte, plan_start_date: debutDe(0), scd_end_date: finDe(finProjet), add_date: "2026-11-21 08:00", def_duration_type: "DT_FixedRate", task_code_prefix: "A", guid: guid(0), def_qty_type: "QT_Hour", add_by_name: "admin", def_rate_type: "COST_PER_QTY", add_act_remain_flag: "N", act_this_per_link_flag: "Y", def_task_type: "TT_Task", act_pct_link_flag: "N", critical_path_type: "CT_TotFloat", task_code_prefix_flag: "Y", def_rollup_dates_flag: "Y", use_project_baseline_flag: "Y", rem_target_link_flag: "Y", reset_planned_flag: "N", allow_neg_act_flag: "N", sum_assign_level: "SL_Taskrsrc", loaded_scope_level: 7, export_flag: "Y" }]),
    ...table("CALENDAR", [{ clndr_id: 1, default_flag: "Y", clndr_name: "Standard", clndr_type: "CA_Base", day_hr_cnt: HEURES_JOUR, week_hr_cnt: 35, month_hr_cnt: 140, year_hr_cnt: 1680, rsrc_private: "N", clndr_data: CALENDRIER_P6 }]),
    ...table("SCHEDOPTIONS", [{ schedoptions_id: 1, proj_id: 1, sched_outer_depend_type: "SD_Both", sched_open_critical_flag: "N", sched_lag_early_start_flag: "Y", sched_retained_logic: "Y", sched_setplantoforecast: "N", sched_float_type: "FT_Min", sched_calendar_on_relationship_lag: "rcal_Predecessor", sched_use_expect_end_flag: "Y", sched_progress_override: "N", level_float_thrs_cnt: 1, level_outer_assign_flag: "N", level_outer_assign_priority: 5, level_over_alloc_pct: 25, level_within_float_flag: "N", level_keep_sched_date_flag: "Y", level_all_rsrc_flag: "Y", sched_use_project_end_date_for_float: "Y", enable_multiple_longest_path_calc: "N", limit_multiple_longest_path_calc: "Y", max_multiple_longest_path: 10, use_total_float_multiple_longest_paths: "Y", LevelPriorityList: "priority_type,ASC_BY_FIELD/ASC" }]),
    ...table("PROJWBS", wbs),
    ...table("RSRC", ressources),
    ...table("RSRCRATE", ressources.map((r) => ({ rsrc_rate_id: r.rsrc_id, rsrc_id: r.rsrc_id, max_qty_per_hr: 1, cost_per_qty: "0.0000", start_date: "1984-01-01 00:00", cost_per_qty2: "0.0000", cost_per_qty3: "0.0000", cost_per_qty4: "0.0000", cost_per_qty5: "0.0000" }))),
    ...table("TASK", taches),
    ...table("TASKPRED", liens),
    ...table("TASKRSRC", affectations),
    "%E",
    "",
  ].join("\r\n");
}

// ─────────────────────────────────────────────────────────────── Entrée

/** Versions du gros planning, de la plus ancienne (M-n) à M ; une version n'a pas besoin du fichier d'une autre. */
export function fabriquerGros(options: Partial<OptionsGros> = {}): VersionGrosse[] {
  const o = { ...GROS_DEFAUT, ...options };
  const hasard = tirage(o.graine);
  let modele = depart(o, hasard);
  let reels = new Map<string, Reel>();
  let precedente = 0;
  const sortie: VersionGrosse[] = [];
  for (let k = 0; k < o.versions; k++) {
    const rang = o.versions - 1 - k;
    const etat = jourDe(DERNIERE_DATE_ETAT - rang * 28 * JOUR) + 1;
    let changements: Changements = { ajoutees: 0, supprimees: 0 };
    if (k > 0) ({ modele, changements } = evoluer(modele, reels, o, hasard, k));
    const { dates, fin } = calculer(modele, reels, precedente, etat, hasard);
    const xer = ecrireXer(modele, dates, etat, fin);
    const parType: Record<TypeLienP6, number> = { PR_FS: 0, PR_SS: 0, PR_FF: 0, PR_SF: 0 };
    for (const l of modele.liens) parType[l.type]++;
    const valeurs = [...dates.values()];
    sortie.push({ nom: rang ? `M-${rang}` : "M", dateEtat: ecrire(instantDe(etat - 1, 17)), xer, compte: { activites: modele.activites.length, liens: modele.liens.length, parType, decales: modele.liens.filter((l) => l.decalage !== 0).length, jalons: modele.activites.filter((a) => a.genre === "jalon").length, niveauxEffort: modele.activites.filter((a) => a.genre === "loe").length, contraintes: modele.activites.filter((a) => a.contrainte).length, terminees: valeurs.filter((d) => d.fin <= etat && d.debut < etat).length, enCours: valeurs.filter((d) => d.debut < etat && d.fin > etat).length, wbs: ZONES.length * METIERS.length * LOTS.length * (SEQUENCES + 1) + ZONES.length * (METIERS.length + 1), ...changements } });
    // Ce qui a commencé à cette date d'état reste réel dans la version suivante.
    reels = new Map([...dates].filter(([, d]) => d.debut < etat).map(([code, d]) => [code, { debut: d.debut, fin: d.fin <= etat ? d.fin : null }]));
    precedente = etat;
  }
  return sortie;
}

/** Octets Windows-1252 du texte d'un XER ; le texte n'emploie que des caractères latins de base (ceux que Latin-1 et Windows-1252 codent pareil). */
export function enOctets(texte: string): Uint8Array {
  const octets = new Uint8Array(texte.length);
  for (let i = 0; i < texte.length; i++) {
    const code = texte.charCodeAt(i);
    if (code > 0xff || (code >= 0x80 && code < 0xa0)) throw new Error(`Caractère « ${texte[i]} » (U+${code.toString(16).padStart(4, "0")}) hors de Windows-1252 commun, rang ${i} du XER.`);
    octets[i] = code;
  }
  return octets;
}

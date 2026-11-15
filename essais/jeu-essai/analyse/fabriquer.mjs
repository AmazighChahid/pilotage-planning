// Fabrique les versions M-1 et M du jeu d'essai d'Analyse planning à partir de Test.xer et Test.xml (dossier parent) : M-1.xer, M.xer, M-1.xml, M.xml.
// Lancer : node fabriquer.mjs. Le résultat ne dépend que de ce script et des deux fichiers de départ : aucune date du jour, aucun tirage.
// Les deux formats décrivent le même planning : les activités du XER portent le code WBS des tâches du XML (« 6.3 »).
//
// M-1, date d'état du 22/10/2026 17:00 : fabrication (5.2) en cours à 85 % et prévue finie le 13/11, livraison (5.3, 5.4) prévue du 16 au 20/11, avec 33 jours de marge ;
//   installation de chantier (6.1) à 60 % ; génie civil (6.2) non commencé ; montage (6.3) en « début au plus tôt le 04/01/2027 » ; fin de projet (8.4) en « fin au plus tard le 09/06/2027 ».
// M, date d'état du 19/11/2026 17:00 :
//   avancées    5.2, 5.3, 5.4 finies dix jours ouvrés plus tôt que prévu par M-1 ;
//   avancement  6.1 terminée, 6.2 à 31 % ;
//   glissées    6.2 (durée de 50 à 60 jours), 6.3, 6.4 (10 jours), 7.1 (15 jours), 8.1 et le jalon 8.2 (7 jours) ;
//   ajoutée     6.5 « Reprise des non-conformités », sans ressource, entre 6.4 et 7.1 ;
//   supprimée   7.2 « Mise en service » ;
//   durée       8.3 de 20 à 15 jours ; 5.2 de 80 à 70 jours ;
//   liens       7.1 suit 6.5 au lieu de 6.4 ; 8.1 suit 7.1 à 2 jours au lieu de 7.2 ;
//   contrainte  6.3 passe à « doit commencer le 21/01/2027 » ; 8.4 garde sa fin au plus tard, d'où une marge de -2 jours sur le chemin critique ;
//   début       4.3 commencée le 02/10 au lieu du 01/10 ;
//   dates       le jalon 8.4 recule de 2 jours.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ici = dirname(fileURLToPath(import.meta.url));
const HEURES_PAR_JOUR = 7;
const JOUR = 86_400_000;

// Types de contrainte : code P6 et code MS Project.
const CONTRAINTES = { SNET: { xer: "CS_MSOA", xml: 4 }, MSO: { xer: "CS_MSO", xml: 2 }, FNLT: { xer: "CS_MEOB", xml: 7 } };
const LIENS = { FD: { xer: "PR_FS", xml: 1 }, DD: { xer: "PR_SS", xml: 3 }, FF: { xer: "PR_FF", xml: 0 }, DF: { xer: "PR_SF", xml: 2 } };

// Chaque version : sa date d'état, la marge des tâches non terminées, puis par code de tâche ce qui diffère du planning de départ.
// debut, fin : « AAAA-MM-JJ HH:MM » ; duree, marge, margeLibre : jours ouvrés ; avancement : 0 à 100 ; contrainte : [type, date] ; liens : [prédécesseur, type, décalage en jours].
const VERSIONS = {
  "M-1": {
    dateEtat: "2026-10-22 17:00",
    marge: 0,
    taches: {
      "5.2": { fin: "2026-11-13 18:00", duree: 80, avancement: 85, marge: 33 },
      "5.3": { debut: "2026-11-16 09:00", fin: "2026-11-20 18:00", avancement: 0, marge: 33 },
      "5.4": { debut: "2026-11-20 18:00", fin: "2026-11-20 18:00", avancement: 0, marge: 33, margeLibre: 33 },
      "6.1": { avancement: 60 },
      "6.2": { avancement: 0 },
      "6.3": { contrainte: ["SNET", "2027-01-04 09:00"] },
      "8.4": { contrainte: ["FNLT", "2027-06-09 18:00"] },
    },
    supprimees: [],
    nouvelles: [],
  },
  M: {
    dateEtat: "2026-11-19 17:00",
    marge: -2,
    taches: {
      "4.3": { debut: "2026-10-02 09:00" },
      "6.2": { fin: "2027-01-20 18:00", duree: 60 },
      "6.3": { debut: "2027-01-21 09:00", fin: "2027-03-17 18:00", contrainte: ["MSO", "2027-01-21 09:00"] },
      "6.4": { debut: "2027-03-18 09:00", fin: "2027-04-14 18:00" },
      "7.1": { debut: "2027-04-22 09:00", fin: "2027-05-12 18:00", liens: [["6.5", "FD", 0]] },
      "8.1": { debut: "2027-05-17 09:00", fin: "2027-05-21 18:00", liens: [["7.1", "FD", 2]] },
      "8.2": { debut: "2027-05-21 18:00", fin: "2027-05-21 18:00" },
      "8.3": { debut: "2027-05-24 09:00", fin: "2027-06-11 18:00", duree: 15 },
      "8.4": { debut: "2027-06-11 18:00", fin: "2027-06-11 18:00", contrainte: ["FNLT", "2027-06-09 18:00"] },
    },
    supprimees: ["7.2"],
    nouvelles: [{ code: "6.5", nom: "Reprise des non-conformités", modele: "6.4", debut: "2027-04-15 09:00", fin: "2027-04-21 18:00", duree: 5, avancement: 0, liens: [["6.4", "FD", 0]] }],
  },
};

// ─────────────────────────────────────────────────────────────── Dates

const instant = (texte) => Date.parse(`${texte.replace(" ", "T")}:00Z`);
const ecrire = (ms) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");
const estOuvre = (ms) => { const j = new Date(ms).getUTCDay(); return j !== 0 && j !== 6; };
/** Date décalée d'un nombre entier de jours ouvrés (lundi au vendredi), à la même heure. */
function decaler(texte, jours) {
  let ms = instant(texte);
  for (let reste = Math.abs(jours); reste > 0; ) {
    ms += Math.sign(jours) * JOUR;
    if (estOuvre(ms)) reste--;
  }
  return ecrire(ms);
}
const dateXml = (texte) => `${texte.replace(" ", "T")}:00`;
const dureeXml = (jours) => `PT${Math.round(jours * HEURES_PAR_JOUR * 100) / 100}H0M0S`;

// ─────────────────────────────────────────────────────────────── État d'une tâche dans une version

/** État complet d'une tâche : celui du planning de départ, puis ce que la version change ; marges, dates au plus tard et critique s'en déduisent. */
function etat(depart, version, code) {
  const e = { ...depart, ...version.taches[code] };
  e.terminee = e.avancement >= 100;
  e.marge = e.terminee ? 0 : e.marge ?? version.marge;
  e.margeLibre = e.terminee ? 0 : e.margeLibre ?? 0;
  e.debutTard = decaler(e.debut, e.marge);
  e.finTard = decaler(e.fin, e.marge);
  e.critique = !e.terminee && e.marge <= 0;
  return e;
}

// ─────────────────────────────────────────────────────────────── XER

/** Tables d'un XER, lignes gardées telles quelles hors des tables réécrites. */
function lireXer(texte) {
  const lignes = texte.split("\n");
  const tables = {};
  let table = null;
  lignes.forEach((ligne, i) => {
    const champs = ligne.split("\t");
    if (champs[0] === "%T") tables[champs[1]] = table = { debut: i, colonnes: [], lignes: [] };
    else if (champs[0] === "%F") table.colonnes = champs.slice(1);
    else if (champs[0] === "%R") table.lignes.push(Object.fromEntries(table.colonnes.map((c, j) => [c, champs[j + 1] ?? ""])));
  });
  return { lignes, tables };
}

/** Texte du XER : les tables réécrites remplacent leurs lignes d'origine, le reste est rendu à l'identique. */
function ecrireXer({ lignes, tables }, reecrites) {
  const sortie = [];
  let ignorer = false;
  for (const ligne of lignes) {
    const champs = ligne.split("\t");
    if (champs[0] === "%T") {
      ignorer = reecrites.includes(champs[1]);
      sortie.push(ligne);
      if (ignorer) {
        const t = tables[champs[1]];
        sortie.push(["%F", ...t.colonnes].join("\t"), ...t.lignes.map((l) => ["%R", ...t.colonnes.map((c) => l[c])].join("\t")));
      }
    } else if (!ignorer || (champs[0] !== "%F" && champs[0] !== "%R")) sortie.push(ligne);
  }
  return sortie.join("\n");
}

/** État d'une activité du XER de départ. */
function departXer(a, liens) {
  const prevue = Number(a.target_drtn_hr_cnt);
  return {
    nom: a.task_name,
    debut: a.act_start_date || a.early_start_date,
    fin: a.act_end_date || a.early_end_date,
    duree: prevue / HEURES_PAR_JOUR,
    avancement: a.status_code === "TK_Complete" ? 100 : a.status_code === "TK_NotStart" ? 0 : Math.round((1 - Number(a.remain_drtn_hr_cnt) / prevue) * 100),
    contrainte: null,
    liens,
  };
}

function fabriquerXer(texte, version) {
  const xer = lireXer(texte);
  const { PROJECT, TASK, TASKPRED, TASKRSRC } = xer.tables;
  PROJECT.lignes[0].last_recalc_date = version.dateEtat;

  // Tâches supprimées : l'activité, ses liens, ses affectations.
  const supprimees = new Set(TASK.lignes.filter((a) => version.supprimees.includes(a.task_code)).map((a) => a.task_id));
  TASK.lignes = TASK.lignes.filter((a) => !supprimees.has(a.task_id));
  TASKPRED.lignes = TASKPRED.lignes.filter((l) => !supprimees.has(l.task_id) && !supprimees.has(l.pred_task_id));
  TASKRSRC.lignes = TASKRSRC.lignes.filter((r) => !supprimees.has(r.task_id));

  // Tâches nouvelles : copie de leur modèle, placée après lui, sans affectation ; l'identifiant suit le plus grand du planning de départ.
  let prochain = Math.max(...lireXer(texte).tables.TASK.lignes.map((a) => Number(a.task_id)));
  for (const n of version.nouvelles) {
    const rang = TASK.lignes.findIndex((a) => a.task_code === n.modele);
    TASK.lignes.splice(rang + 1, 0, { ...TASK.lignes[rang], task_id: String(++prochain), task_code: n.code, task_name: n.nom, guid: `essai-analyse-${n.code}` });
  }

  const idParCode = new Map(TASK.lignes.map((a) => [a.task_code, a.task_id]));
  const codeParId = new Map(TASK.lignes.map((a) => [a.task_id, a.task_code]));
  const nouvelles = new Map(version.nouvelles.map((n) => [n.code, n]));
  let prochainLien = Math.max(...TASKPRED.lignes.map((l) => Number(l.task_pred_id)));
  const modeleLien = { ...TASKPRED.lignes[0] };

  for (const a of TASK.lignes) {
    const n = nouvelles.get(a.task_code);
    const depart = n ? { nom: n.nom, debut: n.debut, fin: n.fin, duree: n.duree, avancement: n.avancement, contrainte: null, liens: n.liens } : departXer(a, null);
    const e = etat(depart, version, a.task_code);
    const prevue = e.duree * HEURES_PAR_JOUR;
    Object.assign(a, {
      // Les jalons du planning de départ sont des activités ordinaires de durée nulle : ils deviennent des jalons de fin.
      task_type: e.duree === 0 ? "TT_FinMile" : a.task_type,
      status_code: e.terminee ? "TK_Complete" : e.avancement > 0 ? "TK_Active" : "TK_NotStart",
      target_drtn_hr_cnt: String(prevue),
      remain_drtn_hr_cnt: String(Math.round(prevue * (100 - e.avancement)) / 100),
      act_start_date: e.avancement > 0 ? e.debut : "",
      act_end_date: e.terminee ? e.fin : "",
      early_start_date: e.debut,
      early_end_date: e.fin,
      late_start_date: e.debutTard,
      late_end_date: e.finTard,
      // P6 ne donne pas de marge à une activité terminée.
      total_float_hr_cnt: e.terminee ? "" : String(e.marge * HEURES_PAR_JOUR),
      free_float_hr_cnt: e.terminee ? "" : String(e.margeLibre * HEURES_PAR_JOUR),
      cstr_type: e.contrainte ? CONTRAINTES[e.contrainte[0]].xer : "",
      cstr_date: e.contrainte ? e.contrainte[1] : "",
    });
    if (e.liens) {
      TASKPRED.lignes = TASKPRED.lignes.filter((l) => l.task_id !== a.task_id);
      for (const [de, type, decalage] of e.liens) TASKPRED.lignes.push({ ...modeleLien, task_pred_id: String(++prochainLien), task_id: a.task_id, pred_task_id: idParCode.get(de), pred_type: LIENS[type].xer, lag_hr_cnt: String(decalage * HEURES_PAR_JOUR) });
    }
  }
  // Contrôle : chaque lien désigne deux activités du fichier.
  for (const l of TASKPRED.lignes) if (!codeParId.has(l.task_id) || !codeParId.has(l.pred_task_id)) throw new Error(`XER ${version.dateEtat} : lien ${l.task_pred_id} vers une activité absente (${l.pred_task_id} → ${l.task_id}).`);
  return ecrireXer(xer, ["PROJECT", "TASK", "TASKPRED", "TASKRSRC"]);
}

// ─────────────────────────────────────────────────────────────── XML MS Project

/** Valeur d'un élément simple d'un bloc ; undefined s'il manque. */
const lire = (bloc, nom) => new RegExp(`<${nom}>([^<]*)</${nom}>`).exec(bloc)?.[1];

/** Bloc où l'élément vaut `valeur` : remplacé s'il existe, sinon inséré après le premier des éléments `apres` que le bloc contient ; `valeur` null le retire. */
function definir(bloc, nom, valeur, ...apres) {
  const motif = new RegExp(`\\s*<${nom}>[^<]*</${nom}>`);
  if (valeur === null) return bloc.replace(motif, "");
  const element = `<${nom}>${valeur}</${nom}>`;
  if (motif.test(bloc)) return bloc.replace(new RegExp(`<${nom}>[^<]*</${nom}>`), element);
  const ancre = apres.map((a) => new RegExp(`<${a}>[^<]*</${a}>`).exec(bloc)).find(Boolean);
  if (!ancre) throw new Error(`XML : aucun des éléments ${apres.join(", ")} dans le bloc, ${nom} ne peut pas être inséré.`);
  const fin = ancre.index + ancre[0].length;
  return `${bloc.slice(0, fin)}\n            ${element}${bloc.slice(fin)}`;
}

/** Tête d'une tâche (ses éléments simples) et sa suite (liens, références), que les réécritures ne touchent pas de la même façon. */
function couper(bloc) {
  const rang = bloc.search(/\s*<(PredecessorLink|Baseline|ExtendedAttribute|TimephasedData)>/);
  return rang < 0 ? [bloc, ""] : [bloc.slice(0, rang), bloc.slice(rang)];
}

const lienXml = (uid, type, decalage) => `\n            <PredecessorLink>\n                <PredecessorUID>${uid}</PredecessorUID>\n                <Type>${LIENS[type].xml}</Type>\n                <CrossProject>0</CrossProject>\n                <LinkLag>${decalage * HEURES_PAR_JOUR * 600}</LinkLag>\n                <LagFormat>7</LagFormat>\n            </PredecessorLink>`;

function fabriquerXml(texte, version) {
  const debutTaches = texte.indexOf("<Tasks>");
  const finTaches = texte.indexOf("</Tasks>");
  let entete = texte.slice(0, debutTaches);
  let suite = texte.slice(finTaches);
  let blocs = [...texte.slice(debutTaches, finTaches).matchAll(/<Task>([\s\S]*?)<\/Task>/g)].map((m) => m[1]);
  const wbs = (bloc) => lire(couper(bloc)[0], "WBS");
  const uid = (bloc) => lire(couper(bloc)[0], "UID");

  // Tâches supprimées : la tâche et ses affectations.
  const supprimees = new Set(blocs.filter((b) => version.supprimees.includes(wbs(b))).map(uid));
  blocs = blocs.filter((b) => !supprimees.has(uid(b)));
  suite = suite.replace(/\s*<Assignment>[\s\S]*?<\/Assignment>/g, (affectation) => (supprimees.has(lire(affectation, "TaskUID")) ? "" : affectation));

  // Tâches nouvelles : copie de leur modèle sans ses liens ni sa référence, placée après lui, sans affectation ; le n° unique suit le plus grand du planning de départ.
  let prochain = Math.max(...[...texte.matchAll(/<Task>\s*<UID>(\d+)<\/UID>/g)].map((m) => Number(m[1])));
  for (const n of version.nouvelles) {
    const rang = blocs.findIndex((b) => wbs(b) === n.modele);
    let tete = couper(blocs[rang])[0];
    for (const [nom, valeur] of [["UID", ++prochain], ["GUID", `E55A1A7A-0000-4000-8000-${String(prochain).padStart(12, "0")}`], ["Name", n.nom], ["WBS", n.code], ["OutlineNumber", n.code]]) tete = definir(tete, nom, valeur);
    blocs.splice(rang + 1, 0, `${tete}\n        `);
  }

  const uidParCode = new Map(blocs.map((b) => [wbs(b), uid(b)]));
  const nouvelles = new Map(version.nouvelles.map((n) => [n.code, n]));
  const etats = new Map();
  blocs = blocs.map((bloc) => {
    let [tete, reste] = couper(bloc);
    const code = lire(tete, "WBS");
    if (lire(tete, "Summary") === "1") return bloc;
    const n = nouvelles.get(code);
    const depart = n
      ? { nom: n.nom, debut: n.debut, fin: n.fin, duree: n.duree, avancement: n.avancement, contrainte: null, liens: n.liens }
      : { nom: lire(tete, "Name"), debut: lire(tete, "Start").slice(0, 16).replace("T", " "), fin: lire(tete, "Finish").slice(0, 16).replace("T", " "), duree: Number(/PT([\d.]+)H/.exec(lire(tete, "Duration"))[1]) / HEURES_PAR_JOUR, avancement: Number(lire(tete, "PercentComplete")), contrainte: null, liens: null };
    const e = etat(depart, version, code);
    etats.set(code, e);
    const valeurs = [
      ["Start", dateXml(e.debut)], ["Finish", dateXml(e.fin)], ["Duration", dureeXml(e.duree)], ["Critical", e.critique ? 1 : 0],
      ["EarlyStart", dateXml(e.debut)], ["EarlyFinish", dateXml(e.fin)], ["LateStart", dateXml(e.debutTard)], ["LateFinish", dateXml(e.finTard)],
      // Marges en dixièmes de minute, à leur place dans le schéma : après les écarts à la référence, à défaut après les dates au plus tard.
      ["FreeSlack", e.margeLibre * HEURES_PAR_JOUR * 600, "WorkVariance", "FinishVariance", "StartVariance", "LateFinish"], ["TotalSlack", e.marge * HEURES_PAR_JOUR * 600, "FreeSlack"],
      ["PercentComplete", e.avancement], ["PercentWorkComplete", e.avancement],
      ["ActualStart", e.avancement > 0 ? dateXml(e.debut) : null, "PercentWorkComplete"], ["ActualFinish", e.terminee ? dateXml(e.fin) : null, e.avancement > 0 ? "ActualStart" : "PercentWorkComplete"],
      ["ActualDuration", e.avancement > 0 ? dureeXml((e.duree * e.avancement) / 100) : null, e.terminee ? "ActualFinish" : "ActualStart"],
      ["ConstraintType", e.contrainte ? CONTRAINTES[e.contrainte[0]].xml : 0], ["ConstraintDate", e.contrainte ? dateXml(e.contrainte[1]) : null, "CalendarUID"],
    ];
    for (const [nom, valeur, ...apres] of valeurs) tete = definir(tete, nom, valeur, ...apres);
    if (e.liens) reste = e.liens.map(([de, type, decalage]) => lienXml(uidParCode.get(de), type, decalage)).join("") + reste.replace(/\s*<PredecessorLink>[\s\S]*?<\/PredecessorLink>/g, "");
    return tete + (reste || "\n        ");
  });

  // Récapitulatives : dates de leurs tâches, durée en jours ouvrés, critique si l'une d'elles l'est ; la tâche projet (WBS 0) couvre tout.
  const feuilles = [...etats];
  blocs = blocs.map((bloc) => {
    let [tete, reste] = couper(bloc);
    if (lire(tete, "Summary") !== "1") return bloc;
    const code = lire(tete, "WBS");
    const dessous = feuilles.filter(([c]) => code === "0" || c.startsWith(`${code}.`)).map(([, e]) => e);
    const debut = dessous.map((e) => e.debut).sort()[0];
    const fin = dessous.map((e) => e.fin).sort().at(-1);
    let ouvres = 0;
    for (let ms = instant(`${debut.slice(0, 10)} 00:00`); ms <= instant(`${fin.slice(0, 10)} 00:00`); ms += JOUR) if (estOuvre(ms)) ouvres++;
    for (const [nom, valeur] of [["Start", dateXml(debut)], ["Finish", dateXml(fin)], ["Duration", dureeXml(ouvres)], ["Critical", dessous.some((e) => e.critique) ? 1 : 0], ["EarlyStart", dateXml(debut)], ["EarlyFinish", dateXml(fin)], ["LateStart", dateXml(debut)], ["LateFinish", dateXml(fin)]]) tete = definir(tete, nom, valeur);
    return tete + reste;
  });

  // Numéros de ligne dans l'ordre du planning, à partir de 0 pour la tâche projet.
  blocs = blocs.map((bloc, i) => { const [tete, reste] = couper(bloc); return definir(tete, "ID", i) + reste; });
  for (const b of blocs) for (const m of b.matchAll(/<PredecessorUID>(\d+)<\/PredecessorUID>/g)) if (![...uidParCode.values()].includes(m[1])) throw new Error(`XML ${version.dateEtat} : lien vers la tâche absente ${m[1]}.`);
  entete = definir(entete, "StatusDate", dateXml(version.dateEtat));
  entete = definir(entete, "FinishDate", dateXml([...etats.values()].map((e) => e.fin).sort().at(-1)));
  return `${entete}<Tasks>${blocs.map((b) => `\n        <Task>${b}</Task>`).join("")}\n    ${suite}`;
}

// ─────────────────────────────────────────────────────────────── Fichiers

// Le XER se lit et s'écrit octet pour octet (latin1) : les caractères Windows-1252 du planning de départ sont rendus tels quels.
const xer = readFileSync(join(ici, "..", "Test.xer"), "latin1");
const xml = readFileSync(join(ici, "..", "Test.xml"), "utf8");
for (const [nom, version] of Object.entries(VERSIONS)) {
  writeFileSync(join(ici, `${nom}.xer`), fabriquerXer(xer, version), "latin1");
  writeFileSync(join(ici, `${nom}.xml`), fabriquerXml(xml, version), "utf8");
  console.log(`${nom} : ${nom}.xer, ${nom}.xml (date d'état ${version.dateEtat})`);
}

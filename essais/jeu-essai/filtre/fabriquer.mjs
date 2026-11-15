// Fabrique le jeu d'essai du test d'import filtré à partir des versions M-1 et M du jeu d'Analyse planning (../analyse) : M-1.xer, M.xer, M-2projets.xer, M-1.xml, M.xml.
// Lancer : node fabriquer.mjs ; les .mpp se fabriquent ensuite depuis les .xml par Fabriquer-Mpp.ps1. Aucune date du jour, aucun tirage : le résultat ne dépend que de ce script et des fichiers de départ.
// Champs ajoutés : « Lot » (XER : code d'activité et UDF texte ; XML : Texte1), « Zone » (XER : code d'activité ; XML : Texte2), « Poids » (XER : UDF nombre ; XML : Nombre1).
// Cas couverts : liens qui traversent deux lots ; récapitulative 6 aux activités de deux lots dans M ; 6.4 change de lot (Lot D en M-1, Lot E en M) ; Lot F n'existe que dans M-1 (7.2, supprimée en M) ;
// jalons 8.2 et 8.4 sans lot ; deux projets dans M-2projets.xer (le second, « PROJET-B », copie du premier).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ici = dirname(fileURLToPath(import.meta.url));
const depart = join(ici, "..", "analyse");

// Lot de chaque activité par son code (XER task_code, XML WBS) ; une activité absente n'a pas de lot.
const LOTS = { "1": "Lot A", "2": "Lot A", "3": "Lot B", "4": "Lot B", "5": "Lot C", "6": "Lot D", "7": "Lot E", "8": "Lot E" };
const SANS_LOT = ["8.2", "8.4"];
const lotDe = (code, version) => {
  if (SANS_LOT.includes(code)) return null;
  if (code === "7.2") return "Lot F";
  if (code === "6.4" && version === "M") return "Lot E";
  return LOTS[code.split(".")[0]] ?? null;
};
const zoneDe = (code) => ({ "5": "Nord", "6": "Nord", "7": "Sud" })[code.split(".")[0]] ?? null;
const poidsDe = (code) => Number(code.split(".")[0]);

// ───────────────────────────────────────── XER

/** Tables d'un XER, dans l'ordre : nom, colonnes, lignes (tableaux de textes). */
function lireXer(texte) {
  const tables = [];
  let table = null;
  const entete = [];
  for (const ligne of texte.split("\n")) {
    const champs = ligne.split("\t");
    if (champs[0] === "%T") tables.push((table = { nom: champs[1], colonnes: [], lignes: [] }));
    else if (champs[0] === "%F") table.colonnes = champs.slice(1);
    else if (champs[0] === "%R") table.lignes.push(champs.slice(1));
    else if (!table && ligne) entete.push(ligne);
  }
  return { entete, tables };
}

const ecrireXer = ({ entete, tables }) => [...entete, ...tables.flatMap((t) => [`%T\t${t.nom}`, `%F\t${t.colonnes.join("\t")}`, ...t.lignes.map((l) => `%R\t${l.join("\t")}`)]), "%E", ""].join("\n");
const table = (x, nom) => x.tables.find((t) => t.nom === nom);
const col = (t, nom) => t.colonnes.indexOf(nom);
/** Ligne d'une table à partir d'un objet { colonne: valeur } ; les colonnes absentes restent vides. */
const ligneDe = (t, valeurs) => t.colonnes.map((c) => (valeurs[c] === undefined || valeurs[c] === null ? "" : String(valeurs[c])));

function xerAvecLots(version) {
  const x = lireXer(readFileSync(join(depart, `${version}.xer`), "latin1"));
  const projet = table(x, "PROJECT");
  projet.lignes.forEach((l) => { l[col(projet, "export_flag")] = "Y"; });
  const taches = table(x, "TASK");
  const activites = taches.lignes.map((l) => ({ id: l[col(taches, "task_id")], code: l[col(taches, "task_code")], projet: l[col(taches, "proj_id")] }));
  const types = { nom: "ACTVTYPE", colonnes: ["actv_code_type_id", "actv_short_len", "seq_num", "actv_code_type", "proj_id", "wbs_id", "actv_code_type_scope"], lignes: [] };
  types.lignes.push(ligneDe(types, { actv_code_type_id: 1, actv_short_len: 10, seq_num: 1, actv_code_type: "Lot", actv_code_type_scope: "AS_Global" }));
  types.lignes.push(ligneDe(types, { actv_code_type_id: 2, actv_short_len: 10, seq_num: 2, actv_code_type: "Zone", actv_code_type_scope: "AS_Global" }));
  const codes = { nom: "ACTVCODE", colonnes: ["actv_code_id", "parent_actv_code_id", "actv_code_type_id", "actv_code_name", "short_name", "seq_num", "color", "total_assignments"], lignes: [] };
  const idsCode = new Map();
  const ajouterCode = (type, valeur) => {
    const cle = `${type}|${valeur}`;
    if (!idsCode.has(cle)) {
      idsCode.set(cle, idsCode.size + 1);
      codes.lignes.push(ligneDe(codes, { actv_code_id: idsCode.size, actv_code_type_id: type, actv_code_name: valeur, short_name: valeur, seq_num: idsCode.size, total_assignments: 0 }));
    }
    return idsCode.get(cle);
  };
  const affectations = { nom: "TASKACTV", colonnes: ["task_id", "actv_code_type_id", "actv_code_id", "proj_id"], lignes: [] };
  const udfTypes = { nom: "UDFTYPE", colonnes: ["udf_type_id", "table_name", "udf_type_name", "udf_type_label", "logical_data_type", "super_flag", "indicator_expression", "summary_indicator_expression", "export_flag"], lignes: [] };
  udfTypes.lignes.push(ligneDe(udfTypes, { udf_type_id: 1, table_name: "TASK", udf_type_name: "user_field_1", udf_type_label: "Lot (UDF)", logical_data_type: "FT_TEXT", super_flag: "N", export_flag: "Y" }));
  udfTypes.lignes.push(ligneDe(udfTypes, { udf_type_id: 2, table_name: "TASK", udf_type_name: "user_field_2", udf_type_label: "Poids", logical_data_type: "FT_FLOAT_2_DECIMALS", super_flag: "N", export_flag: "Y" }));
  const udfValeurs = { nom: "UDFVALUE", colonnes: ["udf_type_id", "fk_id", "proj_id", "udf_date", "udf_number", "udf_text", "udf_code_id"], lignes: [] };
  for (const a of activites) {
    const lot = lotDe(a.code, version);
    const zone = zoneDe(a.code);
    if (lot) affectations.lignes.push(ligneDe(affectations, { task_id: a.id, actv_code_type_id: 1, actv_code_id: ajouterCode(1, lot), proj_id: a.projet }));
    if (zone) affectations.lignes.push(ligneDe(affectations, { task_id: a.id, actv_code_type_id: 2, actv_code_id: ajouterCode(2, zone), proj_id: a.projet }));
    if (lot) udfValeurs.lignes.push(ligneDe(udfValeurs, { udf_type_id: 1, fk_id: a.id, proj_id: a.projet, udf_text: lot }));
    udfValeurs.lignes.push(ligneDe(udfValeurs, { udf_type_id: 2, fk_id: a.id, proj_id: a.projet, udf_number: poidsDe(a.code) }));
  }
  x.tables.push(types, codes, affectations, udfTypes, udfValeurs);
  return x;
}

// Second projet : copie du premier, identifiants décalés de 1000, nom « PROJET-B ».
const DECALAGE = 1000;
function avecSecondProjet(x) {
  const plus = (v) => (v === "" ? v : String(Number(v) + DECALAGE));
  // Colonnes à décaler par table ; les lignes copiées sont celles du projet 1.
  const decalees = { PROJECT: ["proj_id"], SCHEDOPTIONS: ["proj_id", "schedoptions_id"], PROJWBS: ["wbs_id", "proj_id"], TASK: ["task_id", "proj_id", "wbs_id"], TASKPRED: ["task_pred_id", "task_id", "pred_task_id", "proj_id", "pred_proj_id"], TASKRSRC: ["taskrsrc_id", "task_id", "proj_id"], TASKACTV: ["task_id", "proj_id"], UDFVALUE: ["fk_id", "proj_id"] };
  for (const [nom, colonnes] of Object.entries(decalees)) {
    const t = table(x, nom);
    if (!t) continue;
    const copies = t.lignes.filter((l) => l[col(t, "proj_id")] === "1").map((l) => {
      const c = [...l];
      for (const nomCol of colonnes) if (col(t, nomCol) >= 0) c[col(t, nomCol)] = plus(c[col(t, nomCol)]);
      return c;
    });
    // Parent d'un nœud du WBS : décalé s'il appartient au projet, sinon (racine de l'EPS) gardé.
    if (nom === "PROJWBS") {
      const ids = new Set(t.lignes.filter((l) => l[col(t, "proj_id")] === "1").map((l) => l[col(t, "wbs_id")]));
      for (const c of copies) {
        const p = c[col(t, "parent_wbs_id")];
        if (ids.has(p)) c[col(t, "parent_wbs_id")] = plus(p);
        if (c[col(t, "proj_node_flag")] === "Y") c[col(t, "wbs_name")] = "Projet B";
      }
    }
    if (nom === "PROJECT") for (const c of copies) c[col(t, "proj_short_name")] = "PROJET-B";
    t.lignes.push(...copies);
  }
  return x;
}

for (const version of ["M-1", "M"]) writeFileSync(join(ici, `${version}.xer`), ecrireXer(xerAvecLots(version)), "latin1");
writeFileSync(join(ici, "M-2projets.xer"), ecrireXer(avecSecondProjet(xerAvecLots("M"))), "latin1");

// ───────────────────────────────────────── XML MS Project

const TEXTE1 = 188743731;
const TEXTE2 = 188743734;
const NOMBRE1 = 188743767;
const DEFINITIONS = `<ExtendedAttributes><ExtendedAttribute><FieldID>${TEXTE1}</FieldID><FieldName>Text1</FieldName><Alias>Lot</Alias></ExtendedAttribute><ExtendedAttribute><FieldID>${TEXTE2}</FieldID><FieldName>Text2</FieldName><Alias>Zone</Alias></ExtendedAttribute><ExtendedAttribute><FieldID>${NOMBRE1}</FieldID><FieldName>Number1</FieldName><Alias>Poids</Alias></ExtendedAttribute></ExtendedAttributes>`;
const valeurXml = (id, v) => `<ExtendedAttribute><FieldID>${id}</FieldID><Value>${v}</Value></ExtendedAttribute>`;

function xmlAvecLots(version) {
  const texte = readFileSync(join(depart, `${version}.xml`), "utf8");
  if (!texte.includes("<ExtendedAttributes/>")) throw new Error(`${version}.xml : <ExtendedAttributes/> attendu`);
  const avecDefinitions = texte.replace("<ExtendedAttributes/>", DEFINITIONS);
  // Valeurs posées sur les activités non récapitulatives, avant Baseline / TimephasedData (ordre du schéma MSPDI), sinon avant </Task>.
  return avecDefinitions.replace(/<Task>[\s\S]*?<\/Task>/g, (bloc) => {
    if (/<Summary>1<\/Summary>/.test(bloc)) return bloc;
    const code = /<WBS>([^<]*)<\/WBS>/.exec(bloc)?.[1];
    if (!code) return bloc;
    const lot = lotDe(code, version);
    const zone = zoneDe(code);
    const valeurs = (lot ? valeurXml(TEXTE1, lot) : "") + (zone ? valeurXml(TEXTE2, zone) : "") + valeurXml(NOMBRE1, poidsDe(code));
    const position = bloc.search(/<Baseline>|<TimephasedData>|<\/Task>/);
    return bloc.slice(0, position) + valeurs + bloc.slice(position);
  });
}

for (const version of ["M-1", "M"]) writeFileSync(join(ici, `${version}.xml`), xmlAvecLots(version), "utf8");
console.log("Écrits dans", ici, ": M-1.xer, M.xer, M-2projets.xer, M-1.xml, M.xml");

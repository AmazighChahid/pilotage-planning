// Charger M-1 puis déposer M ; lire la synthèse ; ouvrir un indicateur et une tâche en défaut ; filtrer le registre des écarts et l'exporter ; choisir une cible, lire son chemin et son évolution ; ouvrir son Gantt, marquer une provision, afficher la vision M-1, le garder, l'exporter en PowerPoint ;
// créer une séance 2MLA, saisir, exporter le fichier de préparation, lire le bilan ; saisir le rapport et l'exporter en PDF ; enregistrer l'étude, la rouvrir, retrouver tout ce qui a été saisi ; ajouter une troisième version et voir l'historique gagner une ligne.
//   node recette.mjs <dist-analyse\analyse.html> [dossier de la recette] [xer | xml] [port de débogage, 9376 par défaut]
// Profil d'Edge, téléchargements, troisième version fabriquée et captures restent dans le dossier de la recette (par défaut %LOCALAPPDATA%\Temp\mplan-an-h\captures\recette-<format>) ; port de débogage 9376.
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "../cdp.mjs";

const format = process.argv[4] ?? "xer";
const racine = join(process.env.LOCALAPPDATA, "Temp", "mplan-an-h");
const page = resolve(process.argv[2] ?? join(racine, "dist-analyse", "analyse.html"));
const dossier = resolve(process.argv[3] ?? join(racine, "captures", `recette-${format}`));
const jeu = resolve(import.meta.dirname, "..", "jeu-essai", "analyse");
const telechargements = join(dossier, "telechargements");
// ExcelJS de l'atelier : le fichier de préparation 2MLA se lit comme le lirait le titulaire.
const ExcelJS = createRequire(join(racine, "package.json"))("exceljs");
await rm(join(dossier, "profil-edge"), { recursive: true, force: true });
await rm(telechargements, { recursive: true, force: true });
await mkdir(telechargements, { recursive: true });

// Troisième version fabriquée à partir de M : même planning, date d'état du 17/12/2026 (aucune donnée réelle).
const suivante = join(dossier, `M+1.${format}`);
{
  const source = await readFile(join(jeu, `M.${format}`), "latin1");
  const fabrique = format === "xml" ? source.replace("<StatusDate>2026-11-19T17:00:00</StatusDate>", "<StatusDate>2026-12-17T17:00:00</StatusDate>") : (() => {
    const lignes = source.split("\n");
    const debut = lignes.findIndex((l) => l.replace("\r", "") === "%T\tPROJECT");
    const colonne = lignes[debut + 1].replace("\r", "").split("\t").indexOf("last_recalc_date");
    const valeurs = lignes[debut + 2].split("\t");
    valeurs[colonne] = "2026-12-17 17:00";
    lignes[debut + 2] = valeurs.join("\t");
    return lignes.join("\n");
  })();
  if (fabrique === source) throw new Error(`M+1.${format} : date d'état de M introuvable dans M.${format}, rien n'a été changé.`);
  await writeFile(suivante, fabrique, "latin1");
}

const SCHEMA = ["ID Tache", "Nom de la tache", "Duree (j)", "Debut planifie", "Fin planifiee", "Debut reel", "Fin reelle", "% acheve", "Critique (O/N)", "Jalon (O/N)", "Contrainte", "Contrainte dure (O/N)", "Ressources", "Predecesseurs", "Marge", "Tache sommaire", "Notes", "Baseline Finish", "Status date"];
const CONTRAINTES = { CS_MSO: "Doit commencer le", CS_MEO: "Doit finir le", CS_MSOA: "Début au plus tôt le", CS_MSOB: "Début au plus tard le", CS_MEOA: "Fin au plus tôt le", CS_MEOB: "Fin au plus tard le" };
const LIENS = { PR_FS: "FD", PR_SS: "DD", PR_FF: "FF", PR_SF: "DF" };
/** Lignes d'une table du XER, en objets nommés par ses colonnes. */
const tableXer = (texte, nom) => {
  const lignes = texte.split("\n").map((l) => l.replace("\r", ""));
  const debut = lignes.indexOf(`%T\t${nom}`);
  const colonnes = lignes[debut + 1].split("\t");
  const rangs = [];
  for (let i = debut + 2; lignes[i]?.startsWith("%R"); i++) rangs.push(Object.fromEntries(lignes[i].split("\t").map((v, j) => [colonnes[j], v])));
  return rangs;
};
async function csvDepuisXer(source, cible) {
  const texte = await readFile(source, "latin1");
  const dateEtat = tableXer(texte, "PROJECT")[0].last_recalc_date;
  const taches = tableXer(texte, "TASK");
  const codes = Object.fromEntries(taches.map((t) => [t.task_id, t.task_code]));
  const jours = (heures) => (heures === "" ? "" : String(Number(heures) / 8));
  const liens = (id) => tableXer(texte, "TASKPRED").filter((l) => l.task_id === id).map((l) => `${codes[l.pred_task_id]}${LIENS[l.pred_type]}${Number(l.lag_hr_cnt) ? `${Number(l.lag_hr_cnt) > 0 ? "+" : ""}${Number(l.lag_hr_cnt) / 8}` : ""}`).join(";");
  const lignes = taches.map((t) => [t.task_code, t.task_name, jours(t.target_drtn_hr_cnt), t.act_start_date || t.early_start_date, t.act_end_date || t.early_end_date, t.act_start_date, t.act_end_date, t.phys_complete_pct || "0",
    Number(t.total_float_hr_cnt) <= 0 ? "O" : "N", /Mile/.test(t.task_type) ? "O" : "N", CONTRAINTES[t.cstr_type] ?? "Aucune", ["CS_MSO", "CS_MEO"].includes(t.cstr_type) ? "O" : "N", "", liens(t.task_id), jours(t.total_float_hr_cnt), "0", "", "", dateEtat]);
  await writeFile(cible, "﻿" + [SCHEMA, ...lignes].map((l) => l.map((v) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(";")).join("\n"), "utf8");
  return taches.length;
}
const csvM1 = join(dossier, "M-1 schéma 19 colonnes.csv"), csvM = join(dossier, "M schéma 19 colonnes.csv");
const activitesCsv = [await csvDepuisXer(join(jeu, "M-1.xer"), csvM1), await csvDepuisXer(join(jeu, "M.xer"), csvM)];

const edge = await launch({ port: Number(process.argv[5] ?? 9376), width: 1600, height: 1000, profile: join(dossier, "profil-edge") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const sel = (essai, extra = "") => `document.querySelector('[data-essai="${essai}"]${extra}')`;
const tous = (essai) => `[...document.querySelectorAll('[data-essai="${essai}"]')]`;
const texte = (expression) => edge.evaluate(`(${expression})?.textContent ?? ""`);
const capture = async (nom) => { await sleep(450); await edge.screenshot(join(dossier, `H-${format}-${nom}.png`)); };
/** Va à un écran par le rail, et attend la fin de la transition de vue. */
const aller = async (ecran) => { await edge.click(sel(`rail-${ecran}`)); const la = await edge.until("!!" + sel(`ecran-${ecran}`), 8000); await sleep(600); return !!la; };
/** Clique l'onglet dont le libellé commence par `libelle`, et attend sa fin d'entrée. */
const onglet = async (libelle) => { await edge.click(`[...document.querySelectorAll('[role="tab"]')].find((o) => o.textContent.trim().startsWith(${JSON.stringify(libelle)}))`); await sleep(600); };
/** Clique l'élément de menu ouvert dont le libellé commence par `libelle`. */
const choisirMenu = async (libelle) => { await edge.until(`!!document.querySelector('.menu-element')`); await edge.click(`[...document.querySelectorAll('.menu-element')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(libelle)}))`); await sleep(300); };
/** Ferme un à un les messages affichés, par leur bouton. */
async function fermerMessages() {
  const fermer = `document.querySelector('.messages .message button[aria-label="Fermer le message"]')`;
  for (let i = 0; i < 6 && (await edge.evaluate(`!!${fermer}`)); i++) { await edge.click(fermer); await sleep(250); }
  await sleep(300);
}
/** Date posée dans un champ date de React (le sélecteur du navigateur ne se pilote pas sans tête). */
const poserDate = (champ, iso) => edge.evaluate(`(() => { const e = ${champ}; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, "${iso}"); e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); return e.value; })()`);
/** État du cadre : titre, enregistrement, versions M et M-1, cible, versions listées et leurs dates d'état. */
const cadre = () => edge.evaluate(`({ titre: ${sel("titre-etude")}?.querySelector("b")?.textContent ?? null, etat: ${sel("etat-enregistrement")}?.dataset.etat ?? null, m: ${sel("menu-m")}?.querySelector("b")?.textContent ?? null, m1: ${sel("menu-m1")}?.querySelector("b")?.textContent ?? null, cible: ${sel("cible")}?.querySelector("b")?.textContent ?? null, versions: ${tous("version")}.length, roles: ${tous("version")}.map((v) => v.dataset.role).join(","), dates: ${tous("version")}.map((v) => v.querySelector('input[type="date"]')?.value ?? "").join(",") })`);
/** État de la synthèse : score, classe, compteurs, statuts, lignes de l'historique. */
const synthese = () => edge.evaluate(`({ score: Number(${sel("score")}?.dataset.valeur), classe: ${sel("score")}?.dataset.classe, compteurs: Object.fromEntries(${tous("compteurs")}.flatMap((c) => [...c.querySelectorAll('.tu')]).map((t) => [t.dataset.essai, Number(t.dataset.valeur)])), statuts: Object.fromEntries(${tous("statut-indicateur")}.map((s) => [s.dataset.cle, s.dataset.statut])), historique: Number(${sel("historique")}?.dataset.lignes) })`);
/** État de l'écran Gantt : réglages de la racine, barres, pointillés de la vision M-1, cible, titre, compteurs de la barre. */
const gantt = () => edge.evaluate(`(() => {
  const racine = document.querySelector('[data-essai="gantt-racine"]'), page = document.querySelector('.ed-page');
  const items = page ? [...page.querySelectorAll('g[data-role="item"]')] : [];
  const nombre = (nom) => Number((document.querySelector('[data-essai="' + nom + '"]')?.textContent ?? "").match(/\\d+/)?.[0] ?? 0);
  const bandeau = document.querySelector('[data-essai="bandeau"]');
  return { ...(racine ? { ...racine.dataset } : {}), items: items.length, rouges: items.filter((g) => g.querySelector('rect[fill="#FF0000"]')).length, pointilles: page ? page.querySelectorAll('g[data-role="item"] rect[stroke-dasharray="3 2"]').length : 0,
    textes: page ? [...page.querySelectorAll("text")].map((t) => t.textContent) : [], cible: document.querySelector('[data-essai="barre-haut"] [data-essai="cible"]')?.dataset.cle ?? "",
    titre: document.querySelector('.gt-titre b')?.textContent ?? "", gardes: nombre("gardes"), provisions: nombre("provisions"), provisionBandeau: bandeau ? Number(bandeau.dataset.provision) : null };
})()`);
async function attendreGantt(condition, delai = 12000) {
  const fin = Date.now() + delai;
  let e = await gantt();
  while (!condition(e) && Date.now() < fin) { await sleep(150); e = await gantt(); }
  return e;
}
/** Ligne de la revue 2MLA par sa clé, et une de ses cellules. */
const cellule = (cle, essai) => `document.querySelector('[data-essai="grille-revue"] .gr-ligne[data-cle="${cle}"]')?.querySelector('[data-essai="${essai}"]')`;
const valeurDe = (cle, essai) => edge.evaluate(`${cellule(cle, essai)}?.dataset.valeur ?? null`);
/** Dépose un fichier du disque au milieu de la page : un vrai glisser-déposer (repris du scénario du socle). */
async function deposer(fichier, x = 800, y = 500) {
  const donnees = { items: [], files: [fichier], dragOperationsMask: 1 };
  await edge.send("Input.dispatchDragEvent", { type: "dragEnter", x, y, data: donnees });
  await edge.send("Input.dispatchDragEvent", { type: "dragOver", x, y, data: donnees });
  const voile = !!(await edge.until("!!" + sel("voile-depot"), 3000));
  for (let essai = 0; essai < 5; essai++) {
    if (essai) await edge.send("Input.dispatchDragEvent", { type: "dragEnter", x, y, data: donnees });
    await edge.send("Input.dispatchDragEvent", { type: "dragOver", x, y, data: donnees });
    await sleep(250);
    await edge.send("Input.dispatchDragEvent", { type: "drop", x, y, data: donnees });
    if (await edge.until("!" + sel("voile-depot"), 1200)) break;
  }
  return voile;
}
const presents = async () => new Set(await readdir(telechargements));
/** Attend un fichier téléchargé nouveau dont le nom finit par `fin` ; rend son nom et sa taille. */
async function telecharge(fin, avant, delai = 25000) {
  const limite = Date.now() + delai;
  while (Date.now() < limite) {
    for (const n of (await readdir(telechargements)).filter((n) => n.endsWith(fin) && !avant.has(n))) {
      const taille = (await stat(join(telechargements, n))).size;
      if (taille > 0) return { nom: n, taille };
    }
    await sleep(150);
  }
  return null;
}
const pagesPdf = (octets) => [...octets.toString("latin1").matchAll(/\/Type\s*\/Page[^s]/g)].length;

// Ce qui est saisi au fil de la recette, à retrouver après réouverture.
const saisi = { rapport: "Recette : fabrication en avance, montage décalé par la contrainte du 21/01/2027.", commentaire: "Recette : plans attendus du bureau d'études" };

try {
  await edge.downloads(telechargements);
  await edge.goto(pathToFileURL(page).href);
  // Sans tête, la fenêtre d'enregistrement du système ne se manipule pas : l'enregistrement passe par le téléchargement.
  await edge.evaluate(`window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined; true`);
  if (!(await edge.until("!!" + sel("exemple"), 15000))) throw new Error("accueil absent");

  // 1. Charger : M-1 choisi à l'accueil, puis M déposé sur la page.
  await edge.files('[data-essai="champ-plannings"]', [join(jeu, `M-1.${format}`)]);
  await edge.until(`!!${sel("ecran-plannings")} && ${tous("version")}.length === 1 && ${tous("lecture")}.length === 0`, 30000);
  await sleep(700);
  const voile = await deposer(join(jeu, `M.${format}`));
  await edge.until(`${tous("version")}.length === 2 && ${tous("lecture")}.length === 0`, 30000);
  await sleep(800);
  let c = await cadre();
  constater("1. M-1 choisi puis M déposé : deux versions, la plus récente en M, dates d'état 22/10 et 19/11/2026", voile && c.versions === 2 && c.roles === "m,m1" && c.dates.split(",").sort().join(",") === "2026-10-22,2026-11-19", JSON.stringify(c));
  await capture("01-plannings");
  // « Voir les tâches lues » de la version M-1 : la grille des tâches lues dans le fichier, une fiche au clic (GP-03, GP-04).
  await edge.click(`${tous("version")}.find((v) => v.dataset.role === "m1").querySelector('[data-essai="voir-taches"]')`);
  await edge.until(`!!${sel("grille-taches")}?.querySelector('.gr-ligne')`, 6000);
  await sleep(500);
  const tachesLues = await texte(`${sel("grille-taches")}.querySelector('[data-essai="grille-compte"]')`);
  await edge.click(`${sel("grille-taches")}.querySelectorAll('.gr-ligne')[1]`);
  const ficheLue = await edge.until(`${sel("fiche-nom")}?.textContent`, 4000);
  await edge.key("Escape");
  await edge.until("!" + sel("fiche-tache"), 3000);
  await edge.click(sel("fermer-taches"));
  const tachesFermees = !!(await edge.until("!" + sel("taches-lues"), 3000));
  constater("1. « Voir les tâches lues » de M-1 : les 39 tâches du fichier en grille, fiche au clic, vue refermée", /^39 lignes/.test(tachesLues) && !!ficheLue && tachesFermees, `${tachesLues} ; fiche « ${ficheLue} »`);

  // 2. Synthèse : score, compteurs du jeu d'essai (une nouvelle, une supprimée, des glissées et des avancées), statuts.
  await aller("synthese");
  await edge.until(`!!${sel("score")}`, 8000);
  await sleep(1200);
  const s0 = await synthese();
  constater("2. synthèse : score et classe, compteurs (1 nouvelle, 1 supprimée, glissées, avancées), 24 statuts, historique d'une ligne", Number.isFinite(s0.score) && !!s0.classe && s0.compteurs["compteur-nouvelles"] === 1 && s0.compteurs["compteur-supprimees"] === 1 && s0.compteurs["compteur-glissees"] > 0 && s0.compteurs["compteur-avancees"] > 0 && Object.keys(s0.statuts).length === 24 && s0.historique === 1, JSON.stringify(s0));
  await capture("02-synthese");

  // 3. Un indicateur hors seuil qui cite des tâches de M, ouvert depuis son statut ; une tâche en défaut ouvre sa fiche.
  const indicateur = Object.entries(s0.statuts).find(([cle, v]) => (v === "alerte" || v === "vigilance") && !["supprimees", "variationTaches", "nouvelles"].includes(cle))?.[0];
  if (!indicateur) throw new Error(`aucun indicateur en alerte ou en vigilance : ${JSON.stringify(s0.statuts)}`);
  await edge.click(sel("statut-indicateur", `[data-cle="${indicateur}"]`));
  await edge.until("!!" + sel("ecran-qualite"), 6000);
  await sleep(800);
  const enDefaut = await edge.until(`${sel("taches-defaut")}?.querySelectorAll('.gr-ligne').length`, 5000);
  constater("3. un statut ouvre son indicateur dans Qualité, avec ses tâches en défaut", (await edge.evaluate(`${sel("detail-indicateur")}?.dataset.cle`)) === indicateur && enDefaut > 0, `${indicateur} : ${enDefaut} tâche(s)`);
  const tache = await edge.evaluate(`${sel("taches-defaut")}.querySelector('.gr-ligne').dataset.cle`);
  await edge.click(`${sel("taches-defaut")}.querySelector('.gr-ligne')`);
  const fiche = await edge.until(`${sel("fiche-tache")}?.dataset.cle`, 4000);
  await sleep(500);
  constater("3. une tâche en défaut ouvre sa fiche (champs M et M-1)", fiche === tache && /\d/.test(await texte(sel("fiche-champs"))), `${tache} → ${await texte(sel("fiche-nom"))}`);
  await capture("03-indicateur-fiche");
  await edge.key("Escape");
  await edge.until("!" + sel("fiche-tache"), 3000);

  // 4. Écarts : registre filtré sur les glissées, exporté en CSV et en Excel.
  await aller("ecarts");
  await edge.until("!!" + sel("registre"), 6000);
  await edge.click(sel("filtre-glissee"));
  await sleep(600);
  const affichees = await edge.evaluate(`Number(${sel("ecarts-compte")}.dataset.affichees)`);
  constater("4. registre filtré par statut : autant de lignes que de glissées à la synthèse", (await edge.evaluate(`${sel("filtre-glissee")}.getAttribute("aria-pressed")`)) === "true" && affichees === s0.compteurs["compteur-glissees"], `${affichees} lignes`);
  let avant = await presents();
  await edge.click(sel("export-csv"));
  const csv = await telecharge(".csv", avant);
  const lignesCsv = csv ? (await readFile(join(telechargements, csv.nom), "utf8")).split("\r\n").filter(Boolean) : [];
  const statutsCsv = lignesCsv.slice(1).map((l) => l.split(";")[2]);
  constater("4. export CSV du registre filtré : les seules lignes affichées, toutes glissées", !!csv && lignesCsv.length === affichees + 1 && statutsCsv.every((s) => /gliss/i.test(s)), `${csv?.nom} : ${lignesCsv.length - 1} lignes ; statuts ${[...new Set(statutsCsv)].join(", ")}`);
  avant = await presents();
  await edge.click(sel("export-excel"));
  const registreXlsx = await telecharge(".xlsx", avant);
  let lignesXlsx = -1;
  if (registreXlsx) {
    const classeur = new ExcelJS.Workbook();
    await classeur.xlsx.readFile(join(telechargements, registreXlsx.nom));
    lignesXlsx = classeur.worksheets[0].actualRowCount - 1;
  }
  constater("4. export Excel du registre filtré : une ligne par ligne affichée", lignesXlsx === affichees, `${registreXlsx?.nom} : ${lignesXlsx} lignes`);
  // Tri par nom de tâche, puis export : le CSV suit l'ordre affiché (SA-81).
  await edge.click(sel("trier-nom"));
  await sleep(500);
  const ordreAffiche = await edge.evaluate(`[...document.querySelectorAll('[data-essai="registre"] .gr-ligne')].sort((a, b) => a.dataset.rang - b.dataset.rang).map((l) => l.dataset.cle)`);
  // Même nom de fichier que le premier export, qu'Edge écraserait : le premier, déjà relu, part.
  await rm(join(telechargements, csv?.nom ?? "-"), { force: true });
  avant = await presents();
  await edge.click(sel("export-csv"));
  const csvTrie = await telecharge(".csv", avant);
  const lignesTriees = csvTrie ? (await readFile(join(telechargements, csvTrie.nom), "utf8")).split("\r\n").filter(Boolean).slice(1).map((l) => l.split(";")) : [];
  const nomsCsv = lignesTriees.map((l) => l[1]);
  const triesParNom = nomsCsv.every((n, i) => i === 0 || nomsCsv[i - 1].localeCompare(n, "fr") <= 0);
  constater("4. registre trié par nom puis exporté : le CSV suit l'ordre affiché", lignesTriees.length === affichees && lignesTriees.map((l) => l[0]).join(",") === ordreAffiche.join(",") && triesParNom, `affiché ${ordreAffiche.join(" ")} ; CSV ${nomsCsv.join(" · ")}`);
  await capture("04-registre");
  await edge.click(sel("filtre-glissee"));
  await sleep(300);

  // 5. Chemins : cible « Fin de projet » cherchée par son nom (XER) ou par son n° unique 39 (XML, MS Project) ; son chemin ; son évolution depuis M-1.
  await aller("chemins");
  await edge.click(`${sel("choix-cible")}.querySelector('input')`);
  await edge.send("Input.insertText", { text: format === "xml" ? "39" : "Fin de projet" });
  await edge.until(`${tous("choix-tache-option")}.length`, 4000);
  await edge.click(`${tous("choix-tache-option")}.find((o) => o.textContent.includes("Fin de projet"))`);
  await edge.until(`!${sel("calcul-chemin")} && (${sel("rappel-cible")}?.textContent ?? "").includes("Fin de projet")`, 8000);
  await sleep(600);
  const rappel = await texte(sel("rappel-cible"));
  const cle = await edge.evaluate(`${sel("chemin-m")}?.querySelector('.gr-ligne[data-rang="0"]')?.dataset.cle ?? ""`);
  const longueur = await edge.evaluate(`${sel("chemin-m")}?.querySelectorAll('.gr-ligne').length ?? 0`);
  constater(`5. cible choisie ${format === "xml" ? "par son n° unique (39)" : "par son nom"} : rappel avec sa fin, chemin de M de la cible à l'origine`, /Fin de projet.*fin le \d\d\/\d\d\/\d{4}.*chemin de \d+\stâches/.test(rappel) && longueur > 2 && rappel.includes(`n° ${cle}`), `${rappel} ; ${longueur} lignes, tête ${cle}`);
  await capture("05-chemin");
  await onglet("Évolution");
  const verdict = await edge.evaluate(`${sel("verdict")}?.dataset.verdict`);
  const glissement = await edge.evaluate(`${sel("glissement-fin")}?.dataset.valeur`);
  const lignesEvolution = await edge.evaluate(`${sel("evolution")}?.querySelectorAll('.gr-ligne').length ?? 0`);
  constater("5. évolution du chemin depuis M-1 : chemin modifié (liens de 7.1 et 8.1 changés), fin de la cible reculée", verdict === "evolue" && Number(glissement) > 0 && lignesEvolution > 0, `verdict ${verdict}, glissement ${glissement} j, ${lignesEvolution} lignes`);
  await capture("06-evolution");

  // 6. Gantt de la cible : provision marquée, vision M-1, gardé, exporté en PowerPoint.
  await aller("gantt");
  let g = await attendreGantt((x) => x.titre === "Fin de projet" && x.items > 0, 15000);
  constater("6. écran Gantt : le Gantt de la cible de l'étude, une ligne par phase", g.cible === cle && g.titre === "Fin de projet" && Number(g.lignes) > 0 && g.items > 0, `cible ${g.cible}, ${g.lignes} lignes, ${g.items} barres`);
  await fermerMessages();
  if (g.volet !== "provisions") await edge.click(sel("provisions"));
  await edge.until(`document.querySelectorAll('[data-essai^="provision-"] [role="switch"]').length > 0`, 5000);
  await sleep(700);
  await fermerMessages();
  // Une tâche du chemin qui a une durée (un jalon marqué ne fait pas de provision), autre que la cible.
  const provision = await edge.evaluate(`[...document.querySelectorAll('[data-essai^="provision-"]')].filter((e) => e.querySelector('[role="switch"]') && !e.textContent.includes("Jalon ·")).map((e) => e.dataset.essai.slice(10)).filter((k) => k !== ${JSON.stringify(cle)})[0] ?? ""`);
  const rouges = g.rouges;
  await edge.click(`document.querySelector('[data-essai="provision-${provision}"] [role="switch"]')`);
  g = await attendreGantt((x) => x.provisions === 1 && x.rouges > rouges);
  constater("6. provision marquée dans le volet : segment rouge, liste des provisions de l'étude, bandeau", !!provision && g.provisions === 1 && g.rouges > rouges && g.provisionBandeau > 0, `tâche ${provision} ; ${g.provisions} provision, ${g.rouges} rouges, bandeau ${g.provisionBandeau}`);
  await fermerMessages();
  await edge.click(sel("vision"));
  await choisirMenu("Afficher la vision M-1");
  g = await attendreGantt((x) => x.pointilles > 0);
  constater("6. vision M-1 affichée : position précédente en pointillés, écarts de fin", g.pointilles > 0 && g.textes.includes("Écart de fin"), `${g.pointilles} pointillés ; ${g.textes.filter((t) => /^[+−]?\d+\sj$/.test(t)).join(" ")}`);
  await capture("07-gantt");
  await fermerMessages();
  await edge.click(sel("garder"));
  g = await attendreGantt((x) => x.gardes === 1);
  constater("6. Gantt de la cible gardé dans l'étude", g.gardes === 1, `${g.gardes} gardé`);
  await fermerMessages();
  avant = await presents();
  await edge.click(sel("exporter"));
  await choisirMenu("PowerPoint");
  const pptx = await telecharge(".pptx", avant, 30000);
  const octetsPptx = pptx ? await readFile(join(telechargements, pptx.nom)) : Buffer.alloc(0);
  constater("6. Gantt exporté en PowerPoint (contrôlé ensuite par PowerPoint, controle-gantt.ps1)", !!pptx && octetsPptx.subarray(0, 2).toString() === "PK" && pptx.taille > 10000, `${pptx?.nom}, ${pptx?.taille} octets`);

  // 7. 2MLA : séance du 19/11/2026, saisies, fichier de préparation, bilan.
  await aller("2mla");
  await edge.click(sel("premiere-seance"));
  await edge.until("!!" + sel("nouvelle-seance"), 4000);
  await sleep(400);
  await poserDate(`${sel("champ-reunion")}.querySelector('input')`, "2026-11-19");
  await sleep(400);
  const apercu = await texte(sel("apercu-seance"));
  await edge.click(sel("creer-seance"));
  await edge.until(`${tous("seance")}.length === 1 && !!${sel("grille-revue")}`, 6000);
  await sleep(700);
  const nbLignes = await edge.evaluate(`${sel("grille-revue")}.querySelectorAll('.gr-ligne').length`);
  constater("7. séance 2MLA créée : tâches de la fenêtre dans la revue", nbLignes > 0, `${apercu} ; ${nbLignes} lignes`);
  const [a, b] = await edge.evaluate(`(() => { const l = [...document.querySelectorAll('[data-essai="grille-revue"] .gr-ligne')]; const p1 = l.find((x) => x.querySelector('[data-essai="cel-adherence"]')) ?? l[0]; const autre = l.find((x) => x !== p1) ?? p1; return [p1.dataset.cle, autre.dataset.cle]; })()`);
  const colonneJugee = (await edge.evaluate(`!!${cellule(a, "cel-adherence")}`)) ? "cel-adherence" : "cel-robustesse";
  await edge.click(cellule(a, colonneJugee));
  await choisirMenu("Non");
  await edge.click(cellule(a, "cel-cause"));
  await choisirMenu("Ressources");
  await edge.click(cellule(b, "cel-commentaire"));
  await edge.send("Input.insertText", { text: saisi.commentaire });
  await edge.key("Enter");
  await sleep(400);
  const ligneA = [await valeurDe(a, colonneJugee), await texte(cellule(a, "cel-cause")), await edge.evaluate(`${cellule(b, "cel-commentaire")}.value`)];
  constater("7. saisie à la souris : « Non » et sa cause, commentaire sur une autre ligne", ligneA[0] === "non" && ligneA[1].includes("Ressources") && ligneA[2] === saisi.commentaire, `${a} ${colonneJugee} ${ligneA[0]} · ${ligneA[1]} ; ${b} « ${ligneA[2]} »`);
  await capture("08-revue");
  avant = await presents();
  await edge.click(sel("exporter-preparation"));
  await edge.until("!!" + sel("generer-preparation"), 3000); await sleep(500); await edge.click(sel("generer-preparation"));
  const preparation = await telecharge(".xlsx", avant);
  const ids = [];
  if (preparation) {
    const classeur = new ExcelJS.Workbook();
    await classeur.xlsx.readFile(join(telechargements, preparation.nom));
    classeur.getWorksheet("Revue")?.eachRow((r, n) => { if (n >= 4) ids.push(String(r.getCell("C").value)); });
  }
  constater("7. fichier de préparation exporté : onglet Revue, une ligne par tâche de la séance", !!preparation && ids.length === nbLignes && ids.includes(a), `${preparation?.nom} : ${ids.length} lignes`);
  await onglet("Bilan");
  await edge.until("!!" + sel("taux-adherence"), 4000);
  const bilan = { adherence: await texte(sel("taux-adherence")), robustesse: await texte(sel("taux-robustesse")), parCause: await edge.evaluate(`!!${sel("non-par-cause")}`) };
  constater("7. bilan de la séance : taux avec leur fraction, « non » par cause", /\(/.test(bilan.adherence + bilan.robustesse) && bilan.parCause, JSON.stringify(bilan));
  await capture("09-bilan");

  // 8. Rapport : une zone saisie, PDF exporté.
  await aller("rapport");
  await edge.until("!!" + sel("feuille"), 6000);
  await sleep(600);
  await edge.click(sel("zone-risques"));
  await edge.send("Input.insertText", { text: saisi.rapport });
  await sleep(200);
  await edge.click(`document.querySelector('.rp-tete h1')`);
  await sleep(500);
  avant = await presents();
  await edge.click(sel("exporter-pdf"));
  const pdf = await telecharge(".pdf", avant);
  const octetsPdf = pdf ? await readFile(join(telechargements, pdf.nom)) : Buffer.alloc(0);
  constater("8. rapport saisi puis exporté en PDF : une page, texte vectoriel", (await edge.evaluate(`${sel("zone-risques")}.value`)) === saisi.rapport && octetsPdf.subarray(0, 5).toString() === "%PDF-" && pagesPdf(octetsPdf) === 1 && /\/Font/.test(octetsPdf.toString("latin1")), `${pdf?.nom}, ${pdf?.taille} octets, ${pagesPdf(octetsPdf)} page(s)`);
  await capture("10-rapport");

  // 9. Enregistrer l'étude, revenir à l'accueil, rouvrir le fichier, retrouver chaque saisie.
  await fermerMessages();
  avant = await presents();
  await edge.click(sel("enregistrer"));
  const etude = await telecharge(".analyse", avant);
  await edge.until(`${sel("etat-enregistrement")}?.dataset.etat === "propre"`, 6000);
  constater("9. étude enregistrée : fichier .analyse, état « Enregistrée »", !!etude && (await cadre()).etat === "propre", `${etude?.nom}, ${etude?.taille} octets`);
  await edge.click(sel("retour-accueil"));
  await edge.until("!!" + sel("exemple"), 8000);
  await sleep(500);
  await edge.files('[data-essai="champ-ouvrir"]', [join(telechargements, etude?.nom ?? "-")]);
  await edge.until("!!" + sel("ecran-synthese"), 15000);
  await sleep(800);
  c = await cadre();
  constater("9. étude rouverte : mêmes versions, même M et M-1, même cible, enregistrée", c.etat === "propre" && c.cible === "Fin de projet" && (await synthese()).score === s0.score, JSON.stringify(c));
  await aller("plannings");
  c = await cadre();
  constater("9. versions rouvertes : deux, dates d'état gardées", c.versions === 2 && c.roles === "m,m1" && c.dates.split(",").sort().join(",") === "2026-10-22,2026-11-19", c.dates);
  await aller("gantt");
  g = await attendreGantt((x) => x.items > 0 && x.gardes === 1 && x.provisions === 1, 15000);
  constater("9. Gantt rouvert : le Gantt gardé et la provision retrouvés", g.gardes === 1 && g.provisions === 1 && g.rouges > 0, `${g.gardes} gardé, ${g.provisions} provision, ${g.rouges} rouges`);
  await aller("2mla");
  await edge.until(`${tous("seance")}.length === 1 && !!${sel("grille-revue")}`, 6000);
  await sleep(600);
  const relu = [await valeurDe(a, colonneJugee), await texte(cellule(a, "cel-cause")), await edge.evaluate(`${cellule(b, "cel-commentaire")}?.value ?? ""`)];
  constater("9. séance 2MLA rouverte : « Non », cause et commentaire retrouvés", (await edge.evaluate(`${tous("seance")}.length`)) === 1 && relu[0] === "non" && relu[1].includes("Ressources") && relu[2] === saisi.commentaire, relu.join(" · "));
  await aller("rapport");
  await edge.until("!!" + sel("feuille"), 6000);
  constater("9. rapport rouvert : la zone saisie est retrouvée", (await edge.evaluate(`${sel("zone-risques")}.value`)) === saisi.rapport);

  // 10. Troisième version : M+1 déposée, M devient M-1, l'historique gagne une ligne.
  await deposer(suivante);
  await edge.until(`${tous("version")}.length === 3 && ${tous("lecture")}.length === 0`, 30000);
  await sleep(800);
  c = await cadre();
  await aller("synthese");
  await sleep(1200);
  const s1 = await synthese();
  constater("10. troisième version ajoutée : M est la plus récente, l'ancien M devient M-1, l'historique passe de 1 à 2 lignes", c.versions === 3 && c.dates.includes("2026-12-17") && s1.historique === s0.historique + 1, `${c.m} / ${c.m1} ; historique ${s0.historique} → ${s1.historique}`);
  await capture("11-historique");
  await aller("rapport");
  await edge.until("!!" + sel("feuille"), 6000);
  constater("10. nouvelle analyse (M et M-1 changées) : la zone du rapport saisie est gardée", (await edge.evaluate(`${sel("zone-risques")}.value`)) === saisi.rapport);

  await edge.click(sel("retour-accueil"));
  await edge.until("!!" + sel("exemple"), 8000);
  await sleep(600);
  await edge.files('[data-essai="champ-plannings"]', [csvM1, csvM]);
  // Fin de la lecture : deux versions ajoutées, ou une carte de lecture qui attend (correspondance demandée) ou refuse.
  await edge.until(`(${tous("version")}.length === 2 && ${tous("lecture")}.length === 0) || ${tous("lecture")}.some((l) => ["attente", "refuse"].includes(l.dataset.etape))`, 30000);
  await sleep(800);
  // Un tableau attend toujours d'être confirmé : la correspondance devinée doit retenir seule nom, début et fin, sans rien à choisir ; « Ajouter » sur chaque carte.
  const devinees = await edge.evaluate(`${tous("lecture")}.map((l) => [...l.querySelectorAll('.as-table th.retenue small')].map((s) => s.textContent).join(","))`);
  for (let i = 0; i < 2 && (await edge.evaluate(`!!${sel("lecture", '[data-etape="attente"]')}?.querySelector('[data-essai="ajouter-lecture"]')`)); i++) {
    const reste = await edge.evaluate(`${tous("lecture")}.length`);
    await edge.click(`${sel("lecture", '[data-etape="attente"]')}.querySelector('[data-essai="ajouter-lecture"]')`);
    await edge.until(`${tous("lecture")}.length < ${reste}`, 8000);
    await sleep(500);
  }
  await edge.until(`${tous("version")}.length === 2 && ${tous("lecture")}.length === 0`, 10000);
  await sleep(600);
  c = await cadre();
  const cartes = await edge.evaluate(`${tous("lecture")}.map((l) => l.dataset.etape + " : " + l.textContent.replace(/\\s+/g, " ").slice(0, 160)).join(" | ")`);
  constater("11. CSV au schéma des 19 colonnes : correspondance devinée sans rien à choisir (nom, début, fin retenus), « Ajouter » suffit", devinees.length === 2 && devinees.every((d) => /Nom de la tâche/.test(d) && /Début/.test(d) && /Fin/.test(d)) && !cartes && c.versions === 2, `colonnes retenues : ${devinees.join(" | ")}${cartes ? " ; cartes restantes : " + cartes : ""}`);
  const chiffresCsv = await edge.evaluate(`${tous("version")}.map((v) => v.querySelector('.an-chiffres')?.textContent ?? "").join(" | ")`);
  constater("11. deux CSV au schéma des 19 colonnes : dates d'état prises dans la colonne « Status date », la plus récente en M", c.roles === "m,m1" && c.dates.split(",").sort().join(",") === "2026-10-22,2026-11-19" && chiffresCsv.includes(`${activitesCsv[1]} tâches`), `rôles ${c.roles}, dates « ${c.dates} » ; ${chiffresCsv}${cartes ? " ; cartes de lecture : " + cartes : ""}`);
  await aller("synthese");
  await edge.until(`!!${sel("score")}`, 8000);
  await sleep(1200);
  const s2 = await synthese();
  const memes = ["compteur-nouvelles", "compteur-supprimees", "compteur-glissees", "compteur-avancees"].every((k) => s2.compteurs[k] === s0.compteurs[k]);
  constater("11. CSV au schéma à 19 colonnes : mêmes nouvelles, supprimées, glissées et avancées que les XER ; liens lus (« sans prédécesseur » mesuré)", memes && s2.statuts.sansPredecesseur !== "nonMesure" && s2.statuts.margeNegative !== "nonMesure", `CSV ${JSON.stringify(s2.compteurs)} ; XER ${JSON.stringify(s0.compteurs)} ; sans prédécesseur ${s2.statuts.sansPredecesseur}, marge négative ${s2.statuts.margeNegative}`);
  await capture("12-csv-schema");
  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.join(" | "));
} catch (e) {
  constater("recette menée à son terme", false, e.stack ?? String(e));
  await edge.screenshot(join(dossier, `H-${format}-echec.png`)).catch(() => undefined);
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

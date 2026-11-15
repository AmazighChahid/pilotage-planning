// Scénario Edge de tenue en charge d'Analyse planning (lot P), page construite, gros jeu d'essai (essais\jeu-essai\analyse\gros.mjs) : dépôt des deux versions, premier affichage de chaque écran, tâches lues (Plannings), contrôles des liens (Qualité), tri, recherche, filtre et défilement du registre, cible, chemin, logigramme et Gantt en fin de planning, séance 2MLA saisie au clavier, annuler, brouillon, enregistrement, réouverture ; plafonds : écran 2 s, frappe 100 ms (Event Timing), gel 3 s sans progression.
//   node charge.mjs [--atelier=<dossier de travail>] [--port=<port de débogage d'Edge>]
//   Par défaut : atelier %LOCALAPPDATA%\Temp\mplan-an-p, port 9375. Page lue : <atelier>\dist-analyse\analyse.html ; gros jeu dans <atelier>\gros (fabriqué s'il manque) ; profil d'Edge, téléchargements, captures et mesures (mesures.json) dans <atelier>\essai-charge.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "../cdp.mjs";

const PLAFOND_ECRAN = 2000;
const PLAFOND_FRAPPE = 100;
const PLAFOND_GEL = 3000;

const options = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const racine = resolve(options.atelier ?? join(process.env.LOCALAPPDATA, "Temp", "mplan-an-p"));
const port = Number(options.port ?? 9375);
const atelier = join(racine, "essai-charge");
const page = join(racine, "dist-analyse", "analyse.html");
const jeu = join(racine, "gros");
const captures = join(atelier, "captures");
const telechargements = join(atelier, "telechargements");
await mkdir(captures, { recursive: true });
await rm(join(atelier, "profil-edge"), { recursive: true, force: true });
await rm(telechargements, { recursive: true, force: true });
await mkdir(telechargements, { recursive: true });

// Gros jeu fabriqué s'il manque.
if (!existsSync(join(jeu, "M.xer"))) {
  const r = spawnSync(process.execPath, [join(import.meta.dirname, "..", "jeu-essai", "analyse", "gros.mjs"), jeu], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`gros.mjs ${jeu} : code ${r.status} ; ${r.stderr || r.stdout}`);
}
const fichierM1 = join(jeu, "M-1.xer"), fichierM = join(jeu, "M.xer");
// Cible en fin de planning : l'activité de M qui finit le plus tard (fin réelle, sinon au plus tôt).
const cible = (() => {
  const lignes = readFileSync(fichierM, "latin1").split("\r\n");
  const debut = lignes.indexOf("%T\tTASK");
  const colonnes = lignes[debut + 1].split("\t");
  const [code, finReelle, finTot] = ["task_code", "act_end_date", "early_end_date"].map((c) => colonnes.indexOf(c));
  let meilleure = { code: "", fin: "" };
  for (let i = debut + 2; lignes[i].startsWith("%R"); i++) {
    const champs = lignes[i].split("\t");
    const fin = champs[finReelle] || champs[finTot];
    if (fin > meilleure.fin) meilleure = { code: champs[code], fin };
  }
  return meilleure.code;
})();

// Relevés dans la page, posés avant tout script : tâches longues (gels), délais des événements (Event Timing), écritures dans IndexedDB.
const RELEVES = `
window.__charge = { longues: [], evenements: [], ecritures: [] };
try { new PerformanceObserver((l) => { for (const e of l.getEntries()) __charge.longues.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true }); } catch {}
try { new PerformanceObserver((l) => { for (const e of l.getEntries()) __charge.evenements.push({ nom: e.name, debut: e.startTime, duree: e.duration }); }).observe({ type: "event", durationThreshold: 16, buffered: true }); } catch {}
const poser = IDBObjectStore.prototype.put;
IDBObjectStore.prototype.put = function (valeur, cle) {
  const t = performance.now();
  const r = poser.call(this, valeur, cle);
  const duree = performance.now() - t;
  const taches = (valeur?.etude?.versions ?? []).reduce((n, v) => n + (v.planning?.taches?.length ?? 0), 0) + (valeur?.planning?.taches?.length ?? 0) + (valeur?.taches?.length ?? 0);
  __charge.ecritures.push({ magasin: this.name, debut: t, duree, taches });
  return r;
};`;

const edge = await launch({ port, width: 1600, height: 1000, profile: join(atelier, "profil-edge"), args: ["--enable-precise-memory-info"] });
const constats = [];
const mesures = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const sel = (essai, extra = "") => `document.querySelector('[data-essai="${essai}"]${extra}')`;
const tous = (essai) => `[...document.querySelectorAll('[data-essai="${essai}"]')]`;
const capture = async (nom) => { await sleep(300); await edge.screenshot(join(captures, nom)); };
const maintenant = () => edge.evaluate("performance.now()");
/** Instant de la deuxième image qui suit : ce qui est dans le DOM est alors peint. */
const peint = () => edge.evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(performance.now()))))");
const tas = () => edge.evaluate("Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6)");
/** Plus long gel (tâche longue) entre deux instants de la page. */
const gelEntre = (t0, t1) => edge.evaluate(`Math.round(Math.max(0, ...__charge.longues.filter(([d, l]) => d + l >= ${t0} && d <= ${t1}).map(([, l]) => l)))`);
/** Plus long délai d'événement (Event Timing, seuil 16 ms) depuis un instant ; 0 : tous sous 16 ms. */
const delaiDepuis = (t0, noms = ["keydown", "keypress", "keyup", "pointerdown", "pointerup", "click", "mousedown", "mouseup", "beforeinput", "input"]) => edge.evaluate(`Math.round(Math.max(0, ...__charge.evenements.filter((e) => e.debut >= ${t0} - 5 && ${JSON.stringify(noms)}.includes(e.nom)).map((e) => e.duree)))`);

/** Joue un geste et attend son effet : durée jusqu'à l'image qui le montre, plus long gel, tas ; contrôle le plafond. */
async function phase(nom, plafond, geste, condition, delai = 60000) {
  const t0 = await maintenant();
  await geste();
  const vu = await edge.until(condition, delai);
  const t1 = await peint();
  const duree = Math.round(t1 - t0);
  const gel = await gelEntre(t0, t1);
  const mesure = { nom, duree, plafond, gel, tasMo: await tas(), vu: !!vu };
  mesures.push(mesure);
  constater(`${nom} en moins de ${plafond} ms`, !!vu && duree < plafond, `${duree} ms, gel ${gel} ms, tas ${mesure.tasMo} Mo${vu ? "" : ", effet jamais vu"}`);
  return mesure;
}
/** Frappe d'une touche : délai Event Timing de l'événement à son image, et durée jusqu'à l'effet attendu. */
async function frappe(nom, geste, condition) {
  const t0 = await maintenant();
  await geste();
  const vu = await edge.until(condition, 10000);
  const t1 = await peint();
  await sleep(150);
  const delai = await delaiDepuis(t0);
  const mesure = { nom, duree: Math.round(t1 - t0), delai, plafond: PLAFOND_FRAPPE, gel: await gelEntre(t0, t1), vu: !!vu };
  mesures.push(mesure);
  if (!vu) console.log(`       ${nom} : effet jamais vu ; champ actif ${await edge.evaluate("(document.activeElement?.outerHTML ?? '').slice(0, 160)")}`);
  return mesure;
}
const constaterFrappes = (nom, liste) => {
  const pire = Math.max(...liste.map((f) => f.delai));
  constater(`${nom} : chaque frappe répond en moins de ${PLAFOND_FRAPPE} ms`, liste.every((f) => f.vu) && pire < PLAFOND_FRAPPE, `${liste.length} frappes, délai Event Timing le plus long ${pire} ms, jusqu'à l'effet ${liste.map((f) => f.duree).join(", ")} ms`);
};
/** Dépose des fichiers du disque au milieu de la page : un vrai glisser-déposer. */
async function deposer(fichiers, x = 800, y = 500) {
  const donnees = { items: [], files: fichiers, dragOperationsMask: 1 };
  await edge.send("Input.dispatchDragEvent", { type: "dragEnter", x, y, data: donnees });
  await edge.send("Input.dispatchDragEvent", { type: "dragOver", x, y, data: donnees });
  await edge.until("!!" + sel("voile-depot"), 3000);
  await sleep(250);
  await edge.send("Input.dispatchDragEvent", { type: "dragOver", x, y, data: donnees });
  await edge.send("Input.dispatchDragEvent", { type: "drop", x, y, data: donnees });
}
/** Va à un écran par le rail : premier affichage mesuré ; puis la fin de la transition de vue est attendue (un clic pendant la transition se perd). */
async function ecran(nom, pret = "true") {
  const mesure = await phase(`premier affichage de ${nom}`, PLAFOND_ECRAN, () => edge.click(sel(`rail-${nom}`)), `!!${sel(`ecran-${nom}`)} && !document.querySelector('[aria-busy="true"]') && (${pret})`);
  await sleep(600);
  return mesure;
}
const touche = (lettre) => edge.send("Input.dispatchKeyEvent", { type: "keyDown", key: lettre, code: `Key${lettre.toUpperCase()}`, text: lettre, windowsVirtualKeyCode: lettre.toUpperCase().charCodeAt(0) }).then(() => edge.send("Input.dispatchKeyEvent", { type: "keyUp", key: lettre, code: `Key${lettre.toUpperCase()}`, windowsVirtualKeyCode: lettre.toUpperCase().charCodeAt(0) }));
const ctrl = async (lettre) => {
  const base = { key: lettre, code: `Key${lettre.toUpperCase()}`, windowsVirtualKeyCode: lettre.toUpperCase().charCodeAt(0), modifiers: 2 };
  await edge.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
  await edge.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
};
/** Tape un texte lettre à lettre dans le champ qui a le focus, chaque frappe mesurée. */
async function taper(nom, texte, condition = "true") {
  const liste = [];
  for (const lettre of texte) liste.push(await frappe(`${nom} « ${lettre} »`, () => edge.send("Input.insertText", { text: lettre }), condition));
  return liste;
}
/** Écritures dans IndexedDB depuis un instant : nombre, plus longue (partie synchrone, copie structurée comprise), tâches de planning recopiées. */
const ecrituresDepuis = (t0) => edge.evaluate(`(() => { const e = __charge.ecritures.filter((x) => x.debut >= ${t0} && (x.magasin === "brouillons" || x.magasin === "plannings")); return { nombre: e.length, plusLongue: Math.round(Math.max(0, ...e.map((x) => x.duree))), taches: e.reduce((n, x) => n + x.taches, 0) }; })()`);

try {
  await edge.downloads(telechargements);
  await edge.send("Page.addScriptToEvaluateOnNewDocument", { source: RELEVES });
  await edge.goto(pathToFileURL(page).href);
  await edge.evaluate(`window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined; true`);
  await edge.until("!!" + sel("exemple"), 15000);
  const tailles = `${((await stat(fichierM1)).size / 1e6).toFixed(1)} Mo et ${((await stat(fichierM)).size / 1e6).toFixed(1)} Mo`;

  // Nouvelle étude par dépôt des deux fichiers : durée de lecture, progression visible pendant la lecture.
  const etapes = new Set();
  let suivi = true;
  const veille = (async () => { while (suivi) { const e = await edge.evaluate(`${tous("lecture")}.map((x) => x.dataset.etape).join(",")`).catch(() => ""); for (const x of e.split(",").filter(Boolean)) etapes.add(x); await sleep(80); } })();
  const lecture = await phase("lecture des deux plannings déposés", 30000, () => deposer([fichierM1, fichierM]), `!!${sel("ecran-plannings")} && ${tous("version")}.length === 2 && ${tous("lecture")}.length === 0`, 180000);
  suivi = false;
  await veille;
  constater("progression visible pendant la lecture", etapes.has("lecture") || etapes.has("controles"), `${tailles} ; étapes vues : ${[...etapes].join(", ")}`);
  constater("lecture sans gel de plus de 3 s hors progression", lecture.gel < PLAFOND_GEL || etapes.has("lecture"), `gel le plus long ${lecture.gel} ms`);
  await capture("P-01-plannings.png");

  // Premier affichage de chaque écran du rail.
  for (const e of ["synthese", "qualite", "ecarts", "chemins", "gantt", "2mla", "rapport", "parametres", "plannings"]) {
    await ecran(e);
    await capture(`P-02-${e}.png`);
  }

  // Plannings : grille des tâches lues de la version M, tri et recherche.
  const grilleTaches = `${sel("taches-lues")}`;
  await phase("tâches lues de la version M", PLAFOND_ECRAN, () => edge.click(`${sel("version", '[data-role="m"]')}.querySelector('[data-essai="voir-taches"]')`), `${grilleTaches}?.querySelectorAll('.gr-ligne').length > 0`);
  const tachesLues = await edge.evaluate(`${grilleTaches}.querySelector('[data-essai="grille-compte"]').textContent`);
  const premiereLue = () => edge.evaluate(`${grilleTaches}.querySelector('.gr-ligne')?.dataset.cle ?? ""`);
  const triLu = `${grilleTaches}.querySelector('[data-essai^="trier-"]:not([data-essai="trier-cle"])') ?? ${grilleTaches}.querySelector('[data-essai^="trier-"]')`;
  const avantTri = await premiereLue();
  await phase(`tri des tâches lues (${tachesLues})`, PLAFOND_ECRAN, () => edge.click(triLu), `(${grilleTaches}.querySelector('.gr-ligne')?.dataset.cle ?? "") !== ${JSON.stringify(avantTri)}`);
  await edge.click(`${grilleTaches}.querySelector('.gr-recherche input')`);
  const comptesLus = await edge.evaluate(`${grilleTaches}.querySelector('[data-essai="grille-compte"]').textContent`);
  constaterFrappes("recherche dans les tâches lues", await taper("recherche dans les tâches lues", "vannes"));
  constater("recherche dans les tâches lues : lignes filtrées", !!(await edge.until(`${grilleTaches}.querySelector('[data-essai="grille-compte"]').textContent !== ${JSON.stringify(comptesLus)}`, 15000)), await edge.evaluate(`${grilleTaches}.querySelector('[data-essai="grille-compte"]').textContent`));
  await capture("P-02b-taches-lues.png");

  // Qualité : contrôles des liens de M, chaque contrôle avec ses tâches.
  await ecran("qualite");
  await phase("onglet Contrôles des liens (Qualité)", PLAFOND_ECRAN, () => edge.click(`[...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.trim().startsWith("Contrôles des liens"))`), `!!${sel("controles-liens")}?.querySelector('.ql-carte')`);
  // Chaque contrôle choisi montre ses tâches (grille), ou dit qu'il n'en relève aucune.
  const controles = await edge.evaluate(`${tous("controle")}.map((c) => ({ cle: c.dataset.cle, compte: Number(c.dataset.compte), choisi: c.classList.contains("choisie") }))`);
  for (const c of controles.reverse().filter((x) => !x.choisi)) {
    const carte = sel("controle", `[data-cle="${c.cle}"]`);
    const montre = c.compte ? `${sel("taches-controle")}?.querySelectorAll('.gr-ligne').length > 0` : `!${sel("taches-controle")}`;
    await phase(`contrôle des liens « ${c.cle} » (${c.compte} tâches)`, PLAFOND_ECRAN, () => edge.click(carte), `${carte}.classList.contains("choisie") && ${montre}`);
  }
  await capture("P-02c-controles-liens.png");

  // Registre des écarts : tri, recherche, filtre, défilement.
  await ecran("ecarts");
  const registre = `${sel("ecran-ecarts")}`;
  const premiere = () => edge.evaluate(`${registre}.querySelector('.gr-ligne')?.dataset.cle ?? ""`);
  const affichees = () => edge.evaluate(`${sel("ecarts-compte")}?.dataset.affichees ?? ""`);
  const total = await affichees();
  for (const [colonne, sens] of [["nom", "croissant"], ["nom", "décroissant"], ["finM", "croissant"]]) {
    const avant = await premiere();
    const bouton = `${registre}.querySelector('[data-essai="trier-${colonne}"]')`;
    if (!(await edge.evaluate(`!!${bouton}`))) { constater(`tri du registre par ${colonne}`, false, "colonne absente"); continue; }
    await phase(`tri du registre (${total} lignes) par ${colonne}, ${sens}`, PLAFOND_ECRAN, () => edge.click(bouton), `(${registre}.querySelector('.gr-ligne')?.dataset.cle ?? "") !== ${JSON.stringify(avant)}`);
  }
  await edge.click(`${registre}.querySelector('.ea-table input')`);
  const recherches = await taper("recherche dans le registre", "pompes");
  const apresRecherche = await edge.until(`${sel("ecarts-compte")}?.dataset.affichees !== ${JSON.stringify(total)}`, 15000);
  constaterFrappes("recherche dans le registre", recherches);
  constater("recherche dans le registre : lignes filtrées", !!apresRecherche, `${await affichees()} sur ${total}`);
  await edge.key("a", 2);
  await edge.key("Backspace");
  await edge.until(`${sel("ecarts-compte")}?.dataset.affichees === ${JSON.stringify(total)}`, 15000);
  const pastille = `${registre}.querySelector('[data-essai^="filtre-"]')`;
  await phase("filtre du registre par une pastille", PLAFOND_ECRAN, () => edge.click(pastille), `${sel("ecarts-compte")}?.dataset.affichees !== ${JSON.stringify(total)}`);
  await phase("filtre du registre retiré", PLAFOND_ECRAN, () => edge.click(pastille), `${sel("ecarts-compte")}?.dataset.affichees === ${JSON.stringify(total)}`);
  // Défilement à la molette : intervalle le plus long entre deux images.
  const zone = await edge.center(`${registre}.querySelector('.gr-defile')`);
  await edge.evaluate(`window.__images = []; (function boucle(t) { if (window.__images) { __images.push(t); requestAnimationFrame(boucle); } })(performance.now()); true`);
  const haut = await edge.evaluate(`${registre}.querySelector('.gr-defile').scrollTop`);
  for (let i = 0; i < 40; i++) { await edge.mouse("mouseWheel", zone.x, zone.y, { deltaX: 0, deltaY: 1200 }); await sleep(30); }
  await sleep(300);
  const images = await edge.evaluate(`(() => { const t = __images; window.__images = null; let pire = 0; for (let i = 1; i < t.length; i++) pire = Math.max(pire, t[i] - t[i - 1]); return { pire: Math.round(pire), nombre: t.length }; })()`);
  const bas = await edge.evaluate(`${registre}.querySelector('.gr-defile').scrollTop`);
  const rendues = await edge.evaluate(`${registre}.querySelectorAll('.gr-ligne').length`);
  mesures.push({ nom: "défilement du registre (40 crans de molette)", duree: images.pire, plafond: PLAFOND_FRAPPE, gel: images.pire });
  constater("défilement du registre : chaque image en moins de 100 ms", bas > haut && rendues > 0 && images.pire < PLAFOND_FRAPPE, `${Math.round(bas - haut)} px parcourus, ${rendues} lignes rendues, image la plus longue ${images.pire} ms`);
  await capture("P-03-registre.png");

  // Chemins : recherche de la cible, chemin, logigramme, sous-critiques.
  await ecran("chemins");
  const champCible = `${sel("choix-cible-vide")}?.querySelector('input') ?? ${sel("choix-cible")}.querySelector('input')`;
  await edge.click(champCible);
  const recherche = await taper("recherche de la cible", cible, `${tous("choix-tache-option")}.length > 0`);
  constaterFrappes(`recherche de la cible ${cible}`, recherche);
  await edge.until(`${tous("choix-tache-option")}[0]?.dataset.cle === ${JSON.stringify(cible)}`, 5000);
  await phase(`chemin de la cible ${cible}`, PLAFOND_ECRAN, () => edge.key("Enter"), `(${sel("rappel-cible")}?.textContent ?? "").includes(${JSON.stringify(cible)}) && !${sel("calcul-chemin")}`);
  await capture("P-04-chemin.png");
  const ongletChemins = async (libelle, pret) => phase(`onglet ${libelle}`, PLAFOND_ECRAN, () => edge.click(`[...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(libelle)}))`), pret);
  await ongletChemins("Sous-critiques", `!!${sel("onglet-sousCritiques")}`);
  await ongletChemins("Logigramme", `!!${sel("onglet-logigramme")} && ${tous("noeud")}.length > 0`);
  await capture("P-05-logigramme.png");
  await ongletChemins("Prédécesseurs", `!!${sel("onglet-predecesseurs")}`);

  // Gantt de la cible en fin de planning.
  await phase(`Gantt du chemin de ${cible}`, PLAFOND_ECRAN, () => edge.click(sel("rail-gantt")), `Number(${sel("gantt-racine")}?.dataset.lignes ?? 0) > 0`);
  await capture("P-06-gantt.png");
  await phase("Gantt gardé dans l'étude", PLAFOND_ECRAN, () => edge.click(sel("garder")), `[...document.querySelectorAll('.message .message-texte')].some((m) => m.textContent.includes("gardé"))`);
  await edge.click(`${sel("gantt-cible")}.querySelector('input, button')`);
  await sleep(300);
  const ganttRecherche = await taper("recherche de la cible du Gantt", "A0");
  constaterFrappes("recherche de la cible du Gantt", ganttRecherche);
  await edge.key("Escape");
  await sleep(300);

  // 2MLA : séance créée, saisies au clavier, annuler, brouillon.
  await ecran("2mla");
  const ouvrir = (await edge.evaluate(`!!${sel("premiere-seance")}`)) ? sel("premiere-seance") : sel("nouvelle-seance-ouvrir");
  await phase("fenêtre de nouvelle séance, aperçu compris", PLAFOND_ECRAN, () => edge.click(ouvrir), `/\\d+\\s*tâches? dans la fenêtre/.test(${sel("apercu-seance")}?.textContent ?? "")`);
  await phase("création de la séance 2MLA", PLAFOND_ECRAN, () => edge.click(sel("creer-seance")), `${tous("seance")}.length === 1 && ${sel("grille-revue")}?.querySelectorAll('.gr-ligne').length > 0`);
  const lignesRevue = await edge.evaluate(`${sel("grille-revue")}.querySelector('[data-essai="grille-compte"]').textContent`);
  await capture("P-07-revue.png");
  const cellules = await edge.evaluate(`[...${sel("grille-revue")}.querySelectorAll('.gr-ligne')].filter((l) => l.querySelector('[data-essai="cel-adherence"]')).slice(0, 3).map((l) => l.dataset.cle)`);
  const cellule = (cle, essai) => `${sel("grille-revue")}.querySelector('.gr-ligne[data-cle="${cle}"] [data-essai="${essai}"]')`;
  const debutSaisies = await maintenant();
  const reponses = [];
  for (const [i, cle] of cellules.entries()) {
    const lettre = ["n", "o", "a"][i];
    const valeur = { n: "non", o: "oui", a: "na" }[lettre];
    await edge.evaluate(`${cellule(cle, "cel-adherence")}.focus()`);
    reponses.push(await frappe(`adhérence « ${lettre} » ligne ${cle}`, () => touche(lettre), `${cellule(cle, "cel-adherence")}?.dataset.valeur === "${valeur}"`));
  }
  constaterFrappes(`réponses saisies au clavier dans la revue (${lignesRevue})`, reponses);
  await edge.click(cellule(cellules[0], "cel-commentaire"));
  const lettres = await taper("commentaire", "Retard fournisseur");
  constaterFrappes("commentaire tapé dans la revue", lettres);
  const validation = await frappe("commentaire validé (Entrée)", () => edge.key("Enter"), `document.activeElement !== ${cellule(cellules[0], "cel-commentaire")}`);
  constater("commentaire validé par Entrée en moins de 100 ms", validation.vu && validation.delai < PLAFOND_FRAPPE, `délai Event Timing ${validation.delai} ms, jusqu'à l'effet ${validation.duree} ms`);
  await sleep(1500);
  const brouillon = await ecrituresDepuis(debutSaisies);
  constater("brouillon : une modification ne réécrit pas les plannings", brouillon.nombre > 0 && brouillon.taches === 0 && brouillon.plusLongue < PLAFOND_FRAPPE, `${brouillon.nombre} écritures, la plus longue ${brouillon.plusLongue} ms, ${brouillon.taches} tâches de planning recopiées`);
  mesures.push({ nom: "brouillon après quatre saisies", duree: brouillon.plusLongue, plafond: PLAFOND_FRAPPE, ecritures: brouillon.nombre, taches: brouillon.taches });
  const annuler = await frappe("annuler (Ctrl+Z)", async () => { await edge.evaluate("document.activeElement?.blur()"); await ctrl("z"); }, `${cellule(cellules[0], "cel-commentaire")}?.value === ""`);
  constater("annuler en moins de 100 ms", annuler.vu && annuler.delai < PLAFOND_FRAPPE, `délai Event Timing ${annuler.delai} ms, jusqu'à l'effet ${annuler.duree} ms`);

  // Enregistrement de l'étude, puis réouverture.
  const avant = new Set(await readdir(telechargements));
  const t0 = await maintenant();
  const depart = Date.now();
  await edge.click(sel("enregistrer"));
  let fichier = null;
  for (let fin = Date.now() + 60000; !fichier && Date.now() < fin; await sleep(100)) {
    const nouveau = (await readdir(telechargements)).find((n) => n.endsWith(".analyse") && !avant.has(n));
    if (nouveau && (await stat(join(telechargements, nouveau))).size > 0) fichier = nouveau;
  }
  const duree = Date.now() - depart;
  const gel = await gelEntre(t0, await maintenant());
  const taille = fichier ? (await stat(join(telechargements, fichier))).size : 0;
  mesures.push({ nom: "enregistrement de l'étude", duree, plafond: PLAFOND_GEL, gel, octets: taille });
  constater("enregistrement de l'étude sans gel de plus de 3 s", !!fichier && gel < PLAFOND_GEL, `${fichier} : ${(taille / 1e6).toFixed(1)} Mo en ${duree} ms, gel ${gel} ms`);
  await edge.click(sel("retour-accueil"));
  await edge.until("!!" + sel("exemple"), 8000);
  await sleep(600);
  const reouverture = await phase("réouverture de l'étude enregistrée", 10000, () => edge.files('[data-essai="champ-ouvrir"]', [join(telechargements, fichier)]), `!!${sel("ecran-synthese")}`);
  constater("réouverture sans gel de plus de 3 s", reouverture.gel < PLAFOND_GEL, `gel ${reouverture.gel} ms`);

  const toutes = await ecrituresDepuis(0);
  mesures.push({ nom: "brouillon sur tout le parcours", duree: toutes.plusLongue, plafond: PLAFOND_GEL, ecritures: toutes.nombre, taches: toutes.taches });
  constater("brouillon sur tout le parcours : aucune écriture ne gèle plus de 3 s", toutes.plusLongue < PLAFOND_GEL, `${toutes.nombre} écritures, la plus longue ${toutes.plusLongue} ms, ${toutes.taches} tâches de planning écrites en tout`);
  const gels = await edge.evaluate(`__charge.longues.map(([, l]) => Math.round(l)).sort((a, b) => b - a).slice(0, 5)`);
  constater("aucun gel de plus de 3 s sur tout le parcours", gels.every((g) => g < PLAFOND_GEL) || (gels[0] >= PLAFOND_GEL && lecture.gel === gels[0] && etapes.has("lecture")), `cinq plus longs : ${gels.join(", ")} ms`);
  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.slice(0, 3).join(" | "));
} catch (e) {
  constater("scénario mené jusqu'au bout", false, e.message);
  await capture("P-erreur.png").catch(() => {});
} finally {
  await writeFile(join(atelier, "mesures.json"), JSON.stringify({ cible, mesures, constats }, null, 2));
  await edge.close();
}
const reussis = constats.filter((c) => c.ok).length;
console.log(`${reussis} constats sur ${constats.length}`);
process.exitCode = reussis === constats.length ? 0 : 1;

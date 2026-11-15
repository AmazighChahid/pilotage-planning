// Scénario Edge du XER delta 2MLA (A75, R-xer-delta) sur la page construite : M-1.xer et M.xer du jeu d'essai chargés, séance du 01/02/2027 créée, re-prévisions et commentaire saisis à la souris dans la revue, onglet Re-prévisions, XER d'une autre version refusé, M.xer déposé sur la fenêtre, delta téléchargé et contrôlé ligne à ligne (ERMHDR, CRLF, Windows-1252, %E, TASK, TASKMEMO).
//   node deuxmla-xer.mjs [--atelier=<dossier de travail>] [--port=<port de débogage d'Edge>]
//   Par défaut : atelier %LOCALAPPDATA%\Temp\mplan-an-e2x, port 9383. Page lue : <atelier>\dist-analyse\analyse.html ; profil d'Edge, téléchargements et captures dans <atelier>\essai-xer.
import { mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "../cdp.mjs";

const options = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => { const [cle, ...valeur] = a.slice(2).split("="); return [cle, valeur.join("=")]; }));
const racine = resolve(options.atelier ?? join(process.env.LOCALAPPDATA, "Temp", "mplan-an-e2x"));
const port = Number(options.port ?? 9383);
const atelier = join(racine, "essai-xer");
const page = join(racine, "dist-analyse", "analyse.html");
const captures = join(atelier, "captures");
const telechargements = join(atelier, "telechargements");
const jeu = resolve(import.meta.dirname, "..", "jeu-essai", "analyse");
await mkdir(captures, { recursive: true });
await rm(join(atelier, "profil"), { recursive: true, force: true });
await rm(telechargements, { recursive: true, force: true });
await mkdir(telechargements, { recursive: true });

const edge = await launch({ port, width: 1600, height: 1000, profile: join(atelier, "profil") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const sel = (essai, extra = "") => `document.querySelector('[data-essai="${essai}"]${extra}')`;
const tous = (essai) => `[...document.querySelectorAll('[data-essai="${essai}"]')]`;
const capture = async (nom) => { await sleep(450); await edge.screenshot(join(captures, nom)); };
const onglet = async (libelle) => { await edge.click(`[...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(libelle)}))`); await sleep(500); };
/** Ligne de la revue par sa clé, et une de ses cellules (rang parmi celles du même nom). */
const ligne = (cle) => `document.querySelector('[data-essai="grille-revue"] .gr-ligne[data-cle="${cle}"]')`;
const cellule = (cle, essai, rang = 0) => `${ligne(cle)}?.querySelectorAll('[data-essai="${essai}"]')[${rang}]`;
/** Date posée dans un champ date de React (le sélecteur du navigateur ne se pilote pas sans tête). */
const poserDate = (champ, iso) => edge.evaluate(`(() => { const e = ${champ}; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, "${iso}"); e.dispatchEvent(new Event("input", { bubbles: true })); return e.value; })()`);
/** Re-prévision saisie à la souris : clic dans la cellule date, puis la date posée. */
async function reprevoir(cle, rang, iso) {
  await edge.click(cellule(cle, "cel-date", rang));
  await poserDate(cellule(cle, "cel-date", rang), iso);
  await sleep(300);
  return edge.evaluate(`${cellule(cle, "cel-date", rang)}.value`);
}
/** Fichier téléchargé dont le nom finit par `fin`, une fois écrit. */
async function telecharge(fin, delai = 15000) {
  const limite = Date.now() + delai;
  while (Date.now() < limite) {
    for (const n of (await readdir(telechargements)).filter((x) => x.endsWith(fin))) if ((await stat(join(telechargements, n))).size > 0) return n;
    await sleep(150);
  }
  return null;
}
/** Dépose un fichier du disque sur un élément : un vrai glisser-déposer. */
async function deposerSur(cible, fichier) {
  const { x, y } = await edge.evaluate(`(() => { const r = ${cible}.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  const donnees = { items: [], files: [fichier], dragOperationsMask: 1 };
  for (const type of ["dragEnter", "dragOver", "dragOver", "drop"]) {
    await edge.send("Input.dispatchDragEvent", { type, x, y, data: donnees });
    await sleep(150);
  }
}
/** Valeurs par champ des lignes `%R` d'une table d'un XER. */
function table(texte, nom) {
  const lignes = texte.split("\r\n");
  const debut = lignes.indexOf(`%T\t${nom}`);
  if (debut < 0) return [];
  const champs = lignes[debut + 1].split("\t").slice(1);
  const resultat = [];
  for (let i = debut + 2; lignes[i]?.startsWith("%R\t"); i++) resultat.push(Object.fromEntries(lignes[i].split("\t").slice(1).map((v, j) => [champs[j], v])));
  return resultat;
}

try {
  await edge.downloads(telechargements);
  await edge.goto(pathToFileURL(page).href);
  await edge.evaluate(`window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined; true`);
  await edge.until("!!" + sel("exemple"), 10000);

  // Étude neuve : M-1.xer et M.xer du jeu d'essai choisis à l'accueil.
  await edge.files('[data-essai="champ-plannings"]', [join(jeu, "M-1.xer"), join(jeu, "M.xer")]);
  const lues = await edge.until(`!!${sel("ecran-plannings")} && ${tous("version")}.length === 2 && ${tous("lecture")}.length === 0`, 30000);
  constater("M-1.xer et M.xer chargés", !!lues);

  // Séance du 01/02/2027 sur M : 6.2, 6.3 et 6.4 dans la fenêtre.
  await edge.click(sel("rail-2mla"));
  await edge.until("!!" + sel("premiere-seance"), 8000);
  await sleep(500);
  await edge.click(sel("premiere-seance"));
  await edge.until("!!" + sel("nouvelle-seance"), 3000);
  await sleep(400);
  await poserDate(`${sel("champ-reunion")}.querySelector('input')`, "2027-02-01");
  await sleep(300);
  await edge.click(sel("creer-seance"));
  await edge.until(`${tous("seance")}.length === 1 && !!${sel("grille-revue")}`, 5000);
  await sleep(600);
  const cles = await edge.evaluate(`[...document.querySelectorAll('[data-essai="grille-revue"] .gr-ligne')].map((l) => l.dataset.cle)`);
  constater("Séance créée : 6.3 et 6.4 dans la revue", cles.includes("6.3") && cles.includes("6.4"), cles.join(", "));

  // Saisies à la souris : 6.4 début et fin re-prévus et commentaire ; 6.3 (contrainte « Doit commencer le ») début re-prévu.
  const debut64 = await reprevoir("6.4", 0, "2027-03-25");
  const fin64 = await reprevoir("6.4", 1, "2027-04-28");
  const debut63 = await reprevoir("6.3", 0, "2027-01-28");
  await edge.click(cellule("6.4", "cel-commentaire"));
  await edge.send("Input.insertText", { text: "Plans \"attendus\" — révisés" });
  await edge.key("Enter");
  await sleep(400);
  const commentaire = await edge.evaluate(`${cellule("6.4", "cel-commentaire")}.value`);
  constater("Re-prévisions et commentaire saisis à la souris", debut64 === "2027-03-25" && fin64 === "2027-04-28" && debut63 === "2027-01-28" && commentaire === "Plans \"attendus\" — révisés", `${debut64} ${fin64} ${debut63} « ${commentaire} »`);

  // Onglet Re-prévisions : bouton actif (version revue en XER), fenêtre ouverte.
  await onglet("Re-prévisions");
  const reprevues = await edge.evaluate(`${sel("grille-reprevisions")}.querySelectorAll('.gr-ligne').length`);
  const actif = await edge.evaluate(`!${sel("ouvrir-xer-delta")}.disabled && !${sel("xer-delta-raison")}`);
  constater("A75 bouton « XER delta pour P6 » actif dans l'onglet Re-prévisions", actif && reprevues === 2, `${reprevues} re-prévisions listées`);
  await edge.click(sel("ouvrir-xer-delta"));
  await edge.until("!!" + sel("depot-xer-source"), 3000);
  await sleep(500);
  const desactiveAvant = await edge.evaluate(`${sel("telecharger-xer-delta")}.disabled`);

  // XER d'une autre version (M-1.xer, autre date d'état) choisi : refusé, motif affiché, téléchargement impossible.
  await edge.files('[data-essai="champ-xer-source"]', [join(jeu, "M-1.xer")]);
  await edge.until(`${sel("bilan-xer-delta")}?.dataset.fabrique === "false"`, 5000);
  await sleep(500);
  const motif = await edge.evaluate(`${sel("motif-xer-delta")}?.textContent ?? ""`);
  const desactiveRefus = await edge.evaluate(`${sel("telecharger-xer-delta")}.disabled`);
  constater("R-xer-delta XER d'une autre version refusé : motif cité, téléchargement désactivé", desactiveAvant && desactiveRefus && /date d'état 2026-10-22 17:00/.test(motif), motif);
  await capture("E8-xer-01-refus.png");

  // M.xer déposé sur la fenêtre : bilan, activités écrites et refus.
  await deposerSur(sel("depot-xer-source"), join(jeu, "M.xer"));
  await edge.until(`${sel("bilan-xer-delta")}?.dataset.fabrique === "true"`, 5000);
  await sleep(800);
  const bilan = await edge.evaluate(`(() => { const b = ${sel("bilan-xer-delta")}; return { ecrites: b.dataset.ecrites, memos: b.dataset.memos, refusees: b.dataset.refusees, refus: [...b.querySelectorAll('li[data-cle]')].map((l) => l.dataset.cle + " " + l.textContent).filter((t) => t.includes("contrainte")), pageVoile: !!${sel("voile-depot")} }; })()`);
  constater("A75 M.xer déposé : 1 activité écrite, 1 mémo, 1 refus (6.3, contrainte déjà posée), pas d'ajout de planning", bilan.ecrites === "1" && bilan.memos === "1" && bilan.refusees === "1" && bilan.refus.length === 1 && bilan.refus[0].startsWith("6.3") && !bilan.pageVoile, JSON.stringify(bilan));
  await capture("E8-xer-02-bilan.png");

  // Téléchargement et contrôle du fichier.
  await edge.click(sel("telecharger-xer-delta"));
  const nom = await telecharge(".xer");
  constater("A75 delta téléchargé sous « M delta 2MLA 2027-02-01.xer »", nom === "M delta 2MLA 2027-02-01.xer", nom ?? "aucun fichier");
  const octets = nom ? await readFile(join(telechargements, nom)) : Buffer.alloc(0);
  const texte = new TextDecoder("windows-1252").decode(octets);
  const lignes = texte.split("\r\n");
  const source = (await readFile(join(jeu, "M.xer"))).toString("latin1").split("\n")[0].replace(/\r$/, "");
  let alignees = true;
  let colonnes = 0;
  for (const l of lignes.slice(1, -2)) {
    const genre = l.split("\t")[0];
    if (!["%T", "%F", "%R"].includes(genre)) alignees = false;
    if (genre === "%F") colonnes = l.split("\t").length;
    if (genre === "%R" && l.split("\t").length !== colonnes) alignees = false;
  }
  const blocs = lignes.filter((l) => l.startsWith("%T\t")).map((l) => l.slice(3));
  const hex = octets.toString("hex");
  constater("Forme P6 : ERMHDR du source en tête, CRLF seul, %R alignés sur %F, %E final, blocs dans l'ordre", lignes[0] === source && !texte.replace(/\r\n/g, "").includes("\n") && alignees && lignes.at(-2) === "%E" && blocs.join(",") === "MEMOTYPE,PROJECT,SCHEDOPTIONS,PROJWBS,TASK,TASKMEMO", blocs.join(","));
  constater("Windows-1252 : « é » en E9, « — » en 97, aucune séquence UTF-8", hex.includes("e9") && hex.includes("97") && !hex.includes("c3a9"));
  const taches = table(texte, "TASK");
  const t64 = taches.find((t) => t.task_code === "6.4");
  constater("TASK : 6.4 seule, contrainte « Début au plus tôt le » au 25/03/2027 9 h, fin prévue au 28/04/2027 18 h", taches.length === 1 && t64?.cstr_type === "CS_MSOA" && t64?.cstr_date === "2027-03-25 09:00" && t64?.expect_end_date === "2027-04-28 18:00", JSON.stringify(taches.map((t) => [t.task_code, t.cstr_type, t.cstr_date, t.expect_end_date])));
  const memos = table(texte, "TASKMEMO");
  constater("TASKMEMO : mémo de 6.4, rubrique 2MLA, texte daté de la réunion, guillemets doublés", memos.length === 1 && memos[0].task_id === t64?.task_id && memos[0].task_memo === "2MLA du 01/02/2027 : Plans \"\"attendus\"\" — révisés" && table(texte, "MEMOTYPE").at(-1)?.memo_type === "2MLA", JSON.stringify(memos));

  constater("Aucune erreur dans la page", edge.errors.length === 0, edge.errors.join(" | "));
} catch (e) {
  constater("Scénario interrompu", false, e.message);
  await edge.screenshot(join(captures, "E8-xer-erreur.png")).catch(() => {});
} finally {
  const passes = constats.filter((x) => x.ok).length;
  console.log(`\n${passes} constats sur ${constats.length}`);
  await edge.close();
  process.exitCode = passes === constats.length ? 0 : 1;
}

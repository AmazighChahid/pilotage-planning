// Scénario Edge du fichier de préparation 2MLA (A71 à A74) sur la page construite, étude d'exemple, séance du 04/11/2026 : fichier segmenté par période (archive .zip, un classeur par période, nombre de fichiers et de tâches) ; fichier unique ouvert dans le vrai Excel par COM (sans réparation, onglet Planning global, « Fait » en P, colonnes ajoutées, notes de la version précédente), « Non », une cause et « Fait » saisis ; un second fichier rempli par ExcelJS ; les deux relus ensemble à la souris (désaccord refusé, valeur commune appliquée une fois, antérieure non achevée signalée), puis déposés sur le bouton ; relecture appliquée, « Fait » dans la revue et antérieure signalée dans l'onglet Re-prévisions.
//   node deuxmla-preparation.mjs [--atelier=<dossier de travail>] [--port=<port de débogage d'Edge>]
//   Par défaut : atelier %LOCALAPPDATA%\Temp\mplan-an-e2p, port 9382. Page lue : <atelier>\dist-analyse\analyse.html ; profil d'Edge, téléchargements, fichiers remplis et captures dans <atelier>\essai-preparation ; ExcelJS et fflate pris dans l'atelier.
import { spawnSync } from "node:child_process";
import { mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "../cdp.mjs";

const options = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => { const [cle, ...valeur] = a.slice(2).split("="); return [cle, valeur.join("=")]; }));
const racine = resolve(options.atelier ?? join(process.env.LOCALAPPDATA, "Temp", "mplan-an-e2p"));
const port = Number(options.port ?? 9382);
const atelier = join(racine, "essai-preparation");
const page = join(racine, "dist-analyse", "analyse.html");
const captures = join(atelier, "captures");
const telechargements = join(atelier, "telechargements");
// Captures jointes au rapport du lot : étude d'exemple seulement, aucune donnée réelle.
const rapport = resolve(import.meta.dirname, "..", "..", "analyseur", "plan", "rapports", "captures");
const exiger = createRequire(join(racine, "package.json"));
const ExcelJS = exiger("exceljs");
const { unzipSync } = exiger("fflate");
await mkdir(captures, { recursive: true });
await mkdir(rapport, { recursive: true });
await rm(join(atelier, "profil"), { recursive: true, force: true });
await rm(telechargements, { recursive: true, force: true });
await mkdir(telechargements, { recursive: true });

const edge = await launch({ port, width: 1600, height: 1000, profile: join(atelier, "profil") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const sel = (essai, extra = "") => `document.querySelector('[data-essai="${essai}"]${extra}')`;
const capture = async (nom) => { await sleep(450); await edge.screenshot(join(captures, nom)); };
const onglet = async (libelle) => { await edge.click(`[...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(libelle)}))`); await sleep(500); };
const cellule = (cle, essai) => `document.querySelector('[data-essai="grille-revue"] .gr-ligne[data-cle="${cle}"]')?.querySelector('[data-essai="${essai}"]')`;
/** Choix de segmentation de la fenêtre « Fichier de préparation », par son libellé. */
const segmenter = async (libelle) => { await edge.click(`[...document.querySelectorAll('[data-essai="segmentation"] [role="radio"]')].find((b) => b.textContent.includes(${JSON.stringify(libelle)}))`); await sleep(400); };
const ouvrirPreparation = async () => { await edge.click(sel("exporter-preparation")); await edge.until("!!" + sel("segmentation"), 3000); await sleep(500); };
async function telecharge(fin, delai = 15000) {
  const limite = Date.now() + delai;
  while (Date.now() < limite) {
    for (const n of (await readdir(telechargements)).filter((x) => x.endsWith(fin))) if ((await stat(join(telechargements, n))).size > 0) return n;
    await sleep(150);
  }
  return null;
}
/** Lignes de l'onglet Revue d'un classeur : ID, période, début, rang. */
function lignesRevue(classeur) {
  const lignes = [];
  classeur.getWorksheet("Revue").eachRow((r, n) => { if (n >= 4 && r.getCell("C").value !== null) lignes.push({ id: String(r.getCell("C").value), periode: r.getCell("B").value, debut: r.getCell("F").value, rang: n }); });
  return lignes;
}
const lireBilan = () => edge.evaluate(`({ ...${sel("bilan-relecture")}.dataset })`);

try {
  await edge.downloads(telechargements);
  await edge.goto(pathToFileURL(page).href);
  await edge.until("!!" + sel("exemple"), 10000);
  await edge.click(sel("exemple"));
  await edge.until("!!" + sel("ecran-synthese"), 8000);
  await sleep(500);
  await edge.click(sel("rail-2mla"));
  await edge.until("!!" + sel("premiere-seance"), 8000);
  await sleep(500);
  await edge.click(sel("premiere-seance"));
  await edge.until("!!" + sel("nouvelle-seance"), 3000);
  await sleep(400);
  await edge.evaluate(`(() => { const e = ${sel("champ-reunion")}.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, "2026-11-04"); e.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await sleep(300);
  await edge.click(sel("creer-seance"));
  await edge.until("!!" + sel("grille-revue"), 5000);
  await sleep(600);
  const nbLignes = await edge.evaluate(`${sel("grille-revue")}.querySelectorAll('.gr-ligne').length`);

  // A73 : un fichier par période, réunis dans une archive .zip ; l'aperçu annonce les fichiers et leurs tâches.
  await ouvrirPreparation();
  await segmenter("Période");
  const apercu = await edge.evaluate(`({ n: Number(${sel("apercu-segments")}.dataset.nombre), lignes: [...${sel("apercu-segments")}.querySelectorAll('li')].map((li) => li.textContent) })`);
  await capture("E2MLA-01-segmentation.png");
  await edge.screenshot(join(rapport, "E2MLA-segmentation.png"));
  await edge.click(sel("generer-preparation"));
  const zip = await telecharge(".zip");
  const archive = zip ? unzipSync(new Uint8Array(await readFile(join(telechargements, zip)))) : {};
  const noms = Object.keys(archive);
  const parFichier = [];
  for (const nom of noms) {
    const c = new ExcelJS.Workbook();
    await c.xlsx.load(archive[nom]);
    const lignes = lignesRevue(c);
    parFichier.push({ nom, feuilles: c.worksheets.map((f) => f.name).join(","), lignes: lignes.length, periodes: [...new Set(lignes.map((l) => l.periode))] });
  }
  const base = zip?.replace(/\.zip$/, "");
  constater("A73 archive .zip : un classeur par période, au nom suffixé de la valeur, autant que l'aperçu en annonçait", zip !== null && noms.length === apercu.n && noms.length >= 2 && noms.every((n) => n.startsWith(`${base} - Période `) && n.endsWith(".xlsx")), `${zip} : ${noms.join(" ; ")} (aperçu : ${apercu.lignes.join(" ; ")})`);
  constater("A73 chaque classeur a la forme du fichier (Revue, Planning global, Liste) et les seules tâches de sa période ; toutes les tâches s'y retrouvent", parFichier.every((f) => f.feuilles === "Revue,Planning global,Liste" && f.periodes.length === 1) && parFichier.reduce((n, f) => n + f.lignes, 0) === nbLignes, parFichier.map((f) => `${f.periodes[0]} : ${f.lignes}`).join(", ") + ` ; revue : ${nbLignes}`);

  // Fichier unique, rempli dans le vrai Excel : « Non » et une cause sur une ligne de la période précédente, « Fait » sur la tâche de la période 2 qui commence le plus tard (ses antérieures ne sont pas achevées).
  await ouvrirPreparation();
  await segmenter("Un seul fichier");
  await edge.click(sel("generer-preparation"));
  const xlsx = await telecharge(".xlsx");
  const prepa = new ExcelJS.Workbook();
  await prepa.xlsx.readFile(join(telechargements, xlsx));
  const lignes = lignesRevue(prepa);
  const idFait = lignes.filter((l) => l.periode === "[Periode 2]").sort((a, b) => b.debut - a.debut)[0].id;
  const rempliA = join(atelier, "2MLA lot A (Excel).xlsx");
  const controle = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(import.meta.dirname, "controle-excel-2mla.ps1"), "-Classeur", join(telechargements, xlsx), "-Sortie", rempliA, "-Fait", idFait], { encoding: "utf8" });
  if (controle.status !== 0) throw new Error(`controle-excel-2mla.ps1 : code ${controle.status} ; ${controle.stderr || controle.stdout}`);
  const excel = JSON.parse(controle.stdout.trim().split(/\r?\n/).at(-1));
  constater("A71 Excel : le classeur s'ouvre sans réparation ; Revue, Planning global, Liste masquée", excel.ouvertSansReparation && excel.feuilles === "Revue:-1, Planning global:-1, Liste:0", excel.feuilles);
  constater("A71 Excel : Planning global en 2e onglet, titres, toutes les tâches, récapitulatives en gras, filtre, volets figés", excel.planningGlobalConforme, JSON.stringify(excel.planningGlobal));
  constater("R-fichier-2mla Excel : « Fait » en P avec la liste Oui / Non ; colonnes ajoutées après P, en gris ; trame B à O inchangée", excel.faitConforme && excel.colonnesAjouteesGrises && excel.titresConformes, `${JSON.stringify(excel.fait)} ; ${excel.colonnesAjoutees}`);
  constater("A69 Excel : notes « Version précédente : JJ/MM/AAAA (± n j ouvrés) » sur Début et Fin", excel.notesConformes, `${excel.notes} notes, dont « ${excel.notesExemple} »`);

  // Second fichier, rempli par ExcelJS : même « Non » et même « Fait », une autre cause (désaccord), un commentaire sur une autre ligne.
  const rang = (id) => lignes.find((l) => l.id === id).rang;
  const autre = lignes.find((l) => l.id !== excel.saisie.id && l.id !== idFait).id;
  const revueB = prepa.getWorksheet("Revue");
  revueB.getCell(`H${rang(excel.saisie.id)}`).value = "Non";
  revueB.getCell(`J${rang(excel.saisie.id)}`).value = "Qualité";
  revueB.getCell(`P${rang(idFait)}`).value = "Oui";
  revueB.getCell(`M${rang(autre)}`).value = "Commentaire du lot B";
  const rempliB = join(atelier, "2MLA lot B.xlsx");
  await prepa.xlsx.writeFile(rempliB);

  // A74 à la souris : clic sur « Relire », la fenêtre de choix du navigateur interceptée reçoit les deux fichiers d'un coup.
  await edge.send("Page.setInterceptFileChooserDialog", { enabled: true });
  await edge.click(sel("relire-preparation"));
  await sleep(300);
  await edge.files('[data-essai="champ-relecture"]', [rempliA, rempliB]);
  await edge.until("!!" + sel("bilan-relecture"), 8000);
  await sleep(500);
  const bilan = await lireBilan();
  const conflit = await edge.evaluate(`[...document.querySelectorAll('[data-essai="conflits-relecture"] li')].map((li) => li.textContent)`);
  const aReprendre = await edge.evaluate(`[...document.querySelectorAll('.dm-relecture-liste li')].map((li) => li.textContent)`);
  const ligneNon = aReprendre.find((t) => t.startsWith(excel.saisie.id) && !t.includes("«")) ?? "";
  constater("R-relecture-multiple : deux fichiers relus ensemble, bilan par fichier et global avant d'appliquer", bilan.fichiers === "2" && bilan.illisibles === "0" && Number(bilan.lues) === 2 * nbLignes && (await edge.evaluate(`${sel("relecture-fichiers")}.querySelectorAll('li').length`)) === 2, JSON.stringify(bilan));
  constater("R-relecture-multiple : deux causes différentes pour une tâche refusées toutes deux, les deux fichiers cités", bilan.conflits === "1" && conflit.length === 1 && conflit[0].startsWith(excel.saisie.id) && conflit[0].includes("Cause") && conflit[0].includes("« Ressources » (2MLA lot A (Excel).xlsx") && conflit[0].includes("« Qualité » (2MLA lot B.xlsx"), conflit.join(" | "));
  constater("R-relecture-multiple : le même « Non » lu dans les deux fichiers est repris une fois, sans la cause ; « Fait » et le commentaire du lot B repris", Number(bilan.changees) === 3 + (excel.saisie.ouiPose ? 1 : 0) &&/Adhérence/.test(ligneNon) && !/Cause/.test(ligneNon) && ligneNon.includes("2MLA lot A (Excel).xlsx, 2MLA lot B.xlsx"), ligneNon);
  constater("R-fait : la tâche déclarée faite dont une antérieure n'est pas achevée est signalée dans le bilan de relecture", Number(bilan.anterieures) >= 1 && (await edge.evaluate(`!!${sel("bilan-relecture")}.querySelector('[data-essai="anterieures"] li[data-cle="${idFait}"]')`)), `${idFait} : ${await edge.evaluate(`${sel("bilan-relecture")}.querySelector('[data-essai="anterieures"] li')?.textContent`)}`);
  await capture("E2MLA-02-relecture.png");
  await edge.screenshot(join(rapport, "E2MLA-relecture-multiple.png"));

  // A74 par dépôt : la fenêtre fermée, les deux fichiers lâchés sur le bouton « Relire » donnent le même bilan.
  await edge.key("Escape");
  await edge.until("!" + sel("bilan-relecture"), 3000);
  await sleep(500);
  const cible = await edge.center(sel("depot-relecture"));
  const glisse = { items: [], files: [rempliA, rempliB], dragOperationsMask: 1 };
  for (const type of ["dragEnter", "dragOver", "drop"]) await edge.send("Input.dispatchDragEvent", { type, x: cible.x, y: cible.y, data: glisse });
  await edge.until("!!" + sel("bilan-relecture"), 8000);
  await sleep(500);
  const bilanDepot = await edge.evaluate(`${sel("bilan-relecture")} ? { ...${sel("bilan-relecture")}.dataset } : null`);
  const voile = await edge.evaluate(`!!${sel("voile-depot")}`);
  constater("A74 deux fichiers déposés sur le bouton « Relire » : même bilan, le dépôt n'ajoute pas de planning", JSON.stringify(bilanDepot) === JSON.stringify(bilan) && !voile, JSON.stringify(bilanDepot));

  // Appliquer : un pas d'annulation ; la revue porte le « Non », pas de cause, « Fait » ; l'onglet Re-prévisions signale l'antérieure.
  await edge.click(sel("appliquer-relecture"));
  await sleep(700);
  await onglet("Revue");
  const revue = await edge.evaluate(`({ adherence: ${cellule(excel.saisie.id, "cel-adherence")}?.dataset.valeur, cause: ${cellule(excel.saisie.id, "cel-cause")}?.textContent, fait: ${cellule(idFait, "cel-fait")}?.dataset.valeur, commentaire: ${cellule(autre, "cel-commentaire")}?.value })`);
  constater("A74 relecture appliquée : « Non » repris, cause en désaccord non reprise, « Fait » et commentaire repris", revue.adherence === "non" && !/Ressources|Qualité/.test(revue.cause ?? "") && revue.fait === "oui" && revue.commentaire === "Commentaire du lot B", JSON.stringify(revue));
  await onglet("Re-prévisions");
  await edge.until("!!" + sel("bloc-anterieures"), 3000);
  await sleep(400);
  const signalees = await edge.evaluate(`[...document.querySelectorAll('[data-essai="bloc-anterieures"] li')].map((li) => li.dataset.cle)`);
  constater("R-fait : l'onglet Re-prévisions signale la tâche faite dont une antérieure n'est pas achevée", signalees.includes(idFait), signalees.join(","));
  await capture("E2MLA-03-anterieures.png");
  await edge.screenshot(join(rapport, "E2MLA-anterieures.png"));

  constater("Aucune erreur dans la page", edge.errors.length === 0, edge.errors.join(" | "));
} catch (e) {
  constater("Scénario interrompu", false, e.message);
  await edge.screenshot(join(captures, "E2MLA-erreur.png")).catch(() => {});
} finally {
  const passes = constats.filter((x) => x.ok).length;
  console.log(`\n${passes} constats sur ${constats.length}`);
  await edge.close();
  process.exitCode = passes === constats.length ? 0 : 1;
}

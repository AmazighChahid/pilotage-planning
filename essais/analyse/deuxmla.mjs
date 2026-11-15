// Scénario Edge de l'écran 2MLA (lot F) sur la page construite, étude d'exemple : créer une séance (dates proposées), saisir trois lignes à la souris et au clavier, annuler, voir le bilan bouger, fiche synthèse (voyant, champ, PDF, image), fichier de préparation exporté puis relu rempli (ExcelJS, puis le vrai Excel par COM), re-prévisions, seconde séance, Pareto sur les deux séances avec jauge, suivi des taux, causes, séance supprimée puis rendue ; puis l'exemple sur quatre mois, séance du 30/10/2026 : versions comparées, colonnes ajoutées par défaut et largeur à 1 600 px, « Fait » saisi, tâches nouvelles signalées et hors des taux, colonne ajoutée par le réglage puis annulée, re-prévision saisie à la séance précédente et dates précédentes au survol du début et de la fin, recalcul qui garde les saisies, filtre des tâches nouvelles, tâches supprimées, infobulle d'une réponse au survol.
//   node deuxmla.mjs [--atelier=<dossier de travail>] [--port=<port de débogage d'Edge>]
//   Par défaut : atelier %LOCALAPPDATA%\Temp\mplan-an-f, port 9372. Page lue : <atelier>\dist-analyse\analyse.html ; profil d'Edge, téléchargements, fichiers remplis et captures dans <atelier>\essai ; ExcelJS est pris dans l'atelier pour remplir le classeur comme le ferait le titulaire.
import { spawnSync } from "node:child_process";
import { mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "../cdp.mjs";

const options = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => { const [cle, ...valeur] = a.slice(2).split("="); return [cle, valeur.join("=")]; }));
const racine = resolve(options.atelier ?? join(process.env.LOCALAPPDATA, "Temp", "mplan-an-f"));
const port = Number(options.port ?? 9372);
const atelier = join(racine, "essai");
const page = join(racine, "dist-analyse", "analyse.html");
const captures = join(atelier, "captures");
const telechargements = join(atelier, "telechargements-2mla");
// Captures jointes au rapport du lot : étude d'exemple seulement, aucune donnée réelle.
const rapport = resolve(import.meta.dirname, "..", "..", "analyseur", "plan", "rapports", "captures");
const ExcelJS = createRequire(join(racine, "package.json"))("exceljs");
await mkdir(captures, { recursive: true });
await mkdir(rapport, { recursive: true });
await rm(join(atelier, "profil-2mla"), { recursive: true, force: true });
await rm(telechargements, { recursive: true, force: true });
await mkdir(telechargements, { recursive: true });

const edge = await launch({ port, width: 1600, height: 1000, profile: join(atelier, "profil-2mla") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const sel = (essai, extra = "") => `document.querySelector('[data-essai="${essai}"]${extra}')`;
const tous = (essai) => `[...document.querySelectorAll('[data-essai="${essai}"]')]`;
const capture = async (nom) => { await sleep(450); await edge.screenshot(join(captures, nom)); };
const onglet = async (libelle) => { await edge.click(`[...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(libelle)}))`); await sleep(500); };
const choisirMenu = async (libelle) => { await edge.until(`!!document.querySelector('.menu-element')`); await edge.click(`[...document.querySelectorAll('.menu-element')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(libelle)}))`); await sleep(300); };
const annulerMessage = async () => { await edge.click(`[...document.querySelectorAll('.message-action')].reverse().find((b) => b.textContent === "Annuler")`); await sleep(500); };
/** Ligne de la revue par sa clé, et une de ses cellules. */
const ligne = (cle) => `document.querySelector('[data-essai="grille-revue"] .gr-ligne[data-cle="${cle}"]')`;
const cellule = (cle, essai) => `${ligne(cle)}?.querySelector('[data-essai="${essai}"]')`;
const valeurDe = (cle, essai) => edge.evaluate(`${cellule(cle, essai)}?.dataset.valeur ?? null`);
const tuile = (essai) => edge.evaluate(`${sel(essai)}?.dataset.valeur`);
/** Nombre écrit à la française (« 11,1 % », « −2 ») ; null pour une cellule vide ou « non mesuré ». */
const lireNombre = (texte) => { const n = parseFloat(String(texte).replace(/\s/g, "").replace(",", ".").replace("−", "-")); return Number.isNaN(n) ? null : n; };
/** Table des données d'un graphique (lue par les lecteurs d'écran) : catégorie, puis une valeur par série. */
const tableGraphique = (essai) => edge.evaluate(`[...document.querySelectorAll('[data-essai="${essai}"] table.lecteur tbody tr')].map((tr) => [tr.querySelector('th').textContent, ...[...tr.querySelectorAll('td')].map((td) => td.textContent)])`);
/** « Non » par cause du bilan affiché : occurrences (adhérence + robustesse) par cause. */
const nonParCause = async () => Object.fromEntries((await tableGraphique("non-par-cause")).map(([cause, ...v]) => [cause, v.reduce((n, x) => n + (lireNombre(x) ?? 0), 0)]));
/** Capture d'un seul élément de la page. */
async function captureElement(expression, fichier) {
  await sleep(500);
  const r = await edge.evaluate(`(() => { const e = ${expression}; e.scrollIntoView({ block: "center", behavior: "instant" }); const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; })()`);
  const { data } = await edge.send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } });
  const { writeFile } = await import("node:fs/promises");
  await writeFile(fichier, Buffer.from(data, "base64"));
}
/** Bascule d'habillage par le bouton de la barre du haut, transition comprise. */
const basculerHabillage = async () => { await edge.click(sel("habillage")); await sleep(1100); return edge.evaluate(`document.documentElement.dataset.habillage ?? "sombre"`); };
/** Raccourci Ctrl+lettre, avec le code de touche que le navigateur attend. */
const ctrl = async (lettre) => {
  const base = { key: lettre, code: `Key${lettre.toUpperCase()}`, windowsVirtualKeyCode: lettre.toUpperCase().charCodeAt(0), modifiers: 2 };
  await edge.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
  await edge.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
};
/** Date posée dans un champ date de React (le sélecteur du navigateur ne se pilote pas sans tête). */
const poserDate = (champ, iso) => edge.evaluate(`(() => { const e = ${champ}; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, "${iso}"); e.dispatchEvent(new Event("input", { bubbles: true })); return e.value; })()`);
async function telecharge(fin, delai = 15000) {
  const limite = Date.now() + delai;
  while (Date.now() < limite) {
    for (const n of (await readdir(telechargements)).filter((x) => x.endsWith(fin))) if ((await stat(join(telechargements, n))).size > 0) return n;
    await sleep(150);
  }
  return null;
}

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
  constater("A52 sans séance : l'écran propose de créer la première", true);

  // A52 : créer une séance ; réunion précédente et horizon proposés.
  await edge.click(sel("premiere-seance"));
  await edge.until("!!" + sel("nouvelle-seance"), 3000);
  await sleep(400);
  await poserDate(`${sel("champ-reunion")}.querySelector('input')`, "2026-11-04");
  await sleep(300);
  const dates = await edge.evaluate(`[...${sel("nouvelle-seance")}.querySelectorAll('input[type="date"]')].map((e) => e.value)`);
  const apercu = await edge.evaluate(`${sel("apercu-seance")}.textContent`);
  constater("A52 réunion précédente = réunion − 15 jours, horizon = réunion + 2 mois ; aperçu par période", dates.join(" ") === "2026-11-04 2026-10-20 2027-01-04" && /\d+\stâches dans la fenêtre/.test(apercu), `${dates.join(" ")} ; ${apercu}`);
  await capture("F-2mla-01-nouvelle.png");
  await edge.click(sel("creer-seance"));
  await edge.until(`${tous("seance")}.length === 1 && !!${sel("grille-revue")}`, 5000);
  await sleep(600);
  const nbLignes = await edge.evaluate(`${sel("grille-revue")}.querySelectorAll('.gr-ligne').length`);
  constater("A53 séance créée : revue par période, couleurs de période", nbLignes > 3 && (await edge.evaluate(`${sel("grille-revue")}.querySelectorAll('.gr-ligne.ton-avertissement, .gr-ligne.ton-info, .gr-ligne.ton-favorable').length`)) === nbLignes, `${nbLignes} lignes visibles`);
  await capture("F-2mla-02-revue.png");

  // Lignes choisies : une de la période 1 (adhérence) et une jugée en robustesse, sans « non » proposé ; une troisième dont l'outil propose « non » en robustesse. Les tâches nouvelles sont écartées : leurs réponses ne comptent pas dans le bilan (R-nouvelle-2mla).
  const cles = await edge.evaluate(`(() => { const l = [...document.querySelectorAll('[data-essai="grille-revue"] .gr-ligne')].filter((x) => !x.querySelector('[data-essai="nouvelle"]')); const p1 = l.filter((x) => x.querySelector('[data-essai="cel-adherence"]') && x.querySelector('[data-essai="cel-adherence"]').dataset.valeur !== "non"); const p2 = l.filter((x) => x !== p1[0] && x.querySelector('[data-essai="cel-robustesse"]') && x.querySelector('[data-essai="cel-robustesse"]').dataset.valeur !== "non"); const nons = l.filter((x) => x.querySelector('[data-essai="cel-robustesse"]')?.dataset.valeur === "non"); return [p1[0]?.dataset.cle, p2[0]?.dataset.cle, nons[0]?.dataset.cle]; })()`);
  const [a, b, c] = cles;
  // A54 sur une cellule qui porte une proposition : marquée « auto » ; une saisie (touche O) la rend pleine ; Suppr reprend la proposition.
  const p = await edge.evaluate(`[...document.querySelectorAll('[data-essai="grille-revue"] .gr-ligne')].find((l) => l.dataset.cle !== ${JSON.stringify(a)} && l.dataset.cle !== ${JSON.stringify(c)} && l.querySelector('[data-essai="cel-adherence"]')?.dataset.proposee === "true")?.dataset.cle`);
  const etat = () => edge.evaluate(`(() => { const e = ${cellule(p, "cel-adherence")}; return { valeur: e.dataset.valeur, proposee: e.dataset.proposee, auto: !!e.querySelector('small'), classe: e.classList.contains("proposee") }; })()`);
  const propose = await etat();
  await edge.evaluate(`${cellule(p, "cel-adherence")}.focus()`);
  await edge.key(propose.valeur === "oui" ? "n" : "o");
  await sleep(300);
  const saisie = await etat();
  await edge.key("Delete");
  await sleep(300);
  const reprise = await etat();
  constater("A54 réponse proposée (« auto », en tirets), saisie pleine, Suppr reprend la proposition", propose.proposee === "true" && propose.auto && propose.classe && saisie.valeur !== propose.valeur && saisie.proposee === "false" && !saisie.auto && !saisie.classe && reprise.valeur === propose.valeur && reprise.proposee === "true", `ligne ${p} : ${JSON.stringify(propose)} → ${JSON.stringify(saisie)} → ${JSON.stringify(reprise)}`);

  // Ligne 1, à la souris : adhérence « Non » puis cause choisie au menu.
  await edge.click(cellule(a, "cel-adherence"));
  await choisirMenu("Non");
  await edge.click(cellule(a, "cel-cause"));
  await choisirMenu("Ressources");
  const l1 = [await valeurDe(a, "cel-adherence"), await edge.evaluate(`${cellule(a, "cel-cause")}.textContent`), await edge.evaluate(`${cellule(a, "cel-adherence")}.dataset.proposee`)];
  constater("A55 à la souris : adhérence Non saisie (non proposée), cause Ressources", l1[0] === "non" && l1[1].includes("Ressources") && l1[2] === "false", l1.join(" · "));

  // Ligne 2, au clavier : robustesse N/A par la touche A, criticité Critique par la touche C.
  await edge.evaluate(`${cellule(b, "cel-robustesse")}.focus()`);
  await edge.key("a");
  await sleep(200);
  await edge.evaluate(`${cellule(b, "cel-criticite")}.focus()`);
  await edge.key("c");
  await sleep(300);
  const l2 = [await valeurDe(b, "cel-robustesse"), await edge.evaluate(`${cellule(b, "cel-criticite")}.textContent`)];
  constater("A55 au clavier : robustesse N/A (touche A), criticité Critique (touche C)", l2[0] === "na" && l2[1] === "Critique", l2.join(" · "));

  // Ligne 3, au clavier : commentaire tapé puis validé par Entrée, criticité Sous-critique par la touche S ; son « non » proposé, sans cause, est signalé.
  await edge.click(cellule(c, "cel-commentaire"));
  await edge.send("Input.insertText", { text: "Plans attendus du bureau d'études" });
  await edge.key("Enter");
  await sleep(300);
  await edge.evaluate(`${cellule(c, "cel-criticite")}.focus()`);
  await edge.key("s");
  await sleep(300);
  const critique = () => edge.evaluate(`${cellule(c, "cel-criticite")}.textContent`);
  const l3 = [await edge.evaluate(`${cellule(c, "cel-commentaire")}.value`), await critique(), await valeurDe(c, "cel-robustesse"), await edge.evaluate(`${cellule(c, "cel-cause")}.textContent`)];
  constater("A55 commentaire saisi sur place, criticité au clavier ; un « non » sans cause est signalé", l3[0] === "Plans attendus du bureau d'études" && l3[1] === "Sous-critique" && l3[2] === "non" && l3[3].includes("Cause à donner"), l3.join(" · "));
  await capture("F-2mla-03-saisies.png");

  // Annuler (Ctrl+Z) : la dernière saisie part, les autres restent ; Ctrl+Y la rend.
  await edge.evaluate(`document.activeElement?.blur()`);
  await ctrl("z");
  await sleep(400);
  constater("Annuler : la dernière saisie est défaite, les précédentes restent", (await critique()) === "—" && (await edge.evaluate(`${cellule(c, "cel-commentaire")}.value`)) === "Plans attendus du bureau d'études", `criticité ${await critique()}`);
  await ctrl("y");
  await sleep(400);
  constater("Rétablir : la saisie revient", (await critique()) === "Sous-critique");

  // A58 : le bilan suit les saisies.
  await onglet("Bilan");
  await edge.until("!!" + sel("taux-adherence"), 3000);
  const avant = { adherence: await tuile("taux-adherence"), robustesse: await tuile("taux-robustesse"), sansCause: await tuile("sans-cause") };
  constater("A58 bilan : taux avec fraction, « non » sans cause comptés", Number(avant.sansCause) >= 1 && (await edge.evaluate(`${sel("taux-adherence")}.textContent`)).includes("("), JSON.stringify(avant));
  await capture("F-2mla-04-bilan.png");
  await edge.click(sel("sans-cause"));
  await edge.until("!!" + sel("grille-revue"), 3000);
  await sleep(500);
  const filtrees = await edge.evaluate(`[...document.querySelectorAll('[data-essai="grille-revue"] .gr-ligne')].map((l) => l.dataset.cle)`);
  const compteFiltre = await edge.evaluate(`${sel("grille-revue")}.querySelector('[data-essai="grille-compte"]').textContent`);
  constater("A58 les « non » sans cause mènent à leurs lignes dans la revue", Number(compteFiltre.split(" ")[0]) > 0 && Number(compteFiltre.split(" ")[0]) <= Number(avant.sansCause) && filtrees.includes(c), `${compteFiltre} : ${filtrees.join(",")}`);
  await edge.click(cellule(c, "cel-cause"));
  await choisirMenu("Aléa Technique Etudes");
  await onglet("Bilan");
  const apres = { robustesse: await tuile("taux-robustesse"), sansCause: await tuile("sans-cause") };
  constater("A58 le bilan bouge : une cause donnée, moins de « non » sans cause ; barres par cause", Number(apres.sansCause) < Number(avant.sansCause) && (await edge.evaluate(`!!${sel("non-par-cause")}`)), JSON.stringify(apres));

  // A60 : fiche synthèse.
  await onglet("Fiche synthèse");
  await edge.until(`${tous("voyant")}.length === 5`, 3000);
  await edge.click(`${sel("voyant", '[data-voyant="participation"]')}.querySelectorAll('[role="radio"]')[1]`);
  await sleep(300);
  await edge.click(`[...${sel("fiche")}.querySelectorAll('label')].find((l) => l.textContent.startsWith("Participants"))`);
  await edge.send("Input.insertText", { text: "Titulaire, chef de projet" });
  await sleep(400);
  const fiche = await edge.evaluate(`({ participation: ${sel("voyant", '[data-voyant="participation"]')}.dataset.couleur, donnees: ${sel("voyant", '[data-voyant="donnees"]')}.dataset.couleur, apercu: decodeURIComponent(${sel("fiche-apercu")}.getAttribute("src")).includes("Titulaire, chef de projet") })`);
  constater("A60 voyant posé à la main, voyant déduit par l'outil, champ repris dans l'aperçu", fiche.participation === "vert" && fiche.donnees === "vert" && fiche.apercu, JSON.stringify(fiche));
  await capture("F-2mla-05-fiche.png");
  await edge.click(sel("fiche-pdf"));
  const pdf = await telecharge(".pdf");
  await edge.click(sel("fiche-png"));
  const png = await telecharge(".png");
  constater("A60 fiche sortie en PDF et en image", pdf !== null && png !== null, `${pdf} ; ${png}`);
  // Le PDF lu comme fichier : en-tête, une seule page, contenu non vide.
  const octetsPdf = pdf ? await readFile(join(telechargements, pdf)) : Buffer.alloc(0);
  const textePdf = octetsPdf.toString("latin1");
  const pages = (textePdf.match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
  const flux = [...textePdf.matchAll(/\/Length\s+(\d+)/g)].map((m) => Number(m[1]));
  constater("A60 PDF de la fiche : en-tête %PDF, une page, contenu dessiné", textePdf.startsWith("%PDF-") && pages === 1 && octetsPdf.length > 5000 && Math.max(0, ...flux) > 1000, `${octetsPdf.length} octets, ${pages} page, plus gros flux ${Math.max(0, ...flux)} octets`);
  const sombre = join(rapport, "F-fiche-apercu-sombre.png");
  await captureElement(`${sel("fiche")}`, sombre);
  const clair = await basculerHabillage();
  await captureElement(`${sel("fiche")}`, join(rapport, "F-fiche-apercu-clair.png"));
  constater("A60 aperçu de la fiche capturé en sombre et en clair", clair === "clair", clair);
  await onglet("Revue");
  await edge.screenshot(join(rapport, "F-2mla-clair-revue.png"));
  await onglet("Bilan");
  await edge.screenshot(join(rapport, "F-2mla-clair-bilan.png"));
  await basculerHabillage();

  // A62 : re-prévisions à reporter.
  await onglet("Revue");
  await poserDate(`${cellule(b, "cel-date")}`, "2027-02-15");
  await sleep(300);
  await onglet("Re-prévisions");
  constater("A62 re-prévision saisie listée à reporter", (await edge.evaluate(`${sel("grille-reprevisions")}.querySelectorAll('.gr-ligne').length`)) === 1);

  // A57 : fichier de préparation, rempli par le titulaire, relu.
  await edge.click(sel("exporter-preparation"));
  await edge.until("!!" + sel("generer-preparation"), 3000); await sleep(500); await edge.click(sel("generer-preparation"));
  const xlsx = await telecharge(".xlsx");
  const classeur = new ExcelJS.Workbook();
  await classeur.xlsx.readFile(join(telechargements, xlsx));
  const revue = classeur.getWorksheet("Revue");
  const ids = [];
  revue.eachRow((r, n) => { if (n >= 4) ids.push(String(r.getCell("C").value)); });
  constater("A57 fichier de préparation : onglet Revue au format de la trame, une ligne par tâche", revue.getCell("C3").value === "ID activité" && ids.length === nbLignes && ids.includes(a), `${xlsx} : ${ids.length} lignes`);
  const rang = 4 + ids.indexOf(a);
  revue.getCell(`M${rang}`).value = "Renfort demandé au titulaire";
  revue.getCell(`L${rang}`).value = new Date(Date.UTC(2026, 11, 18));
  revue.getCell(`I${4 + ids.indexOf(c)}`).value = "Peut-être";
  const rempli = join(atelier, "2MLA rempli.xlsx");
  await classeur.xlsx.writeFile(rempli);
  await edge.files('[data-essai="champ-relecture"]', [rempli]);
  await edge.until("!!" + sel("bilan-relecture"), 6000);
  await sleep(400);
  const bilan = await edge.evaluate(`({ ...${sel("bilan-relecture")}.dataset })`);
  constater("A57 relecture : bilan montré avant d'appliquer (lues, à reprendre, refusées)", Number(bilan.lues) === nbLignes && bilan.changees === "1" && bilan.refusees === "1" && bilan.inconnues === "0", JSON.stringify(bilan));
  await capture("F-2mla-06-relecture.png");
  await edge.click(sel("appliquer-relecture"));
  await sleep(600);
  await onglet("Revue");
  constater("A57 relecture appliquée : le commentaire du titulaire est dans la revue", (await edge.evaluate(`${cellule(a, "cel-commentaire")}.value`)) === "Renfort demandé au titulaire");

  // A57 dans le vrai Excel : nouveau fichier de préparation, ouvert par COM (titres, listes, couleurs), « Non » et une cause saisis, enregistré sous un autre nom, relu ici.
  for (const n of (await readdir(telechargements)).filter((x) => x.endsWith(".xlsx"))) await rm(join(telechargements, n));
  await edge.click(sel("exporter-preparation"));
  await edge.until("!!" + sel("generer-preparation"), 3000); await sleep(500); await edge.click(sel("generer-preparation"));
  const xlsx2 = await telecharge(".xlsx");
  const rempliExcel = join(atelier, "2MLA rempli par Excel.xlsx");
  const controle = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(import.meta.dirname, "controle-excel-2mla.ps1"), "-Classeur", join(telechargements, xlsx2), "-Sortie", rempliExcel], { encoding: "utf8" });
  if (controle.status !== 0) throw new Error(`controle-excel-2mla.ps1 : code ${controle.status} ; ${controle.stderr || controle.stdout}`);
  const excel = JSON.parse(controle.stdout.trim().split(/\r?\n/).at(-1));
  constater("A57 Excel : le classeur s'ouvre sans réparation ; onglet Liste masqué", excel.ouvertSansReparation && excel.feuilles === "Revue:-1, Planning global:-1, Liste:0", excel.feuilles);
  constater("A57 Excel : bandeaux de la ligne 2 et titres de la ligne 3 de la trame", excel.bandeauxConformes && excel.titresConformes, excel.bandeaux);
  constater("A57 Excel : listes déroulantes Oui / Non / N/A, 19 causes, criticité", excel.listesConformes, Object.entries(excel.listes).map(([c, l]) => `${c} ${l.source}`).join(", "));
  constater("A57 Excel : couleurs de période et de réponse appliquées (DisplayFormat)", excel.couleursPeriodeConformes && excel.couleursReponseConformes, JSON.stringify({ ...excel.couleursPeriode, ...excel.couleursReponse }));
  await edge.files('[data-essai="champ-relecture"]', [rempliExcel]);
  await edge.until("!!" + sel("bilan-relecture"), 6000);
  await sleep(400);
  const relu = await edge.evaluate(`[...document.querySelectorAll('.dm-relecture-liste li')].map((li) => li.textContent).find((t) => t.startsWith(${JSON.stringify(excel.saisie.id)}))`);
  constater("A57 relecture du fichier enregistré par Excel : la saisie « Non » et sa cause sont retrouvées", /Adhérence/.test(relu ?? "") && /Cause/.test(relu ?? ""), `ligne ${excel.saisie.id} : ${relu}`);
  await edge.click(sel("appliquer-relecture"));
  await sleep(600);
  await onglet("Revue");
  constater("A57 saisie d'Excel appliquée à la revue", (await valeurDe(excel.saisie.id, "cel-adherence")) === "non" && (await edge.evaluate(`${cellule(excel.saisie.id, "cel-cause")}.textContent`)).includes(excel.saisie.cause), excel.saisie.cause);

  // Seconde séance, deux semaines plus tard : sa période précédente part de la première ; deux « non » avec cause.
  await onglet("Bilan");
  const causes1 = await nonParCause();
  const taux1 = [lireNombre(await tuile("taux-adherence")), lireNombre(await tuile("taux-robustesse"))];
  await edge.click(sel("nouvelle-seance-ouvrir"));
  await edge.until("!!" + sel("nouvelle-seance"), 3000);
  await sleep(400);
  await poserDate(`${sel("champ-reunion")}.querySelector('input')`, "2026-11-18");
  await sleep(300);
  const dates2 = await edge.evaluate(`[...${sel("nouvelle-seance")}.querySelectorAll('input[type="date"]')].map((e) => e.value)`);
  await edge.click(sel("creer-seance"));
  await edge.until(`${tous("seance")}.length === 2 && !!${sel("grille-revue")}`, 5000);
  await sleep(600);
  constater("A52 seconde séance : la période précédente part de la séance d'avant", dates2.join(" ") === "2026-11-18 2026-11-04 2027-01-18", dates2.join(" "));
  // Tâches nouvelles écartées : leurs « non » ne comptent pas (R-nouvelle-2mla).
  const lignes2 = await edge.evaluate(`(() => { const l = [...document.querySelectorAll('[data-essai="grille-revue"] .gr-ligne')].filter((x) => !x.querySelector('[data-essai="nouvelle"]')); const pleine = l.find((x) => x.querySelector('[data-essai="cel-adherence"]') && x.querySelector('[data-essai="cel-adherence"]').dataset.valeur !== "non"); const sans = l.filter((x) => x !== pleine && x.querySelector('[data-essai="cel-cause"]').textContent.includes("Cause à donner")); return [pleine?.dataset.cle ?? sans[1]?.dataset.cle, sans[0]?.dataset.cle]; })()`);
  const [y, x] = lignes2;
  if (await edge.evaluate(`!!${cellule(y, "cel-adherence")} && ${cellule(y, "cel-adherence")}.dataset.valeur !== "non"`)) {
    await edge.click(cellule(y, "cel-adherence"));
    await choisirMenu("Non");
  }
  await edge.click(cellule(y, "cel-cause"));
  await choisirMenu("Ressources");
  await edge.click(cellule(x, "cel-cause"));
  await choisirMenu("Qualité");
  await onglet("Bilan");
  const causes2 = await nonParCause();
  const taux2 = [lireNombre(await tuile("taux-adherence")), lireNombre(await tuile("taux-robustesse"))];
  constater("A55 seconde séance : « non » avec les causes Ressources et Qualité", causes2["Ressources"] >= 1 && causes2["Qualité"] >= 1, JSON.stringify(causes2));

  // A59 : le Pareto cumule les deux séances, colonne par colonne ; les barres portent les totaux ; la jauge se règle.
  await onglet("Pareto et suivi");
  await edge.until("!!" + sel("barres-pareto"), 3000);
  await sleep(500);
  const pareto = await edge.evaluate(`[...document.querySelectorAll('.dm-tableau tbody tr')].map((tr) => [tr.querySelector('th').textContent, ...[...tr.querySelectorAll('td')].map((td) => td.textContent)])`);
  const colonnes = await edge.evaluate(`document.querySelectorAll('.dm-tableau thead th').length - 4`);
  const attendu = [...new Set([...Object.keys(causes1), ...Object.keys(causes2)])].map((cause) => [cause, causes1[cause] ?? 0, causes2[cause] ?? 0]);
  const lu = Object.fromEntries(pareto.map(([cause, s1, s2, total]) => [cause, [lireNombre(s1) ?? 0, lireNombre(s2) ?? 0, lireNombre(total)]]));
  const barres = Object.fromEntries((await tableGraphique("barres-pareto")).map(([cause, v]) => [cause, lireNombre(v)]));
  constater("A59 Pareto : une colonne par séance, occurrences de chacune, totaux cumulés dans les barres", colonnes === 2 && pareto.length === attendu.length && attendu.every(([cause, n1, n2]) => lu[cause]?.[0] === n1 && lu[cause]?.[1] === n2 && lu[cause]?.[2] === n1 + n2 && barres[cause] === n1 + n2), pareto.map((l) => `${l[0]} ${l[1] || 0}+${l[2] || 0}=${l[3]}`).join(" ; "));
  const seuil = () => edge.evaluate(`document.querySelector('[data-essai="barres-pareto"] .gq-seuil text')?.textContent`);
  const jauge20 = await seuil();
  await edge.click(`${sel("jauge")}.querySelector('input')`);
  await edge.fill("1");
  await edge.key("Tab");
  await sleep(500);
  const depassent = await edge.evaluate(`document.querySelectorAll('.dm-tableau tbody tr.depasse').length`);
  constater("A59 jauge : ligne tracée, réglée à 1, les causes au-delà signalées", jauge20 === "Jauge 20" && (await seuil()) === "Jauge 1" && depassent === Object.values(lu).filter((v) => v[2] > 1).length, `${jauge20} → ${await seuil()} ; ${depassent} au-delà`);

  // A61 : un point par séance sur la courbe de suivi, aux taux de chaque bilan.
  const suivi = await tableGraphique("courbe-suivi");
  constater("A61 suivi des taux : deux points, aux taux de chaque séance", suivi.length === 2 && suivi[0][0] === "04/11/2026" && suivi[1][0] === "18/11/2026" && lireNombre(suivi[0][1]) === taux1[0] && lireNombre(suivi[0][2]) === taux1[1] && lireNombre(suivi[1][1]) === taux2[0] && lireNombre(suivi[1][2]) === taux2[1], suivi.map((l) => l.join(" ")).join(" ; "));
  await capture("F-2mla-07-pareto.png");
  await onglet("Causes");
  constater("Causes de l'étude : 19 par défaut, modifiables", (await edge.evaluate(`${tous("cause")}.length`)) === 19);

  // Séance supprimée, puis rendue par le message.
  await edge.click(sel("supprimer-seance"));
  await sleep(500);
  const restantes = await edge.evaluate(`${tous("seance")}.length`);
  await annulerMessage();
  constater("A52 séance supprimée puis rendue par « Annuler »", restantes === 1 && (await edge.evaluate(`${tous("seance")}.length`)) === 2);
  await capture("F-2mla-08-fin.png");

  // Exemple sur quatre mois, séance du 30/10/2026 : versions comparées citées, avancement, évolution depuis Septembre 2026, tâches supprimées à part, infobulle d'une réponse au survol.
  await edge.click(sel("retour-accueil"));
  await edge.until("!!" + sel("exemple-quatre-mois"), 8000);
  await sleep(600);
  await edge.click(sel("exemple-quatre-mois"));
  await edge.until("!!" + sel("ecran-synthese"), 8000);
  await sleep(500);
  await edge.click(sel("rail-2mla"));
  await edge.until(`${tous("seance")}.length === 3`, 8000);
  await sleep(500);
  await edge.click(`${tous("seance")}.find((s) => s.textContent.includes("30/10/2026")).querySelector('.dm-seance-corps')`);
  await edge.until(`!!${cellule("23", "cel-adherence")} && ${sel("2mla")}.querySelector('p')?.textContent.includes("30/10/2026")`, 5000);
  await sleep(600);
  const sousTitre = await edge.evaluate(`${sel("2mla")}.querySelector('p').textContent`);
  const carteVersions = await edge.evaluate(`${tous("seance")}.find((s) => s.textContent.includes("30/10/2026")).querySelector('[data-essai="seance-versions"]').textContent`);
  constater("Versions de la séance citées : planning revu Octobre 2026, comparé à Septembre 2026 (sous-titre et liste des séances)", sousTitre.includes("planning revu : Octobre 2026 · comparé à : Septembre 2026") && carteVersions === "Comparé à Septembre 2026", `${sousTitre} ; ${carteVersions}`);
  const titres = await edge.evaluate(`[...${sel("grille-revue")}.querySelectorAll('.gr-entete .gr-titre')].map((t) => t.textContent.trim())`);
  const avancement23 = await edge.evaluate(`({ etat: ${cellule("23", "cel-avancement")}?.dataset.etat, texte: ${cellule("23", "cel-avancement")}?.textContent })`);
  // R-colonnes-2mla : Avancement n'est plus une colonne fixe après Fin mais la première colonne ajoutée par défaut, après Adhérence, Robustesse et Fait (trame), puis Terminée, puis Évolution.
  const ordre = ["Fin", "Adhérence", "Robustesse", "Fait", "Avancement", "Terminée", "Évolution"];
  constater("Colonnes : Adhérence, Robustesse et Fait après Fin ; Avancement et Terminée ajoutées par défaut, sans doublon ; la tâche 23 est « terminée »", ordre.every((t, i) => titres.indexOf(t) === titres.indexOf("Fin") + i) && titres.filter((t) => t === "Avancement").length === 1 && avancement23.etat === "terminee", `${titres.slice(titres.indexOf("Fin"), titres.indexOf("Fin") + 7).join(" | ")} ; 23 : ${avancement23.texte}`);
  // Reste à faire #3 : à 1 600 px, Adhérence et Robustesse restent dans la partie visible de la revue.
  const bords = await edge.evaluate(`(() => { const g = ${sel("grille-revue")}.getBoundingClientRect(); const r = [...${sel("grille-revue")}.querySelectorAll('.gr-entete .gr-titre')].find((t) => t.textContent.trim() === "Robustesse").getBoundingClientRect(); return { grille: Math.round(g.right), robustesse: Math.round(r.right) }; })()`);
  constater("Largeur à 1 600 px : la colonne Robustesse tient dans la revue sans défilement", bords.robustesse <= bords.grille, JSON.stringify(bords));

  // A72 : « Fait » saisi à la souris (tâche 23) et au clavier (tâche 38, touche N).
  await edge.click(cellule("23", "cel-fait"));
  await sleep(300);
  await edge.evaluate(`${cellule("38", "cel-fait")}.focus()`);
  await edge.key("n");
  await sleep(300);
  const faits = [await valeurDe("23", "cel-fait"), await valeurDe("38", "cel-fait")];
  constater("A72 « Fait » saisi : Oui à la souris, Non au clavier", faits.join(",") === "oui,non", faits.join(","));

  // R-nouvelle-2mla : tâches 61 et 63 signalées « Nouvelle », leurs réponses barrées ; une réponse saisie ne fait pas bouger le bilan.
  const signalees = await edge.evaluate(`[...document.querySelectorAll('[data-essai="grille-revue"] .gr-ligne')].filter((l) => l.querySelector('[data-essai="nouvelle"]')).map((l) => l.dataset.cle).sort()`);
  constater("R-nouvelle-2mla : les tâches 61 et 63, absentes de Septembre 2026, sont signalées « Nouvelle », pas la 23", signalees.join(",") === "61,63", signalees.join(","));
  await onglet("Bilan");
  await edge.until("!!" + sel("nouvelles-ecartees"), 3000);
  const bilanAvant = { adherence: await tuile("taux-adherence"), robustesse: await tuile("taux-robustesse"), nouvelles: await edge.evaluate(`${sel("nouvelles-ecartees")}.dataset.valeur`), texte: await edge.evaluate(`${sel("nouvelles-ecartees")}.textContent`) };
  await onglet("Revue");
  await edge.until("!!" + cellule("63", "cel-adherence"), 3000);
  await edge.evaluate(`${cellule("63", "cel-adherence")}.focus()`);
  await edge.key("o");
  await sleep(300);
  const n63 = await edge.evaluate(`({ valeur: ${cellule("63", "cel-adherence")}.dataset.valeur, horsTaux: ${cellule("63", "cel-adherence")}.dataset.horsTaux })`);
  await onglet("Bilan");
  const bilanApres = { adherence: await tuile("taux-adherence"), robustesse: await tuile("taux-robustesse") };
  constater("R-nouvelle-2mla : « Oui » saisi sur la tâche nouvelle 63, barré ; le bilan dit 2 nouvelles écartées et ses taux ne bougent pas", n63.valeur === "oui" && n63.horsTaux === "true" && bilanAvant.nouvelles === "2" && /2\stâches nouvelles/.test(bilanAvant.texte) && bilanApres.adherence === bilanAvant.adherence && bilanApres.robustesse === bilanAvant.robustesse, `${JSON.stringify(n63)} ; ${JSON.stringify(bilanAvant)} → ${JSON.stringify(bilanApres)}`);
  await onglet("Revue");
  await edge.until("!!" + cellule("23", "cel-adherence"), 3000);

  // A70 : colonne « Fin réelle » ajoutée par le réglage ; la valeur de la tâche 23 est lue dans Octobre 2026 ; « Annuler » la retire.
  await edge.click(sel("reglage-colonnes-ouvrir"));
  await edge.until(`!!document.querySelector('[data-essai="reglage-colonnes"] li[data-colonne="finReel"]')`, 3000);
  await sleep(400);
  const offertes = await edge.evaluate(`[...document.querySelectorAll('[data-essai="reglage-colonnes"] li')].map((li) => li.dataset.colonne)`);
  await capture("E2MLA-reglage-colonnes.png");
  await edge.click(`document.querySelector('[data-essai="reglage-colonnes"] li[data-colonne="finReel"] [role="switch"]')`);
  await sleep(400);
  await edge.key("Escape");
  await sleep(400);
  const finReelle23 = await edge.evaluate(`${ligne("23")}.querySelector('[data-essai="cel-colonne"][data-colonne="finReel"]')?.textContent ?? null`);
  const titresAjout = await edge.evaluate(`[...${sel("grille-revue")}.querySelectorAll('.gr-entete .gr-titre')].map((t) => t.textContent.trim())`);
  const terminee23 = await edge.evaluate(`${ligne("23")}.querySelector('[data-essai="cel-colonne"][data-colonne="terminee"]')?.textContent ?? null`);
  constater("A70 colonne « Fin réelle » ajoutée après Terminée : 23/10/2026 pour la tâche 23, Terminée « Oui » ; les champs du planning sont offerts", finReelle23 === "23/10/2026" && titresAjout.indexOf("Fin réelle") === titresAjout.indexOf("Terminée") + 1 && terminee23 === "Oui" && offertes.slice(0, 2).join(",") === "avancement,terminee" && offertes.some((c) => c.startsWith("champ:")), `${finReelle23} ; Terminée ${terminee23} ; ${offertes.length} colonnes offertes`);
  await annulerMessage();
  constater("A70 « Annuler » retire la colonne ajoutée", !(await edge.evaluate(`[...${sel("grille-revue")}.querySelectorAll('.gr-entete .gr-titre')].some((t) => t.textContent.trim() === "Fin réelle")`)));

  // A69 : re-prévision de la fin de la tâche 23 saisie à la séance précédente ; la séance du 30/10/2026 se dit en retard.
  await edge.click(`${tous("seance")}.at(-1).querySelector('.dm-seance-corps')`);
  await edge.until(`!!${cellule("23", "cel-date")}`, 5000);
  await sleep(600);
  await poserDate(`${ligne("23")}.querySelectorAll('[data-essai="cel-date"]')[1]`, "2026-10-16");
  await sleep(400);
  // Le commentaire, repris comme « commentaire précédent », met la séance suivante en retard.
  await edge.click(cellule("23", "cel-commentaire"));
  await edge.send("Input.insertText", { text: "Fin re-prévue au 16/10" });
  await edge.key("Enter");
  await sleep(400);
  await edge.click(`${tous("seance")}.find((s) => s.textContent.includes("30/10/2026")).querySelector('.dm-seance-corps')`);
  await edge.until(`!!${cellule("23", "cel-fin")} && ${sel("2mla")}.querySelector('p')?.textContent.includes("30/10/2026")`, 5000);
  await sleep(600);
  await edge.mouse("mouseMoved", 5, 5);
  await sleep(300);
  const centreDebut = await edge.center(cellule("23", "cel-debut"));
  await edge.mouse("mouseMoved", centreDebut.x, centreDebut.y);
  const bulleDebut = await edge.until(`document.querySelector('.infobulle')?.textContent`, 3000);
  constater("A69 survol du début de la tâche 23 : l'infobulle donne sa seule date dans Septembre 2026", /^\d\d\/\d\d\/\d{4}$/.test(bulleDebut ?? ""), bulleDebut ?? "aucune infobulle");
  await edge.mouse("mouseMoved", 5, 5);
  await sleep(400);
  const centreFin = await edge.center(cellule("23", "cel-fin"));
  await edge.mouse("mouseMoved", centreFin.x, centreFin.y);
  const bulleFin = await edge.until(`document.querySelector('.infobulle')?.textContent === "09/10/2026" && "09/10/2026"`, 3000);
  constater("A69 survol de la fin de la tâche 23 : l'infobulle donne sa seule date dans Septembre 2026, 09/10/2026", bulleFin === "09/10/2026", await edge.evaluate(`document.querySelector('.infobulle')?.textContent ?? "aucune infobulle"`));
  await edge.screenshot(join(captures, "E2MLA-infobulle-fin.png"));
  await edge.mouse("mouseMoved", 5, 5);
  await sleep(300);

  // R-saisie : la séance du 30/10/2026 recalculée (sa séance précédente a changé) garde « Fait » et la réponse saisie sur la tâche nouvelle.
  await edge.until("!!" + sel("recalculer-seance"), 3000);
  await edge.click(sel("recalculer-seance"));
  await sleep(600);
  const apresRecalcul = [await valeurDe("23", "cel-fait"), await valeurDe("38", "cel-fait"), await valeurDe("63", "cel-adherence"), await edge.evaluate(`!!${sel("seance-en-retard")}`)];
  constater("R-saisie : après recalcul, « Fait » (Oui, Non) et la réponse de la tâche nouvelle restent ; la séance est à jour", apresRecalcul.join(",") === "oui,non,oui,false", apresRecalcul.join(","));
  await edge.click(sel("filtre-evolution-nouvelle"));
  await sleep(500);
  const nouvelles = await edge.evaluate(`[...document.querySelectorAll('[data-essai="grille-revue"] .gr-ligne')].map((l) => l.dataset.cle).sort()`);
  const compteNouvelles = await edge.evaluate(`${sel("filtre-evolution-nouvelle")}.querySelector('em').textContent`);
  constater("Filtre « Nouvelles » : deux lignes, les tâches 61 et 63", nouvelles.join(",") === "61,63" && compteNouvelles === "2", `${nouvelles.join(",")} (pastille ${compteNouvelles})`);
  await edge.click(sel("filtre-evolution-nouvelle"));
  await sleep(400);
  await edge.click(sel("supprimees-ouvrir"));
  await edge.until(`!!document.querySelector('[data-essai="supprimees"] li')`, 3000);
  await sleep(400);
  const supprimees = await edge.evaluate(`[...document.querySelectorAll('[data-essai="supprimees"] li')].map((li) => li.dataset.cle)`);
  constater("Tâches supprimées de la fenêtre listées à part, en lecture seule : 59 et 60", supprimees.join(",") === "59,60", supprimees.join(","));
  await edge.key("Escape");
  await sleep(400);
  // Survol à la vraie souris : la souris part d'ailleurs, puis s'arrête sur la cellule.
  await edge.mouse("mouseMoved", 5, 5);
  const centre = await edge.center(cellule("23", "cel-adherence"));
  await edge.mouse("mouseMoved", centre.x, centre.y);
  await edge.until(`!!document.querySelector('.infobulle .dm-jugement-table')`, 3000);
  await sleep(400);
  // Tableau de l'infobulle : en-tête des deux versions, puis une ligne par date jugée (D ou F, avant, après, écart et son ton).
  const bulle = await edge.evaluate(`(() => { const t = document.querySelector('.infobulle .dm-jugement-table'); if (!t) return null; return { entete: [...t.tHead.rows[0].cells].map((c) => c.textContent).join("|"), lignes: [...t.tBodies[0].rows].map((r) => [...r.cells].map((c) => c.textContent).join("|") + "|" + r.querySelector('.dm-ecart').classList[2]), notes: [...document.querySelectorAll('.infobulle .dm-jugement > span')].map((s) => s.textContent).join(" / ") }; })()`);
  constater("Survol de l'adhérence de la tâche 23 : tableau Septembre 2026 → Octobre 2026, F 09/10/2026 → 23/10/2026, +10 j en rouge, sans note pour la réponse proposée", bulle?.entete === "|Septembre 2026prévu|→|Octobre 2026réel|Écart" && bulle.lignes.length === 1 && /^F\|09\/10\/2026\|→\|23\/10\/2026\|\+10\sj\|defavorable$/.test(bulle.lignes[0]) && bulle.notes === "", JSON.stringify(bulle) ?? "aucune infobulle");
  await edge.screenshot(join(captures, "F-2mla-09-infobulle.png"));

  constater("Aucune erreur dans la page", edge.errors.length === 0, edge.errors.join(" | "));
} catch (e) {
  constater("Scénario interrompu", false, e.message);
  await edge.screenshot(join(captures, "F-2mla-erreur.png")).catch(() => {});
} finally {
  const passes = constats.filter((x) => x.ok).length;
  console.log(`\n${passes} constats sur ${constats.length}`);
  await edge.close();
  process.exitCode = passes === constats.length ? 0 : 1;
}

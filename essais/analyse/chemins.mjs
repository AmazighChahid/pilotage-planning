// Scénario Edge de l'écran Chemins (lot F) sur la page construite, étude d'exemple : rappel de la cible, changement de cible annulé, chemin et prédécesseurs d'une tâche, chaîne amont, fiche, côte à côte, évolution, sous-critiques, dates contraintes, prédécesseurs complets et cibles, logigramme (zoom, déplacement, clic), jalons, renvoi aux contrôles des liens de Qualité, export CSV, habillage clair.
//   node chemins.mjs [--atelier=<dossier de travail>] [--port=<port de débogage d'Edge>]
//   Par défaut : atelier %LOCALAPPDATA%\Temp\mplan-an-f, port 9372. Page lue : <atelier>\dist-analyse\analyse.html ; profil d'Edge, téléchargements et captures dans <atelier>\essai.
import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "../cdp.mjs";

const options = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => { const [cle, ...valeur] = a.slice(2).split("="); return [cle, valeur.join("=")]; }));
const racine = resolve(options.atelier ?? join(process.env.LOCALAPPDATA, "Temp", "mplan-an-f"));
const port = Number(options.port ?? 9372);
const atelier = join(racine, "essai");
const page = join(racine, "dist-analyse", "analyse.html");
const captures = join(atelier, "captures");
const telechargements = join(atelier, "telechargements-chemins");
// Captures jointes au rapport du lot : étude d'exemple seulement, aucune donnée réelle.
const rapport = resolve(import.meta.dirname, "..", "..", "analyseur", "plan", "rapports", "captures");
await mkdir(captures, { recursive: true });
await mkdir(rapport, { recursive: true });
await rm(join(atelier, "profil-chemins"), { recursive: true, force: true });
await rm(telechargements, { recursive: true, force: true });
await mkdir(telechargements, { recursive: true });

const edge = await launch({ port, width: 1600, height: 1000, profile: join(atelier, "profil-chemins") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const sel = (essai, extra = "") => `document.querySelector('[data-essai="${essai}"]${extra}')`;
const tous = (essai) => `[...document.querySelectorAll('[data-essai="${essai}"]')]`;
const texte = (expression) => edge.evaluate(`(${expression})?.textContent ?? ""`);
const capture = async (nom) => { await sleep(450); await edge.screenshot(join(captures, nom)); };
const onglet = async (libelle) => { await edge.click(`[...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(libelle)}))`); await sleep(450); };
const compte = (grille) => texte(`${sel(grille)}?.querySelector('[data-essai="grille-compte"]')`);
const lignes = (grille) => edge.evaluate(`${sel(grille)}?.querySelectorAll('.gr-ligne').length ?? 0`);
const cible = () => texte(sel("rappel-cible"));

try {
  await edge.downloads(telechargements);
  await edge.goto(pathToFileURL(page).href);
  await edge.until("!!" + sel("exemple"), 10000);
  await edge.click(sel("exemple"));
  await edge.until("!!" + sel("ecran-synthese"), 8000);
  await sleep(500);
  await edge.click(sel("rail-chemins"));
  await edge.until("!!" + sel("rappel-cible"), 8000);
  await sleep(600);

  // A28 : la cible de l'étude est rappelée avec sa fin et la longueur de son chemin.
  const rappel = await cible();
  const taches = Number(await edge.evaluate(`${sel("tuile-taches")}?.dataset.valeur`));
  constater("A28 cible rappelée avec sa fin et la longueur du chemin", /Fin de projet.*n° 58.*fin le \d\d\/\d\d\/\d{4}.*chemin de \d+\stâches/.test(rappel) && taches > 3, `${rappel} ; tuile ${taches}`);
  await capture("F-chemins-01.png");

  // A29 : une ligne par tâche du chemin, de la cible (rang 0) à l'origine.
  const premiere = await edge.evaluate(`${sel("chemin-m")}.querySelector('.gr-ligne[data-rang="0"]')?.dataset.cle`);
  constater("A29 chemin de M : une ligne par tâche, la cible en tête", (await compte("chemin-m")).startsWith(`${taches} ligne`) && premiere === "58", `${await compte("chemin-m")}, tête ${premiere}`);

  // A28 : changer de cible par la recherche, au clavier ; le message propose d'annuler, l'annulation rend la cible.
  await edge.click(`${sel("choix-cible")}.querySelector('input')`);
  await edge.send("Input.insertText", { text: "réception" });
  const proposees = await edge.until(`${tous("choix-tache-option")}.length`, 3000);
  await edge.key("ArrowDown");
  const choisie = await edge.evaluate(`document.querySelector('[data-essai="choix-tache-option"][aria-selected="true"]')?.dataset.cle`);
  await edge.key("Enter");
  await edge.until(`!${sel("calcul-chemin")} && !(${sel("rappel-cible")}?.textContent ?? "").includes("n° 58")`, 6000);
  await sleep(500);
  const autre = await cible();
  constater("A28 recherche par le nom, choix au clavier : la cible change", proposees > 0 && autre.includes(`n° ${choisie}`), `${proposees} proposées, ${autre}`);
  await capture("F-chemins-02-autre-cible.png");
  await edge.click(`[...document.querySelectorAll('.message-action')].find((b) => b.textContent === "Annuler")`);
  await edge.until(`(${sel("rappel-cible")}?.textContent ?? "").includes("n° 58")`, 6000);
  constater("A28 changement de cible annulé depuis le message", (await cible()).includes("Fin de projet"), await cible());
  await sleep(500);

  // A30 : une tâche du chemin montre ses prédécesseurs, pilotant d'abord ; sa chaîne amont se déplie ; sa fiche s'ouvre.
  await edge.click(`${sel("chemin-m")}.querySelector('.gr-ligne[data-rang="1"]')`);
  await edge.until("!!" + sel("predecesseurs-tache"), 3000);
  const cleChoisie = await edge.evaluate(`${sel("predecesseurs-tache")}.dataset.cle`);
  const preds = await edge.evaluate(`${tous("predecesseur")}.map((p) => p.classList.contains("pilotant") ? "P" : "s").join("")`);
  constater("A30 prédécesseurs de la tâche choisie, le pilotant d'abord", preds.startsWith("P"), `tâche ${cleChoisie} : ${preds}`);
  // La tâche de rang 1 a pour pilotant la tâche de rang 2, dont la chaîne amont remonte le chemin : rangs 3, 4…
  const attendus = Number((await edge.evaluate(`${sel("deplier-chaine")}?.textContent ?? ""`)).match(/\((\d+)\)/)?.[1] ?? 0);
  await edge.click(sel("deplier-chaine"));
  await sleep(600);
  const deplies = await edge.evaluate(`[...document.querySelectorAll('[data-essai="predecesseurs-tache"] .ch-chaine li')].map((li) => li.querySelector('button').textContent.trim())`);
  const amont = await edge.evaluate(`[...${sel("chemin-m")}.querySelectorAll('.gr-ligne')].filter((l) => Number(l.dataset.rang) >= 3).sort((a, b) => a.dataset.rang - b.dataset.rang).slice(0, 2).map((l) => l.dataset.cle)`);
  constater("A30 chaîne amont du pilotant dépliée : ses tâches de proche en proche, celles du chemin", attendus > 2 && deplies.length === attendus && deplies.every((t) => /^\d+ \S/.test(t)) && amont.length === 2 && amont.every((cle, i) => deplies[i].startsWith(`${cle} `)), `${deplies.length} sur ${attendus} : ${deplies.slice(0, 3).join(" ; ")}…`);
  await capture("F-chemins-03-predecesseurs.png");
  await edge.click(sel("ouvrir-fiche"));
  await edge.until("!!" + sel("fiche-tache"), 3000);
  constater("Fiche de la tâche ouverte depuis le chemin", (await edge.evaluate(`${sel("fiche-tache")}.dataset.cle`)) === cleChoisie);
  await edge.click(sel("fiche-fermer"));
  await sleep(500);

  // A31 : M et M-1 côte à côte.
  await edge.click(`[...document.querySelectorAll('[role="radio"]')].find((b) => b.textContent.includes("Côte à côte"))`);
  await sleep(600);
  constater("A31 chemins de M et de M-1 côte à côte", await edge.evaluate(`!!${sel("chemin-m")} && !!${sel("chemin-m1")}`), await compte("chemin-m1"));
  await capture("F-chemins-04-cote-a-cote.png");

  // Export CSV du chemin de M.
  await edge.click(`${sel("chemin-m")}.querySelector('[data-essai="grille-export"]')`);
  let csv = null;
  for (let i = 0; i < 40 && !csv; i++) { csv = (await readdir(telechargements)).find((n) => n.endsWith(".csv")); await sleep(150); }
  const contenu = csv ? await readFile(join(telechargements, csv), "utf8") : "";
  constater("Export CSV du chemin : une ligne par tâche, plus les titres", csv !== undefined && contenu.trim().split("\r\n").length === taches + 1, `${csv} : ${contenu.trim().split("\r\n").length} lignes`);

  // A34 : évolution.
  await onglet("Évolution");
  const verdict = await edge.evaluate(`${sel("verdict")}?.dataset.verdict`);
  const glissement = await edge.evaluate(`${sel("glissement-fin")}?.dataset.valeur`);
  constater("A34 évolution : verdict, bilan chiffré et glissement de la fin de la cible", ["evolue", "inchange"].includes(verdict) && glissement !== undefined && (await lignes("evolution")) > 0, `${verdict}, glissement ${glissement} j, ${await compte("evolution")}`);
  const types = await edge.evaluate(`${sel("evolution")}.querySelectorAll('.gr-pastille').length`);
  constater("A34 chaque tâche porte un type d'écart, filtrable", types > 0, `${types} types`);
  await capture("F-chemins-05-evolution.png");

  // A32 : sous-critiques, chaîne amont.
  await onglet("Sous-critiques");
  const nbSc = await lignes("sous-critiques");
  if (nbSc) {
    await edge.click(`${sel("sous-critiques")}.querySelector('.gr-ligne')`);
    await edge.until("!!" + sel("chaine-sous-critique"), 3000);
  }
  const marges = await edge.evaluate(`[...${sel("sous-critiques")}.querySelectorAll('.gr-ligne')].map((l) => parseFloat(l.querySelector('.gr-cellule').textContent.replace(/\\s/g, "").replace(",", ".")))`);
  constater("A32 sous-critiques classés par marge croissante, chaîne amont montrée", nbSc > 0 && marges.every((v, i) => i === 0 || v >= marges[i - 1]) && (await edge.evaluate(`!!${sel("chaine-sous-critique")}`)), `${nbSc} sous-critiques, marges ${marges.join(", ")}`);
  await capture("F-chemins-06-sous-critiques.png");

  // A33 : dates contraintes.
  await onglet("Dates contraintes");
  const contraintes = await edge.evaluate(`[...${sel("dates-contraintes")}.querySelectorAll('.gr-ligne')].map((l) => [...l.querySelectorAll('.gr-cellule')].map((c) => c.textContent.trim()))`);
  // Exemple : « Réception des ouvrages » (55), sur le chemin, tenue par sa date contrainte du 29/01/2027 (« Doit finir le »).
  const reception = contraintes.find((c) => c[1] === "55");
  constater("A33 dates contraintes : « Réception des ouvrages » (55), chemin de la cible, contrainte au 29/01/2027", reception?.[0] === "Chemin de la cible" && reception?.[2] === "Réception des ouvrages" && reception?.[5] === "29/01/2027", contraintes.map((c) => `${c[1]} ${c[2]} ${c[5]} (${c[0]})`).join(" ; "));

  // A35 : prédécesseurs complets ; une cible ajoutée à la liste, la matrice apparaît.
  await onglet("Prédécesseurs");
  const avant = await lignes("predecesseurs-complets");
  await edge.click(`${sel("ajouter-cible")}.querySelector('input')`);
  await edge.send("Input.insertText", { text: "réception" });
  await edge.until(`${tous("choix-tache-option")}.length`, 3000);
  await edge.click(`${tous("choix-tache-option")}[0]`);
  await edge.until(`${tous("cible-liste")}.length === 2`, 3000);
  await sleep(500);
  constater("A35 prédécesseurs complets de la cible, une cible ajoutée, matrice des liens entre cibles", avant > 0 && (await edge.evaluate(`!!${sel("matrice")}`)), `${avant} prédécesseurs ; ${await edge.evaluate(`${tous("cible-liste")}.length`)} cibles`);
  await capture("F-chemins-07-predecesseurs.png");

  // A36 : logigramme : nœuds par rang, lien pilotant marqué, zoom, déplacement, clic = fiche.
  await onglet("Logigramme");
  await edge.until(`${tous("noeud")}.length > 1`, 4000);
  await sleep(700);
  const noeuds = await edge.evaluate(`${tous("noeud")}.length`);
  const pilotants = await edge.evaluate(`${tous("arete-pilotante")}.length`);
  constater("A36 logigramme : la tâche et ses prédécesseurs, liens pilotants marqués", noeuds > 1 && pilotants > 0, `${noeuds} nœuds, ${pilotants} liens pilotants`);
  const zoom1 = await edge.evaluate(`${sel("logigramme")}.dataset.zoom`);
  await edge.click(sel("logi-zoomer"));
  await sleep(200);
  const zoom2 = await edge.evaluate(`${sel("logigramme")}.dataset.zoom`);
  const transforme = () => edge.evaluate(`${sel("logigramme")}.querySelector('svg > g').getAttribute('transform')`);
  const t1 = await transforme();
  const zone = await edge.center(sel("logigramme"));
  await edge.mouse("mouseMoved", zone.x - 300, zone.y + 200);
  await edge.mouse("mousePressed", zone.x - 300, zone.y + 200, { buttons: 1 });
  for (let i = 1; i <= 6; i++) await edge.mouse("mouseMoved", zone.x - 300 + i * 20, zone.y + 200 + i * 5, { buttons: 1 });
  await edge.mouse("mouseReleased", zone.x - 180, zone.y + 230);
  await sleep(200);
  const t2 = await transforme();
  constater("A36 zoom au bouton et déplacement à la souris", zoom2 > zoom1 && t1 !== t2, `zoom ${zoom1} → ${zoom2}`);
  await edge.click(sel("logi-ajuster"));
  await sleep(500);
  await capture("F-chemins-08-logigramme.png");
  const noeudClique = await edge.evaluate(`${tous("noeud")}[1].getAttribute("data-noeud")`);
  await edge.click(`${tous("noeud")}[1].querySelector('rect')`);
  await edge.until("!!" + sel("fiche-tache"), 3000);
  constater("A36 clic sur une tâche du logigramme : sa fiche s'ouvre", (await edge.evaluate(`${sel("fiche-tache")}?.dataset.cle`)) === noeudClique, noeudClique);
  await edge.click(sel("fiche-fermer"));
  await sleep(400);

  // A37 : jalons M / M-1.
  await onglet("Jalons");
  constater("A37 jalons du chemin en M et en M-1 avec leurs écarts", (await lignes("jalons")) > 0, await compte("jalons"));

  // Habillage clair : les vues principales capturées, jointes au rapport du lot.
  await edge.click(sel("habillage"));
  await sleep(1100);
  const habillage = await edge.evaluate(`document.documentElement.dataset.habillage`);
  for (const [libelle, nom] of [["Chemin", "chemin"], ["Évolution", "evolution"], ["Sous-critiques", "sous-critiques"], ["Logigramme", "logigramme"]]) {
    await onglet(libelle);
    await sleep(400);
    await edge.screenshot(join(rapport, `F-chemins-clair-${nom}.png`));
  }
  constater("Habillage clair : vues du chemin capturées", habillage === "clair", habillage);

  // Contrôles des liens : portés par l'écran Qualité, Chemins y renvoie.
  await edge.click(sel("vers-controles-liens"));
  const qualite = await edge.until(`!!${sel("ecran-qualite")} && !!${sel("onglet-liens")}`, 6000);
  await sleep(500);
  constater("Renvoi aux contrôles des liens : Qualité s'ouvre sur son onglet des liens", !!qualite);
  await capture("F-chemins-09-liens-qualite.png");

  constater("Aucune erreur dans la page", edge.errors.length === 0, edge.errors.join(" | "));
} catch (e) {
  constater("Scénario interrompu", false, e.message);
  await edge.screenshot(join(captures, "F-chemins-erreur.png")).catch(() => {});
} finally {
  const passes = constats.filter((c) => c.ok).length;
  console.log(`\n${passes} constats sur ${constats.length}`);
  await edge.close();
  process.exitCode = passes === constats.length ? 0 : 1;
}

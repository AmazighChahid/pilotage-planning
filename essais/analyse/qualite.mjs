// Scénario Edge du lot E (Synthèse, Qualité, Écarts, Rapport) sur la page construite, étude d'exemple : lire la synthèse, ouvrir un indicateur depuis son statut, voir ses tâches, ouvrir une fiche, contrôles des liens, registre filtré par statut depuis un compteur puis par pastille, exports CSV et Excel, décalages, seuil changé dans Paramètres (statut et score suivent), zone du rapport saisie puis annulée, PDF exporté, impression d'une page A4, habillage clair, largeurs de 1 000 à 1 600 px.
//   node qualite.mjs <dist-analyse\analyse.html> [dossier de travail] [port de débogage]
// Dossier de travail (profil d'Edge, téléchargements, fichiers fabriqués, captures) : par défaut %LOCALAPPDATA%\Temp\mplan-an-e\essai ; port 9374 par défaut ; tout.ps1 peut les détourner.
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { launch, sleep } from "../cdp.mjs";

const page = resolve(process.argv[2] ?? join(process.env.LOCALAPPDATA, "Temp", "mplan-an-e", "dist-analyse", "analyse.html"));
const atelier = resolve(process.argv[3] ?? join(process.env.LOCALAPPDATA, "Temp", "mplan-an-e", "essai"));
const port = Number(process.argv[4] ?? 9374);
const captures = join(atelier, "captures");
const telechargements = join(atelier, "telechargements");
await mkdir(captures, { recursive: true });
await rm(join(atelier, "profil-edge"), { recursive: true, force: true });
await rm(telechargements, { recursive: true, force: true });
await mkdir(telechargements, { recursive: true });
const jeu = resolve(import.meta.dirname, "..", "jeu-essai");
// Logos fabriqués pour l'essai : un SVG, un PNG de 4 x 2 pixels, et un « PNG » de 500 Ko, trop lourd pour un logo.
const logoSvg = join(atelier, "Logo projet.svg");
await writeFile(logoSvg, `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="120" viewBox="0 0 300 120"><rect width="300" height="120" rx="16" fill="#4B2882"/><text x="150" y="76" font-family="Arial" font-size="48" fill="#FBAE40" text-anchor="middle">PROJET</text></svg>`);
const logoPng = join(atelier, "Logo client.png");
{
  // PNG de 40 x 16 pixels d'une seule teinte : signature, en-tête, données compressées, fin.
  const morceau = (type, donnees) => { const corps = Buffer.concat([Buffer.from(type), donnees]); const longueur = Buffer.alloc(4); longueur.writeUInt32BE(donnees.length); const controle = Buffer.alloc(4); controle.writeUInt32BE(crc32(corps)); return Buffer.concat([longueur, corps, controle]); };
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(40, 0);
  entete.writeUInt32BE(16, 4);
  entete.set([8, 2, 0, 0, 0], 8);
  const ligne = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: 40 }, () => [0, 156, 188]).flat())]);
  await writeFile(logoPng, Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), morceau("IHDR", entete), morceau("IDAT", deflateSync(Buffer.concat(Array(16).fill(ligne)))), morceau("IEND", Buffer.alloc(0))]));
}
const logoLourd = join(atelier, "Logo lourd.png");
await writeFile(logoLourd, Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(500 * 1024)]));

const edge = await launch({ port, width: 1600, height: 1000, profile: join(atelier, "profil-edge") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const sel = (essai, extra = "") => `document.querySelector('[data-essai="${essai}"]${extra}')`;
const tous = (essai) => `[...document.querySelectorAll('[data-essai="${essai}"]')]`;
const texte = (expression) => edge.evaluate(`(${expression})?.textContent ?? ""`);
const capture = async (nom) => { await sleep(500); await edge.screenshot(join(captures, nom)); };
/** Va à un écran par le rail, et attend la fin de la transition de vue. */
const aller = async (ecran) => { await edge.click(sel(`rail-${ecran}`)); const la = await edge.until("!!" + sel(`ecran-${ecran}`)); await sleep(500); return !!la; };
/** Clique l'onglet dont le libellé commence par `libelle`, et attend sa fin d'entrée. */
const onglet = async (libelle) => { await edge.click(`[...document.querySelectorAll('[role="tab"]')].find((o) => o.textContent.trim().startsWith(${JSON.stringify(libelle)}))`); await sleep(600); };
const messages = () => edge.evaluate(`[...document.querySelectorAll('.message .message-texte')].map((m) => m.textContent).join(" | ")`);
/** Attend un fichier téléchargé nouveau, ou réécrit depuis `avant` (même nom), dont le nom finit par `fin` ; rend son nom et sa taille. */
async function telecharge(fin, avant, delai = 20000) {
  const limite = Date.now() + delai;
  while (Date.now() < limite) {
    for (const n of (await readdir(telechargements)).filter((n) => n.endsWith(fin))) {
      const { size: taille, mtimeMs } = await stat(join(telechargements, n));
      if (taille > 0 && mtimeMs !== avant.get(n)) return { nom: n, taille };
    }
    await sleep(150);
  }
  return null;
}
// Fichiers déjà là, avec leur date d'écriture : un export du même nom les remplace.
const presents = async () => new Map(await Promise.all((await readdir(telechargements)).map(async (n) => [n, (await stat(join(telechargements, n))).mtimeMs])));
/** État de la synthèse : score, classe, compteurs, statuts. */
const synthese = () => edge.evaluate(`({ score: Number(${sel("score")}?.dataset.valeur), classe: ${sel("score")}?.dataset.classe, compteurs: Object.fromEntries(${tous("compteurs")}.flatMap((c) => [...c.querySelectorAll('.tu')]).map((t) => [t.dataset.essai, Number(t.dataset.valeur)])), statuts: Object.fromEntries(${tous("statut-indicateur")}.map((s) => [s.dataset.cle, s.dataset.statut])) })`);
/** Largeurs essayées sur l'écran affiché : aucun défilement horizontal de la page ; une capture par largeur. */
async function largeurs(nom) {
  const vu = [];
  for (const l of [1000, 1280, 1600]) {
    await edge.send("Emulation.setDeviceMetricsOverride", { width: l, height: 860, deviceScaleFactor: 1, mobile: false });
    await sleep(600);
    const deborde = await edge.evaluate(`document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.pg-tete *')].some((e) => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1)`);
    vu.push(`${l} px ${deborde ? "déborde" : "tient"}`);
    await capture(`E-l-${nom}-${l}.png`);
  }
  await edge.send("Emulation.clearDeviceMetricsOverride");
  await sleep(400);
  return vu;
}

try {
  await edge.downloads(telechargements);
  await edge.goto(pathToFileURL(page).href);
  await edge.until("!!" + sel("exemple"), 10000);
  await edge.click(sel("exemple"));
  await edge.until("!!" + sel("ecran-synthese") + " && !!" + sel("score"), 10000);
  await sleep(1200);

  // Synthèse : score et classe, compteurs, statuts, historique, non mesurés.
  const s0 = await synthese();
  const nonMesures = await edge.evaluate(`[...document.querySelectorAll('[data-essai="non-mesures"] li')].map((l) => l.dataset.cle).join(",")`);
  const historique = await edge.evaluate(`({ lignes: Number(${sel("historique")}?.dataset.lignes), courante: !!document.querySelector('.sy-table tr.courante') })`);
  constater("A11 score animé et sa classe", s0.score >= 0 && s0.score <= 100 && ["bon", "acceptable", "insuffisant"].includes(s0.classe) && /\/ 100/.test(await texte(sel("score"))), `${s0.score} (${s0.classe}) ; ${(await texte(`${sel("score")}.querySelector('.sy-score-texte p')`))}`);
  constater("A12 six compteurs et les jalons glissés", ["compteur-tachesM1", "compteur-tachesM", "compteur-nouvelles", "compteur-supprimees", "compteur-glissees", "compteur-avancees", "compteur-jalons"].every((c) => Number.isFinite(s0.compteurs[c])), JSON.stringify(s0.compteurs));
  constater("A13 statuts des indicateurs : 24 lignes, valeur, seuil, statut, tendance", Object.keys(s0.statuts).length === 24 && Object.values(s0.statuts).some((v) => v !== "conforme"), Object.entries(s0.statuts).map(([c, v]) => `${c}=${v}`).join(" "));
  constater("A14 historique : une ligne par couple consécutif, le couple analysé marqué", historique.lignes === 1 && historique.courante, JSON.stringify(historique));
  constater("A15 points non mesurés dits avec leur raison (CPLI, SPI)", /cpli/.test(nonMesures) && /spi/.test(nonMesures) && /Non calculé/.test(await texte(sel("non-mesures"))), nonMesures);
  await capture("E-01-synthese.png");
  // Tuiles du planning M (GA-49) : tâches, jalons, alertes ; la tuile des alertes ouvre Qualité, où l'onglet compte les mêmes indicateurs hors seuil.
  const planningM = { taches: s0.compteurs["planning-taches"], jalons: s0.compteurs["planning-jalons"], alertes: s0.compteurs["planning-alertes"] };
  await edge.click(sel("planning-alertes"));
  await edge.until("!!" + sel("ecran-qualite") + " && !!" + sel("detail-indicateur"), 5000);
  await sleep(700);
  const horsSeuilQualite = Number(await edge.evaluate(`[...document.querySelectorAll('[role="tab"]')].find((o) => o.textContent.startsWith("Indicateurs"))?.querySelector('em')?.textContent ?? "0"`));
  const detailAlerte = await edge.evaluate(`${sel("detail-indicateur")}.dataset.cle`);
  constater("GA-49 tuiles du planning M : tâches, jalons, alertes ; « Alertes » ouvre Qualité sur un indicateur hors seuil", planningM.taches > s0.compteurs["compteur-tachesM"] && planningM.jalons > 0 && planningM.alertes > 0 && planningM.alertes === horsSeuilQualite && !!detailAlerte, `${JSON.stringify(planningM)} ; Qualité : ${horsSeuilQualite} hors seuil, ouvert sur ${detailAlerte}`);
  await aller("synthese");
  await sleep(600);
  await edge.click(sel("ouvrir-penalites"));
  const penalites = await edge.until(`${sel("penalites")}?.textContent`, 3000);
  constater("A11 détail des pénalités à la demande", /100 moins/.test(penalites ?? "") && (await edge.evaluate(`${tous("penalite")}.length`)) >= 0, (penalites ?? "").slice(0, 160));
  await capture("E-02-penalites.png");
  await edge.key("Escape");
  await sleep(300);

  // Un statut ouvre son indicateur dans Qualité : le premier hors seuil qui cite des tâches de M.
  const cible = Object.entries(s0.statuts).find(([c, v]) => (v === "alerte" || v === "vigilance") && !["supprimees", "variationTaches"].includes(c))?.[0];
  await edge.click(sel("statut-indicateur", `[data-cle="${cible}"]`));
  await edge.until("!!" + sel("ecran-qualite"), 5000);
  await sleep(800);
  const detail = await edge.evaluate(`({ cle: ${sel("detail-indicateur")}?.dataset.cle, choisie: document.querySelector('.ql-ligne.choisie')?.dataset.cle, seuil: ${sel("detail-seuil")}?.textContent, parametres: ${tous("parametre-seuil")}.map((p) => p.dataset.cle + "=" + p.dataset.valeur).join(","), aide: !!document.querySelector('.ql-aide') })`);
  constater("A13, A19 un statut ouvre son indicateur dans Qualité : référence, seuil des paramètres, aide de lecture", detail.cle === cible && detail.choisie === cible && !!detail.seuil && !!detail.parametres && detail.aide, JSON.stringify(detail));
  const familles = await edge.evaluate(`[...document.querySelectorAll('.ql-famille h3')].map((h) => h.textContent).join(", ")`);
  const lignesQualite = await edge.evaluate(`${tous("indicateur")}.length`);
  const cpli = await texte(sel("indicateur", '[data-cle="cpli"]'));
  constater("A16 à A18 indicateurs par famille, CPLI et SPI présents « non calculé »", lignesQualite === 24 && familles.split(", ").length === 8 && /Non calculé/.test(cpli), `${lignesQualite} indicateurs ; ${familles}`);
  const nbTaches = await edge.until(`${sel("taches-defaut")}?.querySelectorAll('.gr-ligne').length`, 4000);
  constater("A20 tâches en défaut de l'indicateur, en grille", nbTaches > 0, `${nbTaches} tâche(s) ; ${await texte(`document.querySelector('.ql-taches h3')`)}`);
  await capture("E-03-qualite-indicateur.png");
  const tache = await edge.evaluate(`${sel("taches-defaut")}.querySelector('.gr-ligne').dataset.cle`);
  await edge.click(`${sel("taches-defaut")}.querySelector('.gr-ligne')`);
  const fiche = await edge.until(`${sel("fiche-tache")}?.dataset.cle`, 3000);
  await sleep(500);
  constater("A20 une tâche en défaut ouvre sa fiche", fiche === tache, `${tache} → ${await texte(sel("fiche-nom"))}`);
  await capture("E-04-fiche.png");
  await edge.key("Escape");
  await edge.until("!" + sel("fiche-tache"), 3000);

  // Contrôles des liens : les quatre contrôles et leurs tâches.
  await onglet("Contrôles des liens");
  const controles = await edge.evaluate(`${tous("controle")}.map((c) => c.dataset.cle + "=" + c.dataset.compte).join(", ")`);
  const grilleControle = await edge.evaluate(`${sel("taches-controle")}?.querySelectorAll('.gr-ligne').length ?? 0`);
  constater("A20 contrôles des liens : quatre contrôles, tâches du contrôle choisi", controles.split(", ").length === 4 && grilleControle > 0, `${controles} ; ${grilleControle} ligne(s)`);
  await capture("E-05-controles-liens.png");

  // Un compteur ouvre le registre filtré ; filtre par pastille ; couleur de ligne.
  await aller("synthese");
  await edge.click(sel("compteur-glissees"));
  await edge.until("!!" + sel("ecran-ecarts") + " && !!" + sel("registre"), 5000);
  await sleep(800);
  const filtreGlisse = await edge.evaluate(`({ presse: ${sel("filtre-glissee")}?.getAttribute("aria-pressed"), compte: Number(${sel("filtre-glissee")}?.dataset.compte), affichees: Number(${sel("ecarts-compte")}?.dataset.affichees), tons: [...document.querySelectorAll('[data-essai="registre"] .gr-ligne')].map((l) => l.className.includes("ton-avertissement")).every(Boolean) })`);
  constater("A12, A25 un compteur ouvre le registre filtré : même nombre que la synthèse, lignes teintées", filtreGlisse.presse === "true" && filtreGlisse.affichees === s0.compteurs["compteur-glissees"] && filtreGlisse.compte === s0.compteurs["compteur-glissees"] && filtreGlisse.tons, JSON.stringify(filtreGlisse));
  await capture("E-06-registre-glissees.png");
  await edge.click(sel("filtre-glissee"));
  await edge.click(sel("filtre-nouvelle"));
  await edge.click(sel("filtre-supprimee"));
  await sleep(400);
  const filtre2 = await edge.evaluate(`Number(${sel("ecarts-compte")}.dataset.affichees)`);
  const colonnes = await edge.evaluate(`[...document.querySelectorAll('[data-essai="registre"] [role="columnheader"]')].map((c) => c.textContent).join(" | ")`);
  constater("A23, A25 filtre par pastilles : nouvelles et supprimées, 22 colonnes de l'existant", filtre2 === s0.compteurs["compteur-nouvelles"] + s0.compteurs["compteur-supprimees"] && colonnes.split(" | ").length === 22, `${filtre2} lignes ; ${colonnes}`);

  // Recherche, tri, fiche au clic.
  await edge.click(`${sel("registre")}.querySelector('.gr-recherche input')`);
  await edge.fill("montage");
  await sleep(500);
  const cherche = await edge.evaluate(`Number(${sel("ecarts-compte")}.dataset.affichees)`);
  await edge.fill("");
  await edge.click(sel("filtre-nouvelle"));
  await edge.click(sel("filtre-supprimee"));
  await edge.click(sel("filtre-glissee"));
  await sleep(300);
  await edge.click(sel("trier-retard"));
  await edge.click(sel("trier-retard"));
  await sleep(400);
  const retards = await edge.evaluate(`[...document.querySelectorAll('[data-essai="registre"] .gr-ligne')].map((l) => l.querySelectorAll('.gr-cellule')[16].textContent)`);
  const decroissant = retards.map((r) => Number(r.replace(/[^\d,-]/g, "").replace(",", "."))).every((v, i, t) => i === 0 || t[i - 1] >= v);
  constater("A25 recherche (filtre gardé) et tri décroissant du retard", cherche === 0 && decroissant, `« montage » parmi les nouvelles et supprimées : ${cherche} ; retards ${retards.join(" ")}`);
  await edge.click(`${sel("registre")}.querySelector('.gr-ligne')`);
  const ficheRegistre = await edge.until(`${sel("fiche-nom")}?.textContent`, 3000);
  constater("A23 une ligne du registre ouvre la fiche de la tâche", !!ficheRegistre, ficheRegistre ?? "");
  await edge.key("Escape");
  await edge.until("!" + sel("fiche-tache"), 3000);

  // Exports des lignes affichées : CSV et classeur Excel.
  const affichees = await edge.evaluate(`Number(${sel("ecarts-compte")}.dataset.affichees)`);
  let avant = await presents();
  await edge.click(sel("export-csv"));
  const csv = await telecharge(".csv", avant);
  const contenuCsv = csv ? await readFile(join(telechargements, csv.nom), "utf8") : "";
  const lignesCsv = contenuCsv.split("\r\n").filter(Boolean);
  constater("A25 export CSV des lignes affichées, en-tête et BOM", !!csv && lignesCsv.length === affichees + 1 && contenuCsv.startsWith("﻿N°;Tâche;Statut"), `${csv?.nom} : ${lignesCsv.length - 1} lignes pour ${affichees} affichées`);
  // Tri par nom de tâche, puis export : le CSV suit l'ordre affiché, différent de celui du planning (SA-81).
  await edge.click(sel("trier-nom"));
  await sleep(400);
  const ordreAffiche = await edge.evaluate(`[...document.querySelectorAll('[data-essai="registre"] .gr-ligne')].sort((a, b) => a.dataset.rang - b.dataset.rang).map((l) => l.dataset.cle)`);
  avant = await presents();
  await edge.click(sel("export-csv"));
  const csvTrie = await telecharge(".csv", avant);
  const ordreCsv = csvTrie ? (await readFile(join(telechargements, csvTrie.nom), "utf8")).split("\r\n").filter(Boolean).slice(1).map((l) => l.split(";")[0]) : [];
  const ordrePlanning = [...ordreCsv].sort((a, b) => Number(a) - Number(b));
  constater("SA-81 tri puis export : même ordre", ordreCsv.length === ordreAffiche.length && ordreCsv.join(",") === ordreAffiche.join(",") && ordreCsv.join(",") !== ordrePlanning.join(","), `affiché ${ordreAffiche.join(" ")} ; CSV ${ordreCsv.join(" ")}`);
  avant = await presents();
  await edge.click(sel("export-excel"));
  const xlsx = await telecharge(".xlsx", avant);
  const octets = xlsx ? await readFile(join(telechargements, xlsx.nom)) : Buffer.alloc(0);
  constater("A25 export Excel des lignes affichées (classeur reçu)", !!xlsx && octets.subarray(0, 2).toString() === "PK", `${xlsx?.nom}, ${xlsx?.taille} octets ; ${await messages()}`);
  await capture("E-07-registre-exports.png");

  // Onglets A26 et décalages A27.
  const comptesOnglets = await edge.evaluate(`[...document.querySelectorAll('[role="tab"]')].map((o) => o.textContent).join(" | ")`);
  await onglet("Nouvelles tâches");
  const nouvelles = await edge.evaluate(`${sel("table-nouvelles")}.querySelectorAll('.gr-ligne').length`);
  await onglet("Durée modifiée");
  const durees = await edge.evaluate(`${sel("table-durees")}.querySelectorAll('.gr-ligne').length`);
  await capture("E-08-durees.png");
  await onglet("Date contrainte modifiée");
  const contraintes = await edge.evaluate(`${sel("table-contraintes")}.querySelectorAll('.gr-ligne').length`);
  constater("A26 onglets Nouvelles tâches, Durée modifiée, Date contrainte modifiée", nouvelles > 0 && durees > 0 && contraintes > 0, `${nouvelles} / ${durees} / ${contraintes} ; ${comptesOnglets}`);
  await onglet("Décalages");
  const decalages = await edge.evaluate(`({ classes: ${tous("decalages")}.length ? [...document.querySelectorAll('[data-essai^="classe-"]')].map((t) => t.dataset.essai + "=" + t.dataset.valeur).join(",") : "", barres: ${sel("profondeur")}?.querySelectorAll('path').length ?? 0, branches: ${sel("branches")}?.querySelectorAll('path').length ?? 0 })`);
  constater("A27 décalages : classes, profondeur, branches du WBS", /classe-decalees=\d/.test(decalages.classes) && decalages.branches > 0, JSON.stringify(decalages));
  await capture("E-09-decalages.png");

  // Seuil changé dans Paramètres : le statut de l'indicateur et le score suivent.
  await aller("qualite");
  await edge.click(sel("indicateur", `[data-cle="${cible}"]`));
  await sleep(500);
  const parametre = await edge.evaluate(`${sel("parametre-seuil")}.dataset.cle`);
  await edge.click(sel("vers-parametres"));
  await edge.until("!!" + sel("ecran-parametres"), 5000);
  await sleep(600);
  const ancien = await edge.evaluate(`Number(${sel("parametre", `[data-cle="${parametre}"]`)}.dataset.valeur)`);
  // Un seuil maximal monte à 100 %, un seuil minimal descend à 0 : l'indicateur rentre dans son seuil.
  const nouveau = /bei|adherence|robustesse|liensFD/.test(cible) ? 0 : 100;
  await edge.click(`${sel("parametre", `[data-cle="${parametre}"]`)}.querySelector("input")`);
  await edge.fill(String(nouveau));
  await sleep(300);
  await edge.click(`document.querySelector('.pg-titres h1')`);
  await aller("synthese");
  await sleep(1200);
  const s1 = await synthese();
  constater("R-seuils seuil changé dans Paramètres : statut et score suivent", s1.statuts[cible] === "conforme" && s1.score > s0.score, `${parametre} ${ancien} → ${nouveau} ; ${cible} ${s0.statuts[cible]} → ${s1.statuts[cible]} ; score ${s0.score} → ${s1.score}`);
  await aller("qualite");
  await edge.click(sel("indicateur", `[data-cle="${cible}"]`));
  await sleep(500);
  const seuilAffiche = await texte(sel("detail-seuil"));
  constater("R-seuils le seuil affiché vient du paramètre", seuilAffiche.includes(String(nouveau)), seuilAffiche);
  await edge.click(sel("annuler"));
  await sleep(800);
  constater("R-seuils seuil rendu par Annuler : le statut revient", (await edge.evaluate(`${sel("indicateur", `[data-cle="${cible}"]`)}.dataset.statut`)) === s0.statuts[cible]);

  // Rapport : page A4, saisie d'une zone, annuler, PDF, impression.
  await aller("rapport");
  await edge.until("!!" + sel("feuille"), 5000);
  await sleep(600);
  const feuille = await edge.evaluate(`({ lignes: ${tous("ligne-rapport")}.length, tuiles: ${tous("tuile-rapport")}.map((t) => t.dataset.cle + ":" + (t.dataset.statut || "neutre")).join(","), largeur: Math.round(${sel("feuille")}.getBoundingClientRect().width), hauteur: Math.round(${sel("feuille")}.getBoundingClientRect().height), fond: getComputedStyle(${sel("feuille")}).backgroundColor, zones: document.querySelectorAll('.rp-feuille textarea').length, deborde: ${sel("feuille")}.scrollHeight > ${sel("feuille")}.clientHeight + 1 })`);
  constater("A64 page A4 portrait : dix-huit indicateurs, six tuiles, sept zones, rien ne déborde, page blanche", feuille.lignes === 18 && feuille.tuiles.split(",").length === 6 && feuille.zones === 7 && Math.abs(feuille.hauteur / feuille.largeur - 297 / 210) < 0.01 && !feuille.deborde && feuille.fond === "rgb(255, 255, 255)", JSON.stringify(feuille));
  await capture("E-10-rapport.png");
  const saisie = "Approvisionnement des équipements : fournisseur en retard de trois semaines.";
  await edge.click(sel("zone-risques"));
  await edge.send("Input.insertText", { text: saisie });
  await sleep(200);
  await edge.click(`document.querySelector('.rp-tete h1')`);
  await sleep(400);
  const garde = await edge.evaluate(`({ valeur: ${sel("zone-risques")}.value, sous: document.querySelector('.pg-titres p').textContent })`);
  const message = await messages();
  constater("A64 zone saisie sur place, gardée dans l'étude, dite avec de quoi annuler", garde.valeur === saisie && /1\szone remplie/.test(garde.sous) && /gardé dans l'étude/.test(message), `${JSON.stringify(garde.valeur)} ; ${garde.sous} ; ${message}`);
  await capture("E-11-rapport-saisi.png");
  await edge.click(`[...document.querySelectorAll('.message-action')].pop()`);
  await sleep(400);
  const annule = await edge.evaluate(`${sel("zone-risques")}.value`);
  constater("A64 saisie annulée d'un seul pas", annule === "", JSON.stringify(annule));
  await edge.click(sel("zone-decision1"));
  await edge.send("Input.insertText", { text: "Valider le report du jalon de réception." });
  await edge.click(sel("zone-actionsCorrectives"));
  await edge.send("Input.insertText", { text: "Relancer le fournisseur ; ouvrir une seconde équipe de montage." });
  await edge.click(`document.querySelector('.rp-tete h1')`);
  await sleep(300);

  // Logos de l'en-tête (SA-137) : SVG à gauche, image trop lourde refusée, PNG à droite, retrait annulé.
  const pose = (cote) => edge.evaluate(`${sel(`logo-${cote}`)}.dataset.pose === "true"`);
  await edge.files('[data-essai="champ-logo-gauche"]', [logoSvg]);
  const gauche = await edge.until(`${sel("logo-gauche")}.dataset.pose === "true" && ${sel("logo-gauche")}.querySelector('img')?.src.startsWith("data:image/svg+xml")`, 4000);
  await edge.files('[data-essai="champ-logo-droite"]', [logoLourd]);
  const refus = await edge.until(`[...document.querySelectorAll('.message .message-texte')].map((m) => m.textContent).find((t) => /trop lourde/.test(t))`, 4000);
  const refuseVide = !(await pose("droite"));
  await edge.files('[data-essai="champ-logo-droite"]', [logoPng]);
  const droite = await edge.until(`${sel("logo-droite")}.dataset.pose === "true"`, 4000);
  await capture("E-15-rapport-logos.png");
  await edge.click(sel("retirer-logo-droite"));
  await sleep(300);
  const retire = !(await pose("droite"));
  await edge.click(`[...document.querySelectorAll('.message-action')].pop()`);
  await sleep(400);
  const rendu = await pose("droite");
  constater("SA-137 logos : image déposée à gauche (SVG) et à droite (PNG), trop lourde refusée et dite, retrait annulé", !!gauche && !!refus && refuseVide && !!droite && retire && rendu, `${refus ?? "aucun refus dit"}`);

  avant = await presents();
  await edge.click(sel("exporter-pdf"));
  const pdf = await telecharge(".pdf", avant);
  const octetsPdf = pdf ? await readFile(join(telechargements, pdf.nom)) : Buffer.alloc(0);
  const pages = [...octetsPdf.toString("latin1").matchAll(/\/Type\s*\/Page[^s]/g)].length;
  // Une image à transparence s'écrit avec son masque (/SMask), lui aussi de sous-type Image.
  const images = [...octetsPdf.toString("latin1").matchAll(/\/Subtype\s*\/Image/g)].length - [...octetsPdf.toString("latin1").matchAll(/\/SMask\s+\d+/g)].length;
  constater("A65 PDF horodaté : une page A4, texte vectoriel, les deux logos", !!pdf && /^Rapport - .+ - \d{8}-\d{6}\.pdf$/.test(pdf.nom) && octetsPdf.subarray(0, 5).toString() === "%PDF-" && pages === 1 && /\/Font/.test(octetsPdf.toString("latin1")) && images === 2, `${pdf?.nom}, ${pdf?.taille} octets, ${pages} page(s), ${images} image(s)`);
  // Logo de droite retiré : son emplacement vide ne s'imprime pas.
  await edge.click(sel("retirer-logo-droite"));
  await sleep(300);
  // Impression : le document imprimé est saisi avant le cadre caché, puis imprimé en PDF par Edge au format de sa règle @page.
  await edge.evaluate(`(() => { const ajouter = document.body.append.bind(document.body); document.body.append = (...noeuds) => { for (const n of noeuds) if (n.dataset?.impression) { window.__impression = n.srcdoc; return; } ajouter(...noeuds); }; return true; })()`);
  await edge.click(sel("imprimer-rapport"));
  const srcdoc = await edge.until(`window.__impression`, 4000);
  const fichierImpression = join(atelier, "impression-rapport.html");
  await writeFile(fichierImpression, srcdoc ?? "");
  const imprime = await edge.evaluate(`(() => { const d = new DOMParser().parseFromString(window.__impression, "text/html"); return { zones: d.querySelectorAll('textarea').length, texte: d.querySelector('.rp-decision .rp-zone')?.textContent ?? "", logos: d.querySelectorAll('.rp-logo').length, images: d.querySelectorAll('.rp-logo > img').length, boutons: d.querySelectorAll('.rp-feuille button, .rp-feuille input').length }; })()`);
  await capture("E-12-rapport-pdf.png");
  // L'étude n'est pas enregistrée : quitter la page ouvrirait la confirmation du navigateur ; le document imprimé remplace celui de la page.
  await edge.evaluate(`(() => { const d = window.__impression; document.open(); document.write(d); document.close(); return true; })()`);
  await sleep(800);
  const { data } = await edge.send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true });
  const impression = Buffer.from(data, "base64");
  await writeFile(join(atelier, "impression-rapport.pdf"), impression);
  const pagesImpression = [...impression.toString("latin1").matchAll(/\/Type\s*\/Page[^s]/g)].length;
  const format = impression.toString("latin1").match(/\/MediaBox\s*\[([^\]]+)\]/)?.[1].trim() ?? "";
  constater("A65 impression : une feuille A4 portrait, saisies écrites en texte, logo posé imprimé, emplacement vide absent", pagesImpression === 1 && /^0 0 59[45]\.\d+ 841\.\d+$/.test(format) && imprime.zones === 0 && /report du jalon/.test(imprime.texte) && imprime.logos === 1 && imprime.images === 1 && imprime.boutons === 0, `${pagesImpression} page(s), ${format} ; ${JSON.stringify(imprime)}`);

  // Retour à l'application : l'étude d'exemple, habillage clair, largeurs.
  await edge.goto(pathToFileURL(page).href);
  // Le document imprimé reste « complete » jusqu'à ce que la page reparte : attendre l'accueil de la nouvelle page.
  if (!(await edge.until("!!" + sel("exemple"), 20000))) throw new Error("accueil absent après le retour à l'application");
  await sleep(500);
  await edge.click(sel("exemple"));
  if (!(await edge.until(`!!${sel("score")} && !!${sel("rail-synthese")}`, 20000))) throw new Error("étude d'exemple non rouverte");
  await sleep(800);
  const vues = [];
  for (const ecran of ["synthese", "qualite", "ecarts", "rapport"]) {
    await aller(ecran);
    vues.push(`${ecran} : ${(await largeurs(ecran)).join(", ")}`);
  }
  constater("Largeurs de 1 000 à 1 600 px : aucun défilement horizontal de la page", vues.every((v) => !v.includes("déborde")), vues.join(" · "));
  await edge.click(sel("habillage"));
  await edge.until(`document.documentElement.dataset.habillage === "clair"`, 4000);
  await sleep(600);
  const fondClair = await edge.evaluate(`getComputedStyle(${sel("feuille")}).backgroundColor`);
  await capture("E-13-rapport-clair.png");
  for (const ecran of ["synthese", "qualite", "ecarts"]) {
    await aller(ecran);
    await capture(`E-14-clair-${ecran}.png`);
  }
  constater("A64, A67 habillage clair : écrans lisibles, page du rapport blanche", fondClair === "rgb(255, 255, 255)", fondClair);

  // Historique sur deux couples : M.xer du jeu d'essai (date d'état 19/11/2026) entre comme troisième version ; M devient elle, M-1 l'ancien M (octobre).
  await aller("synthese");
  const valeursOctobre = await edge.evaluate(`({ score: Number(${sel("score")}.dataset.valeur), indicateurs: Object.fromEntries(${tous("statut-indicateur")}.filter((s) => s.dataset.valeur !== "").map((s) => [s.dataset.cle, Number(s.dataset.valeur)])) })`);
  await edge.files('[data-essai="champ-plannings"]', [join(jeu, "analyse", "M.xer")]);
  const troisVersions = await edge.until(`${tous("version")}.length === 3 && ${sel("menu-m")}?.dataset.version !== ""`, 30000);
  await sleep(800);
  await aller("synthese");
  await sleep(1200);
  const deuxCouples = await edge.evaluate(`({ lignes: Number(${sel("historique")}?.dataset.lignes), points: ${sel("courbe-historique")}?.querySelectorAll('.gq-point').length ?? 0, traces: ${sel("courbe-historique")}?.querySelectorAll('.gq-ligne').length ?? 0, courante: document.querySelector('.sy-table tr.courante td')?.textContent ?? "", m: ${sel("menu-m")}?.querySelector('b')?.textContent, m1: ${sel("menu-m1")}?.querySelector('b')?.textContent, precedentScore: ${sel("score")}.dataset.precedent, precedents: Object.fromEntries(${tous("statut-indicateur")}.filter((s) => s.dataset.precedent !== "").map((s) => [s.dataset.cle, Number(s.dataset.precedent)])), tendances: ${tous("statut-indicateur")}.filter((s) => s.querySelector('.tendance')).length })`);
  // Un point par couple où la série est mesurée : le score l'est toujours, un indicateur non mesuré sur un couple n'y a pas de point.
  constater("A14 troisième version : l'historique gagne une ligne, la courbe trace deux points (score et séries mesurées)", !!troisVersions && deuxCouples.lignes === 2 && deuxCouples.traces >= 1 && deuxCouples.points >= 2 && deuxCouples.points <= 2 * deuxCouples.traces && deuxCouples.points > deuxCouples.traces && /nov/.test(deuxCouples.courante), `M ${deuxCouples.m}, M-1 ${deuxCouples.m1} ; ${deuxCouples.lignes} lignes, ${deuxCouples.traces} séries, ${deuxCouples.points} points ; ligne marquée ${deuxCouples.courante}`);
  const comparees = Object.entries(deuxCouples.precedents);
  const justes = comparees.filter(([cle, v]) => Math.abs(v - valeursOctobre.indicateurs[cle]) < 1e-9);
  constater("A13, R-historique tendance des statuts contre le couple précédent (septembre / octobre)", Number(deuxCouples.precedentScore) === valeursOctobre.score && comparees.length >= 10 && justes.length === comparees.length && deuxCouples.tendances >= 10, `score précédent ${deuxCouples.precedentScore} (octobre ${valeursOctobre.score}) ; ${justes.length} valeurs précédentes sur ${comparees.length} égales à celles d'octobre ; ${deuxCouples.tendances} tendances tracées`);
  await capture("E-16-historique-deux-couples.png");
  // Historique : toutes les valeurs d'une ligne au tableau, retard des jalons compris ; courbe à l'unité des jours (SA-120).
  const entetes = await edge.evaluate(`[...document.querySelectorAll('[data-essai="table-historique"] th')].map((t) => t.textContent)`);
  await edge.click(`[...${sel("historique")}.querySelectorAll('button')].find((b) => b.textContent.trim() === "Jours")`);
  await sleep(700);
  const courbeJours = await edge.evaluate(`({ legende: ${sel("courbe-historique")}?.textContent ?? "", points: ${sel("courbe-historique")}?.querySelectorAll('.gq-point').length ?? 0 })`);
  constater("SA-120 historique : tableau de toutes les valeurs (retard moyen des jalons compris), courbe en jours", entetes.includes("Retard moyen des jalons glissés") && entetes.length >= 3 + 24 + 8 && /Retard moyen des jalons glissés/.test(courbeJours.legende) && courbeJours.points >= 1, `${entetes.length} colonnes ; courbe en jours : ${courbeJours.points} point(s)`);
  await capture("E-17-historique-jours.png");

  // Décalages : évolution d'un couple au suivant (ML-22 à ML-24) ; registre d'un M sans fin de référence (XER, SA-79).
  await aller("ecarts");
  const enteteReference = await edge.evaluate(`[...document.querySelectorAll('[data-essai="registre"] [role="columnheader"]')].map((c) => c.textContent).find((t) => t.startsWith("Retard / référence")) ?? ""`);
  const celluleReference = await edge.evaluate(`[...document.querySelectorAll('[data-essai="registre"] .gr-ligne')][0]?.querySelectorAll('.gr-cellule')[20]?.textContent ?? ""`);
  constater("SA-23, SA-79 M sans fin de référence (XER) : la colonne Retard / référence le dit", /non mesuré/.test(enteteReference) && celluleReference === "non mesuré : pas de référence dans ce planning", `${enteteReference} ; ${celluleReference}`);
  await onglet("Décalages");
  const evolution = await edge.evaluate(`({ couples: Number(${sel("evolution-decalages")}?.dataset.couples ?? 0), classes: ${sel("evolution-classes")}?.querySelectorAll('.gq-ligne').length ?? 0, pointsClasses: ${sel("evolution-classes")}?.querySelectorAll('.gq-point').length ?? 0, profondeur: ${sel("evolution-profondeur")}?.querySelectorAll('.gq-legende').length ?? 0, branches: !!${sel("evolution-branches")} })`);
  constater("ML-22 à ML-24 évolution des classes, de la profondeur et des branches d'un couple au suivant", evolution.couples === 2 && evolution.classes === 4 && evolution.pointsClasses === 8 && evolution.profondeur >= 1 && evolution.branches, JSON.stringify(evolution));
  await capture("E-18-evolution-decalages.png");

  // Sans version M : l'écran Rapport est vide et n'offre aucune sortie PDF (SA-44).
  await aller("plannings");
  for (let i = 0; i < 3; i++) {
    const avantRetrait = await edge.evaluate(`${tous("version")}.length`);
    await edge.click(`${tous("version")}[0].querySelector('[data-essai="retirer-version"]')`);
    await edge.until(`${tous("version")}.length === ${avantRetrait - 1}`, 4000);
    await sleep(400);
  }
  await aller("rapport");
  const sansM = await edge.evaluate(`({ vide: ${sel("ecran-vide")}?.dataset.manque ?? null, pdf: !!${sel("exporter-pdf")}, imprimer: !!${sel("imprimer-rapport")}, feuille: !!${sel("feuille")} })`);
  await edge.key("k", 2);
  await edge.until("!!" + sel("palette-commandes"), 3000);
  await sleep(300);
  await edge.send("Input.insertText", { text: "pdf" });
  await sleep(400);
  const commandesPdf = await edge.evaluate(`[...document.querySelectorAll('.cm-commande .cm-libelle')].map((c) => c.textContent).filter((t) => /rapport/i.test(t)).join(" | ")`);
  await edge.key("Escape");
  await sleep(300);
  constater("SA-44 sans version M : Rapport vide, ni bouton ni commande d'export PDF", sansM.vide === "m" && !sansM.pdf && !sansM.imprimer && !sansM.feuille && commandesPdf === "", `${JSON.stringify(sansM)} ; commandes « pdf » du rapport : ${commandesPdf || "aucune"}`);
  await capture("E-19-rapport-sans-m.png");
  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.join(" | "));
} catch (e) {
  constater("scénario mené à son terme", false, e.stack ?? String(e));
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

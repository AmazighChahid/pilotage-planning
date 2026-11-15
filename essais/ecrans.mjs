// Scénario Edge des écrans (lot 5) sur la page construite : accueil, exemple, plannings du document, dépôt d'un planning, assistant en trois étapes, éditeur, annuler / rétablir, exports, enregistrer et rouvrir, mise à jour, largeurs de 1 000 à 1 600 px, habillage sombre, à propos (version, licence, journal des versions).
//   node ecrans.mjs <dist\index.html> <dossier des captures>
// Seules les captures 05-*.png vont dans le dossier donné ; profil d'Edge, téléchargements et fichiers fabriqués restent dans l'atelier (%LOCALAPPDATA%\Temp\mplan-ecrans\essai).
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const [page, captures] = process.argv.slice(2).map((a) => resolve(a));
const jeu = resolve(import.meta.dirname, "jeu-essai");
const atelier = join(process.env.LOCALAPPDATA, "Temp", "mplan-ecrans", "essai");
const telechargements = join(atelier, "telechargements");
await mkdir(captures, { recursive: true });
await rm(join(atelier, "profil-edge"), { recursive: true, force: true });
await rm(telechargements, { recursive: true, force: true });
await mkdir(telechargements, { recursive: true });

// Tableau fabriqué pour l'essai de la correspondance des colonnes : aucune donnée réelle.
const tableau = join(atelier, "Essai tableau.csv");
await writeFile(tableau, "﻿Ref;Libellé;Date début;Date fin;% achevé;Niveau\nA1;Études préliminaires;05/01/2026;27/02/2026;100;1\nA2;Consultation;02/03/2026;30/04/2026;60;1\nA3;Travaux lot 1;04/05/2026;30/09/2026;10;1\nA4;Réception;01/10/2026;01/10/2026;0;1\n");

// Fichier abîmé : son extension promet un planning P6, son contenu n'en est pas un.
const abime = join(atelier, "Abime.xer");
await writeFile(abime, "Ceci n'est pas un planning.\n");

const edge = await launch({ port: 9355, width: 1600, height: 1000, profile: join(atelier, "profil-edge") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const sel = (essai, extra = "") => `document.querySelector('[data-essai="${essai}"]${extra}')`;
const texte = (expression) => edge.evaluate(`(${expression})?.textContent ?? ""`);
const capture = async (nom) => { await sleep(450); await edge.screenshot(join(captures, nom)); };
/** Clique l'élément de menu ouvert dont le libellé commence par `libelle`. */
const choisirMenu = (libelle) => edge.click(`[...document.querySelectorAll('.menu-element')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(libelle)}))`);
/** Attend un fichier téléchargé nouveau dont le nom finit par `fin` ; rend son nom et sa taille. */
async function telecharge(fin, avant, delai = 20000) {
  const limite = Date.now() + delai;
  while (Date.now() < limite) {
    const noms = (await readdir(telechargements)).filter((n) => n.endsWith(fin) && !avant.has(n));
    for (const n of noms) {
      const taille = (await stat(join(telechargements, n))).size;
      if (taille > 0) return { nom: n, taille };
    }
    await sleep(150);
  }
  return null;
}
const presents = async () => new Set(await readdir(telechargements));
const bilanDoc = () => edge.evaluate(`({ titre: document.querySelector('.ed-doc b')?.textContent ?? null, etat: ${sel("etat-enregistrement")}?.dataset.etat ?? null, barre: ${sel("barre-etat")}?.textContent ?? "" })`);
/** Largeurs essayées sur l'écran affiché : aucun défilement horizontal, rien de la barre du haut ni de la barre d'état hors de la fenêtre ; une capture par largeur. */
async function largeurs(nom) {
  const vu = [];
  for (const l of [1000, 1280, 1600]) {
    await edge.send("Emulation.setDeviceMetricsOverride", { width: l, height: 860, deviceScaleFactor: 1, mobile: false });
    await sleep(600);
    const deborde = await edge.evaluate(`document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.ec-barre *, .ed-etat *, .as-pied *')].some((e) => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1)`);
    vu.push(`${l} px ${deborde ? "déborde" : "tient"}`);
    await capture(`05-l-${nom}-${l}.png`);
  }
  await edge.send("Emulation.clearDeviceMetricsOverride");
  await sleep(400);
  constater(`largeurs 1 000, 1 280, 1 600 px : ${nom} sans défilement horizontal`, vu.every((v) => v.endsWith("tient")), vu.join(", "));
}
/** Éléments de chaque sous-projet, lus dans la fenêtre des plannings du document. */
const elementsDoc = () => edge.evaluate(`[...document.querySelectorAll('[data-essai="source"]')].map((l) => l.dataset.source + "=" + l.dataset.elements).join(" ")`);
const sousProjets = (n) => `/${n}\u00a0sous-projets?/.test(document.querySelector('[data-essai="barre-etat"]')?.textContent ?? "")`;

// Tableau fabriqué pour la correspondance corrigée à la main (F07) et le mode indicateur (F09) : aucune donnée réelle. « Avancement » est sur 1, « Fin prévue » est une autre colonne de dates, « Retenu » un indicateur.
const colonnes = join(atelier, "Essai colonnes.csv");
await writeFile(colonnes, "﻿N°;Tâche;Début;Fin;Fin prévue;Avancement;Retenu\n10;Cadrage;05/01/2026;30/01/2026;13/02/2026;1;oui\n11;Études;02/02/2026;27/03/2026;17/04/2026;0,5;non\n12;Consultation;30/03/2026;29/05/2026;12/06/2026;0,25;oui\n13;Travaux;01/06/2026;30/10/2026;27/11/2026;0;non\n14;Essais;02/11/2026;27/11/2026;18/12/2026;0;oui\n15;Réception;30/11/2026;30/11/2026;30/11/2026;0;non\n");

/** Choisit `option` dans la liste de libellé `libelle`, sous l'élément désigné par le sélecteur CSS `racine`. */
async function choisirListe(racine, libelle, option) {
  await edge.click(`[...document.querySelectorAll(${JSON.stringify(racine + " .champ")})].find((c) => c.querySelector('.champ-libelle')?.textContent.trim() === ${JSON.stringify(libelle)})?.querySelector('button.liste-declencheur')`);
  await edge.until(`!!document.querySelector('.liste-options [role="option"]')`);
  await sleep(250);
  await edge.click(`[...document.querySelectorAll('.liste-options [role="option"]')].find((o) => o.querySelector('.option-texte > span')?.textContent.trim() === ${JSON.stringify(option)})`);
  await edge.until(`!document.querySelector('.liste-options')`);
  await sleep(300);
}
/** Lignes du CSV des éléments téléchargé : un objet par ligne, par titre de colonne. */
async function lignesCsv(nom) {
  const brut = (await readFile(join(telechargements, nom), "utf8")).replace(/^﻿/, "").trim().split(/\r?\n/).map((l) => l.split(";"));
  return brut.slice(1).map((l) => Object.fromEntries(brut[0].map((t, i) => [t, l[i]])));
}
/** Exporte le CSV des éléments du document ouvert et le relit. */
async function exporterCsv() {
  // Le navigateur sans tête réécrit un téléchargement de même nom : les CSV d'avant sont d'abord retirés de l'atelier.
  for (const n of await readdir(telechargements)) if (n.endsWith(".csv")) await rm(join(telechargements, n));
  const deja = await presents();
  await edge.click(sel("exporter"));
  await edge.until(`document.querySelector('.menu-element')`);
  await choisirMenu("CSV des phases et jalons");
  const f = await telecharge(".csv", deja);
  await edge.until(`!document.querySelector('[data-essai="exporter"]').disabled`, 10000);
  return f ? lignesCsv(f.nom) : [];
}
/** Texte de l'intervalle des dates de la carte d'un planning reçu (« du … au … »). */
const intervalle = (racine) => edge.evaluate(`[...document.querySelectorAll(${JSON.stringify(racine + ' [data-essai="planning-recu"]')})].at(-1)?.querySelector('.as-chiffres span:last-child')?.textContent ?? ""`);
/** Ouvre la fenêtre « Plannings du document » par le menu Document. */
async function fenetrePlannings() {
  await edge.click(sel("menu-document"));
  await choisirMenu("Plannings du document");
  await edge.until("!!" + sel("plannings-document"));
  await sleep(500);
}
/** Depuis l'éditeur, revient à l'accueil et donne les plannings : l'assistant s'ouvre et les lit. */
async function nouveauDepuisAccueil(fichiers) {
  await edge.click(`document.querySelector('.ed-accueil')`);
  await edge.until("!!" + sel("nouveau"));
  await sleep(600);
  await edge.files('[data-essai="champ-plannings"]', fichiers);
  await edge.until(`[...document.querySelectorAll('[data-essai="planning-recu"]')].filter((c) => c.dataset.etat === "lu").length === ${fichiers.length}`, 20000);
  await sleep(400);
}
async function allerAuxReglages() {
  await edge.click(sel("suivant"));
  await edge.until(`document.querySelectorAll('.as-gabarit svg.scene').length >= 8`, 15000);
  await edge.click(sel("suivant"));
  await edge.until("!!" + sel("comptes"));
  await sleep(500);
}
async function creerEtAttendre() {
  await edge.click(sel("creer"));
  await edge.until(`!!document.querySelector('[data-essai="editeur"]')`, 15000);
  await sleep(900);
}
const barreEtat = () => texte(sel("barre-etat"));


try {
  await edge.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] }).catch((e) => console.log("permissions du presse-papiers non accordées :", e.message));
  await edge.downloads(telechargements);
  await edge.goto(pathToFileURL(page).href);
  // Sans tête, la fenêtre d'enregistrement du système ne se manipule pas : l'enregistrement passe par le téléchargement.
  await edge.evaluate(`window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined; true`);
  constater("accueil affiché", !!(await edge.until("!!" + sel("nouveau"), 10000)));
  await capture("05-01-accueil.png");

  // Exemple
  await edge.click(sel("exemple"));
  const exemple = await edge.until(`document.querySelector('[data-essai="editeur"]') && document.querySelector('.ed-centre svg [data-id]') ? true : false`, 15000);
  let b = await bilanDoc();
  constater("exemple ouvert dans l'éditeur, page dessinée", !!exemple && b.titre === "Planning directeur — rang 0", JSON.stringify(b.titre));
  constater("barre d'état : bilan, mise à jour, zoom", /tâches lues/.test(b.barre) && /Mise à jour du/.test(b.barre) && /4 sous-projets/.test(b.barre), b.barre.slice(0, 160));
  await capture("05-02-exemple.png");
  await edge.click(sel("panneau-proprietes"));
  constater("panneau de droite ouvert", !!(await edge.until("!!" + sel("panneau-droit", '[data-panneau="proprietes"]'))));
  await capture("05-03-panneau-droit.png");
  await edge.click(sel("panneau-proprietes"));
  // Panneau d'affectation : plein écran (sous la barre du haut), un tiers, masqué puis rouvert depuis la barre d'outils.
  await edge.click(`[...document.querySelectorAll('.ed-gauche button')].find((b) => b.textContent.trim() === "Plein écran")`);
  const plein = await edge.until(`getComputedStyle(document.querySelector('.ed-centre')).display === "none" && !document.querySelector('.ed-outils') && document.querySelector('.ed-gauche').getBoundingClientRect().width > innerWidth - 4`, 4000);
  constater("affectation en plein écran : tout l'écran sous la barre du haut", !!plein);
  await capture("05-03b-affectation-plein.png");
  await edge.click(`[...document.querySelectorAll('.ed-gauche button')].find((b) => b.textContent.trim() === "Volet")`);
  const tiers = await edge.until(`Math.abs(document.querySelector('.ed-gauche').getBoundingClientRect().width - innerWidth / 3) < 4 && !!document.querySelector('.ed-outils')`, 4000);
  await edge.click(sel("panneau-affectation"));
  const masque = await edge.until(`!document.querySelector('.ed-gauche')`, 4000);
  await capture("05-03c-affectation-masquee.png");
  await edge.click(sel("panneau-affectation"));
  const rouvert = await edge.until(`!!document.querySelector('.ed-gauche')`, 4000);
  constater("affectation : un tiers, masquée, rouverte par la barre d'outils",!!tiers && !!masque && !!rouvert);

  // Plannings du document (F08, F09) : sélection d'un sous-projet changée puis annulée, sous-projet retiré puis rendu, Test.xml ajouté.
  await edge.click(sel("menu-document"));
  await choisirMenu("Plannings du document");
  constater("fenêtre « Plannings du document » : quatre sous-projets", !!(await edge.until(`document.querySelectorAll('[data-essai="source"]').length === 4`)));
  const avantSel = await elementsDoc();
  await edge.click(`document.querySelector('[data-essai="source"][data-source="s2"] [data-essai="selection-source"]')`);
  await edge.until(`!!document.querySelector('[data-essai="effet-selection"]')`);
  // Le volet de la sélection s'ouvre en glissant : le clic attend qu'il soit posé.
  await sleep(600);
  await edge.click(`[...document.querySelectorAll('.pd-selection .segmente button')].find((b) => b.textContent.trim() === "Toutes")`);
  await sleep(400);
  const effetTexte = await texte(sel("effet-selection"));
  await capture("05-21-plannings-selection.png");
  await edge.click(sel("appliquer-selection"));
  await sleep(500);
  const apresSel = await elementsDoc();
  await edge.click(sel("annuler-geste"));
  await sleep(500);
  const annuleSel = await elementsDoc();
  constater("sélection d'un sous-projet : effet dit avant, éléments changés, annuler les rend", /créés/.test(effetTexte) && /restent|reste/.test(effetTexte) && apresSel !== avantSel && annuleSel === avantSel, `${avantSel} → ${apresSel} → ${annuleSel}`);
  await edge.click(`document.querySelector('[data-essai="source"][data-source="s4"] [data-essai="retirer-source"]')`);
  const trois = await edge.until(`document.querySelectorAll('[data-essai="source"]').length === 3 && ${sousProjets(3)}`, 5000);
  await edge.click(sel("annuler-geste"));
  const quatre = await edge.until(`document.querySelectorAll('[data-essai="source"]').length === 4 && ${sousProjets(4)}`, 5000);
  constater("retirer un sous-projet, puis annuler", !!trois && !!quatre);
  await edge.files('[data-essai="champ-plannings-document"]', [join(jeu, "Test.xml")]);
  await edge.until(`!!document.querySelector('[data-essai="ajout-plannings"] [data-essai="planning-recu"][data-etat="lu"]')`, 15000);
  const propose = await texte(sel("selection-proposee"));
  await capture("05-22-plannings-ajout.png");
  await edge.click(sel("ajouter-au-document"));
  const cinq = await edge.until(`document.querySelectorAll('[data-essai="source"]').length === 5 && ${sousProjets(5)}`, 8000);
  const elementsXml = await edge.evaluate(`document.querySelectorAll('[data-essai="source"]')[4]?.dataset.elements ?? "0"`);
  constater("ajouter Test.xml à l'exemple : cinq sous-projets, éléments créés", !!cinq && Number(elementsXml) > 0, `${propose} · ${elementsXml} éléments`);
  await capture("05-23-plannings-cinq.png");
  await edge.click(sel("fermer-plannings"));
  await sleep(500);

  // Panneau de format : un seul en-tête (celui du panneau), sa fermeture marche.
  const barre = await edge.center(`document.querySelector('.ed-centre svg [data-role="item"]')`);
  await edge.clickAt(barre.x, barre.y);
  const format = await edge.until(`!!document.querySelector('[data-panneau="format"]')`, 5000);
  await sleep(500);
  const enTetes = await edge.evaluate(`({ cadre: document.querySelectorAll('[data-panneau="format"] .ed-droite-tete').length, fermer: document.querySelectorAll('[data-panneau="format"] button[aria-label="Fermer le panneau"]').length })`);
  await capture("05-24-format-un-en-tete.png");
  await edge.click(`document.querySelector('[data-panneau="format"] button[aria-label="Fermer le panneau"]')`);
  const ferme = await edge.until(`!document.querySelector('[data-panneau="format"]')`, 5000);
  constater("panneau de format : un seul en-tête, sa croix le ferme", !!format && enTetes.cadre === 0 && enTetes.fermer === 1 && !!ferme, JSON.stringify(enTetes));
  await largeurs("editeur");
  await sleep(400);
  await edge.click(`document.querySelector('.ed-accueil')`);
  constater("retour à l'accueil", !!(await edge.until("!!" + sel("nouveau"))));
  await largeurs("accueil");
  // La transition de vue achevée, la page reçoit le glisser.
  await sleep(600);

  // Dépôt de Test.mpp sur la page : un vrai glisser-déposer de fichier.
  const mpp = join(jeu, "Test.mpp");
  const donnees = { items: [], files: [mpp], dragOperationsMask: 1 };
  await edge.send("Input.dispatchDragEvent", { type: "dragEnter", x: 800, y: 500, data: donnees });
  await edge.send("Input.dispatchDragEvent", { type: "dragOver", x: 800, y: 500, data: donnees });
  constater("voile du dépôt affiché pendant le glisser", !!(await edge.until("!!" + sel("voile-depot"), 3000)));
  await capture("05-04-depot.png");
  await edge.send("Input.dispatchDragEvent", { type: "drop", x: 800, y: 500, data: donnees });
  const lu = await edge.until("!!" + sel("planning-recu", '[data-etat="lu"]'), 20000);
  constater("dépôt de Test.mpp : assistant ouvert, planning lu", !!lu, await texte(sel("planning-recu")));
  await capture("05-05-plannings.png");

  // Un tableau CSV : correspondance des colonnes proposée, aperçu des premières lignes, puis retiré.
  await edge.files('[data-essai="champ-assistant"]', [tableau]);
  const corr = await edge.until(`[...document.querySelectorAll('[data-essai="planning-recu"]')].length === 2 && document.querySelector('[data-essai="correspondance"]') && [...document.querySelectorAll('[data-essai="planning-recu"]')][1].dataset.etat === "lu"`, 15000);
  const entetes = await edge.evaluate(`[...document.querySelectorAll('.as-table th.retenue small')].map((s) => s.textContent).join(", ")`);
  constater("tableau CSV : correspondance proposée et lue", !!corr, entetes);
  await capture("05-06-correspondance.png");
  await edge.click(`[...document.querySelectorAll('[data-essai="planning-recu"]')][1].querySelector('button[aria-label^="Retirer"]')`);
  await edge.until(`document.querySelectorAll('[data-essai="planning-recu"]').length === 1`);
  // Une lecture refusée s'affiche à sa place, avec son message.
  await edge.files('[data-essai="champ-assistant"]', [abime]);
  const refus = await edge.until(`document.querySelector('[data-essai="planning-recu"][data-etat="refuse"] .encart-erreur')?.textContent ?? ""`, 15000);
  constater("lecture refusée : message à sa place", !!refus, refus);
  await capture("05-06b-refus.png");
  await edge.click(`document.querySelector('[data-essai="planning-recu"][data-etat="refuse"] button[aria-label^="Retirer"]')`);
  await edge.until(`document.querySelectorAll('[data-essai="planning-recu"]').length === 1`);

  // Étape 2 : galerie des gabarits avec aperçus réels.
  await edge.click(sel("suivant"));
  const apercus = await edge.until(`document.querySelectorAll('.as-gabarit svg.scene').length >= 8 ? document.querySelectorAll('.as-gabarit svg.scene').length : 0`, 15000);
  constater("gabarits : un aperçu réel par gabarit", apercus >= 8, `${apercus} aperçus`);
  await capture("05-07-gabarits.png");

  // Étape 3 : réglages ; le nombre de tâches retenues suit le mode de sélection.
  await edge.click(sel("suivant"));
  await edge.until("!!" + sel("comptes"));
  const avant = await texte(`document.querySelector('[data-essai="comptes"] tbody')`);
  await edge.click(`[...document.querySelectorAll('.segmente button')].find((b) => b.textContent.trim() === "Toutes")`);
  await sleep(300);
  const toutes = await texte(`document.querySelector('[data-essai="comptes"] tbody')`);
  await edge.click(`[...document.querySelectorAll('.segmente button')].find((b) => b.textContent.trim() === "Filtre")`);
  constater("sélection : comptes recalculés, constructeur de filtre", avant !== toutes && !!(await edge.until("!!" + sel("conditions"))), `${avant} → ${toutes}`);
  await capture("05-08-reglages-filtre.png");
  await edge.click(`[...document.querySelectorAll('.segmente button')].find((b) => b.textContent.trim() === "Niveau")`);
  await sleep(300);
  await capture("05-09-reglages.png");

  // Créer → éditeur.
  await edge.click(sel("creer"));
  const cree = await edge.until(`document.querySelector('[data-essai="editeur"]') && document.querySelector('.ed-centre svg [data-id]') ? true : false`, 15000);
  b = await bilanDoc();
  constater("« Créer » ouvre l'éditeur sur le document créé", !!cree && /1 sous-projet/.test(b.barre), `${b.titre} · ${b.etat}`);
  await capture("05-10-editeur-cree.png");

  // Annuler / rétablir, sur un renommage du document.
  const titreCree = b.titre;
  await edge.click(sel("menu-document"));
  await choisirMenu("Renommer le document");
  await edge.until("!!" + sel("valider-nom"));
  await edge.fill("Master essai lot 5");
  await edge.click(sel("valider-nom"));
  await sleep(400);
  b = await bilanDoc();
  const renomme = b.titre === "Master essai lot 5" && b.etat === "modifie";
  await edge.click(sel("annuler"));
  await sleep(250);
  const annule = (await bilanDoc()).titre === titreCree;
  await edge.click(sel("retablir"));
  await sleep(250);
  b = await bilanDoc();
  constater("annuler puis rétablir le renommage", renomme && annule && b.titre === "Master essai lot 5", `${titreCree} → ${b.titre}`);

  // Exports : chaque fichier est non vide.
  const exports = [["PNG", ".png"], ["JPG", ".jpg"], ["SVG", ".svg"], ["PDF vectoriel", ".pdf"], ["PowerPoint", ".pptx"], ["Excel sur trame de Gantt", ".xlsx"], ["CSV des phases et jalons", ".csv"]];
  for (const [libelle, extension] of exports) {
    const deja = await presents();
    await edge.click(sel("exporter"));
    await edge.until(`document.querySelector('.menu-element')`);
    await choisirMenu(libelle);
    const f = await telecharge(extension, deja, 30000);
    constater(`export ${libelle}`, !!f, f ? `${f.nom}, ${f.taille} octets` : "aucun fichier");
    await edge.until(`!document.querySelector('[data-essai="exporter"]').disabled`, 30000);
  }
  await edge.click(sel("exporter"));
  await edge.until(`document.querySelector('.menu-element')`);
  await capture("05-11-menu-exporter.png");
  await choisirMenu("Copier l'image");
  const copie = await edge.until(`[...document.querySelectorAll('.message')].some((m) => /presse-papiers/.test(m.textContent)) && [...document.querySelectorAll('.message')].map((m) => m.textContent).join(" | ")`, 15000);
  const presse = await edge.evaluate(`navigator.clipboard.read().then((l) => l.flatMap((i) => i.types).join(","), (e) => "lecture refusée : " + e.message)`);
  constater("copier l'image : message et presse-papiers", !!copie && /image\/png/.test(presse), `${copie} · ${presse}`);
  await edge.click(sel("exporter"));
  await edge.until(`document.querySelector('.menu-element')`);
  await choisirMenu("Imprimer");
  const impression = await edge.until(`[...document.querySelectorAll('.message')].some((m) => /Impression ouverte/.test(m.textContent))`, 10000);
  constater("imprimer : impression ouverte et dite", !!impression);
  let deja = await presents();
  await edge.click(sel("exporter"));
  await edge.until(`document.querySelector('.menu-element')`);
  await choisirMenu("Copie anonymisée");
  const anonyme = await telecharge("(anonymisé).masterplan", deja);
  constater("copie anonymisée du document", !!anonyme && (await bilanDoc()).titre === "Master essai lot 5", anonyme ? `${anonyme.nom}, ${anonyme.taille} octets` : "aucun fichier");
  await capture("05-12-messages-exports.png");

  // Enregistrer, puis rouvrir le .masterplan depuis l'accueil.
  deja = await presents();
  await edge.click(sel("enregistrer"));
  const enregistre = await telecharge(".masterplan", deja);
  await edge.until(`${sel("etat-enregistrement")}?.dataset.etat === "propre"`);
  b = await bilanDoc();
  constater("enregistrer : fichier .masterplan, état « Enregistré »", !!enregistre && b.etat === "propre", enregistre ? `${enregistre.nom}, ${enregistre.taille} octets` : "aucun fichier");
  await capture("05-13-enregistre.png");
  await edge.click(`document.querySelector('.ed-accueil')`);
  await edge.until("!!" + sel("recent"));
  const recents = await edge.evaluate(`[...document.querySelectorAll('[data-essai="recent"] b')].map((b) => b.textContent).join(" | ")`);
  constater("récents : le document enregistré y figure", recents.includes("Master essai lot 5"), recents);
  await capture("05-14-accueil-recents.png");
  await edge.files('[data-essai="champ-ouvrir"]', [join(telechargements, enregistre.nom)]);
  await edge.until(`document.querySelector('[data-essai="editeur"]') && document.querySelector('.ed-centre svg [data-id]') ? true : false`, 15000);
  b = await bilanDoc();
  constater("rouvrir le .masterplan : même document, enregistré", b.titre === "Master essai lot 5" && b.etat === "propre" && /1 sous-projet/.test(b.barre), `${b.titre} · ${b.etat}`);

  // Mettre à jour : Test.mpp rapproché de sa source par le nom de fichier, puis l'écran des changements.
  await edge.click(sel("mettre-a-jour"));
  await edge.until("!!" + sel("mise-a-jour"));
  await edge.files('[data-essai="champ-mise-a-jour"]', [mpp]);
  const rapproche = await edge.until(`${sel("ligne-mise-a-jour")}?.textContent.includes("Rapproché")`, 15000);
  constater("mise à jour : planning rapproché de sa source par son nom", !!rapproche, await texte(sel("ligne-mise-a-jour")));
  await capture("05-15-mise-a-jour.png");
  await edge.click(sel("voir-changements"));
  const changements = await edge.until(`${sel("abandonner-mise-a-jour")} && !document.querySelector('[data-essai="mise-a-jour"]') ? true : false`, 8000);
  constater("« Voir les changements » : l'écran des changements prend la place", !!changements);
  await capture("05-16-changements.png");
  await edge.click(sel("abandonner-mise-a-jour"));
  await edge.until(`document.querySelector('.ed-centre svg [data-id]') ? true : false`);

  // Habillage sombre (le clair est celui par défaut).
  await edge.click(sel("habillage"));
  await edge.until(`document.documentElement.dataset.habillage === "sombre"`);
  await capture("05-17-editeur-sombre.png");
  await edge.click(`document.querySelector('.ed-accueil')`);
  await edge.until("!!" + sel("recent"));

  // Brouillon : l'exemple modifié sans être enregistré se reprend depuis l'accueil.
  await edge.click(sel("exemple"));
  await edge.until(`document.querySelector('.ed-centre svg [data-id]') ? true : false`, 15000);
  await sleep(600);
  await edge.click(sel("menu-document"));
  await choisirMenu("Renommer le document");
  await edge.until("!!" + sel("valider-nom"));
  await edge.fill("Exemple modifié, non enregistré");
  await edge.click(sel("valider-nom"));
  // Fermé aussitôt, avant les 800 ms de la garde : le document quitté garde quand même sa dernière modification.
  await sleep(300);
  await edge.click(`document.querySelector('.ed-accueil')`);
  const reprise = await edge.until(`${sel("reprise")}?.textContent ?? ""`, 8000);
  constater("accueil : reprise du dernier document non enregistré", /Exemple modifié, non enregistré/.test(reprise || ""), reprise);
  await capture("05-18-accueil-clair-reprise.png");
  await edge.click(sel("reprendre"));
  await edge.until(`document.querySelector('.ed-centre svg [data-id]') ? true : false`, 15000);
  b = await bilanDoc();
  constater("« Reprendre » rouvre le brouillon, non enregistré", b.titre === "Exemple modifié, non enregistré" && b.etat === "modifie", `${b.titre} · ${b.etat}`);
  await capture("05-19-repris.png");

  // Document modifié : la fermeture de la page est retenue ; Ctrl+S l'enregistre et lève l'avertissement.
  const retenue = await edge.evaluate(`(() => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()`);
  deja = await presents();
  await edge.key("s", 2);
  const parClavier = await telecharge(".masterplan", deja);
  await edge.until(`${sel("etat-enregistrement")}?.dataset.etat === "propre"`);
  const libre = await edge.evaluate(`(() => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return !e.defaultPrevented; })()`);
  constater("fermeture retenue si modifié ; Ctrl+S enregistre et la libère", retenue && !!parClavier && libre, parClavier ? parClavier.nom : "aucun fichier");

  // Mettre à jour depuis l'accueil : un document récent, puis la fenêtre des nouveaux plannings dans l'éditeur.
  await edge.click(`document.querySelector('.ed-accueil')`);
  await edge.until("!!" + sel("recent"));
  await sleep(600);
  await edge.click(sel("mettre-a-jour"));
  await edge.until(`!!document.querySelector('.ac-choix-ligne')`);
  await capture("05-20-accueil-mise-a-jour.png");
  await edge.click(`[...document.querySelectorAll('.ac-choix-ligne')].find((b) => b.textContent.includes("Master essai lot 5"))`);
  const fenetre = await edge.until(`!!document.querySelector('[data-essai="mise-a-jour"]') && document.querySelector('.ed-doc b')?.textContent === "Master essai lot 5"`, 15000);
  constater("accueil → Mettre à jour : document rouvert, fenêtre des plannings ouverte", !!fenetre);

  // Master P6 + tableau sans récapitulative (D2) : le tableau passe seul à « toutes les tâches », les deux sous-projets ont des éléments.
  await edge.key("Escape");
  // La fenêtre se ferme en s'effaçant : le clic suivant attend qu'elle ait quitté la page.
  await edge.until(`!document.querySelector('.fenetre')`);
  await sleep(400);
  await edge.click(`document.querySelector('.ed-accueil')`);
  await edge.until("!!" + sel("nouveau"));
  await sleep(600);
  await edge.files('[data-essai="champ-plannings"]', [join(jeu, "Test.xer"), tableau]);
  await edge.until(`[...document.querySelectorAll('[data-essai="planning-recu"]')].filter((c) => c.dataset.etat === "lu").length === 2`, 20000);
  await largeurs("assistant");
  await edge.click(sel("suivant"));
  await edge.until(`document.querySelectorAll('.as-gabarit svg.scene').length >= 8`, 15000);
  await edge.click(sel("suivant"));
  await edge.until("!!" + sel("comptes"));
  await sleep(400);
  const repli = await texte(`document.querySelector('[data-essai="comptes"] tr[data-repli]')`);
  constater("assistant : le tableau sans récapitulative passe seul à « toutes les tâches », dit sur sa ligne", /Essai tableau/.test(repli) && /toutes les tâches/.test(repli) && /4 \/ 4/.test(repli), repli);
  await capture("05-25-reglages-repli.png");
  await edge.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 860, deviceScaleFactor: 1, mobile: false });
  await sleep(600);
  await capture("05-l-reglages-1000.png");
  await edge.send("Emulation.clearDeviceMetricsOverride");
  await sleep(400);
  await edge.click(sel("creer"));
  await edge.until(`document.querySelector('.ed-centre svg [data-id]') ? true : false`, 15000);
  await sleep(600);
  await edge.click(sel("menu-document"));
  await choisirMenu("Plannings du document");
  await edge.until(`document.querySelectorAll('[data-essai="source"]').length === 2`);
  const deux = await elementsDoc();
  constater("master Test.xer + tableau : les deux sous-projets ont des éléments", deux.split(" ").length === 2 && deux.split(" ").every((p) => Number(p.split("=")[1]) > 0), deux);
  await capture("05-26-master-deux-plannings.png");
  await edge.click(sel("fermer-plannings"));
  await sleep(400);
  await capture("05-27-master-page.png");


  // ─── Suite 2 ───
  // F07 dans l'assistant : la colonne de fin désignée sur « Fin prévue » puis remise, le N° désigné à la main, « avancement sur 1 » basculé ; le planning se relit à chaque fois.
  await edge.key("Escape");
  await sleep(300);
  await nouveauDepuisAccueil([colonnes]);
  const devine = await edge.evaluate(`[...document.querySelectorAll('.as-corr-roles .champ')].map((c) => c.querySelector('.champ-libelle').textContent.replace(" *", "") + "=" + c.querySelector('.liste-declencheur').textContent).join(", ")`);
  const finLue = await intervalle("");
  await choisirListe(".as-corr-roles", "Fin *", "Fin prévue");
  await edge.until(`[...document.querySelectorAll('[data-essai="planning-recu"]')].at(-1).dataset.etat === "lu"`);
  const finPrevue = await intervalle("");
  await capture("05-30-correspondance-fin-prevue.png");
  await choisirListe(".as-corr-roles", "Fin *", "Fin");
  await edge.until(`[...document.querySelectorAll('[data-essai="planning-recu"]')].at(-1).dataset.etat === "lu"`);
  const finRemise = await intervalle("");
  await choisirListe(".as-corr-roles", "Identifiant", "N°");
  await edge.click(`document.querySelector('.as-corr-bascule button[role="switch"]')`);
  await edge.until(`document.querySelector('.as-corr-bascule button[role="switch"]').getAttribute('aria-checked') === "true" && [...document.querySelectorAll('[data-essai="planning-recu"]')].at(-1).dataset.etat === "lu"`);
  await sleep(300);
  constater("F07 assistant : « Fin » sur « Fin prévue » puis remise, le planning se relit", /au 30\/11\/2026/.test(finLue) && /au 18\/12\/2026/.test(finPrevue) && /au 30\/11\/2026/.test(finRemise), `devinés : ${devine} · ${finLue} → ${finPrevue} → ${finRemise}`);
  await capture("05-31-correspondance-corrigee.png");
  await allerAuxReglages();
  await creerEtAttendre();
  let lignes = await exporterCsv();
  const cadrage = lignes.find((l) => l["Élément"] === "Cadrage"), etudes = lignes.find((l) => l["Élément"] === "Études");
  constater("F07 assistant : le document créé porte N°, fin et avancement corrigés", lignes.length === 6 && cadrage?.["N° uniques liés"] === "10" && cadrage?.["Fin"] === "30/01/2026" && cadrage?.["Avancement (%)"] === "100" && etudes?.["Avancement (%)"] === "50", JSON.stringify(cadrage) + " " + JSON.stringify(etudes));

  // F07 dans « Plannings du document » : le même tableau ajouté, sa fin désignée sur « Fin prévue », son N° et son avancement corrigés.
  await fenetrePlannings();
  await edge.files('[data-essai="champ-plannings-document"]', [colonnes]);
  await edge.until(`!!document.querySelector('[data-essai="ajout-plannings"] [data-essai="planning-recu"][data-etat="lu"]')`, 15000);
  await sleep(400);
  await choisirListe('[data-essai="ajout-plannings"] .as-corr-roles', "Fin *", "Fin prévue");
  await choisirListe('[data-essai="ajout-plannings"] .as-corr-roles', "Identifiant", "N°");
  await edge.click(`document.querySelector('[data-essai="ajout-plannings"] .as-corr-bascule button[role="switch"]')`);
  await edge.until(`document.querySelector('[data-essai="ajout-plannings"] [data-essai="planning-recu"]').dataset.etat === "lu"`);
  await edge.click(`[...document.querySelectorAll('[data-essai="ajout-plannings"] .champ')].find((c) => c.querySelector('.champ-libelle')?.textContent === "Nom du sous-projet").querySelector('input')`);
  await edge.fill("Colonnes bis");
  await sleep(300);
  const finAjout = await intervalle('[data-essai="ajout-plannings"]');
  await capture("05-32-plannings-ajout-tableau.png");
  await edge.click(sel("ajouter-au-document"));
  await edge.until(`document.querySelectorAll('[data-essai="source"]').length === 2`, 8000);
  await edge.click(sel("fermer-plannings"));
  await sleep(500);
  lignes = await exporterCsv();
  const bis = lignes.find((l) => l["Source"] === "Colonnes bis" && l["Élément"] === "Cadrage");
  constater("F07 fenêtre des plannings : tableau ajouté relu avec sa correspondance corrigée", /au 18\/12\/2026/.test(finAjout) && bis?.["Fin"] === "13/02/2026" && bis?.["N° uniques liés"] === "10" && bis?.["Avancement (%)"] === "100", `${finAjout} · ${JSON.stringify(bis)}`);

  // F08 : renommer un sous-projet dans la fenêtre (couloir de la page, onglet de l'affectation), puis annuler.
  await fenetrePlannings();
  await edge.click(`document.querySelector('[data-essai="source"][data-source="s1"] .pd-source-nom input')`);
  await edge.fill("Lot A renommé");
  await edge.key("Tab");
  await sleep(500);
  const renommeOk = await edge.evaluate(`document.querySelector('.ed-centre svg').textContent.includes("Lot A renommé") && [...document.querySelectorAll('.ed-gauche [role="tab"]')].some((t) => t.textContent.includes("Lot A renommé"))`);
  await capture("05-33-plannings-renomme.png");
  await edge.click(sel("annuler-geste"));
  await sleep(500);
  const ancienNom = await edge.evaluate(`!document.querySelector('.ed-centre svg').textContent.includes("Lot A renommé") && [...document.querySelectorAll('.ed-gauche [role="tab"]')].some((t) => t.textContent.includes("Essai colonnes")) && document.querySelector('[data-essai="source"][data-source="s1"] .pd-source-nom input').value === "Essai colonnes"`);
  constater("F08 renommer un sous-projet : couloir et onglet changent, annuler rend l'ancien nom", renommeOk && ancienNom);

  // F08 : vrai glisser-déposer de Test.mpp (Input.dispatchDragEvent) sur l'éditeur, fenêtre ouverte : il s'ajoute à la fenêtre, pas à la mise à jour.
  const cadreFenetre = await edge.center(`document.querySelector('.fenetre')`);
  const depose = { items: [], files: [join(jeu, "Test.mpp")], dragOperationsMask: 1 };
  for (const type of ["dragEnter", "dragOver"]) await edge.send("Input.dispatchDragEvent", { type, x: cadreFenetre.x, y: cadreFenetre.y, data: depose });
  const voileAjout = await edge.until(`${sel("voile-depot")}?.textContent ?? ""`, 3000);
  await edge.send("Input.dispatchDragEvent", { type: "drop", x: cadreFenetre.x, y: cadreFenetre.y, data: depose });
  const recu = await edge.until(`[...document.querySelectorAll('[data-essai="ajout-plannings"] [data-essai="planning-recu"]')].some((c) => c.dataset.etat === "lu" && c.textContent.includes("Test.mpp")) && !document.querySelector('[data-essai="mise-a-jour"]')`, 15000);
  await edge.click(sel("ajouter-au-document"));
  const troisSources = await edge.until(`document.querySelectorAll('[data-essai="source"]').length === 3 && ${sousProjets(3)}`, 8000);
  constater("F08 dépôt sur l'éditeur, fenêtre ouverte : le planning s'ajoute au document", /plannings à ajouter/.test(voileAjout || "") && !!recu && !!troisSources, voileAjout);
  await edge.click(sel("fermer-plannings"));
  await sleep(500);

  // F08 : document à deux instantanés (mise à jour validée), puis un planning ajouté : il n'est que dans l'instantané affiché.
  await edge.click(sel("mettre-a-jour"));
  await edge.until("!!" + sel("mise-a-jour"));
  await edge.files('[data-essai="champ-mise-a-jour"]', [join(jeu, "Test.mpp")]);
  await edge.until(`${sel("ligne-mise-a-jour")}?.textContent.includes("Rapproché")`, 15000);
  await edge.click(sel("voir-changements"));
  await edge.until("!!" + sel("valider"), 10000);
  await sleep(500);
  await edge.click(sel("valider"));
  const deuxInstantanes = await edge.until(`/sur 2/.test(document.querySelector('[data-essai="instantane-affiche"]')?.textContent ?? "") && !!document.querySelector('.ed-centre svg [data-id]')`, 10000);
  const affiche = await texte(sel("instantane-affiche"));
  await sleep(600);
  await fenetrePlannings();
  const note = await texte(sel("note-instantanes"));
  await edge.files('[data-essai="champ-plannings-document"]', [join(jeu, "Test.xml")]);
  await edge.until(`!!document.querySelector('[data-essai="ajout-plannings"] [data-essai="planning-recu"][data-etat="lu"]')`, 15000);
  await sleep(300);
  await edge.click(`[...document.querySelectorAll('[data-essai="ajout-plannings"] .champ')].find((c) => c.querySelector('.champ-libelle')?.textContent === "Nom du sous-projet").querySelector('input')`);
  await edge.fill("Ajout XML");
  await sleep(300);
  await capture("05-34-plannings-deux-instantanes.png");
  await edge.click(sel("ajouter-au-document"));
  await edge.until(`document.querySelectorAll('[data-essai="source"]').length === 4`, 8000);
  await edge.click(sel("fermer-plannings"));
  await sleep(500);
  const dansAffiche = await edge.evaluate(`document.querySelector('.ed-centre svg').textContent.includes("Ajout XML")`);
  // L'autre instantané : le suivant ou le précédent, selon la place de l'affiché (ils sont rangés par date).
  await edge.click(sel("panneau-instantanes"));
  await edge.until(`!!document.querySelector('[data-panneau="instantanes"] [data-essai="precedent"]')`);
  await sleep(400);
  const sens = await edge.evaluate(`document.querySelector('[data-panneau="instantanes"] [data-essai="precedent"]').disabled ? "suivant" : "precedent"`);
  await edge.click(`document.querySelector('[data-panneau="instantanes"] [data-essai="${sens}"]')`);
  const autre = await edge.until(`(() => { const t = document.querySelector('[data-essai="instantane-affiche"]')?.textContent ?? ""; return t !== ${JSON.stringify(affiche)} && /sur 2/.test(t) && !!document.querySelector('.ed-centre svg [data-id]'); })()`, 8000);
  await sleep(500);
  const absentAutre = await edge.evaluate(`!document.querySelector('.ed-centre svg').textContent.includes("Ajout XML") && document.querySelector('.ed-centre svg').textContent.includes("Essai colonnes")`);
  await capture("05-35-autre-instantane.png");
  await fenetrePlannings();
  const ligneAbsente = await edge.evaluate(`[...document.querySelectorAll('[data-essai="source"]')].find((l) => l.querySelector('input').value === "Ajout XML")?.querySelector('[data-essai="absent"]')?.textContent ?? ""`);
  await capture("05-35b-plannings-absent.png");
  await edge.click(sel("fermer-plannings"));
  await sleep(400);
  await edge.click(`document.querySelector('[data-panneau="instantanes"] [data-essai="${sens === "suivant" ? "precedent" : "suivant"}"]')`);
  const retour = await edge.until(`document.querySelector('[data-essai="instantane-affiche"]')?.textContent === ${JSON.stringify(affiche)} && document.querySelector('.ed-centre svg').textContent.includes("Ajout XML")`, 8000);
  constater("F08 deux instantanés : le planning ajouté n'est que dans l'instantané affiché, dit à l'écran ; l'autre se dessine sans lui", !!deuxInstantanes && /2\smises à jour/.test(note) && dansAffiche && !!autre && absentAutre && /absent/.test(ligneAbsente) && !!retour, `${affiche} · ${note} · ${ligneAbsente}`);
  await edge.click(sel("panneau-instantanes"));
  await sleep(400);

  // F09 : mode indicateur dans l'assistant (« Retenu » vaut oui pour 3 tâches sur 6).
  await nouveauDepuisAccueil([colonnes]);
  await allerAuxReglages();
  await edge.click(`[...document.querySelectorAll('.as-choix-selection .segmente button')].find((b) => b.textContent.trim() === "Indicateur")`);
  await sleep(500);
  const champIndicateur = await texte(`[...document.querySelectorAll('.as-choix-selection .champ')].find((c) => c.querySelector('.champ-libelle')?.textContent === "Champ indicateur")?.querySelector('.liste-declencheur')`);
  const compteIndicateur = await texte(`document.querySelector('[data-essai="comptes"] tbody')`);
  await capture("05-36-reglages-indicateur.png");
  await creerEtAttendre();
  const barreIndicateur = await barreEtat();
  constater("F09 assistant, mode indicateur : 3 tâches retenues sur 6, document à 3 phases", /Retenu/.test(champIndicateur) && /3 \/ 6/.test(compteIndicateur) && /(^|\D)3 phases/.test(barreIndicateur) && /(^|\D)0 jalons/.test(barreIndicateur), `${champIndicateur} · ${compteIndicateur} · ${barreIndicateur.slice(0, 60)}`);

  // F09 : mode manuel dans l'assistant, aucun élément automatique, puis une phase créée dans le panneau d'affectation.
  await nouveauDepuisAccueil([colonnes]);
  await allerAuxReglages();
  await edge.click(`[...document.querySelectorAll('.as-choix-selection .segmente button')].find((b) => b.textContent.trim() === "Manuelle")`);
  await sleep(400);
  const compteManuel = await texte(`document.querySelector('[data-essai="comptes"] tbody')`);
  await creerEtAttendre();
  const barreManuelle = await barreEtat();
  await edge.click(sel("nouvelle-phase"));
  await sleep(500);
  await edge.fill("Phase manuelle");
  await edge.key("Enter");
  await sleep(600);
  await fenetrePlannings();
  const unePhase = await edge.evaluate(`document.querySelector('[data-essai="source"]')?.dataset.elements`);
  constater("F09 assistant, mode manuel : aucune phase automatique, une phase créée dans l'affectation", /0 \/ 6/.test(compteManuel) && /(^|\D)0 phases/.test(barreManuelle) && unePhase === "1", `${compteManuel} · ${barreManuelle.slice(0, 40)} · ${unePhase} élément`);

  // F09 dans « Plannings du document » : le sous-projet passe en mode indicateur, puis revient en manuel ; la phase faite à la main reste.
  await edge.click(`document.querySelector('[data-essai="source"] [data-essai="selection-source"]')`);
  await edge.until("!!" + sel("effet-selection"));
  await sleep(600);
  await edge.click(`[...document.querySelectorAll('.pd-selection .segmente button')].find((b) => b.textContent.trim() === "Indicateur")`);
  await sleep(500);
  const effetIndicateur = await texte(sel("effet-selection"));
  await capture("05-37-plannings-indicateur.png");
  await edge.click(sel("appliquer-selection"));
  await sleep(600);
  const apresIndicateur = await edge.evaluate(`document.querySelector('[data-essai="source"]')?.dataset.elements`);
  await edge.click(`document.querySelector('[data-essai="source"] [data-essai="selection-source"]')`);
  await edge.until("!!" + sel("effet-selection"));
  await sleep(600);
  await edge.click(`[...document.querySelectorAll('.pd-selection .segmente button')].find((b) => b.textContent.trim() === "Manuelle")`);
  await sleep(500);
  const effetManuel = await texte(sel("effet-selection"));
  await edge.click(sel("appliquer-selection"));
  await sleep(600);
  const apresManuel = await edge.evaluate(`document.querySelector('[data-essai="source"]')?.dataset.elements`);
  constater("F09 fenêtre des plannings : vers « indicateur » (1 + 3 éléments), puis « manuelle » (la phase reste)", /3 tâches retenues sur 6/.test(effetIndicateur) && apresIndicateur === "4" && /retirés?/.test(effetManuel) && /reste/.test(effetManuel) && apresManuel === "1", `${apresIndicateur} puis ${apresManuel} · ${effetManuel.slice(0, 140)}`);
  await edge.click(sel("fermer-plannings"));
  await sleep(400);

  // F02 : le chemin « poignée ». L'OPFS est refusé à une page en file:// (SecurityError) : la fenêtre du système est remplacée par une doublure en mémoire qui rend une poignée de fichier (mêmes méthodes : autorisation, lecture, écriture par flux).
  const opfs = await edge.evaluate(`navigator.storage.getDirectory().then(() => "ok", (e) => e.name)`);
  await edge.evaluate(`(() => {
    window.__fichiers = new Map(); window.__fenetres = 0; window.__lectures = 0;
    class PoigneeEssai {
      constructor(nom) { this.kind = "file"; this.name = nom; }
      async queryPermission() { return "granted"; }
      async requestPermission() { return "granted"; }
      async getFile() { window.__lectures++; const f = window.__fichiers.get(this.name); if (!f) throw new DOMException("fichier absent", "NotFoundError"); return new File([f.octets], this.name, { lastModified: f.date }); }
      async createWritable() { const morceaux = [], nom = this.name; return { write: async (d) => { morceaux.push(d); }, close: async () => { window.__fichiers.set(nom, { octets: new Uint8Array(await new Blob(morceaux).arrayBuffer()), date: Date.now() }); }, abort: async () => {} }; }
    }
    window.showSaveFilePicker = async (o) => { window.__fenetres++; return new PoigneeEssai(o.suggestedName); };
    window.showOpenFilePicker = async () => { window.__fenetres++; return [new PoigneeEssai(window.__ouvrir)]; };
    return true;
  })()`);
  const fichierEcrit = (nom) => edge.evaluate(`(() => { const f = window.__fichiers.get(${JSON.stringify(nom)}); return f ? f.octets.length + " octets à " + f.date : "absent"; })()`);
  await edge.click(sel("enregistrer"));
  await edge.until(`${sel("etat-enregistrement")}?.dataset.etat === "propre"`, 8000);
  const nomPoignee = await edge.evaluate(`document.querySelector('.ed-doc small').textContent`);
  const premiere = await fichierEcrit(nomPoignee);
  await sleep(50);
  await edge.click(sel("menu-document"));
  await choisirMenu("Renommer le document");
  await edge.until("!!" + sel("valider-nom"));
  await edge.fill("Document par poignée");
  await edge.click(sel("valider-nom"));
  await sleep(400);
  await edge.key("s", 2);
  await edge.until(`${sel("etat-enregistrement")}?.dataset.etat === "propre"`, 8000);
  await sleep(300);
  const seconde = await fichierEcrit(nomPoignee);
  const fenetresSys = await edge.evaluate(`window.__fenetres`);
  await capture("05-38-poignee-enregistre.png");
  await edge.click(`document.querySelector('.ed-accueil')`);
  await edge.until("!!" + sel("recent"));
  await sleep(600);
  const lecturesAvant = await edge.evaluate(`window.__lectures`);
  await edge.click(`[...document.querySelectorAll('[data-essai="recent"]')].find((r) => r.textContent.includes("Document par poignée")).querySelector('.ac-recent-ouvrir')`);
  await edge.until(`document.querySelector('.ed-doc b')?.textContent === "Document par poignée"`, 10000);
  await sleep(400);
  const parPoignee = await bilanDoc();
  const lecturesApres = await edge.evaluate(`window.__lectures`);
  const nomRouvert = await edge.evaluate(`document.querySelector('.ed-doc small').textContent`);
  constater("F02 poignée (doublure en mémoire) : enregistrer, modifier, Ctrl+S sans nouvelle fenêtre au même fichier, rouvrir le récent par sa poignée", premiere !== "absent" && seconde !== "absent" && seconde !== premiere && fenetresSys === 1 && parPoignee.etat === "propre" && lecturesApres > lecturesAvant && nomRouvert === nomPoignee, `OPFS : ${opfs} ; ${nomPoignee} : ${premiere} → ${seconde} ; ${fenetresSys} fenêtre ; lectures par la poignée ${lecturesAvant} → ${lecturesApres}`);
  // À propos (menu Aide) : version de package.json, date de construction, propriété, licence Apache 2.0 complète, journal des versions ; dans l'habillage courant, puis dans l'autre.
  const versionAttendue = JSON.parse(await readFile(resolve(import.meta.dirname, "..", "source", "package.json"), "utf8")).version;
  for (let fois = 0; fois < 2; fois++) {
    await edge.click(sel("menu-aide"));
    await choisirMenu("À propos de Master plan");
    await edge.until("!!" + sel("apropos"), 4000);
    await sleep(500);
    const habillageAPropos = await edge.evaluate(`document.documentElement.dataset.habillage`);
    await capture(`05-40-a-propos-${habillageAPropos}.png`);
    if (fois === 0) {
      const apropos = await edge.evaluate(`document.querySelector('[role="dialog"]')?.textContent ?? ""`);
      await edge.click(sel("licence-complete"));
      const texteLicence = await edge.until(`${sel("texte-licence")}?.textContent`, 3000);
      constater("À propos : version de package.json, date de construction, ABII et SIREN, auteur, licence Apache 2.0 complète, journal des versions", apropos.includes(`Version ${versionAttendue}`) && /construite le \d{2}\/\d{2}\/\d{4}/.test(apropos) && apropos.includes("SIREN 849 614 557") && /Auteur\s*:\s*Jonathan Benabdallah/.test(apropos) && /Apache License\s+Version 2\.0, January 2004/.test(texteLicence ?? "") && apropos.includes(`${versionAttendue} — `), `« ${apropos.slice(0, 70)}… » ; licence ${texteLicence?.length ?? 0} caractères`);
      await capture(`05-41-a-propos-licence-${habillageAPropos}.png`);
    }
    await edge.click(`[...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.trim() === "Fermer")`);
    await edge.until(`!${sel("apropos")}`, 3000);
    if (fois === 0) { await edge.click(sel("habillage")); await sleep(800); }
  }

  constater("aucune limite d'erreur déclenchée", !(await edge.evaluate(`!!document.querySelector('[data-essai="limite-erreur"]')`)));
  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.join(" | "));
} catch (e) {
  constater("scénario mené au bout", false, e.message);
  await edge.screenshot(join(captures, "05-echec.png")).catch(() => undefined);
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

// Scénario Edge de l'écran Gantt de l'analyse, à la vraie souris, sur son banc : afficher, changer de niveau, vue pilotage (annuler, rétablir), vision M-1 et ses écarts, marquer une provision, colorer une ligne, chemin critique, commentaires, légende, graphiques, exports (PNG, PowerPoint, PDF, Excel, SVG, .masterplan), garder, série, fusion, export groupé, retour à la cible, cible retirée puis changée ; démarquer et tout démarquer, place de la légende, échelle et bornes de l'axe, série au détail avec vision M-1, suppression des cochés, pages du PDF groupé, provisions hors du chemin. Sur la page construite (analyse.html), le même écran branché sur l'étude d'exemple (scenarioEtude).
// Avec « xer » ou « xml », sur la page construite : étude créée par dépôt de M et M-1 du jeu d'essai (scenarioPlannings).
//   node gantt.mjs [banc | exemple | xer | xml] [--atelier=<dossier de travail>] [--port=<port de débogage d'Edge>]
//   Par défaut : banc, atelier %LOCALAPPDATA%\Temp\mplan-an-c, port 9373. Page lue : <atelier>\dist-banc\banc.html (banc) ou <atelier>\dist-analyse\analyse.html ; profil d'Edge, captures et téléchargements dans <atelier>\captures-gantt-<mode>.
import { mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch, sleep } from "../cdp.mjs";

const options = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const mode = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "banc";
if (!["banc", "exemple", "xer", "xml"].includes(mode)) throw new Error(`gantt.mjs : mode « ${mode} » inconnu ; attendus : banc, exemple, xer, xml.`);
const atelier = options.atelier ?? join(process.env.LOCALAPPDATA, "Temp", "mplan-an-c");
const port = Number(options.port ?? 9373);
const page = mode === "banc" ? join(atelier, "dist-banc", "banc.html") : join(atelier, "dist-analyse", "analyse.html");
const captures = join(atelier, `captures-gantt-${mode}`);
const telechargements = join(captures, "telechargements");
// Les fichiers d'un passage précédent ne comptent pas : le dossier repart vide, profil d'Edge compris.
await rm(captures, { recursive: true, force: true });
await mkdir(telechargements, { recursive: true });
const edge = await launch({ port, width: 1680, height: 1000, profile: join(captures, "profil-edge") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const capture = (nom) => edge.screenshot(join(captures, `gantt-${nom}.png`));

/** Ce que l'écran montre : réglages (attributs de la racine), barres de la page, bandeau, état du banc. */
const lire = async () => JSON.parse(await edge.evaluate(`(() => {
  const racine = document.querySelector('[data-essai="gantt-racine"]'), page = document.querySelector('.ed-page');
  const q = (s) => (page ? [...page.querySelectorAll(s)] : []);
  const items = q('g[data-role="item"]'), avec = (couleur) => items.filter((g) => g.querySelector('rect[fill="' + couleur + '"]')).length;
  const bandeau = document.querySelector('[data-essai="bandeau"]');
  return JSON.stringify({
    ...(racine ? racine.dataset : {}), page: !!page, nonGarde: !!document.querySelector('[data-essai="non-garde"]'), sansPhase: !!document.querySelector('[data-essai="sans-phase"]'),
    items: items.length, jalons: q('g[data-role="jalon"]').length, rouges: avec("#FF0000"), gris: avec("#8497B0"), verts: avec("#25CD59"),
    pointilles: q('g[data-role="item"] rect[stroke-dasharray="3 2"]').length, critiques: q('g[data-role="item"] rect[stroke="#F26B43"]').length,
    legende: q('g[data-role="legende"]').map((g) => g.textContent.trim()), objets: q('g[data-role="objet"]').length, textes: q("text").map((t) => t.textContent),
    bandeau: bandeau ? { pilotage: Number(bandeau.dataset.pilotage), provision: Number(bandeau.dataset.provision) } : null,
    banc: document.querySelector('[data-essai="banc-etat"]') ? JSON.parse(document.querySelector('[data-essai="banc-etat"]').textContent) : null,
  });
})()`));
/** Attend qu'une condition sur l'état lu soit vraie ; rend le dernier état lu. */
async function attendre(condition, delai = 8000) {
  const fin = Date.now() + delai;
  let e = await lire();
  while (!condition(e) && Date.now() < fin) { await sleep(120); e = await lire(); }
  return e;
}
const cliquer = async (cible) => { await edge.click(cible); await sleep(260); };
const essai = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
/** Élément d'un menu ouvert, par le début de son libellé. */
const auMenu = async (debut) => { await sleep(220); await cliquer(`[...document.querySelectorAll('.menu .menu-element')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(debut)}))`); };
/** Centre, à l'écran, d'une barre grise de la ligne de rang donné (0 en haut) : le point d'un vrai clic. */
const barreGrise = (rang) => edge.evaluate(`(() => {
  const barres = [...document.querySelectorAll('.ed-page g[data-role="item"]')].map((g) => g.querySelector('rect[fill="#8497B0"]')).filter(Boolean);
  const hauts = [...new Set(barres.map((b) => Math.round(b.getBoundingClientRect().top)))].sort((a, b) => a - b);
  const b = barres.find((x) => Math.round(x.getBoundingClientRect().top) === hauts[${rang}]);
  if (!b) return null;
  b.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
  const r = b.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`);
/** Attend un fichier téléchargé d'au moins `mini` octets ; rend sa taille, ou 0 après le délai. */
async function recu(nom, mini, delai = 20000) {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    const taille = await stat(join(telechargements, nom)).then((s) => s.size, () => 0);
    if (taille >= mini) return taille;
    await sleep(200);
  }
  return 0;
}
/** Ferme un à un les messages affichés, par leur bouton. */
async function fermerMessages() {
  const fermer = `document.querySelector('.messages .message button[aria-label="Fermer le message"]')`;
  for (let i = 0; i < 6 && (await edge.evaluate(`!!${fermer}`)); i++) await cliquer(fermer);
  await sleep(400);
}
const exporterEn = async (libelle) => { await cliquer(essai("exporter")); await auMenu(libelle); };
const choisirCible = async (libelle) => {
  await cliquer(`document.querySelector('[data-essai="banc-cible"] .liste-declencheur')`);
  await cliquer(`[...document.querySelectorAll('[role="option"]')].find((o) => o.textContent.includes(${JSON.stringify(libelle)}))`);
};

/** Sur le banc de l'écran : chaque geste de l'écran, sur le planning de démonstration. */
async function scenarioBanc() {
  await edge.until(`document.querySelector('.ed-page g[data-role="item"]')`, 15000);
  await sleep(500);

  // 1. Afficher : le Gantt de la cible, au niveau 1.
  let e = await lire();
  constater("A38 : Gantt de la cible affiché — 8 lignes au niveau 1, 12 barres dont 3 provisions en rouge", e.niveau === "1" && e.lignes === "8" && e.items === 12 && e.rouges === 3 && e.gris === 9, `niveau ${e.niveau}, ${e.lignes} lignes, ${e.items} barres, ${e.rouges} rouges, ${e.gris} grises`);
  constater("A42 : bandeau « Planning au … » — 348 jours de pilotage, 40 de provision ; le même en sous-titre de la page", e.bandeau?.pilotage === 348 && e.bandeau?.provision === 40 && e.textes.some((t) => t.startsWith("Planning au ") && t.includes("provision 40")), JSON.stringify(e.bandeau));
  constater("A41, A45 : titre de la page, date de référence et légende (pilotage, provisions)", e.textes.includes("Mise en service") && ["Pilotage", "Provisions", "Date de référence"].every((t) => e.legende.includes(t)), e.legende.join(" | "));
  await capture("1-niveau-1");

  // 2. Changer de niveau.
  await cliquer(`document.querySelectorAll('[data-essai="niveau"] [role="radio"]')[2]`);
  e = await attendre((x) => x.lignes === "4");
  constater("A39 : niveau 2 — 4 lignes (une par phase), 8 barres", e.niveau === "2" && e.lignes === "4" && e.items === 8 && e.rouges === 3, `${e.lignes} lignes, ${e.items} barres`);
  await capture("2-niveau-2");
  await cliquer(`document.querySelectorAll('[data-essai="niveau"] [role="radio"]')[0]`);
  e = await attendre((x) => x.lignes === "31");
  constater("A39 : détail — une ligne par tâche (31), les deux jalons en losange", e.niveau === "0" && e.lignes === "31" && e.jalons === 2 && e.items === 29, `${e.lignes} lignes, ${e.jalons} jalons`);
  await capture("3-detail");
  await cliquer(`document.querySelectorAll('[data-essai="niveau"] [role="radio"]')[2]`);
  e = await attendre((x) => x.lignes === "4");

  // 3. Vue pilotage ; annuler et rétablir ramènent le réglage avec le document.
  await cliquer(essai("pilotage"));
  e = await attendre((x) => x.pilotage === "true" && x.rouges === 0);
  constater("R-pilotage : vue pilotage — une barre grise par phase, plus aucune provision", e.pilotage === "true" && e.items === 4 && e.rouges === 0 && e.textes.some((t) => t.includes("vue pilotage")), `${e.items} barres, ${e.rouges} rouges`);
  await capture("4-pilotage");
  await cliquer(essai("annuler"));
  e = await attendre((x) => x.pilotage === "false" && x.rouges === 3);
  constater("A51 : annuler ramène la vue complète et son réglage", e.pilotage === "false" && e.items === 8 && e.rouges === 3, `pilotage ${e.pilotage}, ${e.rouges} rouges`);
  await cliquer(essai("retablir"));
  e = await attendre((x) => x.pilotage === "true" && x.rouges === 0);
  constater("A51 : rétablir rend la vue pilotage et son réglage", e.pilotage === "true" && e.rouges === 0);
  await cliquer(essai("pilotage"));
  e = await attendre((x) => x.pilotage === "false" && x.rouges === 3);
  constater("R-pilotage : second appui — retour à la vue complète", e.pilotage === "false" && e.items === 8);

  // 4. Vision M-1 : position précédente, écarts par phase.
  await cliquer(essai("vision"));
  await auMenu("Afficher la vision M-1");
  e = await attendre((x) => x.pointilles > 0);
  constater("A43 : vision M-1 — position précédente en pointillés derrière les barres, entrée de légende", e.pointilles >= 6 && e.legende.includes("Planification précédente (M-1)"), `${e.pointilles} cadres en pointillés`);
  constater("A43 : écarts de fin et de durée par phase, en jours (H10)", e.textes.includes("Écart de fin") && e.textes.includes("Écart de durée") && e.textes.filter((t) => t === "+12 j").length === 2, e.textes.filter((t) => /^[+−]?\d+ j$/.test(t)).join(" "));
  await capture("5-vision-m1");
  await cliquer(essai("vision"));
  await auMenu("Écarts de durée");
  e = await attendre((x) => !x.textes.includes("Écart de durée"));
  constater("A43 : les écarts de durée se retirent seuls, la position précédente reste", !e.textes.includes("Écart de durée") && e.textes.includes("Écart de fin") && e.pointilles >= 6);

  // 5. Marquer une provision : le Gantt est refabriqué, ses réglages d'affichage reportés.
  await cliquer(essai("provisions"));
  e = await attendre((x) => x.volet === "provisions");
  constater("A42 : volet des provisions ouvert sur les tâches du chemin", e.volet === "provisions" && (await edge.evaluate(`document.querySelectorAll('[data-essai="volet-provisions"] [role="switch"]').length`)) === 31);
  await cliquer(`document.querySelector('[data-essai="provision-33"] [role="switch"]')`);
  e = await attendre((x) => x.rouges === 4);
  constater("A42 : « Massifs et dalles » marquée provision — un segment rouge de plus, liste de l'étude et bandeau à jour", e.rouges === 4 && e.items === 10 && e.banc.provisions.includes("33") && e.bandeau?.provision === 60 && e.bandeau?.pilotage === 328, `${e.rouges} rouges, provisions ${e.banc.provisions.join(",")}, bandeau ${JSON.stringify(e.bandeau)}`);
  constater("A51 : le Gantt refabriqué garde la vision M-1 réglée avant", e.pointilles >= 6 && e.textes.includes("Écart de fin") && !e.textes.includes("Écart de durée"));
  await capture("6-provision");
  // Démarquer une tâche, puis tout démarquer et l'annuler par le message : segments rouges contrôlés à chaque pas.
  await fermerMessages();
  await cliquer(`document.querySelector('[data-essai="provision-33"] [role="switch"]')`);
  e = await attendre((x) => x.rouges === 3);
  constater("A42 (GP-55) : « Massifs et dalles » démarquée — un segment rouge de moins, retirée de la liste de l'étude", e.rouges === 3 && !e.banc.provisions.includes("33"), `${e.rouges} rouges, provisions ${e.banc.provisions.join(",")}`);
  await fermerMessages();
  await cliquer(essai("provisions-aucune"));
  e = await attendre((x) => x.rouges === 0);
  constater("A42 (GP-55) : « Tout démarquer » — plus aucun segment rouge, liste de l'étude vide pour ce chemin, bandeau à 0", e.rouges === 0 && e.banc.provisions.length === 0 && e.bandeau?.provision === 0, `${e.rouges} rouges, provisions [${e.banc.provisions.join(",")}]`);
  await cliquer(`[...document.querySelectorAll(".messages .message")].find((m) => m.textContent.includes("démarquées")).querySelector(".message-action")`);
  e = await attendre((x) => x.rouges === 3);
  constater("A42 (GP-55) : « Tout démarquer » annulé par le message — les trois provisions reviennent", e.rouges === 3 && e.banc.provisions.length === 3, `${e.rouges} rouges`);
  await fermerMessages();
  await cliquer(`document.querySelector('[data-essai="provision-33"] [role="switch"]')`);
  e = await attendre((x) => x.rouges === 4);

  // 6. Colorer une ligne : choisir une barre à la souris, puis une des neuf couleurs.
  const point = await barreGrise(2);
  await edge.clickAt(point.x, point.y);
  e = await attendre((x) => x.volet === "format");
  constater("A51 : clic sur une barre — elle est choisie, le panneau de format de Master plan s'ouvre", e.volet === "format");
  await cliquer(essai("couleur-3"));
  e = await attendre((x) => x.verts > 0);
  constater("A44 : couleur 3 sur la ligne choisie — ses barres de pilotage passent au vert du classeur, ses provisions restent rouges", e.verts === 2 && e.rouges === 4 && e.gris === 4 && e.legende.includes("Couleur 3"), `${e.verts} vertes, ${e.gris} grises, ${e.rouges} rouges`);
  constater("A51 : retouche à la main — la pastille « retouches non gardées » paraît près de « Garder »", e.nonGarde);
  await capture("7-couleur");
  await cliquer(essai("critique"));
  e = await attendre((x) => x.critiques > 0);
  constater("A44, A45 : trait du chemin critique sur la ligne choisie, nommé dans la légende", e.critiques > 0 && e.legende.includes("Chemin critique"), `${e.critiques} traits`);

  // 7. Commentaires, légende, graphiques.
  await cliquer(essai("commentaires"));
  e = await attendre((x) => x.objets === 4);
  constater("A46 : commentaires — un encadré par phase, avec ses tâches et leur durée", e.objets === 4 && e.textes.some((t) => t.includes("Recueil des besoins : 10 jours")), `${e.objets} encadrés`);
  await capture("8-commentaires");
  await cliquer(essai("commentaires"));
  e = await attendre((x) => x.objets === 0);
  constater("A46 : commentaires retirés", e.objets === 0);
  await cliquer(essai("legende"));
  await auMenu("Retirer la légende");
  e = await attendre((x) => x.legende.length === 0);
  constater("A45 : légende retirée", e.legende.length === 0);
  await cliquer(essai("legende"));
  await auMenu("À droite");
  e = await attendre((x) => x.legende.length > 0);
  constater("A45 : légende remise, déplacée à droite", e.legende.includes("Provisions"));
  // GP-29 : la légende est à droite des lignes, à hauteur des barres, et non plus sous elles.
  const place = JSON.parse(await edge.evaluate(`(() => {
    const page = document.querySelector('.ed-page svg') ?? document.querySelector('.ed-page'), legende = document.querySelector('.ed-page g[data-role="legende"]');
    const barres = [...document.querySelectorAll('.ed-page g[data-role="item"]')].map((g) => g.getBoundingClientRect());
    const p = page.getBoundingClientRect(), l = legende.getBoundingClientRect();
    return JSON.stringify({ gauche: (l.left - p.left) / p.width, barresDroite: Math.max(...barres.map((b) => b.right)), legendeGauche: l.left, haut: l.top, basBarres: Math.max(...barres.map((b) => b.bottom)) });
  })()`));
  constater("A45 (GP-29) : légende « À droite » — posée à droite de toutes les barres, dans le dernier tiers de la page, pas sous les lignes", place.gauche > 0.6 && place.legendeGauche >= place.barresDroite && place.haut < place.basBarres, `bord gauche à ${Math.round(place.gauche * 100)} % de la page`);
  await capture("8b-legende-droite");

  // GG-09, GG-10, GG-13, GP-20 : menu Échelle — « Mois, semaines, jours » appliqué aussitôt, en-têtes de l'axe changés, puis retour.
  const enTetes = (x) => ({ semaines: x.textes.filter((t) => /^S\d{2}$/.test(t)).length, moisAnnee: x.textes.filter((t) => /^[a-zéû]+ \d{4}$/.test(t)).length, trimestres: x.textes.filter((t) => /^T[1-4]$/.test(t)).length });
  const avantEchelle = enTetes(e);
  await cliquer(essai("echelle"));
  await auMenu("Mois, semaines, jours");
  e = await attendre((x) => enTetes(x).moisAnnee > 0);
  const jours = enTetes(e);
  // Sur 18 mois, une colonne de semaine est trop étroite pour son numéro : le moteur ne l'écrit pas (les numéros ISO sont éprouvés par l'essai GG-12 de calcul/gantt.test.ts).
  constater("A40 (GG-09, GG-10, GG-13, GP-20) : échelle « Mois, semaines, jours » appliquée aussitôt — en-tête des mois avec leur année, trimestres retirés", avantEchelle.trimestres > 0 && avantEchelle.moisAnnee === 0 && jours.moisAnnee > 3 && jours.trimestres === 0, `avant ${JSON.stringify(avantEchelle)}, après ${JSON.stringify(jours)}`);
  await capture("8c-echelle-jours");
  await cliquer(essai("echelle"));
  await auMenu("Années, trimestres, mois");
  e = await attendre((x) => enTetes(x).trimestres > 0 && enTetes(x).moisAnnee === 0);
  constater("A40 : retour à « Années, trimestres, mois »", enTetes(e).trimestres === avantEchelle.trimestres && enTetes(e).moisAnnee === 0, JSON.stringify(enTetes(e)));

  // GP-19 : bornes saisies dans Propriétés › Axe ; le début saisi recule la page et survit à un changement de niveau.
  await cliquer(essai("echelle"));
  await auMenu("Bornes, formats");
  await edge.until(`!!document.querySelector('[data-panneau="proprietes"]')`, 4000);
  await sleep(700);
  await cliquer(`[...document.querySelectorAll('[role="radio"]')].find((r) => r.textContent.trim() === "Saisie")`);
  await sleep(300);
  await edge.evaluate(`(() => { const champ = [...document.querySelectorAll('input.pp-date')][0]; champ.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(champ, "2025-10-01"); champ.dispatchEvent(new Event("input", { bubbles: true })); champ.blur(); return true; })()`);
  e = await attendre((x) => x.textes.includes("2025"));
  constater("A40 (GP-19) : début de l'axe saisi au 01/10/2025 — la page commence en 2025", e.textes.includes("2025"), e.textes.filter((t) => /^20\d\d$/.test(t)).join(" "));
  await capture("8d-bornes");
  await cliquer(`document.querySelectorAll('[data-essai="niveau"] [role="radio"]')[1]`);
  e = await attendre((x) => x.niveau === "1");
  await sleep(400);
  e = await lire();
  constater("A40 (GP-19) : la borne saisie survit au changement de niveau (Gantt refabriqué)", e.niveau === "1" && e.lignes === "8" && e.textes.includes("2025"), `niveau ${e.niveau}, ${e.lignes} lignes, années ${e.textes.filter((t) => /^20\d\d$/.test(t)).join(" ")}`);
  await cliquer(`[...document.querySelectorAll('[role="radio"]')].find((r) => r.textContent.trim() === "Automatique")`);
  e = await attendre((x) => !x.textes.includes("2025"));
  await cliquer(`document.querySelectorAll('[data-essai="niveau"] [role="radio"]')[2]`);
  e = await attendre((x) => x.niveau === "2" && x.lignes === "4");
  constater("A40 : bornes rendues automatiques, niveau 2 retrouvé", !e.textes.includes("2025") && e.lignes === "4");
  await cliquer(essai("graphiques"));
  e = await attendre((x) => x.volet === "graphiques");
  const graphiques = JSON.parse(await edge.evaluate(`JSON.stringify([...document.querySelectorAll('.gt-graphique')].map((s) => s.getAttribute("aria-label")))`));
  constater("A42 : graphiques « Provision par phase » et « Évolution des provisions »", graphiques.length === 2 && graphiques[0].includes("Total du chemin, Provision 60 j") && graphiques[1].includes("Provision M-1"), graphiques.map((t) => t.slice(0, 90)).join(" | "));
  await sleep(500);
  await capture("9-graphiques");

  // 8. Exports : fichiers reçus dans l'atelier.
  await exporterEn("PNG");
  let taille = await recu("Mise en service.png", 20000);
  constater("A50 : export PNG reçu", taille > 0, `${taille} octets`);
  await exporterEn("PowerPoint");
  taille = await recu("Mise en service.pptx", 15000);
  constater("A50 : export PowerPoint reçu", taille > 0, `${taille} octets`);
  await exporterEn("PDF");
  taille = await recu("Mise en service.pdf", 5000);
  constater("A50 : export PDF reçu", taille > 0, `${taille} octets`);
  await exporterEn("Excel");
  taille = await recu("Mise en service.xlsx", 5000);
  constater("A50 : export Excel reçu", taille > 0, `${taille} octets`);
  await exporterEn("SVG");
  taille = await recu("Mise en service.svg", 5000);
  constater("A50 : export SVG reçu", taille > 0, `${taille} octets`);
  await exporterEn("Ouvrir dans Master plan");
  taille = await recu("Mise en service.masterplan", 2000);
  constater("A51 : document .masterplan reçu, à ouvrir dans Master plan", taille > 0, `${taille} octets`);

  // 9. Garder, série, fusion, export groupé.
  await cliquer(essai("garder"));
  e = await attendre((x) => x.banc.gardes.length === 1);
  constater("A51 : Gantt gardé — la pastille « retouches non gardées » s'efface", !e.nonGarde);
  constater("A47 : Gantt gardé", e.banc.gardes.length === 1 && e.banc.gardes[0].id === "gantt-45" && e.banc.gardes[0].glissements === true, JSON.stringify(e.banc.gardes));
  await cliquer(essai("gardes"));
  e = await attendre((x) => x.volet === "gardes");
  // Le panneau s'ouvre en glissant : le bouton ne tient sa place qu'à la fin de la transition.
  await sleep(700);
  // Les messages des exports couvrent le bas du volet : on les ferme, comme le ferait l'utilisateur.
  await fermerMessages();
  // GG-22 : chaque cible de la série dit son nom, son n°, son début et sa fin.
  const ciblesSerie = JSON.parse(await edge.evaluate(`JSON.stringify([...document.querySelectorAll('[data-essai="serie"] li[data-essai^="cible-"]')].map((li) => ({ cle: li.dataset.essai.slice(6), nom: li.querySelector("b").textContent, detail: li.querySelector("small").textContent })))`));
  constater("A48 (GG-22) : cibles de la série — nom, n°, début → fin de chacune", ciblesSerie.length === 4 && ciblesSerie.every((c) => c.nom.length > 0 && new RegExp(`^n° ${c.cle} · \\d\\d/\\d\\d/\\d\\d → \\d\\d/\\d\\d/\\d\\d$`).test(c.detail)) && ciblesSerie[0].nom === "Mise en service", ciblesSerie.map((c) => `${c.nom} (${c.detail})`).join(" | "));
  // GG-18, GG-19 : niveau « Détail » et vision M-1 choisis pour la série.
  await cliquer(`document.querySelectorAll('[data-essai="serie"] [role="radio"]')[0]`);
  await cliquer(`document.querySelector('[data-essai="serie"] [role="switch"]')`);
  await sleep(300);
  await cliquer(essai("generer"));
  e = await attendre((x) => x.banc.gardes.length === 4 && x.banc.gardes.every((g) => g.glissements));
  await capture("9b-serie");
  const messages = await edge.evaluate(`[...document.querySelectorAll('[role="status"], [role="alert"]')].map((m) => m.textContent.trim()).filter(Boolean).join(" | ")`);
  const g45 = e.banc.gardes.find((x) => x.id === "gantt-45");
  constater("A48 (GG-18, GG-19) : série au niveau « Détail » avec la vision M-1 — un Gantt par cible, une ligne par tâche (31 pour « Mise en service »), vision M-1 allumée sur chacun, celui de la cible déjà gardée remplacé", e.banc.gardes.length === 4 && g45.lignes === 31 && g45.colores === 0 && e.banc.gardes.every((g) => g.glissements && g.lignes >= 1) && /niveau détail/.test(messages), `${e.banc.gardes.map((x) => `${x.id}:${x.lignes} lignes${x.glissements ? " M-1" : ""}`).join(" ")} ; messages : ${messages}`);
  const lignes53 = e.banc.gardes.find((x) => x.id === "gantt-53").lignes;
  for (const id of ["gantt-45", "gantt-53", "gantt-62", "gantt-72"]) await cliquer(`document.querySelector('[data-essai="garde-${id}"] [data-essai="cocher"]')`);
  await cliquer(essai("fusionner"));
  e = await attendre((x) => x.garde.startsWith("fusion-"));
  constater("A49 : fusion — les quatre chemins en un Gantt gardé qui s'ouvre, 7 lignes, tâches communes une seule fois", e.garde === "fusion-45+53+62+72" && e.lignes === "7" && e.banc.gardes.length === 5, `${e.garde}, ${e.lignes} lignes`);
  await capture("10-fusion");
  await cliquer(essai("groupe-pptx"));
  taille = await recu("Gantt gardés (4).pptx", 20000, 30000);
  constater("A50 : export groupé PowerPoint reçu, une diapositive par Gantt", taille > 0, `${taille} octets`);
  await cliquer(essai("groupe-pdf"));
  taille = await recu("Gantt gardés (4).pdf", 10000, 30000);
  // GG-38 : les objets « /Type /Page » du PDF (hors « /Pages ») sont ses pages.
  const pagesPdf = taille ? ((await readFile(join(telechargements, "Gantt gardés (4).pdf"), "latin1")).match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length : 0;
  constater("A50 (GG-38) : export groupé PDF reçu — quatre pages, une par Gantt coché", pagesPdf === 4, `${taille} octets, ${pagesPdf} pages`);

  // GG-36 : supprimer en une fois les Gantt cochés, puis l'annuler par le message.
  await fermerMessages();
  await cliquer(essai("supprimer-coches"));
  e = await attendre((x) => x.banc.gardes.length === 1);
  const supprime = await edge.evaluate(`[...document.querySelectorAll(".messages .message")].map((m) => m.textContent).join(" | ")`);
  constater("A47 (GG-36) : « Supprimer (4) » retire les quatre Gantt cochés en une fois, la fusion reste", e.banc.gardes.length === 1 && e.banc.gardes[0].id.startsWith("fusion-") && /4 Gantt gardés supprimés/.test(supprime), supprime);
  await cliquer(`[...document.querySelectorAll(".messages .message")].find((m) => m.textContent.includes("supprimés")).querySelector(".message-action")`);
  e = await attendre((x) => x.banc.gardes.length === 5);
  constater("A47 (GG-36) : suppression des cochés annulée par le message — les cinq Gantt sont là", e.banc.gardes.length === 5);
  await fermerMessages();
  await cliquer(`document.querySelector('[data-essai="garde-gantt-53"] [data-essai="ouvrir"]')`);
  e = await attendre((x) => x.garde === "gantt-53");
  constater("A47 : un Gantt gardé se rouvre, tel que la série l'a fait (détail)", e.garde === "gantt-53" && e.lignes === String(lignes53), `${e.garde}, ${e.lignes} lignes`);
  await cliquer(essai("revenir"));
  e = await attendre((x) => x.garde === "" && x.verts === 2);
  constater("A47 : retour au Gantt de la cible, avec ses retouches", e.garde === "" && e.lignes === "4" && e.verts === 2 && e.rouges === 4, `${e.lignes} lignes, ${e.verts} vertes`);

  // 10. Cible retirée, puis changée. La série a remplacé le Gantt gardé de la cible : ses retouches ne sont plus gardées, quitter la cible propose de les garder.
  constater("A51 : Gantt gardé remplacé par la série — la pastille « retouches non gardées » revient", e.nonGarde);
  await fermerMessages();
  await choisirCible("Aucune cible");
  e = await attendre((x) => x.sansPhase);
  constater("A38 : sans cible, le message sans phase", e.sansPhase && !e.page);
  const proposition = await edge.until(`[...document.querySelectorAll(".messages .message")].find((m) => m.textContent.includes("retouches non gardées"))?.textContent`, 4000);
  await cliquer(`[...document.querySelectorAll(".messages .message")].find((m) => m.textContent.includes("retouches non gardées")).querySelector(".message-action")`);
  e = await attendre((x) => x.banc.gardes.find((g) => g.id === "gantt-45")?.colores > 0);
  const g45bis = e.banc.gardes.find((g) => g.id === "gantt-45");
  constater("A51 : quitter une cible retouchée propose de garder ; « Garder » du message garde le Gantt quitté (niveau 2, ligne colorée)", /Mise en service/.test(proposition ?? "") && g45bis?.colores > 0 && g45bis?.lignes === 4, `${proposition ?? "aucun message"} ; ${JSON.stringify(g45bis)}`);
  await capture("11-sans-phase");
  await choisirCible("53 ·");
  e = await attendre((x) => x.page && x.lignes === "2");
  constater("A38 : autre cible — son Gantt neuf, au niveau gardé", e.lignes === "2" && e.niveau === "2" && e.textes.includes("Autorisation obtenue"), `${e.lignes} lignes`);
  await capture("12-autre-cible");

  // GP-68 : les provisions de l'étude hors du chemin affiché sont nommées dans le volet, et retirables.
  await fermerMessages();
  await ouvrirVoletBanc("provisions");
  const ailleurs = JSON.parse(await edge.evaluate(`JSON.stringify([...document.querySelectorAll('[data-essai="provisions-ailleurs"] li')].map((li) => ({ cle: li.dataset.essai.slice(9), nom: li.querySelector("b").textContent })))`));
  const avantRetrait = e.banc.provisions.length;
  constater("A42 (GP-68) : provisions de l'étude hors du chemin de « Autorisation obtenue » — listées avec leur nom", ailleurs.length > 0 && ailleurs.every((a) => a.nom && a.nom !== a.cle && e.banc.provisions.includes(a.cle)), ailleurs.map((a) => `${a.cle} ${a.nom}`).join(" | "));
  await capture("13-provisions-ailleurs");
  await cliquer(`document.querySelector('[data-essai="ailleurs-${ailleurs[0]?.cle}"] [data-essai="retirer-provision"]')`);
  e = await attendre((x) => x.banc.provisions.length === avantRetrait - 1);
  constater("A42 (GP-68) : une provision hors du chemin retirée de l'étude depuis le volet", e.banc.provisions.length === avantRetrait - 1 && !e.banc.provisions.includes(ailleurs[0]?.cle), `provisions ${e.banc.provisions.join(",")}`);
  await cliquer(`[...document.querySelectorAll(".messages .message")].find((m) => m.textContent.includes("retirée")).querySelector(".message-action")`);
  e = await attendre((x) => x.banc.provisions.length === avantRetrait);
  constater("A42 (GP-68) : retrait annulé par le message", e.banc.provisions.length === avantRetrait);
}
/** Ouvre un volet du banc par son bouton, et attend la fin de son ouverture. */
async function ouvrirVoletBanc(nom) {
  if ((await lire()).volet !== nom) await cliquer(essai(nom));
  await attendre((x) => x.volet === nom);
  await sleep(700);
}

// ─── Outils de la page construite (étude)

const sel = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const barre = (nom) => `document.querySelector('[data-essai="barre-haut"] [data-essai="${nom}"]')`;
const nombreDans = async (nom) => Number((await edge.evaluate(`${sel(nom)}?.textContent ?? ""`)).match(/\d+/)?.[0] ?? 0);
/** Ce que l'écran montre, plus la cible de la barre du haut, les compteurs de la barre du Gantt et le titre. */
const etat = async () => ({ ...(await lire()), cible: await edge.evaluate(`${barre("cible")}?.dataset.cle ?? ""`), gardes: await nombreDans("gardes"), provisions: await nombreDans("provisions"), sansM1: await edge.evaluate(`!!${sel("sans-m1")}`), titre: await edge.evaluate(`document.querySelector('.gt-titre b')?.textContent ?? ""`) });
const attendreEtat = async (condition, delai = 10000) => {
  const fin = Date.now() + delai;
  let x = await etat();
  while (!condition(x) && Date.now() < fin) { await sleep(150); x = await etat(); }
  return x;
};
/** Cible choisie dans la recherche de la tête de l'écran : saisie au clavier, option cliquée. */
const chercherCible = async (texte, option) => {
  await cliquer(`document.querySelector('[data-essai="gantt-cible"] input')`);
  await edge.fill(texte);
  await sleep(300);
  // Option écrite « n° · nom » : la clé et le nom de la proposition.
  await cliquer(`[...document.querySelectorAll('[data-essai="choix-tache-option"]')].find((o) => \`\${o.dataset.cle} · \${o.querySelector(".ch-choix-nom").textContent}\`.includes(${JSON.stringify(option)}))`);
};
const ouvrirVolet = async (nom) => { if ((await lire()).volet !== nom) await cliquer(sel(nom)); await attendre((x) => x.volet === nom); await sleep(700); await fermerMessages(); };
/** Commande lancée par la palette (Ctrl+K) : texte saisi, Entrée sur la première trouvée ; rend les commandes « Sur cet écran » et le libellé lancé. */
async function parPalette(texte) {
  await edge.key("k", 2);
  await edge.until("!!" + sel("palette-commandes"), 3000);
  await sleep(300);
  const ecran = await edge.evaluate(`[...document.querySelectorAll('.cm-commande .cm-libelle')].map((l) => l.textContent).join(" | ")`);
  await edge.send("Input.insertText", { text: texte });
  await sleep(300);
  const lancee = await edge.evaluate(`document.querySelector('.cm-commande.active .cm-libelle')?.textContent ?? ""`);
  await edge.key("Enter");
  await sleep(500);
  return { ecran, lancee };
}

/** Sur la page construite, étude d'exemple : cible choisie par recherche, Gantt, palette, provision annulée par la session de l'étude, garder, renommer, série sur trois cibles saisies, fusion, export groupé, suppression annulée, retouche non gardée, retour à l'écran, Ctrl+Z, sans M-1, cible absente de M. */
async function scenarioEtude() {

  // 1. Exemple ouvert, écran Gantt : le Gantt de la cible de l'étude.
  await edge.until("!!" + sel("exemple"), 15000);
  await cliquer(sel("exemple"));
  await edge.until("!!" + sel("rail-gantt"), 10000);
  await sleep(600);
  await cliquer(sel("rail-gantt"));
  await edge.until(`document.querySelector('.ed-page g[data-role="item"]')`, 15000);
  await sleep(800);
  let e = await etat();
  constater("A38 : écran Gantt de l'étude — le Gantt de sa cible « Fin de projet », une ligne par phase", e.cible === "58" && e.titre === "Fin de projet" && Number(e.lignes) > 0 && e.items > 0 && e.textes.includes("Fin de projet"), `cible ${e.cible}, ${e.lignes} lignes, ${e.items} barres`);
  await capture("E1-cible-etude");

  // 2. Cible choisie ici, par recherche d'une tâche : la cible de l'étude change, le Gantt suit.
  await chercherCible("Fin de mont", "43 · Fin de montage");
  e = await attendreEtat((x) => x.cible === "43" && x.titre === "Fin de montage");
  constater("A28 : cible choisie par recherche — cible de l'étude et Gantt de « Fin de montage »", e.cible === "43" && e.titre === "Fin de montage" && e.items > 0, `cible ${e.cible}, ${e.lignes} lignes`);
  await chercherCible("58", "58 · Fin de projet");
  e = await attendreEtat((x) => x.cible === "58" && x.titre === "Fin de projet");
  const lignesDetail = e.lignes;

  // Commandes de l'écran dans la palette (Ctrl+K) : niveau, vue pilotage.
  let p = await parPalette("Niveau suivant");
  e = await attendreEtat((x) => x.niveau === "2");
  const attendues = ["Niveau suivant", "Niveau précédent", "Vue pilotage", "Afficher la vision M-1", "Garder le Gantt", "Exporter le Gantt en PNG", "Exporter le Gantt en PDF", "Exporter le Gantt en PowerPoint", "Exporter le Gantt en Excel", "Exporter le Gantt en SVG", "Ouvrir dans Master plan"];
  constater("A66 : palette — commandes de l'écran Gantt (niveau, pilotage, vision M-1, garder, exports, Master plan) ; « Niveau suivant » passe au niveau 2", attendues.every((a) => p.ecran.includes(a)) && e.niveau === "2", `${p.lancee} ; manquent : ${attendues.filter((a) => !p.ecran.includes(a)).join(", ") || "aucune"}`);
  p = await parPalette("Vue pilotage");
  e = await attendreEtat((x) => x.pilotage === "true");
  constater("A66 : palette — « Vue pilotage » bascule la vue", e.pilotage === "true" && e.rouges === 0, p.lancee);
  await parPalette("Vue complète");
  await parPalette("Niveau précédent");
  e = await attendreEtat((x) => x.niveau === "1" && x.pilotage === "false");
  constater("A66 : palette — « Vue complète » et « Niveau précédent » ramènent le Gantt de départ", e.niveau === "1" && e.pilotage === "false" && e.lignes === lignesDetail, `niveau ${e.niveau}, pilotage ${e.pilotage}, ${e.lignes} lignes`);
  await fermerMessages();

  // 3. Provision marquée : gardée dans l'étude ; l'annuler de l'étude la retire, le rétablir la remet.
  await ouvrirVolet("provisions");
  const rouges = e.rouges;
  await cliquer(`document.querySelector('[data-essai="provision-57"] [role="switch"]')`);
  e = await attendreEtat((x) => x.provisions === 1 && x.rouges > rouges);
  constater("A42 : « Provision pour aléas » marquée — segment rouge, liste des provisions de l'étude", e.provisions === 1 && e.rouges > rouges && e.bandeau?.provision === 15, `${e.provisions} provision, ${e.rouges} rouges, bandeau ${JSON.stringify(e.bandeau)}`);
  await capture("E2-provision");
  await fermerMessages();
  await cliquer(barre("annuler"));
  e = await attendreEtat((x) => x.provisions === 0);
  constater("A42 : annuler de l'étude — la provision est retirée, le Gantt refait", e.provisions === 0 && e.rouges === rouges && e.bandeau?.provision === 0, `${e.provisions} provision, ${e.rouges} rouges`);
  await cliquer(barre("retablir"));
  e = await attendreEtat((x) => x.provisions === 1);
  constater("A42 : rétablir de l'étude — la provision revient", e.provisions === 1 && e.rouges > rouges);

  // 4. Garder, renommer.
  await fermerMessages();
  await cliquer(sel("garder"));
  e = await attendreEtat((x) => x.gardes === 1);
  constater("A47 : Gantt de la cible gardé dans l'étude", e.gardes === 1);
  await ouvrirVolet("gardes");
  await cliquer(`document.querySelector('[data-essai="garde-gantt-58"] [data-essai="renommer"]')`);
  await edge.fill("Fin de projet — octobre");
  await edge.key("Enter");
  await sleep(400);
  const nomGarde = await edge.evaluate(`document.querySelector('[data-essai="garde-gantt-58"] [data-essai="ouvrir"] b')?.textContent ?? ""`);
  constater("A47 : Gantt gardé renommé sur place", nomGarde === "Fin de projet — octobre", nomGarde);

  // 5. Série sur trois cibles saisies : un Gantt gardé par cible, celui de 58 remplacé.
  await cliquer(`document.querySelector('[data-essai="saisie-cibles"] textarea')`);
  await edge.fill("58, 43 26 999");
  await cliquer(sel("ajouter-cibles"));
  await sleep(500);
  const cibles = await edge.evaluate(`[...document.querySelectorAll('[data-essai="serie"] li[data-essai^="cible-"]')].map((li) => li.dataset.essai.slice(6)).join(",")`);
  const reste = await edge.evaluate(`document.querySelector('[data-essai="saisie-cibles"] textarea').value`);
  constater("A48 : cibles saisies — trois ajoutées à la liste de l'étude, la clé absente de M reste dans le champ", cibles === "58,43,26" && reste === "999", `liste ${cibles}, champ « ${reste} »`);
  await fermerMessages();
  p = await parPalette("Lancer la série");
  e = await attendreEtat((x) => x.gardes === 3, 20000);
  constater("A66 : palette — « Lancer la série » génère les Gantt des cibles retenues", p.lancee.startsWith("Lancer la série : 3 Gantt") && e.gardes === 3, p.lancee);
  const gardes = await edge.evaluate(`[...document.querySelectorAll('[data-essai^="garde-"] [data-essai="ouvrir"] b')].map((b) => b.textContent).join(" | ")`);
  constater("A48 : série — trois Gantt gardés, celui de « Fin de projet » remplacé sous son nom", e.gardes === 3 && gardes.includes("Fin de projet — octobre") && gardes.includes("Fin de montage") && gardes.includes("Équipements livrés"), gardes);
  await capture("E3-serie");

  // 6. Fusion des trois, export groupé.
  await fermerMessages();
  for (const id of ["gantt-58", "gantt-43", "gantt-26"]) await cliquer(`document.querySelector('[data-essai="garde-${id}"] [data-essai="cocher"]')`);
  p = await parPalette("Fusionner les");
  e = await attendreEtat((x) => x.garde.startsWith("fusion-") && x.gardes === 4);
  constater("A66 : palette — « Fusionner les 3 Gantt cochés »", p.lancee === "Fusionner les 3 Gantt cochés", p.lancee);
  constater("A49 : fusion — un Gantt gardé de plus, ouvert, qui réunit les trois chemins sans doublon", e.garde.startsWith("fusion-") && e.gardes === 4 && Number(e.lignes) >= Number(lignesDetail), `${e.garde}, ${e.lignes} lignes (cible seule : ${lignesDetail})`);
  await capture("E4-fusion");
  await fermerMessages();
  await cliquer(sel("groupe-pptx"));
  let taille = await recu("Gantt gardés (3).pptx", 20000, 30000);
  constater("A50 : export groupé PowerPoint des trois Gantt cochés", taille > 0, `${taille} octets`);

  // 7. Suppression, puis son annulation par le message.
  await fermerMessages();
  await cliquer(`document.querySelector('[data-essai="garde-gantt-26"] [data-essai="supprimer"]')`);
  e = await attendreEtat((x) => x.gardes === 3);
  constater("A47 : Gantt gardé supprimé", e.gardes === 3);
  await cliquer(`[...document.querySelectorAll('.messages .message-action')].find((b) => b.textContent === "Annuler")`);
  e = await attendreEtat((x) => x.gardes === 4);
  constater("A47 : suppression annulée par le message", e.gardes === 4);

  // 8. Retouche non gardée puis écran quitté : un message propose de garder ; Gantt gardés et provisions vivent dans l'étude.
  await fermerMessages();
  await cliquer(sel("revenir"));
  e = await attendreEtat((x) => x.garde === "" && x.legende.length > 0);
  await cliquer(sel("legende"));
  await auMenu("Retirer la légende");
  e = await attendreEtat((x) => x.legende.length === 0 && x.nonGarde);
  constater("A51 : légende retirée à la main — « retouches non gardées » affiché", e.nonGarde && e.legende.length === 0);
  await cliquer(sel("rail-synthese"));
  const quitte = await edge.until(`[...document.querySelectorAll(".messages .message")].find((m) => m.textContent.includes("retouches non gardées"))?.textContent`, 4000);
  await cliquer(`[...document.querySelectorAll(".messages .message")].find((m) => m.textContent.includes("retouches non gardées")).querySelector(".message-action")`);
  await sleep(500);
  await cliquer(sel("rail-gantt"));
  await edge.until(`document.querySelector('.ed-page g[data-role="item"]')`, 15000);
  e = await attendreEtat((x) => x.gardes === 4 && x.provisions === 1);
  constater("A47 : retour à l'écran — Gantt gardés et provisions retrouvés dans l'étude, Gantt de la cible refait", e.gardes === 4 && e.provisions === 1 && e.garde === "" && e.legende.length > 0 && !e.nonGarde, `${e.gardes} gardés, ${e.provisions} provision`);
  await ouvrirVolet("gardes");
  await cliquer(`document.querySelector('[data-essai="garde-gantt-58"] [data-essai="ouvrir"]')`);
  e = await attendreEtat((x) => x.garde === "gantt-58");
  constater("A51 : écran quitté avec des retouches — le message propose de garder, « Garder » met le Gantt retouché dans l'étude (sans légende)", /Fin de projet/.test(quitte ?? "") && e.legende.length === 0 && e.gardes === 4, quitte ?? "aucun message");
  await cliquer(sel("revenir"));
  await attendreEtat((x) => x.garde === "");

  // Ctrl+Z sur l'écran Gantt : il rend la dernière retouche du Gantt, sans défaire l'étude.
  await cliquer(sel("commentaires"));
  e = await attendreEtat((x) => x.objets > 0);
  const encadres = e.objets;
  await edge.key("z", 2);
  e = await attendreEtat((x) => x.objets === 0);
  constater("A51 : Ctrl+Z — les commentaires posés sont retirés ; l'étude garde ses Gantt et ses provisions", encadres > 0 && e.objets === 0 && e.gardes === 4 && e.provisions === 1, `${encadres} encadrés puis ${e.objets}, ${e.gardes} gardés, ${e.provisions} provision`);

  // 9. Sans M-1 : la vision M-1 est éteinte et dite.
  await cliquer(sel("menu-m1"));
  await auMenu("Aucune");
  e = await attendreEtat((x) => x.sansM1);
  const visionEteinte = await edge.evaluate(`${sel("vision")}.disabled`);
  constater("A43 : sans M-1 — vision M-1 désactivée, l'écran le dit", e.sansM1 && visionEteinte && e.pointilles === 0, `mention ${e.sansM1}, bouton éteint ${visionEteinte}`);
  await capture("E5-sans-m1");

  // 10. Cible absente du planning M : « Reprise d'étanchéité », nouvelle dans octobre, avec septembre pour M.
  await chercherCible("Reprise", "61 · Reprise");
  await attendreEtat((x) => x.cible === "61");
  await cliquer(sel("menu-m"));
  await auMenu("Septembre 2026");
  e = await attendreEtat((x) => x.sansPhase);
  const vide = await edge.evaluate(`document.querySelector('[data-essai="sans-phase"]')?.textContent ?? ""`);
  constater("A38 : cible absente de M — état vide qui le dit, Gantt gardés toujours ouvrables", e.sansPhase && vide.includes("61") && e.gardes === 4, vide.slice(0, 120));
  await capture("E6-cible-absente");
}

/** Sur la page construite, étude créée par dépôt des plannings lus du jeu d'essai (M et M-1, en XER ou en XML) : cible en fin de planning, Gantt, vision M-1, exports PowerPoint et Excel. */
async function scenarioPlannings(format) {
  const jeu = join(dirname(fileURLToPath(import.meta.url)), "..", "jeu-essai", "analyse");
  await edge.until("!!" + sel("exemple"), 15000);
  await edge.files('[data-essai="champ-plannings"]', [join(jeu, `M-1.${format}`), join(jeu, `M.${format}`)]);
  await edge.until(`!!${sel("ecran-plannings")} && document.querySelectorAll('[data-essai="version"]').length === 2 && document.querySelectorAll('[data-essai="lecture"]').length === 0`, 30000);
  await sleep(700);
  const versions = await edge.evaluate(`[...document.querySelectorAll('[data-essai="version"]')].map((v) => v.dataset.role).join(",")`);
  await cliquer(sel("rail-gantt"));
  await edge.until("!!" + sel("sans-phase"), 10000);
  await sleep(600);
  const vide = await edge.evaluate(`${sel("sans-phase")}.textContent`);
  constater(`plannings ${format.toUpperCase()} lus : étude de deux versions, écran Gantt sans cible qui le dit`, versions === "m,m1" && /Aucune cible choisie/.test(vide), `${versions} ; ${vide.slice(0, 60)}`);

  // Cible en fin de planning, cherchée par son nom : son Gantt, une ligne par phase.
  await chercherCible("Fin de projet", "Fin de projet");
  let e = await attendreEtat((x) => x.titre === "Fin de projet" && x.items > 0, 15000);
  constater(`${format.toUpperCase()} : Gantt de « Fin de projet » — lignes, barres, bandeau`, e.titre === "Fin de projet" && Number(e.lignes) > 2 && e.items > 2 && e.bandeau?.pilotage > 0, `${e.lignes} lignes, ${e.items} barres, bandeau ${JSON.stringify(e.bandeau)}`);
  await capture(`P-${format}-1-gantt`);

  // Vision M-1 : position précédente, écarts par phase.
  await cliquer(sel("vision"));
  await auMenu("Afficher la vision M-1");
  e = await attendreEtat((x) => x.pointilles > 0);
  const ecarts = e.textes.filter((t) => /^[+−]?\d+\sj$/.test(t));
  constater(`${format.toUpperCase()} : vision M-1 — position précédente et écarts de fin par phase, glissements de la réalisation compris`, e.pointilles > 0 && e.textes.includes("Écart de fin") && ecarts.some((t) => t.startsWith("+")), ecarts.join(" "));
  await capture(`P-${format}-2-vision-m1`);

  // Exports PowerPoint et Excel, gardés dans l'atelier pour le contrôle par Office.
  await fermerMessages();
  await exporterEn("PowerPoint");
  let taille = await recu("Fin de projet.pptx", 15000);
  constater(`${format.toUpperCase()} : export PowerPoint reçu`, taille > 0, `${taille} octets`);
  await exporterEn("Excel");
  taille = await recu("Fin de projet.xlsx", 5000);
  constater(`${format.toUpperCase()} : export Excel reçu`, taille > 0, `${taille} octets`);
}

try {
  await edge.downloads(telechargements);
  await edge.goto(pathToFileURL(page).href);
  if (mode === "banc") await scenarioBanc();
  else if (mode === "exemple") await scenarioEtude();
  else await scenarioPlannings(mode);
  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.join(" | "));
  console.log("Fichiers reçus : " + (await readdir(telechargements)).join(", "));
} catch (erreur) {
  constater("scénario mené jusqu'au bout", false, erreur.stack);
  await capture("erreur").catch(() => {});
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

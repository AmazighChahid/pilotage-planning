// Scénario Edge du lot 7 (affectation, format d'un élément, format d'un objet), sur le banc src\panneaux\affectation\banc.tsx.
//   node affectation.mjs <banc.html> <dossier des captures>
import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const [page, captures] = process.argv.slice(2);
await mkdir(captures, { recursive: true });
// Profil d'Edge et fichiers de travail dans l'atelier du lot.
const atelier = join(tmpdir(), "mplan-affectation");
const edge = await launch({ port: 9357, width: 1900, height: 1100, profile: join(atelier, "profil-edge") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const bilan = async () => JSON.parse(await edge.evaluate(`document.querySelector('[data-essai="bilan"]').textContent`));
const essai = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const capture = (nom) => edge.screenshot(join(captures, `07-${nom}.png`));
// Ligne du tableau des tâches par sa clé, et son bouton Lier / Délier.
const ligne = (cle) => `document.querySelector('.aff-defile [data-cle="${cle}"]')`;
const boutonLier = (cle) => `document.querySelector('.aff-defile [data-cle="${cle}"] .aff-lier')`;
const texteDe = (expr) => edge.evaluate(`(${expr})?.textContent ?? null`);
// Remplit le champ désigné : focus par un clic, puis saisie.
const saisir = async (expr, texte) => { await edge.click(expr); await edge.fill(texte); await sleep(250); };
const filtre = `document.querySelector('.aff-filtre input')`;

try {
  await edge.goto(pathToFileURL(page).href);
  await edge.until(`document.querySelector('.aff-element') && document.querySelector('svg [data-id]')`, 15000);
  await sleep(500);
  await capture("1-tiers");

  // Sans phase choisie : au survol d'une ligne, « Rattacher » grisé (son infobulle dit de choisir une phase) et « + Phase ».
  const l3 = await edge.center(ligne("3"));
  await edge.mouse("mouseMoved", l3.x, l3.y);
  await sleep(300);
  const sansPhase = await edge.evaluate(`(() => { const l = ${ligne("3")}; const r = l.querySelector('[data-essai="rattacher-inactif"]'); const p = l.querySelector('[data-essai="en-phase"]'); return JSON.stringify({ inactif: r?.getAttribute("aria-disabled"), vu: r ? getComputedStyle(r).opacity : null, phase: p ? p.textContent + "|" + getComputedStyle(p).opacity : null, consigne: document.querySelector('.aff-consigne-texte').textContent }); })()`);
  const sp = JSON.parse(sansPhase);
  constater("sans phase choisie : « Rattacher » grisé et « + Phase » au survol ; la consigne le dit", sp.inactif === "true" && Number(sp.vu) > 0.3 && sp.phase === "Phase|1" && /Choisissez d'abord une phase/.test(sp.consigne), sansPhase);
  await edge.mouse("mouseMoved", (await edge.center(`${ligne("3")}.querySelector('[data-essai="rattacher-inactif"]')`)).x, l3.y);
  await sleep(900);
  constater("« Rattacher » grisé : infobulle « Choisissez d'abord une phase dans la liste au-dessus »", (await edge.evaluate(`document.querySelector('.infobulle')?.textContent ?? ""`)) === "Choisissez d'abord une phase dans la liste au-dessus");

  // Choisir une phase : sélection de la page, ses tâches liées dépliées sous elle (sans édition), contour sur la page.
  await edge.click(`document.querySelector('[data-element="s1:1"]')`);
  await sleep(400);
  let b = await bilan();
  constater("choisir une phase la choisit sur la page", b.selection.genre === "element" && b.selection.ids[0] === "s1:1", JSON.stringify(b.selection));
  const liees = await edge.evaluate(`[...document.querySelectorAll('[data-essai="taches-liees"] .aff-liee b')].map((n) => n.textContent).join()`);
  constater("phase choisie : ses tâches liées dépliées sous elle, édition fermée", liees.length > 0 && liees.split(",").length === b.element.cles.length && !(await edge.evaluate(`!!${essai("edition")}`)), liees);
  constater("phase mise en lumière sur la page", !!(await edge.evaluate(`!!document.querySelector('svg .scene-selection')`)));
  await capture("2-phase-choisie");
  // Le crayon de la ligne paraît au survol et ouvre l'édition ; « Replier » la referme, la phase reste choisie.
  const crayon = `document.querySelector('[data-element="s1:1"]').parentElement.querySelector('[data-essai="modifier-element"]')`;
  const opaciteCrayon = () => edge.evaluate(`getComputedStyle(${crayon}).opacity`);
  const ailleurs = await edge.center(`document.querySelector('.aff-phases .aff-section-tete h3')`);
  await edge.mouse("mouseMoved", ailleurs.x, ailleurs.y);
  await sleep(300);
  const crayonAuRepos = await opaciteCrayon();
  const pc = await edge.center(`document.querySelector('[data-element="s1:1"]')`);
  await edge.mouse("mouseMoved", pc.x, pc.y);
  await sleep(300);
  constater("crayon caché au repos, visible au survol de la ligne", crayonAuRepos === "0" && (await opaciteCrayon()) === "1", `${crayonAuRepos} puis ${await opaciteCrayon()}`);
  await edge.click(crayon);
  await edge.until(`!!${essai("edition")}`, 3000);
  await sleep(400);
  constater("crayon : édition de la phase ouverte", !!(await edge.evaluate(`!!${essai("edition")} && !!${essai("taches-liees")}`)));
  await capture("2b-edition-crayon");
  await edge.click(essai("replier-edition"));
  await sleep(500);
  b = await bilan();
  constater("« Replier » ferme l'édition, la phase reste choisie", !(await edge.evaluate(`!!${essai("edition")}`)) && b.selection.ids[0] === "s1:1");

  // Lier la tâche n° 28, puis la délier.
  await saisir(filtre, "28");
  const filtre28 = await edge.evaluate(`[...document.querySelectorAll('.aff-defile [data-cle]')].map((n) => n.dataset.cle + (n.classList.contains("contexte") ? "~" : "")).join()`);
  constater("filtre « 28 » : la tâche et sa récapitulative en contexte", filtre28 === "27~,28", filtre28);
  await edge.click(boutonLier("28"));
  await sleep(300);
  b = await bilan();
  constater("lier la tâche n° 28", b.element.cles.includes("28"), JSON.stringify(b.element.cles));
  constater("bouton devenu « Détacher »", (await texteDe(boutonLier("28"))) === "Détacher");
  await capture("3-liee-28");
  await edge.click(boutonLier("28"));
  await sleep(300);
  b = await bilan();
  constater("délier la tâche n° 28", !b.element.cles.includes("28"), JSON.stringify(b.element.cles));

  // Créer une phase par son nom : nature proposée, phase choisie.
  await saisir(filtre, "");
  await edge.click(essai("nouvelle-phase"));
  await sleep(300);
  await edge.evaluate(`document.querySelector('.aff-creation input').focus()`);
  await edge.fill("Consultation des entreprises");
  await edge.key("Enter");
  await sleep(400);
  b = await bilan();
  constater("phase créée et choisie", b.element && b.element.nom === "Consultation des entreprises" && b.element.cles.length === 0, JSON.stringify(b.element));
  constater("R-nature : nature proposée d'après le nom", b.element?.nature === "marches", b.element?.nature);
  const creee = b.element.id;

  // La lier à deux tâches : clic sur la ligne 13, Maj+clic sur la 14, « Lier la sélection ».
  const p13 = await edge.center(ligne("13"));
  await edge.clickAt(p13.x - p13.w / 3, p13.y);
  const p14 = await edge.center(ligne("14"));
  await edge.mouse("mouseMoved", p14.x - p14.w / 3, p14.y);
  await edge.mouse("mousePressed", p14.x - p14.w / 3, p14.y, { buttons: 1, modifiers: 8 });
  await edge.mouse("mouseReleased", p14.x - p14.w / 3, p14.y, { modifiers: 8 });
  await sleep(200);
  constater("Maj+clic : deux lignes choisies", (await edge.evaluate(`document.querySelectorAll('.aff-defile .aff-ligne.choisie').length`)) === 2);
  await capture("4-selection");
  await edge.click(essai("lier-selection"));
  await sleep(300);
  b = await bilan();
  constater("nouvelle phase liée aux tâches 13 et 14", b.element.id === creee && b.element.cles.join() === "13,14", JSON.stringify(b.element.cles));
  constater("la nouvelle phase se dessine", !!(await edge.evaluate(`!!document.querySelector('svg [data-id="${creee}"]')`)));
  await capture("5-phase-liee");

  // Filtrer par le nom, puis les non rattachées d'une source qui en a.
  await saisir(filtre, "etudes");
  const etudes = await edge.evaluate(`[...document.querySelectorAll('.aff-defile .aff-ligne:not(.contexte) .aff-nom-texte')].map((n) => n.textContent)`);
  constater("filtre par le nom, sans accents", etudes.length > 0 && etudes.every((t) => /Études/.test(t)), etudes.join(" | "));
  await saisir(filtre, "");
  await edge.click(`[...document.querySelectorAll('.aff > .onglets [role="tab"]')].find((o) => o.textContent.startsWith("Sous-projet D"))`);
  await sleep(300);
  await edge.click(`document.querySelector('.aff-bilan-orphelines')`);
  await sleep(300);
  const orphelines = await edge.evaluate(`[...document.querySelectorAll('.aff-defile [data-cle]')].map((n) => n.dataset.cle).join()`);
  constater("non rattachées seulement (sous-projet D), avec leur récapitulative", orphelines === "22,23,24,25,26", orphelines);
  await capture("6-non-rattachees");
  await edge.click(`document.querySelector('.aff-bilan-orphelines')`);

  // Plein écran : phases à gauche, tâches à droite avec début, fin, avancement.
  await edge.click(`[...document.querySelectorAll('.aff-tete [role="radio"]')].find((o) => o.textContent === "Plein écran")`);
  await sleep(500);
  b = await bilan();
  constater("plein écran", b.affectation === "plein" && (await edge.evaluate(`[...document.querySelectorAll('.aff-entete [role="columnheader"]')].some((c) => c.textContent === "Début")`)));
  await capture("7-plein-ecran");

  // Vitesse : la source de 3 000 tâches, virtualisée.
  await edge.click(`[...document.querySelectorAll('.aff > .onglets [role="tab"]')].find((o) => o.textContent.startsWith("Gros planning"))`);
  await sleep(400);
  const rendues = await edge.evaluate(`document.querySelectorAll('.aff-defile [data-cle]').length`);
  const hauteur = await edge.evaluate(`document.querySelector('.aff-defile').scrollHeight`);
  constater("3 000 tâches : quelques dizaines de lignes dans le DOM", rendues > 10 && rendues < 120 && hauteur > 3000 * 27, `${rendues} lignes rendues, ${hauteur} px`);
  const duree = await edge.evaluate(`new Promise((fin) => { const d = document.querySelector('.aff-defile'); const t0 = performance.now(); let n = 0; const pas = () => { d.scrollTop += 900; n++; if (n < 90) requestAnimationFrame(pas); else fin(Math.round(performance.now() - t0)); }; requestAnimationFrame(pas); })`);
  constater("défilement de bout en bout : 90 images sans à-coup", duree < 90 * 34, `${duree} ms pour 90 images (${(duree / 90).toFixed(1)} ms par image)`);
  await capture("8-trois-mille");

  // Arbre des tâches : source à cinq niveaux (148 tâches, 52 jusqu'au niveau 3), en plein écran.
  const onglet = (nom) => `[...document.querySelectorAll('.aff > .onglets [role="tab"]')].find((o) => o.textContent.startsWith("${nom}"))`;
  const compte = () => edge.evaluate(`+document.querySelector('[data-essai="arbre"]').getAttribute('aria-rowcount')`);
  const niveauMax = () => edge.evaluate(`Math.max(...[...document.querySelectorAll('.aff-defile [aria-level]')].map((n) => +n.getAttribute('aria-level')))`);
  const chevron = (cle) => `document.querySelector('.aff-defile [data-cle="${cle}"] .aff-chevron')`;
  const bouton = (texte) => `[...document.querySelectorAll('[data-essai="niveaux"] button')].find((b) => b.textContent === "${texte}")`;
  await edge.click(onglet("Projet profond"));
  await sleep(400);
  constater("arbre : à l'ouverture, niveaux 1 à 3 seulement", (await compte()) === 52 && (await niveauMax()) === 3, `${await compte()} lignes, niveau ${await niveauMax()} au plus`);
  constater("arbre : une tâche de niveau 3 repliée dit combien elle cache", (await texteDe(`document.querySelector('.aff-defile [aria-level="3"][aria-expanded="false"] .aff-caches')`)) === "4");
  await edge.click(chevron("2001"));
  await sleep(250);
  const replie = await compte();
  await edge.click(chevron("2001"));
  await sleep(250);
  constater("arbre : replier puis déplier une tâche de niveau 1", replie === 40 && (await compte()) === 52, `${replie} puis ${await compte()} lignes`);
  await edge.click(bouton("1"));
  await sleep(250);
  const niveau1 = await compte();
  await edge.click(bouton("Tout"));
  await sleep(250);
  constater("arbre : bouton de niveau 1 puis « Tout »", niveau1 === 4 && (await compte()) === 148, `${niveau1} puis ${await compte()} lignes`);
  const numeros = await edge.evaluate(`[...document.querySelectorAll('.aff-defile [data-cle] .aff-wbs')].slice(0, 5).map((n) => n.textContent).join(" ")`);
  constater("arbre : numéros WBS lus sur les lignes", numeros === "1 1.1 1.1.1 1.1.1.1 1.1.1.1.1", numeros);
  const traits = await edge.evaluate(`[...document.querySelectorAll('.aff-defile [aria-level="3"]')].every((n) => n.querySelectorAll('.aff-guide').length === 2) && document.querySelectorAll('.aff-defile [aria-level="5"] .aff-guide').length > 0`);
  constater("arbre : traits de niveau (deux sur une ligne de niveau 3)", traits);
  await edge.click(`document.querySelector('.aff-defile [data-cle="2001"] .aff-nom-texte')`);
  await edge.key("ArrowLeft");
  await sleep(250);
  const auClavier = await edge.evaluate(`document.querySelector('.aff-defile [data-cle="2001"]').getAttribute('aria-expanded')`);
  await edge.key("ArrowRight");
  await sleep(250);
  constater("arbre : flèche gauche replie, flèche droite déplie", auClavier === "false" && (await edge.evaluate(`document.querySelector('.aff-defile [data-cle="2001"]').getAttribute('aria-expanded')`)) === "true");
  await edge.click(bouton("1"));
  await sleep(250);
  await saisir(filtre, "visa du contr");
  const filtrees = await compte();
  const avecNiveau5 = await niveauMax();
  await saisir(filtre, "");
  constater("arbre : le filtre déplie (tâches et ancêtres), le vider rend le repli", filtrees === 52 && avecNiveau5 === 5 && (await compte()) === 4, `${filtrees} lignes filtrées (niveau ${avecNiveau5}), puis ${await compte()}`);
  await saisir(filtre, "1.2");
  const parWbs = await edge.evaluate(`[...document.querySelectorAll('.aff-defile .aff-ligne:not(.contexte) .aff-wbs')].map((n) => n.textContent).slice(0, 3).join(" ")`);
  await saisir(filtre, "");
  constater("arbre : filtre par numéro WBS", parWbs === "1.2 1.2.1 1.2.1.1", parWbs);
  // Lier une tâche de niveau 3 après dépliage, à la première phase de la source.
  await edge.click(`document.querySelector('[data-element="s6:2001"]')`);
  await sleep(300);
  await edge.click(chevron("2001"));
  await sleep(200);
  await edge.click(chevron("2002"));
  await sleep(200);
  await edge.click(boutonLier("2003"));
  await sleep(300);
  b = await bilan();
  constater("arbre : lier une tâche de niveau 3 après dépliage", b.element?.id === "s6:2001" && b.element.cles.includes("2003"), JSON.stringify(b.element?.cles));
  await edge.click(chevron("2003"));
  await sleep(200);
  const p2004 = await edge.center(ligne("2004"));
  await edge.mouse("mouseMoved", p2004.x, p2004.y);
  await sleep(250);
  constater("arbre : le trait du groupe survolé s'allume", (await edge.evaluate(`document.querySelectorAll('.aff-defile .aff-guide.allume').length`)) >= 2);
  await capture("16-arbre-plein");
  await edge.click(`[...document.querySelectorAll('.aff-tete [role="radio"]')].find((o) => o.textContent === "Volet")`);
  await sleep(500);
  const q2004 = await edge.center(ligne("2004"));
  await edge.mouse("mouseMoved", q2004.x - q2004.w / 4, q2004.y);
  await sleep(250);
  await capture("15-arbre-tiers");

  // Correspondance des activités (F11) : le fichier téléchargé.
  const telechargements = join(atelier, "telechargements");
  await rm(telechargements, { recursive: true, force: true });
  await mkdir(telechargements, { recursive: true });
  await edge.downloads(telechargements);
  await edge.click(essai("exporter-correspondance"));
  let fichiers = [];
  for (let i = 0; i < 50 && !fichiers.some((f) => f.endsWith(".csv")); i++) { await sleep(100); fichiers = await readdir(telechargements); }
  const csv = fichiers.find((f) => f.endsWith(".csv"));
  const contenu = csv ? await readFile(join(telechargements, csv), "utf8") : "";
  const lignesCsv = contenu.replace(/^﻿/, "").trim().split("\r\n");
  constater("correspondance exportée en CSV", contenu.startsWith("﻿") && lignesCsv[0] === "Sous-projet;Phase;Genre;N° uniques liés;Tâches liées;Début;Fin" && lignesCsv.some((l) => l.startsWith("Sous-projet A;Consultation des entreprises;Phase;13, 14;")), `${csv} : ${lignesCsv.length - 1} lignes`);

  // Masquer, puis rouvrir.
  await edge.click(essai("masquer-affectation"));
  await sleep(400);
  b = await bilan();
  constater("masquer le panneau", b.affectation === "masque" && !(await edge.evaluate(`!!document.querySelector('.aff')`)));
  await edge.click(essai("rouvrir"));
  await sleep(400);
  b = await bilan();
  constater("rouvrir en un tiers", b.affectation === "tiers");

  // Format d'un élément : couleur changée → retouche → rendre aux réglages.
  await edge.click(essai("choisir-realisation"));
  await sleep(400);
  const origine = () => texteDe(essai("couleur-origine"));
  const avant = await origine();
  constater("provenance de la couleur : nature", avant === "Nature", avant);
  await capture("9-format-element");
  await edge.click(`document.querySelector('[data-essai="couleur"] .fmt-teinte[title="#009CBC"]')`);
  await sleep(300);
  b = await bilan();
  constater("couleur retouchée", b.retouches?.style?.couleur === "#009CBC" && (await origine()) === "Retouche", JSON.stringify(b.retouches));
  await capture("10-format-retouche");
  await edge.click(essai("couleur-rendre"));
  await sleep(300);
  b = await bilan();
  constater("rendre aux réglages : retouche ôtée, provenance revenue", !b.retouches?.style?.couleur && (await origine()) === "Nature", JSON.stringify(b.retouches));
  await edge.click(essai("choisir-deux"));
  await sleep(300);
  constater("deux éléments de natures différentes : couleur mixte", !!(await edge.evaluate(`!!document.querySelector('[data-essai="couleur"] .fmt-mixte')`)));
  await capture("11-format-mixte");

  // Format d'un objet : police, puis rattachement à la page sans déplacement.
  await edge.click(essai("choisir-objet"));
  await sleep(400);
  b = await bilan();
  const encadre = b.objets.find((o) => o.type === "encadre");
  await edge.click(`document.querySelector('[data-essai="police"] .liste-declencheur')`);
  await sleep(300);
  await edge.click(`[...document.querySelectorAll('.liste-options .option')].find((o) => o.textContent.startsWith("Georgia"))`);
  await sleep(300);
  b = await bilan();
  constater("police de l'objet changée", b.objets.find((o) => o.id === encadre.id).police === "Georgia");
  const boite = `(() => { const r = [...document.querySelectorAll('svg [data-id="${encadre.id}"] rect')].at(-1).getBBox(); return [r.x, r.y].map((v) => Math.round(v * 10) / 10).join(); })()`;
  const avantBoite = await edge.evaluate(boite);
  await edge.click(`document.querySelector('[data-essai="format-objet"] .fmt-section:has([data-essai="phrase-rattachement"]) input')`);
  await sleep(300);
  await edge.click(`[...document.querySelectorAll('.liste-options .option')].find((o) => o.textContent.startsWith("La page"))`);
  await sleep(400);
  b = await bilan();
  const apresBoite = await edge.evaluate(boite);
  constater("rattaché à la page", b.objets.find((o) => o.id === encadre.id).ancre === "page");
  constater("R-ancre : l'objet n'a pas bougé", avantBoite === apresBoite, `${avantBoite} → ${apresBoite}`);
  const phrase = await texteDe(essai("phrase-rattachement"));
  constater("phrase de mise à jour", /Position fixe/.test(phrase ?? ""), phrase);
  await capture("12-format-objet");

  // Habillage clair : la même page, une phase choisie et son format ouvert.
  await edge.goto(pathToFileURL(page).href + "?clair");
  await edge.until(`document.querySelector('.aff-element') && document.querySelector('svg [data-id]')`, 15000);
  await edge.click(`document.querySelector('[data-element="s1:27"]')`);
  await sleep(500);
  await capture("13-clair");

  // Fenêtre de 1 000 px : panneau d'un tiers (≈ 333 px), habillage sombre, une phase choisie, une ligne survolée.
  await edge.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 1000, deviceScaleFactor: 1, mobile: false });
  await edge.goto(pathToFileURL(page).href);
  await edge.until(`document.querySelector('.aff-element') && document.querySelector('svg [data-id]')`, 15000);
  await edge.click(`document.querySelector('[data-element="s1:1"]')`);
  await sleep(600);
  const etroit = JSON.parse(await edge.evaluate(`JSON.stringify((() => {
    const aff = document.querySelector('.aff'), bord = aff.getBoundingClientRect().right + 0.5;
    const debordants = [...aff.querySelectorAll('*')].filter((e) => !e.closest('.onglets-liste') && e.getClientRects().length && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > bord).map((e) => e.className.baseVal ?? e.className);
    const entete = document.querySelector('.aff-entete'), nom = entete.children[1];
    const coupes = [...document.querySelectorAll('.aff-tete h2 span, .aff-bilan > *')].filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);
    return { largeur: Math.round(aff.getBoundingClientRect().width), defile: aff.scrollWidth - aff.clientWidth, debordants: [...new Set(debordants)].slice(0, 5), nom: Math.round(nom.getBoundingClientRect().width), table: Math.round(entete.getBoundingClientRect().width), titre: [...document.querySelectorAll('.aff-tete h2 span')].filter((e) => e.getClientRects().length).map((e) => e.textContent).join(), coupes, lier: getComputedStyle(document.querySelector('.aff-defile [data-cle="3"] .aff-actions')).opacity };
  })())`));
  constater("étroit : aucun débordement horizontal du panneau", etroit.defile <= 0 && etroit.debordants.length === 0, `${etroit.largeur} px, ${JSON.stringify(etroit.debordants)}`);
  constater("étroit : la colonne du nom fait au moins la moitié du tableau", etroit.nom * 2 >= etroit.table, `${etroit.nom} px sur ${etroit.table} px`);
  constater("étroit : titre court entier, bilan sans libellé coupé", etroit.titre === "Rattachement" && etroit.coupes.length === 0, `${etroit.titre} ; ${JSON.stringify(etroit.coupes)}`);
  constater("étroit : « Rattacher » caché hors de la ligne survolée", etroit.lier === "0", `opacité ${etroit.lier}`);
  const p3 = await edge.center(ligne("3"));
  await edge.mouse("mouseMoved", p3.x, p3.y);
  await sleep(300);
  constater("étroit : « Rattacher » paraît sur la ligne survolée", (await edge.evaluate(`getComputedStyle(document.querySelector('.aff-defile [data-cle="3"] .aff-actions')).opacity`)) === "1");
  await capture("14-etroit");
  await edge.click(`[...document.querySelectorAll('.aff > .onglets [role="tab"]')].find((o) => o.textContent.startsWith("Projet profond"))`);
  await sleep(300);
  await edge.click(`document.querySelector('[data-element="s6:2001"]')`);
  await sleep(500);
  const arbreEtroit = JSON.parse(await edge.evaluate(`JSON.stringify((() => { const aff = document.querySelector('.aff'), bord = aff.getBoundingClientRect().right + 0.5; const lignes = [...document.querySelectorAll('.aff-defile [aria-level="3"] .aff-nom-texte')]; return { deborde: [...aff.querySelectorAll('.aff-table *')].some((e) => e.getClientRects().length && e.getBoundingClientRect().right > bord), lisibles: lignes.filter((n) => n.scrollWidth <= n.clientWidth).length, total: lignes.length, coupes: [...new Set(lignes.filter((n) => n.scrollWidth > n.clientWidth).map((n) => n.textContent + " " + n.clientWidth + "/" + n.scrollWidth))] }; })())`));
  constater("étroit : arbre à trois niveaux sans débordement, noms de niveau 3 entiers", !arbreEtroit.deborde && arbreEtroit.total > 0 && arbreEtroit.lisibles === arbreEtroit.total, JSON.stringify(arbreEtroit));
  const r2003 = await edge.center(ligne("2003"));
  await edge.mouse("mouseMoved", r2003.x - r2003.w / 4, r2003.y);
  await sleep(250);
  await capture("17-arbre-etroit");
  // « + Phase » au survol d'une ligne : une phase de cette tâche, choisie aussitôt.
  await edge.click(`${ligne("2003")}.querySelector('[data-essai="en-phase"]')`);
  await sleep(400);
  b = await bilan();
  constater("« + Phase » : une phase née de la tâche 2003, choisie", b.selection.ids.length === 1 && b.selection.ids[0] !== "s6:2001" && JSON.stringify(b.element?.cles) === '["2003"]', JSON.stringify(b.element?.cles));
  await edge.send("Emulation.clearDeviceMetricsOverride");

  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.join(" | "));
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

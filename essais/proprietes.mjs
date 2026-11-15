// Scénario Edge du lot 8 : chaque onglet des propriétés change le document et la page ; une règle « avancement = 100 → gris » ; deux gabarits appliqués et annulés ; un gabarit enregistré, exporté, supprimé, réimporté ; aucun défilement horizontal, à 400 puis 340 px de large.
// Suite : chaque réglage de F18, F19, F22, F23, F24, F26, F27, F29, F36 joué à la souris ou au clavier, puis lu dans le document et sur la page dessinée ; panneau à 280 et 480 px sans contrôle qui dépasse ni libellé tronqué.
// Suite 2 : six formes, quatre motifs, bordure, hauteur, douze symboles, taille ; légende (entrée masquée, renommée, positions, titre, masquée) ; formats 4:3, A4, A3, personnalisé, marge ; chiffres clés, zébrage ; gabarit gardé après réinitialisation des préférences.
//   node proprietes.mjs <banc.html> <dossier des captures> [suite | suite2]    « suite » : les deux suites ; « suite2 » : la seconde seule
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const [page, captures, partie] = process.argv.slice(2);
await mkdir(captures, { recursive: true });
const telechargements = join(captures, "telechargements");
await rm(telechargements, { recursive: true, force: true });
await mkdir(telechargements, { recursive: true });
// Profil neuf à chaque passage : la mémoire du navigateur (gabarits de l'utilisateur) part vide.
await rm(join(captures, "profil-edge"), { recursive: true, force: true });
const edge = await launch({ port: 9358, width: 1600, height: 1000, profile: join(captures, "profil-edge"), args: ["--lang=fr-FR"] });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const q = (selecteur) => `document.querySelector(${JSON.stringify(selecteur)})`;
// Clic sur un élément donné par un sélecteur CSS, ou par une expression qui le rend.
const clic = (cible) => edge.click(cible.startsWith("document") || cible.startsWith("[...") ? cible : q(cible));
const bilan = async () => JSON.parse(await edge.evaluate(`${q('[data-essai="bilan"]')}.textContent`));
// Empreinte du SVG de la page : il change quand la page change.
const empreintePage = () => edge.evaluate(`(() => { const s = [...document.querySelectorAll("main section svg")].sort((a, b) => b.outerHTML.length - a.outerHTML.length)[0].outerHTML; let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h; })()`);
const debordement = () => edge.evaluate(`(() => { const d = ${q('[data-essai="defilement"]')}; return d.scrollWidth - d.clientWidth; })()`);
const capturer = (nom) => edge.screenshot(join(captures, `proprietes-${nom}.png`));
const clicTexte = (selecteur, texte) => clic(`[...document.querySelectorAll(${JSON.stringify(selecteur)})].find((e) => e.textContent.trim() === ${JSON.stringify(texte)})`);
const onglet = async (nom) => { await clicTexte('[data-essai="proprietes"] [role="tab"]', nom); await sleep(250); };
const panneau = async (nom) => { await clicTexte('[data-essai="panneau"] [role="radio"]', nom); await sleep(400); };
// Ouvre une liste par son déclencheur, puis choisit l'option dont le libellé (ou la précision) vaut le texte donné.
const choisir = async (declencheur, texte) => {
  await clic(declencheur);
  await edge.until(`document.querySelector('[role="option"]')`);
  await clic(`[...document.querySelectorAll('[role="option"]')].find((o) => o.querySelector(".option-texte > span")?.textContent === ${JSON.stringify(texte)} || o.querySelector("small")?.textContent === ${JSON.stringify(texte)})`);
  await sleep(250);
};
// Ferme les messages brefs : posés en bas à droite, ils couvrent le bas du panneau.
const sansMessages = async () => { await edge.evaluate(`document.querySelectorAll(".message .bouton-icone-seul").forEach((b) => b.click())`); await edge.until(`!document.querySelector(".message")`, 3000); };
const saisir = async (champ, texte) => { await clic(champ); await edge.fill(texte); await sleep(250); };

// Un réglage : l'action, puis document et page changés.
async function regler(nom, action, verifier = () => true) {
  await sansMessages();
  const avant = { b: await bilan(), page: await empreintePage() };
  await action();
  await sleep(300);
  const apres = { b: await bilan(), page: await empreintePage() };
  const ok = apres.b.graphique !== avant.b.graphique && apres.page !== avant.page && verifier(apres.b, avant.b);
  constater(`${nom} : document et page changent`, ok, ok ? "" : JSON.stringify({ avant: avant.b.graphique, apres: apres.b.graphique, pageAvant: avant.page, pageApres: apres.page }));
}

// Première partie : un réglage par onglet, règles, gabarits, largeurs de 400 et 340 px, habillage clair.
async function premierePartie() {
  await edge.goto(pathToFileURL(page).href + "?largeur=400");
  await edge.until(`document.querySelector('main section svg [data-id]')`, 15000);
  await sleep(500);
  constater("exemple ouvert, panneau des propriétés monté", (await bilan()).elements > 0 && (await edge.evaluate(`!!${q('[data-essai="proprietes"]')}`)));

  // Propriétés : chaque onglet, une modification, aucun défilement horizontal.
  await onglet("Page");
  await regler("Page, zébrage", () => clic('[data-essai="page-zebre"] [role="switch"]'));
  await regler("Page, format 16:9", () => choisir('[data-essai="page-format"] .liste-declencheur', "16:9"));
  constater("Page : pas de défilement horizontal", (await debordement()) <= 0);
  await capturer("1-page");

  await onglet("Axe");
  await regler("Axe, format du niveau 3", () => choisir('[data-essai="axe-niveau-3"] [data-essai="format"] .liste-declencheur', "MMMM"));
  constater("Axe : pas de défilement horizontal", (await debordement()) <= 0);
  await capturer("2-axe");
  await clic('[data-essai="axe-niveau-3"] [data-essai="format"] .liste-declencheur');
  await edge.until(`document.querySelector('[role="option"]')`);
  await capturer("2b-axe-formats");
  await edge.key("Escape");
  await sleep(200);

  await onglet("Structure");
  await regler("Structure, disposition gantt", () => clicTexte('[data-essai="structure-disposition"] [role="radio"]', "Gantt"), (b) => b.disposition === "gantt");
  constater("Structure : pas de défilement horizontal", (await debordement()) <= 0);
  await capturer("3-structure");

  await onglet("Barres");
  await regler("Barres, forme chevron", () => clic('[data-essai="barre-forme"] [aria-label="Chevron"]'));
  constater("Barres : pas de défilement horizontal", (await debordement()) <= 0);
  await capturer("4-barres");

  await onglet("Jalons");
  await regler("Jalons, symbole étoile", () => clic('[data-essai="jalon-symbole"] [aria-label="Étoile"]'));
  constater("Jalons : pas de défilement horizontal", (await debordement()) <= 0);
  await capturer("5-jalons");

  await onglet("Couleurs");
  await regler("Couleurs, palette « Lagune »", () => clicTexte(".pp-proposee", "Lagune"), (b) => b.palette[0] === "#0B4F5C");
  constater("Couleurs : pas de défilement horizontal", (await debordement()) <= 0);
  await capturer("6-couleurs");

  await onglet("Affichage");
  await regler("Affichage, pourcentage", () => clic('[data-essai="affichage-pourcentage"] [role="switch"]'));
  constater("Affichage : pas de défilement horizontal", (await debordement()) <= 0);
  await capturer("7-affichage");

  await onglet("Légende");
  await regler("Légende, position en haut", () => clicTexte('[data-essai="legende-position"] [role="radio"]', "Haut"));
  constater("Légende : pas de défilement horizontal", (await debordement()) <= 0);
  await capturer("8-legende");

  await onglet("Filtre");
  await clic('[data-essai="filtre-actif"] [role="switch"]');
  await sleep(200);
  await clic('[data-essai="ajouter-condition"]');
  await sleep(300);
  await regler("Filtre, nom contient « avant »", () => saisir('[data-essai="condition-0"] [data-essai="valeur"] input', "avant"), (b) => b.masques > 0);
  const masques = await edge.evaluate(`${q('[data-essai="filtre-masques"]')}.textContent`);
  constater("Filtre : nombre de phases et jalons masqués affiché", /^\d+ phases? ou jalons? masqués? sur \d+$/.test(masques) && !masques.startsWith("0 "), masques);
  constater("Filtre : pas de défilement horizontal", (await debordement()) <= 0);
  await capturer("9-filtre");
  await clic('[data-essai="filtre-actif"] [role="switch"]');
  await sleep(200);

  // Règles : « avancement = 100 → gris ».
  await panneau("Règles");
  await capturer("10-regles-vide");
  await clic('[data-essai="ajouter-regle"]');
  await sleep(400);
  await saisir('[data-essai="regle-nom"] input', "Terminées");
  await clic('[data-essai="regle-0"] [data-essai="ajouter-condition"]');
  await sleep(300);
  await saisir('[data-essai="regle-0"] [data-essai="condition-0"] [data-essai="valeur"] input', "100");
  await edge.key("Tab");
  await sleep(200);
  await clic('[data-essai="ajouter-effet"]');
  await edge.until(`document.querySelector('[role="menuitem"]')`);
  await clicTexte('[role="menuitem"]', "Couleur");
  await sleep(300);
  await clic('[data-essai="effet-couleur"] .pp-couleur');
  await edge.until(`document.querySelector('.pp-nuance')`);
  await capturer("11-regle-couleur");
  await clic('.pp-nuance[aria-label="#AEADBB"]');
  await sleep(500);
  let b = await bilan();
  const touches = await edge.evaluate(`${q('[data-essai="regle-0"] [data-essai="compte"]')}.textContent`);
  constater("Règle : le compte des éléments touchés suit les conditions", Number(touches) === b.termines && b.termines > 0, `compte ${touches}, éléments à 100 % : ${b.termines}`);
  constater("Règle : les éléments touchés sont gris sur la page", b.gris === b.termines && (await edge.evaluate(`[...document.querySelectorAll("main section svg")].some((s) => s.outerHTML.includes("#AEADBB"))`)), `${b.gris} gris`);
  constater("Règles : pas de défilement horizontal", (await debordement()) <= 0);
  await capturer("12-regle");
  await clic('[data-essai="regle-0"] [data-essai="activer"]');
  await sleep(300);
  b = await bilan();
  constater("Règle désactivée : plus aucun élément gris, compte gardé", b.gris === 0 && Number(await edge.evaluate(`${q('[data-essai="regle-0"] [data-essai="compte"]')}.textContent`)) === b.termines);
  await clic('[data-essai="regle-0"] [data-essai="activer"]');
  await sleep(300);

  // Ordre des règles : une seconde règle, glissée par sa poignée au-dessus de la première ; un pas d'annulation par glisser.
  await clic('[data-essai="ajouter-regle"]');
  await sleep(400);
  await saisir('[data-essai="regle-1"] [data-essai="regle-nom"] input', "Seconde");
  await clic('[data-essai="regle-1"] .rg-resume');
  await sleep(400);
  const de = await edge.center(`${q('[data-essai="regle-1"] .rg-poignee')}`);
  const vers = await edge.center(`${q('[data-essai="regle-0"] .rg-poignee')}`);
  await edge.mouse("mouseMoved", de.x, de.y);
  await edge.mouse("mousePressed", de.x, de.y, { buttons: 1 });
  for (let i = 1; i <= 12; i++) { await edge.mouse("mouseMoved", de.x, de.y + ((vers.y - 20 - de.y) * i) / 12, { buttons: 1 }); await sleep(30); }
  await edge.mouse("mouseReleased", de.x, vers.y - 20);
  await sleep(500);
  constater("Glisser une règle change l'ordre", JSON.stringify((await bilan()).regles) === JSON.stringify(["Seconde", "Terminées"]), JSON.stringify((await bilan()).regles));
  await capturer("12b-regles-ordre");
  await clic('[data-essai="annuler"]');
  await sleep(300);
  constater("Un glisser se défait en une annulation", JSON.stringify((await bilan()).regles) === JSON.stringify(["Terminées", "Seconde"]), JSON.stringify((await bilan()).regles));
  await clic(`${q('[data-essai="regle-0"]')}.querySelector('[aria-label="Actions de la règle"]')`);
  await edge.until(`document.querySelector('[role="menuitem"]')`);
  await clicTexte('[role="menuitem"]', "Dupliquer");
  await sleep(400);
  constater("Dupliquer place la copie juste après", JSON.stringify((await bilan()).regles) === JSON.stringify(["Terminées", "Terminées (copie)", "Seconde"]), JSON.stringify((await bilan()).regles));
  for (const rang of [2, 1]) {
    await clic(`${q(`[data-essai="regle-${rang}"]`)}.querySelector('[aria-label="Actions de la règle"]')`);
    await edge.until(`document.querySelector('[role="menuitem"]')`);
    await clicTexte('[role="menuitem"]', "Supprimer");
    await sleep(400);
  }
  constater("Supprimer retire les règles", JSON.stringify((await bilan()).regles) === JSON.stringify(["Terminées"]), JSON.stringify((await bilan()).regles));

  // Gabarits : deux appliqués, un pas d'annulation chacun ; éléments, retouches, objets, liens gardés.
  await sansMessages();
  await panneau("Gabarits");
  await edge.until(`document.querySelectorAll(".gb-apercu img").length >= 8`, 20000);
  await sleep(300);
  await capturer("13-gabarits");
  const depart = await bilan();
  const garde = (x) => JSON.stringify([x.elements, x.retouches, x.objets, x.liens]);
  await regler("Gabarit « Gantt simple » appliqué", () => clic('[data-essai="gabarit-Gantt simple"] [data-essai="appliquer"]'), (x) => x.gabarit === "Gantt simple" && garde(x) === garde(depart));
  await capturer("14-gantt-simple");
  await regler("Gabarit « Synthèse 16:9 » appliqué", () => clic('[data-essai="gabarit-Synthèse 16:9"] [data-essai="appliquer"]'), (x) => x.gabarit === "Synthèse 16:9" && garde(x) === garde(depart) && x.regles.length === 0);
  await capturer("15-synthese");
  await sansMessages();
  await clic('[data-essai="annuler"]');
  await sleep(300);
  b = await bilan();
  constater("Annuler une fois rend le gabarit précédent", b.gabarit === "Gantt simple", b.gabarit);
  await clic('[data-essai="retablir"]');
  await sleep(300);
  constater("Rétablir réapplique le gabarit", (await bilan()).gabarit === "Synthèse 16:9");

  // Enregistrer comme gabarit, exporter, supprimer, réimporter.
  await clic('[data-essai="enregistrer-gabarit"]');
  await edge.until(`document.querySelector('[data-essai="nom-gabarit"] input')`);
  await sleep(300);
  await saisir('[data-essai="nom-gabarit"] input', "Revue essai");
  await saisir('[data-essai="description-gabarit"] textarea', "Gabarit enregistré par le scénario");
  await capturer("16-enregistrer");
  await clic('[data-essai="valider-gabarit"]');
  await sleep(600);
  const carte = '[data-essai="gabarit-Revue essai"]';
  constater("Gabarit enregistré : carte et mémoire du navigateur", (await edge.evaluate(`!!${q(carte)}`)) && (await edge.evaluate(`(localStorage.getItem("master-plan:gabarits") ?? "").includes("Revue essai")`)));
  await edge.until(`document.querySelector('${carte} .gb-apercu img')`, 10000);
  await capturer("17-enregistre");
  await sansMessages();
  await clic(`${q(carte)}.querySelector('[data-essai="menu"]')`);
  await edge.until(`document.querySelector('[role="menuitem"]')`);
  await clicTexte('[role="menuitem"]', "Exporter en .mpgabarit");
  const fichier = join(telechargements, "Revue essai.mpgabarit");
  let exporte = false;
  for (let i = 0; i < 50 && !exporte; i++) { exporte = (await readdir(telechargements)).includes("Revue essai.mpgabarit"); if (!exporte) await sleep(100); }
  constater("Gabarit exporté en fichier .mpgabarit", exporte);
  await sleep(300);
  await sansMessages();
  await clic(`${q(carte)}.querySelector('[data-essai="menu"]')`);
  await edge.until(`document.querySelector('[role="menuitem"]')`);
  await clicTexte('[role="menuitem"]', "Supprimer");
  await sleep(500);
  constater("Gabarit supprimé", !(await edge.evaluate(`!!${q(carte)}`)) && !(await edge.evaluate(`(localStorage.getItem("master-plan:gabarits") ?? "").includes("Revue essai")`)));
  await edge.files('[data-essai="fichier-gabarit"]', [fichier]);
  await edge.until(`document.querySelector('${carte}')`, 5000);
  constater("Gabarit réimporté du fichier", await edge.evaluate(`!!${q(carte)}`));
  // Le gabarit réimporté vient du document tel qu'il est : on repasse d'abord en « Gantt simple » pour voir la page changer.
  await sansMessages();
  await clic('[data-essai="gabarit-Gantt simple"] [data-essai="appliquer"]');
  await sleep(300);
  await regler("Gabarit réimporté appliqué", () => clic(`${q(carte)}.querySelector('[data-essai="appliquer"]')`), (x) => x.gabarit === "Revue essai" && x.disposition === "frise" && garde(x) === garde(depart));
  await capturer("18-reimporte");

  // Panneau plus étroit : 340 px, chaque onglet sans défilement horizontal.
  await edge.goto(pathToFileURL(page).href + "?largeur=340");
  await edge.until(`document.querySelector('main section svg [data-id]')`, 15000);
  await sleep(400);
  const deborde = [];
  for (const nom of ["Page", "Axe", "Structure", "Barres", "Jalons", "Couleurs", "Affichage", "Légende", "Filtre"]) {
    await onglet(nom);
    if (nom === "Filtre") { await clic('[data-essai="filtre-actif"] [role="switch"]'); await sleep(150); await clic('[data-essai="ajouter-condition"]'); await sleep(300); }
    if ((await debordement()) > 0) deborde.push(nom);
    if (["Page", "Couleurs", "Filtre"].includes(nom)) await capturer(`19-etroit-${nom.toLowerCase()}`);
  }
  await panneau("Règles");
  await clic('[data-essai="ajouter-regle"]');
  await sleep(300);
  await clic('[data-essai="regle-0"] [data-essai="ajouter-condition"]');
  await sleep(300);
  if ((await debordement()) > 0) deborde.push("Règles");
  await capturer("20-etroit-regles");
  await panneau("Gabarits");
  await edge.until(`document.querySelectorAll(".gb-apercu img").length >= 8`, 20000);
  if ((await debordement()) > 0) deborde.push("Gabarits");
  await capturer("21-etroit-gabarits");
  constater("À 340 px : aucun onglet ni panneau ne défile en largeur", deborde.length === 0, deborde.join(", "));

  // Habillage clair : aperçus des symboles et d'une règle.
  await edge.goto(pathToFileURL(page).href + "?largeur=400&clair");
  await edge.until(`document.querySelector('main section svg [data-id]')`, 15000);
  await sleep(400);
  await onglet("Jalons");
  await capturer("22-clair-jalons");
  await panneau("Règles");
  await clic('[data-essai="ajouter-regle"]');
  await sleep(400);
  await capturer("23-clair-regle");
}

// ─────────────────────────────────────────────────────────────── Suite : réglages lus sur la page dessinée

// SVG de la page : le plus gros SVG de la zone de gauche.
const SVG = `[...document.querySelectorAll("main section svg")].sort((a, b) => b.outerHTML.length - a.outerHTML.length)[0]`;
// Lecture de la session du banc (document, vue, scène).
const session = (chemin) => edge.evaluate(`JSON.parse(JSON.stringify(window.banc.${chemin}))`);
// Textes de la page : contenu, position (px de page), ancre, largeur mesurée.
const textesPage = () => edge.evaluate(`[...${SVG}.querySelectorAll("text")].map((t) => ({ t: t.textContent, x: +t.getAttribute("x"), y: +t.getAttribute("y"), ancre: t.getAttribute("text-anchor") ?? "start", l: t.getComputedTextLength() }))`);
// Groupes de la page d'un rôle : identifiant, boîte (px de page), texte.
const groupesPage = (role) => edge.evaluate(`[...${SVG}.querySelectorAll('g[data-role="${role}"]')].map((g) => { const b = g.getBBox(); return { id: g.dataset.id, x: b.x, y: b.y, l: b.width, h: b.height, texte: g.textContent }; })`);
// Rectangles de la page d'une couleur de fond.
const rectsPage = (fond) => edge.evaluate(`[...${SVG}.querySelectorAll('rect[fill="${fond}"]')].map((r) => ({ x: +r.getAttribute("x"), y: +r.getAttribute("y"), l: +r.getAttribute("width"), h: +r.getAttribute("height") }))`);
// Abscisse d'un instant sur la page.
const abscisse = (geo, t) => geo.x0 + ((t - geo.t0) / (geo.t1 - geo.t0)) * (geo.x1 - geo.x0);
const ouvrir = async (largeur) => { await edge.goto(`${pathToFileURL(page).href}?largeur=${largeur}`); await edge.until(`window.banc?.scene && document.querySelector('main section svg [data-id]')`, 15000); await sleep(400); };
// Choisit dans une liste avec saisie : le texte tapé filtre, Entrée prend la première option.
const chercher = async (champ, texte) => { await clic(champ); await edge.fill(texte); await sleep(200); await edge.key("Enter"); await sleep(300); };
// Frappe touche à touche (champ de date du navigateur).
const taper = async (texte) => { for (const c of texte) { const touche = { key: c, code: `Digit${c}`, windowsVirtualKeyCode: c.charCodeAt(0) }; await edge.send("Input.dispatchKeyEvent", { type: "keyDown", ...touche, text: c }); await edge.send("Input.dispatchKeyEvent", { type: "keyUp", ...touche }); await sleep(40); } await sleep(200); };
const bascule = async (selecteur) => { await clic(`${selecteur} [role="switch"]`); await sleep(300); };
const bouton = (texte) => clicTexte('[data-essai="proprietes"] button', texte);
// Image PNG unie en trois bandes, faite à la main : le logo remis au champ de fichiers.
async function imagePng(fichier, l, h) {
  const crc = (octets) => { let c = ~0; for (const o of octets) { c ^= o; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; };
  const bloc = (type, donnees) => { const t = Buffer.concat([Buffer.from(type), donnees]); const b = Buffer.alloc(8 + donnees.length + 4); b.writeUInt32BE(donnees.length, 0); t.copy(b, 4); b.writeUInt32BE(crc(t), 8 + donnees.length); return b; };
  const tete = Buffer.alloc(13); tete.writeUInt32BE(l, 0); tete.writeUInt32BE(h, 4); tete[8] = 8; tete[9] = 2;
  const lignes = Buffer.concat(Array.from({ length: h }, (_, y) => Buffer.concat([Buffer.from([0]), ...Array.from({ length: l }, (_, x) => Buffer.from(x < l / 3 ? [0x4B, 0x28, 0x82] : y < h / 2 ? [0xFB, 0xAE, 0x40] : [0x00, 0x9C, 0xBC]))])));
  await writeFile(fichier, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc("IHDR", tete), bloc("IDAT", deflateSync(lignes)), bloc("IEND", Buffer.alloc(0))]));
}
// Contrôles qui dépassent du panneau, libellés tronqués dans une liste ou un segment, saisies coupées.
const defautsLargeur = () => edge.evaluate(`(() => {
  const d = ${q('[data-essai="defilement"]')}, r = d.getBoundingClientRect(), droite = r.right - (d.offsetWidth - d.clientWidth), defauts = [];
  for (const e of d.querySelectorAll("*")) { const b = e.getBoundingClientRect(); if (b.width && (b.right > droite + 0.5 || b.left < r.left - 0.5)) defauts.push("dépasse de " + Math.round(b.right - droite) + " px : " + e.tagName.toLowerCase() + "." + (e.getAttribute("class") ?? "") + " « " + (e.textContent ?? "").trim().slice(0, 30) + " »"); }
  for (const e of d.querySelectorAll(".liste-valeur, .segmente, .onglet-texte, .bouton-texte")) if (e.scrollWidth > e.clientWidth + 1) defauts.push("tronqué : « " + e.textContent.trim().slice(0, 40) + " »");
  for (const e of d.querySelectorAll(".champ-cadre input")) if (e.value && e.type !== "date" && e.scrollWidth > e.clientWidth + 1) defauts.push("saisie coupée : « " + e.value + " » (" + e.clientWidth + " px pour " + e.scrollWidth + ", " + (e.closest("[data-essai]")?.dataset.essai ?? "") + ")");
  return [...new Set(defauts)];
})()`);

async function suite() {
  await f18();
  await f19();
  await f22();
  await f24();
  await f26();
  await f27();
  await f29f36();
  await largeurs();
}

// F18 : couloirs sur trois niveaux, par source, par ancêtre, par champ ; tri ; libellé masqué.
async function f18() {
  await ouvrir(400);
  await onglet("Structure");
  await bouton("Niveau");
  await bouton("Niveau");
  await chercher('[data-essai="couloir-3"] input', "Nature");
  const couloirs = await session("doc.graphique.couloirs");
  let g = await groupesPage("couloir");
  const n2 = g.filter((c) => /^source=s\d\/ancetre1=[^/]+$/.test(c.id)), n3 = g.filter((c) => /\/nature=[^/]+$/.test(c.id));
  constater("F18 trois niveaux : document (source, ancêtre de niveau 1, champ nature)", couloirs.map((c) => c.champ).join() === "source,ancetre1,nature", JSON.stringify(couloirs.map((c) => c.champ)));
  constater("F18 trois niveaux : page (couloirs de niveau 2 par phase, de niveau 3 par nature)", n2.some((c) => c.texte.includes("Avant-projet")) && n3.some((c) => c.texte.includes("Études")) && n3.length >= n2.length, `${n2.length} couloirs de niveau 2, ${n3.length} de niveau 3`);
  await capturer("30-couloirs-trois-niveaux");

  const ordre = async (motif) => (await groupesPage("couloir")).filter((c) => motif.test(c.id)).sort((a, b) => a.y - b.y).map((c) => c.id);
  await clicTexte('[data-essai="couloir-1"] [role="radio"]', "Z → A");
  await sleep(300);
  constater("F18 tri décroissant du niveau 1 : D, C, B, A de haut en bas", (await ordre(/^source=s\d$/)).join() === "source=s4,source=s3,source=s2,source=s1", (await ordre(/^source=s\d$/)).join());
  const noms = async () => (await ordre(/^source=s1\/ancetre1=[^/]+$/)).map((id) => id.split("ancetre1=")[1]);
  await clicTexte('[data-essai="couloir-2"] [role="radio"]', "A → Z");
  await sleep(300);
  let n = await noms();
  constater("F18 tri croissant du niveau 2 : phases de A par ordre alphabétique", n.length > 3 && n.join("|") === [...n].sort((a, b) => a.localeCompare(b, "fr")).join("|"), n.join(" | "));
  await clicTexte('[data-essai="couloir-2"] [role="radio"]', "Z → A");
  await sleep(300);
  n = await noms();
  constater("F18 tri décroissant du niveau 2", n.join("|") === [...n].sort((a, b) => b.localeCompare(a, "fr")).join("|"), n.join(" | "));
  await clicTexte('[data-essai="couloir-1"] [role="radio"]', "Planning");
  await clicTexte('[data-essai="couloir-2"] [role="radio"]', "Planning");
  await sleep(300);
  n = await noms();
  constater("F18 ordre des sources et du planning : A en haut, phases dans l'ordre du planning", (await ordre(/^source=s\d$/))[0] === "source=s1" && n[0] === "Avant-projet sommaire (APS)" && n.join("|") !== [...n].sort((a, b) => a.localeCompare(b, "fr")).join("|"), n.join(" | "));
  await capturer("31-couloirs-ordre-planning");
  await bascule('[data-essai="couloir-1"]');
  g = await groupesPage("couloir");
  constater("F18 libellé du niveau 1 masqué : document et page (plus de colonne « Sous-projet »)", (await session("doc.graphique.couloirs[0].afficherLibelle")) === false && !g.some((c) => /^source=s\d$/.test(c.id)) && g.some((c) => /^source=s1\/ancetre1=/.test(c.id)) && !(await textesPage()).some((t) => t.t === "Sous-projet A"));
  await capturer("32-couloir-sans-libelle");
}

// F19 : colonnes de texte en gantt ; tri des éléments ; ligne par champ.
async function f19() {
  await ouvrir(400);
  await onglet("Structure");
  await clicTexte('[data-essai="structure-disposition"] [role="radio"]', "Gantt");
  for (let i = 0; i < 3; i++) { await bouton("Colonne"); await sleep(200); }
  const saisies = (k) => `[...document.querySelectorAll('[data-essai="colonne-${k}"] input')]`;
  await saisir(`${saisies(1)}[1]`, "Phase");
  await saisir(`${saisies(1)}[2]`, "260");
  await chercher(`${saisies(2)}[0]`, "Début");
  await chercher(`${saisies(3)}[0]`, "Avancement");
  await saisir(`${saisies(3)}[2]`, "70");
  await sleep(300);
  const colonnes = await session("doc.graphique.colonnes");
  constater("F19 trois colonnes : document (champ, titre, largeur)", JSON.stringify(colonnes) === JSON.stringify([{ champ: "nom", titre: "Phase", largeur: 260 }, { champ: "debut", titre: "Début", largeur: 160 }, { champ: "avancement", titre: "Avancement", largeur: 70 }]), JSON.stringify(colonnes));
  const entetes = (await groupesPage("colonne")).sort((a, b) => a.x - b.x);
  const t = await textesPage();
  const x1 = t.find((x) => x.t === "Phase")?.x, x2 = t.find((x) => x.t === "Début")?.x;
  constater("F19 trois colonnes : page (titres dans l'ordre, largeur 260 px, valeurs posées)", entetes.map((e) => e.texte).filter((x) => x !== "Sous-projets").join() === "Phase,Début,Avancement" && Math.abs(x2 - x1 - 260) < 0.6 && t.some((x) => x.t === "Avant-projet sommaire (APS)" && Math.abs(x.x - (x1 - 6)) < 0.6) && t.some((x) => x.t === "05/01/26"), `${entetes.map((e) => e.texte).join()} ; écart ${x2 - x1}`);
  await capturer("33-colonnes-gantt");

  await chercher('[data-essai="structure-tri"] input', "Fin");
  await clicTexte('[data-essai="structure-tri"] [role="radio"]', "↓");
  await sleep(300);
  const vue = await session("vue.items");
  const fin = Object.fromEntries(vue.map((i) => [i.id, i.fin]));
  // Les jalons majeurs sont sur leur ligne du haut : seuls comptent les éléments posés dans le couloir de A.
  const geoTri = await session("scene.geo");
  const s1 = [...(await groupesPage("item")), ...(await groupesPage("jalon"))].filter((g) => g.id.startsWith("s1:") && geoTri.items[g.id]?.ligne !== "majeurs").sort((a, b) => a.y - b.y).map((g) => fin[g.id]);
  constater("F19 tri des éléments par fin décroissante : document et page", JSON.stringify(await session("doc.graphique.tri")) === JSON.stringify({ champ: "fin", sens: "decroissant" }) && s1.length > 3 && s1.every((f, i) => i === 0 || f <= s1[i - 1]), `${s1.length} éléments de A`);
  await capturer("34-tri-fin-decroissante");

  await clicTexte('[data-essai="structure-disposition"] [role="radio"]', "Frise");
  await chercher('[data-essai="structure-ligne"] input', "Nature");
  const lignes = await groupesPage("ligne");
  // Les barres seulement : un jalon se pose sur la ligne de la barre qui le porte (R-jalon-porteur).
  const natures = Object.fromEntries(vue.filter((i) => i.genre === "tache").map((i) => [i.id, i.champs.nature]));
  const geo = await session("scene.geo");
  // Deux barres de même nature dans un même couloir sont sur la même ligne.
  const parLigne = {};
  for (const [id, it] of Object.entries(geo.items)) if (id.startsWith("s1:") && natures[id]) (parLigne[natures[id]] ??= new Set()).add(it.ligne);
  constater("F19 ligne par champ (nature) : document et page", (await session("doc.graphique.lignePar")) === "nature" && lignes.some((l) => l.id.includes("nature=Études")) && Object.values(parLigne).every((s) => s.size === 1), JSON.stringify(Object.fromEntries(Object.entries(parLigne).map(([k, v]) => [k, [...v]]))));
  await capturer("35-ligne-par-nature");
}

// F22, F23 : bornes saisies, week-ends, axe répété en bas, exercice.
async function f22() {
  await ouvrir(400);
  await onglet("Axe");
  await clicTexte('[data-essai="axe-bornes"] [role="radio"]', "Saisie");
  await sleep(300);
  const dates = `[...document.querySelectorAll('[data-essai="axe-dates"] input[type="date"]')]`;
  for (const [k, jour] of [[0, "01032026"], [1, "01052026"]]) {
    const p = await edge.center(`${dates}[${k}]`);
    await edge.clickAt(p.x - p.w / 2 + 12, p.y);
    await taper(jour);
  }
  await sleep(300);
  const axe = await session("doc.graphique.axe");
  let cellules = await groupesPage("celluleAxe");
  const mois = cellules.filter((c) => c.id.startsWith("axe:haut:2:")).map((c) => Number(c.id.split(":")[3]));
  constater("F22 bornes saisies : document", !axe.auto && axe.debut === Date.UTC(2026, 2, 1) && axe.fin === Date.UTC(2026, 4, 1), `${axe.debut && new Date(axe.debut).toISOString()} → ${axe.fin && new Date(axe.fin).toISOString()}`);
  constater("F22 bornes saisies : la page va de mars à avril 2026", mois.length === 2 && Math.min(...mois) === Date.UTC(2026, 2, 1) && Math.max(...mois) === Date.UTC(2026, 3, 1), mois.map((m) => new Date(m).toISOString().slice(0, 7)).join());
  await bascule('[data-essai="axe-weekends"]');
  const geo = await session("scene.geo");
  const ombres = await rectsPage("#F3F1F6");
  const jours = ombres.map((r) => new Date(geo.t0 + ((r.x - geo.x0) / (geo.x1 - geo.x0)) * (geo.t1 - geo.t0) + 3600_000).getUTCDay());
  constater("F23 week-ends ombrés : chaque bande commence un samedi (ou à la borne), sur toute la hauteur des lignes", (await session("doc.graphique.axe.weekends")) && ombres.length >= 8 && jours.every((j, i) => j === 6 || (i === 0 && Math.abs(ombres[0].x - geo.x0) < 0.6)) && ombres.every((r) => r.y >= geo.haut - 0.5 && Math.abs(r.y + r.h - geo.bas) < 0.6), `${ombres.length} bandes, jours ${[...new Set(jours)].join()}`);
  await capturer("36-bornes-weekends");
  await bascule('[data-essai="axe-bas"]');
  cellules = await groupesPage("celluleAxe");
  const bas = cellules.filter((c) => c.id.startsWith("axe:bas:"));
  constater("F22 axe répété en bas : sous les lignes", (await session("doc.graphique.axe.bas")) && bas.length >= 4 && bas.every((c) => c.y >= geo.bas - 0.5), `${bas.length} cellules en bas`);
  await choisir('[data-essai="axe-exercice"] .liste-declencheur', "Commence en avril");
  cellules = await groupesPage("celluleAxe");
  const annee = (t) => cellules.find((c) => c.id === `axe:haut:0:${t}`)?.texte;
  const trimestre = cellules.find((c) => c.id === `axe:haut:1:${Date.UTC(2026, 3, 1)}`)?.texte;
  constater("F22 exercice en avril : l'année d'exercice 2026 commence le 1er avril, avril est en T1", (await session("doc.graphique.axe.exercice")) === 4 && annee(Date.UTC(2026, 2, 1)) === "2025" && annee(Date.UTC(2026, 3, 1)) === "2026" && trimestre === "T1", `mars : ${annee(Date.UTC(2026, 2, 1))}, avril : ${annee(Date.UTC(2026, 3, 1))}, trimestre d'avril : ${trimestre}`);
  await capturer("37-axe-bas-exercice");
}

// F24 : jalons majeurs sur leur ligne, masqués, désignés par une règle.
async function f24() {
  await ouvrir(400);
  await onglet("Jalons");
  const bande = async () => (await rectsPage("#F6F3FA")).find((r) => r.h > 40);
  const texte = async (motif) => (await textesPage()).filter((t) => motif.test(t.t));
  let b = await bande();
  constater("F24 ligne des jalons majeurs affichée : titre et noms dans la bande", !!b && (await texte(/^Jalons majeurs$/)).length === 1 && (await texte(/· Bon pour exécution$/)).every((t) => t.y > b.y && t.y < b.y + b.h));
  await bascule('[data-essai="jalons-placement"] .bascule:nth-child(1)');
  constater("F24 ligne masquée : document et page (plus de bande, les jalons rejoignent leur couloir)", (await session("doc.graphique.afficher.jalonsMajeurs")) === false && !(await bande()) && (await texte(/^Jalons majeurs$/)).length === 0 && (await groupesPage("jalon")).some((g) => g.id === "s1:21"));
  await capturer("38-majeurs-masques");
  await bascule('[data-essai="jalons-placement"] .bascule:nth-child(1)');
  const jalon = (await session("vue.items")).find((i) => i.genre === "jalon" && !i.majeur && i.source === "s1");
  await panneau("Règles");
  await clic('[data-essai="ajouter-regle"]');
  await sleep(400);
  await clicTexte('[data-essai="regle-0"] [data-essai="regle-cible"] [role="radio"]', "Jalons");
  await clic('[data-essai="regle-0"] [data-essai="ajouter-condition"]');
  await sleep(300);
  await chercher('[data-essai="regle-0"] [data-essai="condition-0"] [data-essai="champ"] input', "Nom");
  await saisir('[data-essai="regle-0"] [data-essai="condition-0"] [data-essai="valeur"] input', jalon.nom);
  await clic(`[...document.querySelectorAll('[data-essai="regle-0"] .bascule')].find((e) => e.textContent.includes("Jalon majeur")).querySelector('[role="switch"]')`);
  await sleep(400);
  b = await bande();
  const vu = (await session("vue.items")).find((i) => i.id === jalon.id);
  const ecrit = await texte(new RegExp(`· ${jalon.nom.replace(/[()]/g, "\\$&")}$`));
  constater(`F24 jalon « ${jalon.nom} » rendu majeur par une règle (dans les quatre sous-projets) : vue et page (son nom dans la bande)`, vu.majeur && vu.provenance.majeur?.regle !== undefined && ecrit.some((t) => t.t === `A · ${jalon.nom}`) && ecrit.every((t) => t.y > b.y && t.y < b.y + b.h), JSON.stringify({ majeur: vu.majeur, provenance: vu.provenance.majeur, ecrit, regle: (await session("doc.graphique.regles"))[0] }));
  await capturer("39-majeur-par-regle");
}

// F26 : positions du libellé, dates des barres, pourcentage (gantt : un libellé par barre).
async function f26() {
  await ouvrir(400);
  await onglet("Structure");
  await clicTexte('[data-essai="structure-disposition"] [role="radio"]', "Gantt");
  await onglet("Barres");
  let geo = await session("scene.geo");
  const items = await session("vue.items");
  const barres = items.filter((i) => i.genre === "tache" && geo.items[i.id]);
  const longue = barres.sort((a, b) => (geo.items[b.id].x2 - geo.items[b.id].x1) - (geo.items[a.id].x2 - geo.items[a.id].x1))[0];
  // Le libellé de cette barre : le texte de son nom le plus proche d'elle (chaque sous-projet a sa « Réalisation »).
  const libelle = async () => { geo = await session("scene.geo"); const g = geo.items[longue.id]; const t = (await textesPage()).filter((x) => x.t.startsWith(longue.nom)).sort((a, b) => Math.abs(a.y - g.yb) - Math.abs(b.y - g.yb))[0]; return { g, t }; };
  const positions = [
    ["Dans la barre", ({ g, t }) => t.x >= g.x1 && t.x < g.x2 && t.y > g.yb && t.y < g.yb + g.hb + 1],
    ["À droite", ({ g, t }) => t.x >= g.x2],
    ["À gauche", ({ g, t }) => t.x + t.l <= g.x1 + 0.5],
    ["Au-dessus", ({ g, t }) => t.y < g.yb],
    ["En dessous", ({ g, t }) => t.y - 8 > g.yb + g.hb],
    ["Automatique", ({ g, t }) => t.x >= g.x1 && t.x < g.x2],
  ];
  for (const [nom, place] of positions) {
    await choisir('[data-essai="barre-libelle"] .liste-declencheur', nom);
    const l = await libelle();
    constater(`F26 libellé « ${nom} » de « ${longue.nom} » : document et page`, !!l.t && place(l), JSON.stringify({ barre: [l.g.x1, l.g.x2, l.g.yb, l.g.hb].map(Math.round), texte: l.t && [l.t.x, l.t.y, l.t.l].map(Math.round) }));
    if (["Au-dessus", "À gauche"].includes(nom)) await capturer(`40-libelle-${nom === "Au-dessus" ? "dessus" : "gauche"}`);
  }
  await choisir('[data-essai="barre-libelle"] .liste-declencheur', "À droite");
  await onglet("Affichage");
  const lu = async () => (await libelle()).t.t;
  for (const [nom, motif] of [["Fin", /· \d{2}\/\d{2}\/\d{2}$/], ["Début et fin", /· \d{2}\/\d{2} → \d{2}\/\d{2}\/\d{2}$/], ["Aucune", /^[^·]+$/]]) {
    await clicTexte('[data-essai="affichage-dates"] [role="radio"]', nom);
    await sleep(300);
    constater(`F26 dates des barres « ${nom} » : page`, motif.test(await lu()), await lu());
    if (nom === "Début et fin") await capturer("41-dates-debut-fin");
  }
  await bascule('[data-essai="affichage-pourcentage"]');
  constater("F26 pourcentage : page", (await session("doc.graphique.afficher.pourcentage")) && /· \d+\s%$/.test(await lu()), await lu());
  await capturer("42-pourcentage");
}

// F27 : référence, échéance, chemin critique (banc enrichi : l'exemple ne porte pas ces champs).
async function f27() {
  await ouvrir(400);
  await onglet("Affichage");
  const corail = () => edge.evaluate(`${SVG}.querySelectorAll('rect[stroke="#F26B43"], path[stroke="#F26B43"]').length`);
  const avantCritique = await corail();
  await bascule('[data-essai="affichage-reference"]');
  let geo = await session("scene.geo");
  let items = await session("vue.items");
  const aps = items.find((i) => i.id === "s1:1");
  const refs = (await rectsPage("#AEADBB")).filter((r) => r.h === 3);
  constater("F27 référence : barre grise de 3 px sous la barre, à la date de début de référence", (await session("doc.graphique.afficher.reference")) && !!aps.reference && refs.some((r) => Math.abs(r.x - abscisse(geo, aps.reference.debut)) < 0.6 && r.y > geo.items["s1:1"].yb), `${refs.length} barres de référence`);
  await bascule('[data-essai="affichage-echeance"]');
  geo = await session("scene.geo");
  items = await session("vue.items");
  const avecEcheance = items.filter((i) => i.echeance !== null && !i.masque && i.genre === "tache");
  const traits = await edge.evaluate(`[...${SVG}.querySelectorAll('line[stroke="#F26B43"]')].map((l) => +l.getAttribute("x1"))`);
  constater("F27 échéance : un trait corail à la date d'échéance de chaque barre qui en porte une", avecEcheance.length > 0 && avecEcheance.every((i) => traits.some((x) => Math.abs(x - abscisse(geo, i.echeance)) < 0.6)), `${avecEcheance.length} échéances, ${traits.length} traits`);
  await bascule('[data-essai="affichage-critique"]');
  items = await session("vue.items");
  const critiques = items.filter((i) => i.critique && !i.masque && i.genre === "tache").reduce((s, i) => s + i.segments.length, 0);
  const apres = await corail();
  constater("F27 chemin critique : un contour corail par segment critique, plus l'entrée « Critique » de la légende", critiques > 0 && apres - avantCritique === critiques + 1 && (await textesPage()).some((t) => t.t === "Critique"), `${critiques} segments critiques, ${apres - avantCritique} contours`);
  await capturer("43-reference-echeance-critique");
}

// F29, F36 : fond de page ; sous-titre, en-têtes et pieds, logo.
async function f29f36() {
  await ouvrir(400);
  await onglet("Page");
  await clic('[data-essai="page-fond"] .pp-couleur');
  await edge.until(`document.querySelector('.pp-nuance[aria-label="#F4F2F7"]')`);
  await clic('.pp-nuance[aria-label="#F4F2F7"]');
  await sleep(300);
  const scene = await session("scene");
  const fond = await edge.evaluate(`(() => { const r = ${SVG}.querySelector('rect[x="0"][y="0"][fill]'); return { fond: r.getAttribute("fill"), l: +r.getAttribute("width"), h: +r.getAttribute("height") }; })()`);
  constater("F29 fond de page : document et page (rectangle de toute la page)", (await session("doc.graphique.page.fond")) === "#F4F2F7" && fond.fond === "#F4F2F7" && fond.l === scene.largeur && fond.h === scene.hauteur, JSON.stringify(fond));
  await saisir('[data-essai="page-soustitre"] input', "Revue de novembre");
  for (const [zone, textes] of [["entete", ["Programme Alpha", "Confidentiel", "Édition 3"]], ["pied", ["Pied gauche", "Pied centre", "Pied droite"]]]) for (const [k, texte] of textes.entries()) await saisir(`[...document.querySelectorAll('[data-essai="page-${zone}"] input')][${k}]`, texte);
  const png = join(captures, "logo-essai.png");
  await imagePng(png, 240, 80);
  await edge.files('[data-essai="page-logo"] input[type="file"]', [png]);
  await edge.until(`window.banc.doc.graphique.logo`, 5000);
  await sleep(300);
  const g = await session("doc.graphique");
  const { largeur: W, hauteur: H, geo } = await session("scene");
  const M = g.page.marge;
  const t = await textesPage();
  const lu = (texte) => t.find((x) => x.t === texte);
  const titre = lu(g.titre.texte || (await session("doc.titre")));
  constater("F36 sous-titre : document et page (sous le titre)", g.titre.sousTitre === "Revue de novembre" && lu("Revue de novembre")?.y > titre.y);
  const place = (gauche, centre, droite) => gauche?.ancre === "start" && Math.abs(gauche.x - M) < 0.6 && centre?.ancre === "middle" && Math.abs(centre.x - W / 2) < 0.6 && droite?.ancre === "end" && Math.abs(droite.x - (W - M)) < 0.6;
  const [eg, ec, ed] = ["Programme Alpha", "Confidentiel", "Édition 3"].map(lu), [pg, pc, pd] = ["Pied gauche", "Pied centre", "Pied droite"].map(lu);
  constater("F36 en-tête gauche, centre, droite : document et page (au-dessus du titre, à la marge, au centre, à la marge droite)", g.entete.gauche === "Programme Alpha" && g.entete.droite === "Édition 3" && place(eg, ec, ed) && [eg, ec, ed].every((x) => x.y < titre.y), JSON.stringify([eg, ec, ed]));
  constater("F36 pied gauche, centre, droite : document et page (en bas de la page)", g.pied.centre === "Pied centre" && place(pg, pc, pd) && [pg, pc, pd].every((x) => x.y > geo.bas && Math.abs(x.y - (H - 6)) < 0.6), JSON.stringify([pg, pc, pd]));
  const image = await edge.evaluate(`(() => { const i = ${SVG}.querySelector("image"); return i && { href: i.getAttribute("href").slice(0, 22), x: +i.getAttribute("x"), y: +i.getAttribute("y"), l: +i.getAttribute("width"), h: +i.getAttribute("height") }; })()`);
  constater("F36 logo remis au champ de fichiers : document et page (image 120 × 40 en haut à droite)", g.logo?.startsWith("data:image/png") && image?.href === "data:image/png;base64," && image.l === 120 && image.h === 40 && image.x + image.l <= W - M + 0.5 && image.x > W / 2 && image.y < geo.haut, JSON.stringify(image));
  await capturer("44-fond-textes-logo");
}

// D4 : de 280 à 480 px, aucun contrôle ne dépasse du panneau, aucun libellé n'est tronqué.
async function largeurs() {
  for (const largeur of [280, 480]) {
    await ouvrir(largeur);
    const defauts = [];
    for (const nom of ["Page", "Axe", "Structure", "Barres", "Jalons", "Couleurs", "Affichage", "Légende", "Filtre"]) {
      await onglet(nom);
      if (nom === "Axe") { await clicTexte('[data-essai="axe-bornes"] [role="radio"]', "Saisie"); await sleep(250); }
      if (nom === "Structure") { await bouton("Niveau"); await bouton("Colonne"); await sleep(300); }
      if (nom === "Filtre") { await bascule('[data-essai="filtre-actif"]'); await clic('[data-essai="ajouter-condition"]'); await sleep(300); }
      for (const d of await defautsLargeur()) defauts.push(`${nom} : ${d}`);
      if (largeur === 280 && ["Page", "Axe", "Structure", "Affichage"].includes(nom)) await capturer(`45-${largeur}-${nom.toLowerCase()}`);
    }
    await panneau("Règles");
    await clic('[data-essai="ajouter-regle"]');
    await sleep(300);
    await clic('[data-essai="regle-0"] [data-essai="ajouter-condition"]');
    await clic('[data-essai="ajouter-effet"]');
    await edge.until(`document.querySelector('[role="menuitem"]')`);
    await clicTexte('[role="menuitem"]', "Forme");
    await sleep(400);
    for (const d of await defautsLargeur()) defauts.push(`Règles : ${d}`);
    if (largeur === 280) await capturer(`46-${largeur}-regles`);
    await panneau("Gabarits");
    await edge.until(`document.querySelectorAll(".gb-apercu img").length >= 8`, 20000);
    for (const d of await defautsLargeur()) defauts.push(`Gabarits : ${d}`);
    constater(`D4 panneau à ${largeur} px : rien ne dépasse, rien n'est tronqué (neuf onglets, règles, gabarits)`, defauts.length === 0, defauts.slice(0, 12).join(" | "));
  }
}

// ─────────────────────────────────────────────────────────────── Suite 2 : styles, légende, formats, chiffres clés, préférences

// Première forme dessinée d'un élément (le reste à faire) : balise, arrondi, hauteur, tracé, remplissage, trait.
const formeDe = (id) => edge.evaluate(`(() => { const f = ${SVG}.querySelector('g[data-id="${id}"][data-role="item"]').querySelector("rect:not(.scene-cible), path"); return { balise: f.tagName, rx: +(f.getAttribute("rx") ?? 0), h: +(f.getAttribute("height") ?? 0), d: f.getAttribute("d"), fond: f.getAttribute("fill"), trait: f.getAttribute("stroke") }; })()`);
// Formes dessinées d'un élément, toutes : remplissage et trait de chacune.
const peinturesDe = (id) => edge.evaluate(`[...${SVG}.querySelector('g[data-id="${id}"][data-role="item"]').querySelectorAll("rect:not(.scene-cible), path")].map((f) => ({ fond: f.getAttribute("fill"), trait: f.getAttribute("stroke"), ep: f.getAttribute("stroke-width") }))`);
// Tracé du symbole d'un jalon (le dernier chemin : le symbole sur son halo).
const symboleDe = (id) => edge.evaluate(`[...${SVG}.querySelectorAll('g[data-id="${id}"][data-role="jalon"] path')].at(-1)?.getAttribute("d") ?? null`);
// Valeur d'un chiffre clé : le texte posé sous son libellé.
const chiffre = async (libelle) => { const t = await textesPage(); for (const l of t.filter((x) => x.t === libelle)) { const v = t.find((x) => Math.abs(x.x - l.x) < 0.6 && x.y > l.y && x.y - l.y < 25); if (v) return v.t; } return null; };
const basculeTexte = async (texte) => { await clic(`[...document.querySelectorAll('[data-essai="proprietes"] .bascule')].find((b) => b.textContent.includes(${JSON.stringify(texte)})).querySelector('[role="switch"]')`); await sleep(300); };

async function suite2() {
  await f25();
  await f35();
  await f37();
  await f36f29();
  await f51();
}

// F25 : six formes, quatre motifs, bordure, hauteur ; douze symboles, taille du symbole.
async function f25() {
  await ouvrir(400);
  await onglet("Barres");
  const id = "s1:1";
  const attendues = { Arrondie: (f) => f.balise === "rect" && f.rx > 0 && f.h === 16, Rectangle: (f) => f.balise === "rect" && f.rx === 0 && f.h === 16, Chevron: (f) => f.balise === "path" && (f.d.match(/M/g) ?? []).length === 1, "Flèche": (f) => f.balise === "path" && (f.d.match(/L/g) ?? []).length === 6, Fine: (f) => f.balise === "rect" && f.h < 8, Crochets: (f) => f.balise === "path" && (f.d.match(/M/g) ?? []).length === 3 };
  const vues = new Set();
  for (const [nom, controle] of Object.entries(attendues)) {
    await clic(`[data-essai="barre-forme"] [aria-label="${nom}"]`);
    await sleep(300);
    const f = await formeDe(id);
    const signature = `${f.balise}|${f.rx}|${f.h}|${f.d}`;
    constater(`F25 forme « ${nom} » : document et tracé de la barre`, (await session("doc.graphique.barre.forme")) === { Arrondie: "arrondie", Rectangle: "rectangle", Chevron: "chevron", "Flèche": "fleche", Fine: "fine", Crochets: "crochets" }[nom] && controle(f) && !vues.has(signature), JSON.stringify({ ...f, d: f.d?.slice(0, 40) }));
    vues.add(signature);
    if (nom === "Crochets") await capturer("50-forme-crochets");
  }
  await clic('[data-essai="barre-forme"] [aria-label="Rectangle"]');
  // Contour : la barre se vide à la couleur du fond de page (blanc) et prend un trait de sa couleur ; le réalisé reste plein.
  const couleur = await session("doc.graphique.barre.couleur");
  for (const [nom, controle] of [["Plein", (p) => p[0].fond !== null && !p.some((x) => x.fond?.startsWith("url("))], ["Hachures", (p) => p.some((x) => x.fond?.startsWith("url(#")) && true], ["Points", (p) => p.some((x) => x.fond?.startsWith("url(#"))], ["Contour", (p) => p[0].fond === "#FFFFFF" && p[0].trait === couleur]]) {
    await clic(`[data-essai="barre-motif"] [aria-label="${nom}"]`);
    await sleep(300);
    const p = await peinturesDe(id);
    const motif = await edge.evaluate(`(() => { const f = [...${SVG}.querySelector('g[data-id="${id}"][data-role="item"]').querySelectorAll("rect:not(.scene-cible), path")].find((x) => x.getAttribute("fill")?.startsWith("url(")); if (!f) return null; const m = ${SVG}.querySelector(f.getAttribute("fill").slice(4, -1)); return m && m.tagName + ":" + [...m.children].map((c) => c.tagName).join(","); })()`);
    const forme = { Plein: null, Hachures: "pattern:rect,path", Points: "pattern:rect,circle", Contour: null }[nom];
    constater(`F25 motif « ${nom} » : document et remplissage de la barre`, (await session("doc.graphique.barre.motif")) === { Plein: "plein", Hachures: "hachures", Points: "points", Contour: "contour" }[nom] && controle(p) && motif === forme, JSON.stringify({ p: p.slice(0, 3), motif }));
    if (nom === "Hachures") await capturer("51-motif-hachures");
  }
  await clic('[data-essai="barre-motif"] [aria-label="Plein"]');
  await clic('[data-essai="barre-bordure"] .pp-couleur');
  await edge.until(`document.querySelector('.pp-nuance[aria-label="#2A164A"]')`);
  await clic('.pp-nuance[aria-label="#2A164A"]');
  await sleep(300);
  let p = await peinturesDe(id);
  constater("F25 bordure posée : document et trait de la barre", (await session("doc.graphique.barre.bordure")) === "#2A164A" && p.some((x) => x.trait === "#2A164A" && x.ep === "1"), JSON.stringify(p));
  await clic('[data-essai="barre-bordure"] .pp-couleur');
  await edge.until(`document.querySelector('.pp-nuancier-actions button')`);
  await clicTexte(".pp-nuancier-actions button", "Aucune");
  await sleep(300);
  p = await peinturesDe(id);
  constater("F25 bordure retirée : document et page", (await session("doc.graphique.barre.bordure")) === null && !p.some((x) => x.trait === "#2A164A"), JSON.stringify(p));
  await saisir('[data-essai="barre-hauteur"] input', "24");
  await sleep(300);
  const geo = await session("scene.geo");
  constater("F25 hauteur 24 px : document et barre dessinée", (await session("doc.graphique.barre.hauteur")) === 24 && geo.items[id].hb === 24 && (await formeDe(id)).h === 24, `hb ${geo.items[id].hb}, rect ${(await formeDe(id)).h}`);

  await onglet("Jalons");
  const jalon = (await session("vue.items")).find((i) => i.genre === "jalon" && !i.majeur && i.source === "s1").id;
  const traces = [];
  for (const [valeur, nom] of [["losange", "Losange"], ["triangle", "Triangle"], ["triangleBas", "Triangle pointe en bas"], ["rond", "Rond"], ["carre", "Carré"], ["etoile", "Étoile"], ["drapeau", "Drapeau"], ["hexagone", "Hexagone"], ["croix", "Croix"], ["coche", "Coche"], ["fleche", "Flèche"], ["goutte", "Goutte"]]) {
    await clic(`[data-essai="jalon-symbole"] [aria-label="${nom}"]`);
    await sleep(250);
    const d = await symboleDe(jalon);
    constater(`F25 symbole « ${nom} » : document et tracé du jalon, différent des précédents`, (await session("doc.graphique.jalon.symbole")) === valeur && !!d && !traces.includes(d), d?.slice(0, 50));
    traces.push(d);
  }
  await capturer("52-symbole-goutte");
  await saisir('[data-essai="jalon-tailleSymbole"] input', "20");
  await sleep(300);
  const g2 = await session("scene.geo");
  constater("F25 taille du symbole 20 px : document et jalon dessiné", (await session("doc.graphique.jalon.tailleSymbole")) === 20 && g2.items[jalon].hb === 20, `hb ${g2.items[jalon].hb}`);
  await capturer("53-taille-symbole");
}

// F35 : entrée masquée puis réaffichée, renommée ; positions ; titre ; légende masquée.
async function f35() {
  await ouvrir(400);
  await onglet("Légende");
  const entree = "nature:etudes";
  const legende = () => groupesPage("legende");
  constater("F35 entrée « Études » dessinée au départ", (await legende()).some((g) => g.id === entree));
  await clic(`[data-essai="entree-${entree}"] button`);
  await sleep(300);
  constater("F35 entrée masquée : document, elle quitte la légende, ses barres restent", (await session("doc.graphique.legende.masquees")).includes(entree) && !(await legende()).some((g) => g.id === entree) && (await groupesPage("item")).some((g) => g.id === "s1:1"));
  await capturer("54-entree-masquee");
  await clic(`[data-essai="entree-${entree}"] button`);
  await sleep(300);
  constater("F35 entrée réaffichée", !(await session("doc.graphique.legende.masquees")).includes(entree) && (await legende()).some((g) => g.id === entree));
  await saisir(`[data-essai="entree-${entree}"] input`, "Phases d'études");
  constater("F35 entrée renommée : document et texte de la légende", (await session("doc.graphique.legende.textes"))[entree] === "Phases d'études" && (await legende()).find((g) => g.id === entree)?.texte === "Phases d'études");
  await saisir('[data-essai="legende-titre"] input', "Clés de lecture");
  constater("F35 titre de la légende : document et page", (await session("doc.graphique.legende.titre")) === "Clés de lecture" && (await textesPage()).some((t) => t.t === "Clés de lecture"));
  for (const [nom, place] of [["Haut", (g, geo) => g.every((x) => x.y + x.h < geo.haut)], ["Droite", (g, geo) => g.every((x) => x.x > geo.x1)], ["Bas", (g, geo) => g.every((x) => x.y > geo.bas)]]) {
    await clicTexte('[data-essai="legende-position"] [role="radio"]', nom);
    await sleep(300);
    const g = await legende(), geo = await session("scene.geo");
    constater(`F35 légende en position « ${nom} » : document et page`, (await session("doc.graphique.legende.position")) === nom.toLowerCase() && g.length > 3 && place(g, geo), `${g.length} entrées`);
    if (nom === "Droite") await capturer("55-legende-droite");
  }
  await bascule('[data-essai="legende-afficher"]');
  constater("F35 légende masquée : document, plus aucune entrée ni titre", (await session("doc.graphique.afficher.legende")) === false && (await legende()).length === 0 && !(await textesPage()).some((t) => t.t === "Clés de lecture"));
  await bascule('[data-essai="legende-afficher"]');
  constater("F35 légende réaffichée", (await legende()).length > 3);
}

// F37 : formats 4:3, A4, A3, personnalisé (dimensions et découpage) ; marge.
async function f37() {
  await ouvrir(400);
  await onglet("Page");
  for (const [nom, l, h] of [["4:3", 1024, 768], ["A4 paysage", 1123, 794], ["A3 paysage", 1587, 1122]]) {
    await choisir('[data-essai="page-format"] .liste-declencheur', nom);
    await sleep(300);
    const s = await session("scene");
    const fond = await edge.evaluate(`(() => { const r = ${SVG}.querySelector('rect[x="0"][y="0"][fill]'); return [+r.getAttribute("width"), +r.getAttribute("height")]; })()`);
    constater(`F37 format ${nom} : document, scène ${l} × ${h} par page`, (await session("doc.graphique.page.largeur")) === l && s.largeur === l && s.pages.every((p) => p.l === l && p.h === h) && fond[0] === l && fond[1] === s.hauteur && s.hauteur === s.pages.at(-1).y + h, `${s.pages.length} page(s), scène ${s.largeur} × ${s.hauteur}`);
    if (nom === "A3 paysage") await capturer("56-format-a3");
  }
  await choisir('[data-essai="page-format"] .liste-declencheur', "Personnalisé");
  await saisir('[...document.querySelectorAll(\'[data-essai="page-dimensions"] input\')][0]', "900");
  await saisir('[...document.querySelectorAll(\'[data-essai="page-dimensions"] input\')][1]', "400");
  await edge.key("Tab");
  await sleep(400);
  const s = await session("scene");
  const page = await session("doc.graphique.page");
  const suivies = s.pages.every((p, i) => i === 0 || (p.y > s.pages[i - 1].y && p.y <= s.pages[i - 1].y + 400));
  constater("F37 personnalisé 900 × 400 : document, scène et découpage en pages de 400 px", page.format === "perso" && page.largeur === 900 && page.hauteur === 400 && s.largeur === 900 && s.pages.length >= 2 && s.pages.every((p) => p.l === 900 && p.h === 400) && suivies && s.hauteur === s.pages.at(-1).y + 400, `${s.pages.length} pages : ${s.pages.map((p) => p.y).join(", ")}`);
  await capturer("57-format-personnalise");
  await choisir('[data-essai="page-format"] .liste-declencheur', "Automatique");
  const avant = { titre: (await textesPage()).find((t) => t.t === "Planning directeur — rang 0").x, x0: (await session("scene.geo")).x0 };
  await saisir('[data-essai="page-marge"] input', "60");
  await sleep(300);
  const apres = { titre: (await textesPage()).find((t) => t.t === "Planning directeur — rang 0").x, x0: (await session("scene.geo")).x0 };
  constater("F37 marge 22 → 60 px : document, titre et zone du temps décalés de 38 px", (await session("doc.graphique.page.marge")) === 60 && Math.abs(apres.titre - avant.titre - 38) < 0.6 && Math.abs(apres.x0 - avant.x0 - 38) < 0.6, JSON.stringify({ avant, apres }));
  await capturer("58-marge-60");
}

// F36 : chiffres clés masqués, affichés, comptés sur la fenêtre de l'axe ; F29 : zébrage sur la page.
async function f36f29() {
  await ouvrir(400);
  await onglet("Page");
  constater("F36 chiffres clés affichés au départ (30 phases)", (await chiffre("Phases")) === "30");
  await basculeTexte("Chiffres clés");
  constater("F36 chiffres clés masqués : document et page", (await session("doc.graphique.titre.chiffres")) === false && (await chiffre("Phases")) === null && !(await textesPage()).some((t) => t.t === "Jalons atteints"));
  await basculeTexte("Chiffres clés");
  constater("F36 chiffres clés réaffichés", (await chiffre("Phases")) === "30");
  const voiles = async () => (await rectsPage("#FAF8FC")).length;
  const avant = await voiles();
  await bascule('[data-essai="page-zebre"]');
  const apres = await voiles();
  constater("F29 zébrage retiré : document et page (un couloir sur deux perd son fond, 2 sur 4)", (await session("doc.graphique.page.zebre")) === false && avant - apres === 2, `${avant} → ${apres} fonds`);
  await bascule('[data-essai="page-zebre"]');
  constater("F29 zébrage remis", (await voiles()) === avant);
  await onglet("Axe");
  await clicTexte('[data-essai="axe-bornes"] [role="radio"]', "Saisie");
  await sleep(300);
  const dates = `[...document.querySelectorAll('[data-essai="axe-dates"] input[type="date"]')]`;
  for (const [k, jour] of [[0, "01032026"], [1, "01052026"]]) { const p = await edge.center(`${dates}[${k}]`); await edge.clickAt(p.x - p.w / 2 + 12, p.y); await taper(jour); }
  await sleep(400);
  const geo = await session("scene.geo");
  const fenetre = (await session("vue.items")).filter((i) => !i.masque && i.fin >= geo.t0 && i.debut <= geo.t1);
  const barres = fenetre.filter((i) => i.genre === "tache"), jalons = fenetre.filter((i) => i.genre === "jalon");
  const attendu = { sources: String(new Set(fenetre.map((i) => i.source)).size), phases: String(barres.length), jalons: `${jalons.filter((j) => j.atteint).length} / ${jalons.length}` };
  const lu = { sources: await chiffre("Sous-projets"), phases: await chiffre("Phases"), jalons: await chiffre("Jalons atteints") };
  constater("F36 bornes saisies (mars–avril 2026) : les chiffres clés comptent les éléments de la fenêtre", JSON.stringify(lu) === JSON.stringify(attendu) && lu.phases !== "30", JSON.stringify({ lu, attendu }));
  await capturer("59-chiffres-fenetre");
}

// F51 : réinitialiser les préférences ne retire pas un gabarit enregistré.
async function f51() {
  await ouvrir(400);
  await panneau("Gabarits");
  await clic('[data-essai="enregistrer-gabarit"]');
  await edge.until(`document.querySelector('[data-essai="nom-gabarit"] input')`);
  await sleep(300);
  await saisir('[data-essai="nom-gabarit"] input', "Gardé après réinitialisation");
  await clic('[data-essai="valider-gabarit"]');
  await sleep(500);
  await sansMessages();
  await edge.evaluate(`localStorage.setItem("master-plan.essai-preference", "1")`);
  await clic('[data-essai="reinitialiser"]');
  await sleep(300);
  await panneau("Propriétés");
  await panneau("Gabarits");
  const carte = '[data-essai="gabarit-Gardé après réinitialisation"]';
  constater("F51 réinitialiser les préférences ne retire pas un gabarit enregistré (préférence retirée, gabarit gardé et relu)", (await edge.evaluate(`localStorage.getItem("master-plan.essai-preference")`)) === null && (await edge.evaluate(`(localStorage.getItem("master-plan:gabarits") ?? "").includes("Gardé après réinitialisation")`)) && (await edge.evaluate(`!!${q(carte)}`)));
  await capturer("60-gabarit-garde");
}

// ─────────────────────────────────────────────────────────────── Déroulé

try {
  await edge.downloads(telechargements);
  if (!partie) await premierePartie();
  if (partie !== "suite2") await suite();
  await suite2();
  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.join(" | "));
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

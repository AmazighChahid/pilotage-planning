// Recette de bout en bout (lot 11) sur la page construite, à la vraie souris et au vrai clavier, avec le jeu d'essai seulement : créer, affecter, mettre en forme, enregistrer et rouvrir, mettre à jour, exporter, lire les autres formats, annuler et rétablir, habillage sombre, palette, aide, visite.
//   node scenario.mjs <atelier\dist\index.html> <dossier des captures>
import { execFileSync } from "node:child_process";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { inflateSync } from "node:zlib";
import { launch, sleep } from "./cdp.mjs";

const [page, captures] = process.argv.slice(2).map((a) => resolve(a));
const jeu = resolve(import.meta.dirname, "jeu-essai");
// Bibliothèques de l'atelier (dossier parent de dist\) : fflate pour ouvrir les archives, ExcelJS pour fabriquer le tableau d'essai.
const exiger = createRequire(join(dirname(dirname(page)), "package.json"));
const { unzipSync, strFromU8 } = exiger("fflate");
const ExcelJS = exiger("exceljs");
const travail = join(captures, "recette");
const telechargements = join(travail, "telechargements");
await rm(travail, { recursive: true, force: true });
await mkdir(telechargements, { recursive: true });

const edge = await launch({ port: 9361, width: 1600, height: 1000, profile: join(travail, "profil-edge") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok: !!ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const sel = (essai, extra = "") => `document.querySelector('[data-essai="${essai}"]${extra}')`;
const texte = (expression) => edge.evaluate(`(${expression})?.textContent ?? ""`);
const capture = async (nom) => { await sleep(450); await edge.screenshot(join(captures, `11-${nom}.png`)); };
const CTRL = 2, MAJ = 8, ALT = 1;
const CODES = { Delete: 46, F1: 112, F2: 113, Enter: 13, Escape: 27, Tab: 9, ArrowLeft: 37, ArrowRight: 39, ArrowDown: 40, ArrowUp: 38, z: 90, y: 89, d: 68, a: 65, k: 75, s: 83, ",": 188, "?": 188 };
/** Frappe d'une touche nommée avec modificateurs ; « ? » est la touche virgule tenue avec Maj, comme sur un clavier AZERTY. */
async function touche(key, modifiers = 0) {
  const base = { key, code: key.length === 1 && /[a-z]/i.test(key) ? "Key" + key.toUpperCase() : key === "," || key === "?" ? "Comma" : key, windowsVirtualKeyCode: CODES[key], modifiers };
  await edge.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
  if (key.length === 1 && !(modifiers & CTRL)) await edge.send("Input.dispatchKeyEvent", { type: "char", text: key, ...base });
  await edge.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  await sleep(220);
}
const ecrire = async (t) => { await edge.send("Input.insertText", { text: t }); await sleep(150); };
const choisirMenu = async (libelle) => { await edge.until(`document.querySelector('.menu-element')`); await edge.click(`[...document.querySelectorAll('.menu-element')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(libelle)}))`); await sleep(250); };
const cliquer = async (p, modifiers = 0) => { await edge.mouse("mouseMoved", p.x, p.y, { modifiers }); await edge.mouse("mousePressed", p.x, p.y, { buttons: 1, modifiers }); await edge.mouse("mouseReleased", p.x, p.y, { modifiers }); await sleep(250); };
async function glisser(a, b, pas = 14) {
  await edge.mouse("mouseMoved", a.x, a.y);
  await edge.mouse("mousePressed", a.x, a.y, { buttons: 1 });
  for (let i = 1; i <= pas; i++) { await edge.mouse("mouseMoved", a.x + ((b.x - a.x) * i) / pas, a.y + ((b.y - a.y) * i) / pas, { buttons: 1 }); await sleep(14); }
  await sleep(80);
  await edge.mouse("mouseReleased", b.x, b.y);
  await sleep(300);
}
/** Boîte à l'écran du groupe d'un élément ou d'un objet de la page. */
const boiteEcran = (id) => edge.evaluate(`(() => { const r = document.querySelector('.ed-page g[data-id="${id}"]')?.getBoundingClientRect(); return r ? { x: r.left, y: r.top, l: r.width, h: r.height } : null; })()`);
/** Début en px de page de la barre d'un élément : ses tracés pleins, sans l'ancienne position en pointillés ni la référence. */
const debutBarre = (id) => edge.evaluate(`Math.min(...[...document.querySelectorAll('.ed-page g[data-id="${id}"] rect, .ed-page g[data-id="${id}"] path')].filter((e) => !e.hasAttribute("stroke-dasharray") && !["none", null].includes(e.getAttribute("fill")) && e.getBBox().height >= 6).map((e) => e.getBBox().x))`);
/** Boîte à l'écran de la barre d'un élément, sans son ancienne position en pointillés : le tracé plein le plus large du groupe. */
const barreEcran = (id) => edge.evaluate(`(() => { const t = [...document.querySelectorAll('.ed-page g[data-id="${id}"] rect, .ed-page g[data-id="${id}"] path')].filter((e) => !e.hasAttribute("stroke-dasharray") && !["none", null].includes(e.getAttribute("fill"))).map((e) => e.getBoundingClientRect()).sort((a, b) => b.width - a.width)[0]; return t ? { x: t.left, y: t.top, l: t.width, h: t.height } : null; })()`);
/** Même barre, en px de page (repère du SVG) : indépendante du zoom. */
const barrePage = (id) => edge.evaluate(`(() => { const t = [...document.querySelectorAll('.ed-page g[data-id="${id}"] rect, .ed-page g[data-id="${id}"] path')].filter((e) => !e.hasAttribute("stroke-dasharray") && !["none", null].includes(e.getAttribute("fill"))).map((e) => e.getBBox()).sort((a, b) => b.width - a.width)[0]; return t ? { x: t.x, y: t.y, l: t.width, h: t.height } : null; })()`);
/** Boîte en px de page (repère du SVG) du groupe d'un élément ou d'un objet. */
const boitePage = (id) => edge.evaluate(`(() => { const g = document.querySelector('.ed-page g[data-id="${id}"]'); if (!g) return null; const b = g.getBBox(); return { x: b.x, y: b.y, l: b.width, h: b.height }; })()`);
/** Empreinte des calques de la page (sans la sélection ni la superposition de l'éditeur), attributs rangés par nom : React peut les réécrire dans un autre ordre sans que la page change. */
const empreinte = () => edge.evaluate(`(() => { const ecrire = (n) => n.nodeType === 3 ? n.data : n.nodeType === 1 ? "<" + n.tagName + [...n.attributes].map((a) => a.name + "=" + a.value).sort().join(" ") + ">" + [...n.childNodes].map(ecrire).join("") : ""; const s = [...document.querySelectorAll('.ed-page > g[data-calque]')].map(ecrire).join(""); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return s.length ? h : null; })()`);
const objetsPoses = () => edge.evaluate(`[...document.querySelectorAll('.ed-page g[data-role="objet"]')].map((g) => g.dataset.id)`);
const barreEtat = () => texte(sel("barre-etat"));
// Fichiers déjà téléchargés et leur date : Edge réécrit un fichier du même nom, un export refait se reconnaît à sa date.
const presents = async () => new Map(await Promise.all((await readdir(telechargements)).map(async (n) => [n, (await stat(join(telechargements, n))).mtimeMs])));
/** Attend un fichier nouveau, ou réécrit, dont le nom finit par `fin` ; rend son nom, sa taille, son chemin et ses octets (lus aussitôt : un export suivant peut le réécrire). */
async function telecharge(fin, avant, delai = 30000) {
  const limite = Date.now() + delai;
  while (Date.now() < limite) {
    for (const n of (await readdir(telechargements)).filter((x) => x.endsWith(fin) && !x.endsWith(".crdownload"))) {
      const s = await stat(join(telechargements, n));
      if (s.size > 0 && (!avant.has(n) || s.mtimeMs > avant.get(n))) { await sleep(300); const octets = await readFile(join(telechargements, n)); return { nom: n, taille: octets.length, chemin: join(telechargements, n), octets }; }
    }
    await sleep(150);
  }
  return null;
}
/** Lance un export du menu « Exporter » et attend son fichier. */
async function exporter(libelle, extension) {
  const deja = await presents();
  await edge.until(`!${sel("exporter")}.disabled && ${sel("exporter")}.getAttribute("aria-busy") !== "true"`, 30000);
  await edge.click(sel("exporter"));
  await choisirMenu(libelle);
  return telecharge(extension, deja);
}
const pageDessinee = `!!document.querySelector('.ed-centre svg [data-id]')`;
const sansMessages = async () => { await edge.evaluate(`document.querySelectorAll(".message .bouton-icone-seul").forEach((b) => b.click())`); await edge.until(`!document.querySelector(".message")`, 3000); };
/** Ouvre un panneau de droite par son bouton de la barre du haut (il se ferme d'un second clic). */
const panneau = async (nom) => { await edge.click(sel(`panneau-${nom}`)); await edge.until(`!!document.querySelector('[data-panneau="${nom}"]')`, 4000); await sleep(400); };

/** Tâches de Test.xml décalées de `jours` : chaque UID donné, et pour une récapitulative toutes ses sous-tâches ; seuls les champs de premier niveau de la tâche (pas la référence). */
function decaler(xml, uids, jours) {
  const blocs = [...xml.matchAll(/<Task>[\s\S]*?<\/Task>/g)];
  const niveau = (b) => Number(/<OutlineLevel>(\d+)<\/OutlineLevel>/.exec(b)?.[1] ?? 0);
  const uid = (b) => /<UID>(\d+)<\/UID>/.exec(b)?.[1];
  const visees = new Set();
  blocs.forEach((m, i) => {
    if (!uids.includes(uid(m[0]))) return;
    visees.add(i);
    for (let j = i + 1; j < blocs.length && niveau(blocs[j][0]) > niveau(m[0]); j++) visees.add(j);
  });
  const plus = (d) => new Date(Date.parse(d + "Z") + jours * 86400000).toISOString().slice(0, 19);
  let sortie = xml, decalees = [];
  for (const i of [...visees].sort((a, b) => b - a)) {
    const bloc = blocs[i][0];
    const coupe = bloc.search(/<ExtendedAttribute>|<Baseline>|<TimephasedData>/);
    const tete = coupe < 0 ? bloc : bloc.slice(0, coupe), queue = coupe < 0 ? "" : bloc.slice(coupe);
    const neuve = tete.replace(/<(Start|Finish|ActualStart|ActualFinish|EarlyStart|EarlyFinish|LateStart|LateFinish)>([^<]+)<\/\1>/g, (_, b, d) => `<${b}>${plus(d)}</${b}>`) + queue;
    sortie = sortie.slice(0, blocs[i].index) + neuve + sortie.slice(blocs[i].index + bloc.length);
    decalees.push(uid(bloc));
  }
  return { xml: sortie, decalees };
}
/** Tâches de Test.xml passées à 100 % : chaque UID donné et ses sous-tâches (avancement et travail achevé). */
function terminer(xml, uids) {
  const blocs = [...xml.matchAll(/<Task>[\s\S]*?<\/Task>/g)];
  const niveau = (b) => Number(/<OutlineLevel>(\d+)<\/OutlineLevel>/.exec(b)?.[1] ?? 0);
  const uid = (b) => /<UID>(\d+)<\/UID>/.exec(b)?.[1];
  const visees = new Set();
  blocs.forEach((m, i) => {
    if (!uids.includes(uid(m[0]))) return;
    visees.add(i);
    for (let j = i + 1; j < blocs.length && niveau(blocs[j][0]) > niveau(m[0]); j++) visees.add(j);
  });
  let sortie = xml;
  for (const i of [...visees].sort((a, b) => b - a)) {
    const bloc = blocs[i][0];
    const neuve = bloc.replace(/<(PercentComplete|PercentWorkComplete)>\d+<\/\1>/g, (_, b) => `<${b}>100</${b}>`);
    sortie = sortie.slice(0, blocs[i].index) + neuve + sortie.slice(blocs[i].index + bloc.length);
  }
  return sortie;
}
/** Copie de Test.xer dont les activités de durée nulle deviennent des jalons P6, de début (`TT_Mile`) ou de fin (`TT_FinMile`) tour à tour ; texte lu et écrit octet pour octet (Windows-1252). */
function jalonsXer(xer) {
  let colonnes = [], table = "", n = 0;
  const lignes = xer.split("\n").map((ligne) => {
    const champs = ligne.split("\t");
    if (champs[0] === "%T") table = champs[1];
    if (champs[0] === "%F") colonnes = champs.slice(1);
    if (champs[0] !== "%R" || table !== "TASK") return ligne;
    const valeurs = champs.slice(1), de = (nom) => colonnes.indexOf(nom);
    if (Number(valeurs[de("target_drtn_hr_cnt")]) !== 0) return ligne;
    valeurs[de("task_type")] = n++ % 2 ? "TT_FinMile" : "TT_Mile";
    return ["%R", ...valeurs].join("\t");
  });
  return { xer: lignes.join("\n"), jalons: n };
}
/** Pages d'un PDF et leur format (MediaBox, en points). */
const lirePagesPdf = (o) => { const t = o.toString("latin1"); return { pages: (t.match(/\/Type\s*\/Page[^s]/g) ?? []).length, formats: [...t.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map((m) => m[1].trim().split(/\s+/).map(Number)) }; };
/** Largeur et hauteur d'un PNG, lues dans son en-tête IHDR. */
const taillePng = (o) => ({ l: o.readUInt32BE(16), h: o.readUInt32BE(20) });
/** Flux d'un PDF, décompressés quand ils le sont (FlateDecode). */
function fluxPdf(o) {
  const brut = o.toString("latin1"), flux = [];
  for (const m of brut.matchAll(/stream\r?\n/g)) {
    const debut = m.index + m[0].length, fin = brut.indexOf("endstream", debut);
    const octets = o.subarray(debut, fin);
    try { flux.push(inflateSync(octets).toString("latin1")); } catch { flux.push(octets.toString("latin1")); }
  }
  return flux;
}

try {
  await edge.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] }).catch(() => undefined);
  await edge.downloads(telechargements);
  await edge.goto(pathToFileURL(page).href);
  // Sans tête, les fenêtres du système ne se manipulent pas : enregistrer passe par le téléchargement, ouvrir par le champ de fichiers.
  await edge.evaluate(`window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined; true`);
  constater("accueil affiché", !!(await edge.until("!!" + sel("nouveau"), 10000)));
  await sleep(600);

  // ─── 1. Accueil → dépôt de Test.mpp → assistant → gabarit par défaut → créer ; la visite guidée part d'elle-même.
  const mpp = join(jeu, "Test.mpp");
  const donnees = { items: [], files: [mpp], dragOperationsMask: 1 };
  await edge.send("Input.dispatchDragEvent", { type: "dragEnter", x: 800, y: 500, data: donnees });
  await edge.send("Input.dispatchDragEvent", { type: "dragOver", x: 800, y: 500, data: donnees });
  await edge.send("Input.dispatchDragEvent", { type: "drop", x: 800, y: 500, data: donnees });
  constater("1. dépôt de Test.mpp : assistant ouvert, planning lu", !!(await edge.until("!!" + sel("planning-recu", '[data-etat="lu"]'), 20000)), await texte(sel("planning-recu")));
  await capture("01-assistant");
  await edge.click(sel("suivant"));
  await edge.until(`document.querySelectorAll('.as-gabarit svg.scene').length >= 8`, 15000);
  const gabarit = await edge.evaluate(`document.querySelector('.as-gabarit[aria-checked="true"], .as-gabarit.choisi, [data-essai="gabarit"] [aria-checked="true"]')?.textContent ?? ""`);
  await capture("02-gabarits");
  await edge.click(sel("suivant"));
  await edge.until("!!" + sel("comptes"));
  await capture("03-reglages");
  await edge.click(sel("creer"));
  constater("1. « Créer » : éditeur ouvert sur la page du planning", !!(await edge.until(pageDessinee, 15000)), `gabarit choisi : ${gabarit.slice(0, 40)}`);
  const visite = await edge.until("!!" + sel("visite"), 5000);
  const reperes = [];
  for (let i = 0; i < 5 && visite; i++) {
    await edge.until(`${sel("visite")}?.dataset.rang === "${i}"`, 3000);
    await sleep(700);
    reperes.push(await edge.evaluate(`(() => { const h = ${sel("halo-visite")}?.getBoundingClientRect(); return document.querySelector('.ai-visite-carte h2')?.textContent + " @" + (h ? Math.round(h.width) + "x" + Math.round(h.height) : "sans halo"); })()`));
    await capture(`05-visite-${i + 1}`);
    await edge.click(sel("visite-suivant"));
  }
  const finie = await edge.until(`!${sel("visite")}`, 3000);
  constater("1. visite guidée au premier affichage : cinq repères sur des éléments réels, puis terminée", !!visite && reperes.length === 5 && reperes.every((r) => !/sans halo|undefined/.test(r)) && !!finie, reperes.join(" | "));

  // ─── 2. Affectation : créer une phase, la lier à deux tâches, barre à deux segments.
  await edge.click(sel("nouvelle-phase"));
  await edge.until(`document.querySelector('.aff-creation input')`);
  await edge.evaluate(`document.querySelector('.aff-creation input').focus()`);
  await ecrire("Phase recette");
  await touche("Enter");
  const phase = await edge.until(`[...document.querySelectorAll('.aff-element')].find((e) => e.textContent.startsWith("Phase recette"))?.dataset.element`, 4000);
  constater("2. phase « Phase recette » créée et choisie", !!phase && (await edge.evaluate(`!!${sel("edition")}`)), phase);
  const ligne = (cle) => `document.querySelector('.aff-defile [data-cle="${cle}"]')`;
  const p3 = await edge.center(ligne("3"));
  await cliquer({ x: p3.x - p3.w / 3, y: p3.y });
  await edge.evaluate(`document.querySelector('.aff-defile').scrollTop = 16 * 28`);
  await sleep(300);
  const p19 = await edge.center(ligne("19"));
  await cliquer({ x: p19.x - p19.w / 3, y: p19.y }, CTRL);
  constater("2. deux tâches choisies (clic, Ctrl+clic)", (await edge.evaluate(`document.querySelectorAll('.aff-defile .aff-ligne.choisie').length`)) === 2);
  await edge.click(sel("lier-selection"));
  await sleep(500);
  await capture("06-phase-liee");
  // Survol simple de la barre (sans bouton enfoncé) : rien d'abord, puis après le court délai ses détails disent les tâches rattachées ; le pointeur parti, ils se ferment. Deux segments séparés dessinés.
  const bp = await boiteEcran(phase);
  const survoler = (x, y) => edge.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none", buttons: 0 });
  const debutsSegments = await edge.evaluate(`(() => { const rects = [...document.querySelectorAll('.ed-page g[data-id="${phase}"] rect, .ed-page g[data-id="${phase}"] path')].map((r) => r.getBBox()); const h = Math.max(...rects.map((b) => b.height)); const pleins = rects.filter((b) => Math.abs(b.height - h) < 0.6 || Math.abs(b.height - (h - 4)) < 0.6); return [...new Set(pleins.map((b) => Math.round(b.x)))].sort((a, b) => a - b); })()`);
  await survoler(bp.x + 4, bp.y + bp.h / 2);
  await sleep(100);
  await survoler(bp.x + 6, bp.y + bp.h / 2);
  await sleep(150);
  const tot = await edge.evaluate(`!!document.querySelector('.scene-bulle')`);
  const bulle = await edge.until(`document.querySelector('.scene-bulle')?.textContent`, 3000);
  constater("2. barre de la phase : deux segments ; survol simple : rien d'abord, puis après le délai « Tâches rattachées : 3, 19 »", !!bp && debutsSegments.length >= 2 && !tot && /Tâches rattachées\s*3, 19/.test(bulle ?? ""), `segments aux x ${debutsSegments.join(", ")} ; à 250 ms : ${tot ? "détails déjà ouverts" : "rien"} ; bulle « ${(bulle ?? "").slice(0, 90)} »`);
  await capture("07-infobulle-segments");
  await survoler(5, 500);
  const fermee = await edge.until(`!document.querySelector('.scene-bulle')`, 2000);
  constater("2. pointeur parti : les détails se ferment", !!fermee);

  // ─── 3. Mise en forme : disposition, couleur par champ, règle, retouche, texte rattaché à une phase, période.
  await sansMessages();
  let avant = await empreinte();
  await edge.click(`[...document.querySelectorAll('[data-essai="barre-outils"] [role="radio"]')].find((b) => b.textContent === "Gantt")`);
  await sleep(500);
  constater("3. disposition gantt : la page change", (await empreinte()) !== avant && (await edge.evaluate(`[...document.querySelectorAll('[data-essai="barre-outils"] [role="radio"]')].find((b) => b.textContent === "Gantt").getAttribute("aria-checked")`)) === "true");
  avant = await empreinte();
  await edge.click(sel("couleur"));
  await choisirMenu("Par champ");
  await edge.until(`document.querySelectorAll('.menu').length >= 2`, 3000);
  const champCouleur = await edge.evaluate(`[...document.querySelectorAll('.menu')].at(-1).querySelector('.menu-element')?.textContent.trim() ?? null`);
  if (champCouleur) await edge.click(`[...document.querySelectorAll('.menu')].at(-1).querySelector('.menu-element')`);
  await sleep(500);
  const titreCouleur = await texte(sel("couleur"));
  constater("3. couleur par champ : barres recolorées, la barre d'outils le dit", !!champCouleur && (await empreinte()) !== avant && titreCouleur.includes(champCouleur), `${champCouleur} → « ${titreCouleur} »`);
  await capture("08-gantt-couleur-champ");
  await edge.key("Escape");
  await panneau("regles");
  await edge.click(sel("ajouter-regle"));
  await sleep(400);
  await edge.click(`document.querySelector('[data-essai="regle-0"] [data-essai="regle-nom"] input')`);
  await edge.fill("Terminées");
  await edge.click(`document.querySelector('[data-essai="regle-0"] [data-essai="ajouter-condition"]')`);
  await sleep(300);
  await edge.click(`document.querySelector('[data-essai="regle-0"] [data-essai="condition-0"] [data-essai="valeur"] input')`);
  await edge.fill("100");
  await touche("Tab");
  await edge.click(`document.querySelector('[data-essai="regle-0"] [data-essai="ajouter-effet"]')`);
  await edge.until(`document.querySelector('[role="menuitem"]')`);
  await edge.click(`[...document.querySelectorAll('[role="menuitem"]')].find((e) => e.textContent.trim() === "Couleur")`);
  await sleep(300);
  await edge.click(`document.querySelector('[data-essai="effet-couleur"] .pp-couleur')`);
  await edge.until(`document.querySelector('.pp-nuance')`);
  avant = await empreinte();
  await edge.click(`document.querySelector('.pp-nuance[aria-label="#AEADBB"]')`);
  await sleep(600);
  const compte = Number(await texte(`document.querySelector('[data-essai="regle-0"] [data-essai="compte"]')`));
  const gris = await edge.evaluate(`document.querySelector('.ed-page').outerHTML.split("#AEADBB").length - 1`);
  constater("3. règle « Terminées » (avancement = 100 → gris) : éléments touchés et grisés sur la page", compte > 0 && gris > 0 && (await empreinte()) !== avant, `${compte} éléments touchés, ${gris} tracés gris`);
  await capture("09-regle");
  await edge.key("Escape");
  await edge.click(sel("panneau-regles"));
  await sleep(400);
  // Retouche : couleur de la barre « Approvisionnement » changée à la main.
  const appro = "s1:22";
  let b = await boiteEcran(appro);
  await cliquer({ x: b.x + b.l / 2, y: b.y + b.h / 2 });
  await edge.until(`!!document.querySelector('[data-panneau="format"]')`, 3000);
  await sleep(400);
  const teinte = await edge.evaluate(`[...document.querySelectorAll('[data-essai="couleur"] .fmt-teinte')].find((t) => !t.classList.contains("sans") && !t.classList.contains("libre") && t.getAttribute("aria-checked") !== "true")?.title`);
  await edge.click(`document.querySelector('[data-essai="couleur"] .fmt-teinte[title="${teinte}"]')`);
  await sleep(400);
  const origine = await texte(sel("couleur-origine"));
  constater("3. retouche de la couleur d'« Approvisionnement » : provenance « Retouche »", origine === "Retouche", `${teinte} · ${origine}`);
  await capture("10-retouche");
  // Texte posé sur la phase « Réalisation » : rattaché à elle.
  const realisation = "s1:27";
  let objets = await objetsPoses();
  await edge.click(`document.querySelector('[data-outil="texte"]')`);
  b = await boiteEcran(realisation);
  await glisser({ x: b.x + 20, y: b.y + b.h / 2 }, { x: b.x + 170, y: b.y + b.h / 2 - 34 });
  await edge.until(`document.querySelector('[data-essai="saisie"] textarea')`, 3000);
  await ecrire("Démarrage du chantier");
  await touche("Enter", CTRL);
  await sleep(400);
  const texteObjet = (await objetsPoses()).find((id) => !objets.includes(id));
  const phraseTexte = await texte(sel("phrase-rattachement"));
  constater("3. texte posé sur « Réalisation », rattaché à elle", !!texteObjet && /Réalisation/.test(phraseTexte), `${texteObjet} · « ${phraseTexte} »`);
  await capture("11-texte-rattache");
  // Période glissée au-dessus de la ligne de « Réalisation ».
  objets = await objetsPoses();
  await edge.click(`document.querySelector('[data-outil="bande"]')`);
  b = await boiteEcran(realisation);
  await glisser({ x: b.x - 160, y: b.y - 10 }, { x: b.x - 40, y: b.y + 10 });
  const periode = (await objetsPoses()).find((id) => !objets.includes(id));
  const phrasePeriode = await texte(sel("phrase-rattachement"));
  constater("3. période posée sur l'axe, rattachée à ses dates", !!periode && /\d{2}\/\d{2}\/\d{4}/.test(phrasePeriode), `${periode} · « ${phrasePeriode} »`);
  await capture("12-periode");
  await touche("Escape");

  // ─── 4. Enregistrer, fermer, rouvrir : même page (export SVG de la scène avant et après).
  const svgAvant = await exporter("SVG", ".svg");
  let deja = await presents();
  await edge.evaluate(`document.querySelector('[data-essai="canevas"]').focus()`);
  await touche("s", CTRL);
  const fichier = await telecharge(".masterplan", deja);
  await edge.until(`${sel("etat-enregistrement")}?.dataset.etat === "propre"`, 5000);
  constater("4. Ctrl+S : document .masterplan enregistré, état « Enregistré »", !!fichier && (await edge.evaluate(`${sel("etat-enregistrement")}.dataset.etat`)) === "propre", fichier ? `${fichier.nom}, ${fichier.taille} octets` : "aucun fichier");
  await edge.click(`document.querySelector('.ed-accueil')`);
  await edge.until("!!" + sel("recent"), 8000);
  await capture("13-accueil-recent");
  await edge.files('[data-essai="champ-ouvrir"]', [fichier.chemin]);
  await edge.until(pageDessinee, 15000);
  await sleep(1600);
  const svgApres = await exporter("SVG", ".svg");
  const identiques = svgAvant && svgApres && svgAvant.octets.equals(svgApres.octets);
  constater("4. rouvert : même scène (SVG exporté identique avant et après)", !!identiques, `${svgAvant?.taille} et ${svgApres?.taille} octets`);
  constater("4. la visite ne repart pas d'elle-même à la réouverture", !(await edge.evaluate(`!!${sel("visite")}`)));
  await capture("14-rouvert");

  // ─── 5. Mise à jour : Test.xml dont trois phases glissent de 30 jours → écran des changements → valider.
  const xml = decaler(await readFile(join(jeu, "Test.xml"), "utf8"), ["3", "19", "22", "27"], 30);
  // La phase « Essais et mise en service » (tâche 32 et ses sous-tâches) passe aussi à 100 % : la règle « Terminées » doit la griser sans autre geste (F30).
  xml.xml = terminer(xml.xml, ["32"]);
  const dossierMaj = join(travail, "mise-a-jour");
  await mkdir(dossierMaj, { recursive: true });
  await writeFile(join(dossierMaj, "Test.xml"), xml.xml);
  const essais32 = "s1:32";
  const grise = (id) => edge.evaluate(`(document.querySelector('.ed-page g[data-id="${id}"]')?.outerHTML ?? "").toUpperCase().includes("#AEADBB")`);
  const compteRegle = async () => { await panneau("regles"); const n = Number(await texte(`document.querySelector('[data-essai="regle-0"] [data-essai="compte"]')`)); await edge.click(sel("panneau-regles")); await sleep(300); return n; };
  const regleAvant = { compte: await compteRegle(), grise: await grise(essais32) };
  const avantMaj = { realisation: { x: await debutBarre(realisation) }, texte: await boitePage(texteObjet), periode: await boitePage(periode), phase: await boitePage(phase) };
  await edge.click(sel("mettre-a-jour"));
  await edge.until("!!" + sel("mise-a-jour"));
  await edge.files('[data-essai="champ-mise-a-jour"]', [join(dossierMaj, "Test.xml")]);
  const rapproche = await edge.until(`${sel("ligne-mise-a-jour")}?.textContent.includes("Rapproché")`, 15000);
  constater("5. Test.xml décalé rapproché de sa source", !!rapproche, `tâches décalées : ${xml.decalees.sort((a, c) => a - c).join(", ")}`);
  await edge.click(sel("voir-changements"));
  await edge.until("!!" + sel("changements"), 8000);
  await sleep(600);
  const glisses = await edge.evaluate(`[...document.querySelectorAll('[data-essai="glisse"]')].map((g) => g.textContent.trim()).join(" | ")`);
  const comptes = await edge.evaluate(`[...document.querySelectorAll('[data-essai^="compte-"]')].map((c) => c.dataset.essai.slice(7) + "=" + c.textContent.trim()).join(" ")`);
  constater("5. écran des changements : les phases glissées listées", /Réalisation/.test(await texte(sel("changements"))) && /Approvisionnement/.test(await texte(sel("changements"))), `${comptes} · ${glisses.slice(0, 160)}`);
  await capture("15-changements");
  await edge.click(sel("valider"));
  await edge.until(`!${sel("changements")} && ${pageDessinee}`, 10000);
  await sleep(800);
  const etat = await barreEtat();
  const apresMaj = { realisation: { x: await debutBarre(realisation) }, texte: await boitePage(texteObjet), periode: await boitePage(periode), phase: await boitePage(phase) };
  constater("5. validé en nouvel instantané (2 sur 2)", /2 sur 2/.test(etat), etat.slice(0, 160));
  const pointilles = await edge.evaluate(`["${realisation}", "${appro}", "${phase}"].map((id) => [...document.querySelectorAll('.ed-page g[data-id="' + id + '"] [stroke-dasharray]')].length)`);
  // Le groupe d'un élément glissé englobe aussi son ancienne position (pointillés) : sa fin se lit au bord droit.
  const dx = (k) => apresMaj[k].x - avantMaj[k].x;
  constater("5. glissements visibles : ancienne position en pointillés sous les trois phases, barres décalées", pointilles.every((n) => n > 0) && dx("realisation") > 5, `pointillés ${pointilles.join(", ")} ; Réalisation +${dx("realisation").toFixed(1)} px`);
  constater("5. le texte rattaché a suivi « Réalisation » ; la période garde ses dates", Math.abs(dx("texte") - dx("realisation")) < 1.5 && Math.abs(dx("periode")) < 0.6, `texte +${dx("texte").toFixed(1)} px, Réalisation +${dx("realisation").toFixed(1)} px, période ${dx("periode").toFixed(1)} px`);
  await capture("16-apres-mise-a-jour");
  const regleApres = { compte: await compteRegle(), grise: await grise(essais32) };
  constater("5. F30 : la règle « Terminées » est réévaluée à la mise à jour : « Essais et mise en service » passée à 100 % devient grise, le compte change", !regleAvant.grise && regleApres.grise && regleApres.compte > regleAvant.compte, `compte ${regleAvant.compte} → ${regleApres.compte} ; gris ${regleAvant.grise} → ${regleApres.grise}`);
  // La mise à jour validée est un pas d'annulation : Ctrl+Z rend l'état d'avant, Ctrl+Y la refait.
  await edge.evaluate(`document.activeElement?.blur()`);
  await touche("z", CTRL);
  await sleep(500);
  const defaite = { etat: await barreEtat(), realisation: { x: await debutBarre(realisation) }, texte: await boitePage(texteObjet) };
  await touche("y", CTRL);
  await sleep(500);
  constater("5. Ctrl+Z rend l'état d'avant la mise à jour (1 instantané, barres et texte à leur place) ; Ctrl+Y la refait", /1 sur 1/.test(defaite.etat) && Math.abs(defaite.realisation.x - avantMaj.realisation.x) < 0.6 && Math.abs(defaite.texte.x - avantMaj.texte.x) < 0.6 && /2 sur 2/.test(await barreEtat()), defaite.etat.slice(0, 120));
  b = await barreEcran(appro);
  await cliquer({ x: b.x + b.l / 2, y: b.y + b.h / 2 });
  await edge.until(`!!document.querySelector('[data-panneau="format"]')`, 3000);
  await sleep(400);
  constater("5. retouche gardée : « Approvisionnement » toujours en « Retouche »", (await texte(sel("couleur-origine"))) === "Retouche", await texte(sel("couleur-origine")));
  await touche("Escape");
  await panneau("instantanes");
  await capture("17-instantanes");
  const glissementsPanneau = await edge.evaluate(`[...document.querySelectorAll('[data-essai="ligne-glissement"]')].map((l) => l.textContent.trim()).join(" | ")`);
  avant = await empreinte();
  await edge.evaluate(`document.activeElement?.blur()`);
  await touche("ArrowLeft", ALT);
  await sleep(500);
  const precedent = await barreEtat();
  await touche("ArrowRight", ALT);
  await sleep(500);
  constater("5. panneau des instantanés : glissements listés ; Alt+← puis Alt+→", /30/.test(glissementsPanneau) && /1 sur 2/.test(precedent) && /2 sur 2/.test(await barreEtat()) && (await empreinte()) === avant, `Alt+← : « ${precedent.slice(40, 110)} » ; ${glissementsPanneau.slice(0, 120)}`);
  // F14 dans l'application : renommer l'instantané affiché par son crayon.
  await edge.click(sel("modifier-instantane"));
  await edge.until("!!" + sel("edition-instantane"), 3000);
  await edge.click(`document.querySelector('[data-essai="edition-instantane"] input')`);
  await edge.fill("Recette décembre");
  await touche("Enter");
  await sleep(400);
  constater("5. F14 : instantané renommé dans le panneau, la barre d'état le dit", /Recette décembre/.test(await barreEtat()), (await barreEtat()).slice(40, 120));
  await edge.click(sel("panneau-instantanes"));
  await sleep(300);
  // F12 dans l'application : mise à jour par le Test.xml d'origine, validée en remplacement de l'instantané affiché ; Ctrl+Z la défait.
  const avantRemplacement = await debutBarre(realisation);
  await edge.click(sel("mettre-a-jour"));
  await edge.until("!!" + sel("mise-a-jour"));
  await edge.files('[data-essai="champ-mise-a-jour"]', [join(jeu, "Test.xml")]);
  await edge.until(`${sel("ligne-mise-a-jour")}?.textContent.includes("Rapproché")`, 15000);
  await edge.click(sel("voir-changements"));
  await edge.until("!!" + sel("changements"), 8000);
  // L'écran des changements arrive en glissant : le clic attend qu'il soit posé.
  await sleep(800);
  await edge.click(`[...document.querySelectorAll('[data-essai="changements"] [role="radio"]')].find((b) => b.textContent.startsWith("Remplacer"))`);
  await edge.until(`/remplacement/i.test(${sel("valider")}?.textContent ?? "")`, 3000);
  await capture("36-remplacer");
  const libelleValider = await texte(sel("valider"));
  await edge.click(sel("valider"));
  await edge.until(`!${sel("changements")} && ${pageDessinee}`, 10000);
  await sleep(800);
  const remplace = { etat: await barreEtat(), debut: await debutBarre(realisation) };
  await edge.evaluate(`document.activeElement?.blur()`);
  await touche("z", CTRL);
  await sleep(500);
  constater("5. F12 : « Remplacer » garde deux instantanés, « Réalisation » revient à ses dates d'origine ; Ctrl+Z rend l'instantané remplacé", /Remplace|remplacement/i.test(libelleValider) && /2 sur 2/.test(remplace.etat) && Math.abs(remplace.debut - avantMaj.realisation.x) < 0.6 && Math.abs((await debutBarre(realisation)) - avantRemplacement) < 0.6, `« ${libelleValider} » ; début ${avantRemplacement.toFixed(1)} → ${remplace.debut.toFixed(1)} → annulé ${(await debutBarre(realisation)).toFixed(1)}`);
  // F20 dans l'application : masquer « Approvisionnement » par son menu, le retrouver dans les éléments masqués, l'y afficher.
  b = await barreEcran(appro);
  await edge.mouse("mouseMoved", b.x + b.l / 2, b.y + b.h / 2);
  await edge.mouse("mousePressed", b.x + b.l / 2, b.y + b.h / 2, { button: "right", buttons: 2 });
  await edge.mouse("mouseReleased", b.x + b.l / 2, b.y + b.h / 2, { button: "right" });
  await choisirMenu("Masquer");
  await sleep(400);
  const masque = !(await edge.evaluate(`!!document.querySelector('.ed-page g[data-id="${appro}"]')`));
  await panneau("masques");
  const liste = await edge.evaluate(`!!document.querySelector('[data-essai="groupe-masques"][data-raison="retouche"] [data-essai="masque"][data-id="${appro}"]')`);
  await capture("31-masques");
  await edge.click(`document.querySelector('[data-essai="masque"][data-id="${appro}"] [data-essai="afficher"]')`);
  await sleep(400);
  constater("5. F20 : masqué par le menu, listé « Masqués à la main », réaffiché depuis le panneau", masque && liste && (await edge.evaluate(`!!document.querySelector('.ed-page g[data-id="${appro}"]')`)));
  await edge.click(sel("panneau-masques"));
  await sleep(300);

  // ─── Panneaux des lots 7, 8 et 9 montés dans le cadre : panneau de droite à sa largeur la plus étroite (280 px), affectation en plein écran ; tout débordement relevé.
  /** Éléments du panneau de droite qui dépassent son bord droit ou gauche. */
  const debords = () => edge.evaluate(`(() => { const p = document.querySelector('.ed-droite-corps'); if (!p) return ["sans panneau"]; const r = p.getBoundingClientRect(); return [...p.querySelectorAll("*")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1); }).slice(0, 4).map((e) => e.tagName.toLowerCase() + "." + String(e.className?.baseVal ?? e.className).split(" ")[0] + " " + (e.textContent ?? "").trim().slice(0, 18) + " " + Math.round(e.getBoundingClientRect().right - r.right)); })()`);
  // À la largeur par défaut (340 px), un relevé des propriétés seulement, sans capture.
  const releves340 = [];
  await edge.evaluate(`localStorage.setItem("master-plan.panneauDroit.largeur", "340"); true`);
  await panneau("proprietes");
  for (let i = 0; i < 9; i++) {
    await edge.click(`[...document.querySelectorAll('[data-panneau="proprietes"] [role="tab"]')][${i}]`);
    await sleep(300);
    const d = await debords();
    if (d.length) releves340.push(`onglet ${i + 1} : ${d.join(", ")}`);
  }
  await edge.click(sel("panneau-proprietes"));
  await sleep(300);
  console.log("       propriétés à 340 px : " + (releves340.join(" | ") || "aucun débordement"));
  await edge.evaluate(`localStorage.setItem("master-plan.panneauDroit.largeur", "280"); true`);
  const releves = [];
  for (const nom of ["proprietes", "regles", "instantanes", "masques", "gabarits"]) {
    await panneau(nom);
    if (nom === "proprietes") {
      const onglets = await edge.evaluate(`[...document.querySelectorAll('[data-panneau="proprietes"] [role="tab"]')].map((o) => o.textContent.trim())`);
      for (const [i, o] of onglets.entries()) {
        await edge.click(`[...document.querySelectorAll('[data-panneau="proprietes"] [role="tab"]')][${i}]`);
        await sleep(350);
        releves.push(`propriétés/${o} : ${(await debords()).join(", ") || "rien"}`);
        await capture(`p-proprietes-${i + 1}`);
      }
    } else {
      releves.push(`${nom} : ${(await debords()).join(", ") || "rien"}`);
      await capture(`p-${nom}`);
    }
    await edge.click(sel(`panneau-${nom}`));
    await sleep(300);
  }
  // « Approvisionnement » est encore choisi (menu de l'étape F20) : un clic sur un élément déjà choisi ne rouvre pas son format (D10) ; Échap le libère d'abord.
  await edge.evaluate(`document.querySelector('[data-essai="canevas"]').focus()`);
  await touche("Escape");
  b = await barreEcran(appro);
  await cliquer({ x: b.x + b.l / 2, y: b.y + b.h / 2 });
  await edge.until(`!!document.querySelector('[data-panneau="format"]')`, 3000);
  await sleep(400);
  releves.push(`format : ${(await debords()).join(", ") || "rien"}`);
  await capture("p-format");
  // Objet choisi par l'étiquette de la période, sous les lignes : le texte posé recouvre une barre.
  b = await edge.evaluate(`(() => { const r = document.querySelector('.ed-page g[data-id="${periode}"] text').getBoundingClientRect(); return { x: r.left, y: r.top, l: r.width, h: r.height }; })()`);
  await cliquer({ x: b.x + b.l / 2, y: b.y + b.h / 2 });
  await edge.until(`!!document.querySelector('[data-panneau="objet"]')`, 3000);
  await sleep(400);
  releves.push(`objet : ${(await debords()).join(", ") || "rien"}`);
  await capture("p-objet");
  await touche("Escape");
  await edge.click(sel("panneau-droit") + ".querySelector('button[aria-label=\"Fermer le panneau\"]')");
  await sleep(300);
  await edge.click(`[...document.querySelectorAll('.ed-gauche button')].find((b) => b.textContent.trim() === "Plein écran")`);
  await sleep(600);
  const debordGauche = await edge.evaluate(`(() => { const p = document.querySelector('.ed-gauche'); const r = p.getBoundingClientRect(); return [...p.querySelectorAll("*")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > r.right + 1; }).length; })()`);
  releves.push(`affectation plein écran : ${debordGauche ? debordGauche + " débordements" : "rien"}`);
  await capture("p-affectation-plein");
  await edge.click(`[...document.querySelectorAll('.ed-gauche button')].find((b) => b.textContent.trim() === "Volet")`);
  await sleep(600);
  constater("panneaux montés dans le cadre (droite à 280 px, affectation plein écran) : aucun débordement", releves.every((r) => / : rien$/.test(r)), releves.filter((r) => !/ : rien$/.test(r)).join(" | ") || `${releves.length} vues`);
  await edge.evaluate(`localStorage.removeItem("master-plan.panneauDroit.largeur"); true`);

  // ─── 6. Chaque export : fichier produit et contrôlé.
  await sansMessages();
  const vb = await edge.evaluate(`document.querySelector('.ed-page').getAttribute("viewBox").split(" ").map(Number)`);
  const png = await exporter("PNG", ".png");
  const t = png ? taillePng(png.octets) : null;
  constater("6. PNG : deux pixels par px de page", t && t.l === Math.round(vb[2] * 2) && t.h === Math.round(vb[3] * 2), t ? `${t.l} × ${t.h} pour une page de ${vb[2]} × ${vb[3]}` : "aucun fichier");
  const jpg = await exporter("JPG", ".jpg");
  const oj = jpg ? jpg.octets : null;
  constater("6. JPG : fichier JPEG", oj && oj[0] === 0xff && oj[1] === 0xd8, jpg ? `${jpg.taille} octets` : "aucun fichier");
  const pdf = await exporter("PDF vectoriel", ".pdf");
  const op = pdf ? pdf.octets : null;
  const flux = op ? fluxPdf(op).join("\n") : "";
  const pagesPdf = op ? (op.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length : 0;
  constater("6. PDF : vectoriel (tracés, aucune image de page), une page, textes présents", op && op.toString("latin1", 0, 5) === "%PDF-" && pagesPdf === 1 && /\b(re|l|c)\b/.test(flux) && !/\/Subtype\s*\/Image/.test(op.toString("latin1")) && /Tj|TJ/.test(flux), `${pdf?.taille} octets, ${pagesPdf} page, ${(flux.match(/Tj|TJ/g) ?? []).length} textes`);
  const pptx = await exporter("PowerPoint", ".pptx");
  const archive = pptx ? unzipSync(new Uint8Array(pptx.octets)) : {};
  const diapo = archive["ppt/slides/slide1.xml"] ? strFromU8(archive["ppt/slides/slide1.xml"]) : "";
  const formes = (diapo.match(/<p:sp>/g) ?? []).length, images = (diapo.match(/<p:pic>/g) ?? []).length;
  constater("6. PowerPoint : formes modifiables, textes de la page", formes > 20 && /Réalisation/.test(diapo) && /Démarrage du chantier/.test(diapo), `${formes} formes, ${images} images`);
  const xlsx = await exporter("Excel", ".xlsx");
  let excel = null;
  try { excel = xlsx ? JSON.parse(execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(import.meta.dirname, "controle-excel.ps1"), xlsx.chemin], { encoding: "utf8", timeout: 120000 }).trim()) : null; } catch (e) { excel = { erreur: e.message.slice(0, 200) }; }
  constater("6. Excel : ouvert par Excel (COM) sans réparation", excel?.ouvert && !excel.repare && !excel.journaux?.length, JSON.stringify(excel));
  const csv = await exporter("CSV", ".csv");
  const lignesCsv = csv ? csv.octets.toString("utf8").replace(/^﻿/, "").trim().split(/\r?\n/) : [];
  constater("6. CSV : une ligne par élément visible, la phase créée y figure", lignesCsv.length > 5 && lignesCsv.some((l) => l.includes("Phase recette")), `${lignesCsv.length - 1} lignes ; en-tête « ${lignesCsv[0]?.slice(0, 80)} »`);
  await edge.click(sel("exporter"));
  await choisirMenu("Copier l'image");
  await edge.until(`[...document.querySelectorAll('.message')].some((m) => /presse-papiers/.test(m.textContent))`, 15000);
  const presse = await edge.evaluate(`navigator.clipboard.read().then((l) => l.flatMap((i) => i.types).join(","), (e) => "lecture refusée : " + e.message)`);
  constater("6. presse-papiers : image PNG", /image\/png/.test(presse), presse);
  await edge.click(sel("exporter"));
  await choisirMenu("Imprimer");
  constater("6. impression ouverte", !!(await edge.until(`[...document.querySelectorAll('.message')].some((m) => /Impression ouverte/.test(m.textContent))`, 10000)));
  deja = await presents();
  await edge.click(sel("exporter"));
  await choisirMenu("Copie anonymisée");
  const anonyme = await telecharge("(anonymisé).masterplan", deja);
  const contenuAnonyme = anonyme ? strFromU8(unzipSync(new Uint8Array(anonyme.octets))["document.json"] ?? new Uint8Array()) : "";
  constater("6. copie anonymisée : aucun nom de tâche ni de phase en clair", !!anonyme && contenuAnonyme.length > 0 && !/Réalisation|Approvisionnement|Phase recette|Démarrage du chantier/.test(contenuAnonyme), anonyme ? `${anonyme.nom}, ${anonyme.taille} octets` : "aucun fichier");
  await capture("18-exports");

  // ─── 7. Lecture des autres formats : Test.xml, Test.xer, un tableau Excel fabriqué ; un master à deux plannings.
  const tableau = join(travail, "Essai tableau.xlsx");
  const classeur = new ExcelJS.Workbook();
  const feuille = classeur.addWorksheet("Planning");
  feuille.addRow(["Réf", "Libellé", "Date début", "Date fin", "% achevé", "Niveau"]);
  for (const [ref, nom, d, f, pc] of [["A1", "Études préliminaires", "2026-01-05", "2026-02-27", 100], ["A2", "Consultation", "2026-03-02", "2026-04-30", 60], ["A3", "Travaux lot 1", "2026-05-04", "2026-09-30", 10], ["A4", "Réception", "2026-10-01", "2026-10-01", 0]]) feuille.addRow([ref, nom, new Date(d + "T00:00:00Z"), new Date(f + "T00:00:00Z"), pc, 1]);
  await classeur.xlsx.writeFile(tableau);
  await edge.click(sel("menu-document"));
  await choisirMenu("Nouveau document");
  await edge.until("!!" + sel("champ-assistant"), 8000);
  const lire = async (chemin) => {
    const n = await edge.evaluate(`document.querySelectorAll('[data-essai="planning-recu"]').length`);
    await edge.files('[data-essai="champ-assistant"]', [chemin]);
    await edge.until(`document.querySelectorAll('[data-essai="planning-recu"]').length === ${n + 1} && [...document.querySelectorAll('[data-essai="planning-recu"]')].at(-1).dataset.etat.match(/^(lu|refuse)$/)`, 20000);
    return edge.evaluate(`(() => { const p = [...document.querySelectorAll('[data-essai="planning-recu"]')].at(-1); return { etat: p.dataset.etat, texte: p.textContent.replace(/\\s+/g, " ").slice(0, 150) }; })()`);
  };
  const retirerDernier = () => edge.click(`[...document.querySelectorAll('[data-essai="planning-recu"]')].at(-1).querySelector('button[aria-label^="Retirer"]')`);
  const lxml = await lire(join(jeu, "Test.xml"));
  constater("7. Test.xml (MS Project XML) lu", lxml.etat === "lu" && /39 tâches|tâches/.test(lxml.texte), lxml.texte);
  await capture("19-lecture-xml");
  await retirerDernier();
  await sleep(300);
  const lxer = await lire(join(jeu, "Test.xer"));
  constater("7. Test.xer (Primavera P6) lu", lxer.etat === "lu", lxer.texte);
  const lxlsx = await lire(tableau);
  constater("7. tableau Excel fabriqué : lu, correspondance des colonnes proposée", lxlsx.etat === "lu" && (await edge.evaluate(`!!${sel("correspondance")}`)), lxlsx.texte);
  await capture("20-lecture-xer-excel");
  await edge.click(sel("suivant"));
  await edge.until(`document.querySelectorAll('.as-gabarit svg.scene').length >= 8`, 15000);
  await edge.click(sel("suivant"));
  await edge.until("!!" + sel("comptes"));
  await edge.click(sel("creer"));
  await edge.until(pageDessinee, 15000);
  await sleep(800);
  constater("7. master à deux plannings (P6 et Excel) créé", !!(await edge.until(`[...document.querySelectorAll('[data-essai="barre-etat"] span')].some((s) => s.textContent.replace(/[^0-9a-z-]/g, "") === "2sous-projets")`, 8000)), JSON.stringify(await edge.evaluate(`[...document.querySelectorAll('[data-essai="barre-etat"] > span')].map((s) => s.textContent)`)));
  await capture("21-master-deux-plannings");

  // ─── 8. Annuler / rétablir sur vingt gestes ; habillage sombre ; palette de commandes ; aide.
  await sansMessages();
  // Aucun pas d'annulation ne doit exister avant le premier geste : le document vient d'être créé.
  await sleep(1500);
  const annulableAvant = await edge.evaluate(`!${sel("annuler")}.disabled`);
  const empreintes = [await empreinte()];
  const bascules = ["Avancement", "Légende", "Glissements", "Date d'état", "Ligne des jalons majeurs", "Liens des plannings"];
  for (let i = 0; i < 20; i++) {
    if (i % 5 === 4) await edge.click(`[...document.querySelectorAll('[data-essai="barre-outils"] [role="radio"]')].find((b) => b.getAttribute("aria-checked") !== "true")`);
    else {
      await edge.click(sel("affichage"));
      await choisirMenu(bascules[i % bascules.length]);
      await edge.key("Escape");
    }
    await sleep(250);
    empreintes.push(await empreinte());
  }
  const distincts = new Set(empreintes).size;
  await edge.evaluate(`document.activeElement?.blur()`);
  const ecartsAnnuler = [], ecartsRetablir = [];
  for (let i = 19; i >= 0; i--) { await touche("z", CTRL); if ((await empreinte()) !== empreintes[i]) ecartsAnnuler.push(i); }
  const annule = ecartsAnnuler.length === 0;
  await capture("22-tout-annule");
  for (let i = 1; i <= 20; i++) { await touche(i % 2 ? "y" : "z", i % 2 ? CTRL : CTRL | MAJ); if ((await empreinte()) !== empreintes[i]) ecartsRetablir.push(i); }
  const retabli = ecartsRetablir.length === 0;
  constater("8. vingt gestes : Ctrl+Z les défait un à un, Ctrl+Y / Ctrl+Maj+Z les refont", annule && retabli && distincts > 5, `annuler actif avant le premier geste : ${annulableAvant} ; ${distincts} pages distinctes sur 21 états ; écarts annuler [${ecartsAnnuler}] rétablir [${ecartsRetablir}]`);
  await edge.click(sel("habillage"));
  await edge.until(`document.documentElement.dataset.habillage === "sombre"`, 4000);
  await sleep(900);
  await capture("23-editeur-sombre");
  // Palette : une bascule, un élément par son nom, un export.
  await touche("k", CTRL);
  constater("8. Ctrl+K ouvre la palette", !!(await edge.until("!!" + sel("palette-commandes"), 3000)));
  await capture("24-palette");
  await ecrire("legende");
  await sleep(300);
  const premiere = await texte(`document.querySelector('.cm-commande.active .cm-libelle')`);
  await capture("25-palette-recherche");
  avant = await empreinte();
  await touche("Enter");
  await sleep(600);
  constater("8. palette : « legende » → la légende change, sans quitter le clavier", /légende/i.test(premiere) && (await empreinte()) !== avant && !(await edge.evaluate(`!!${sel("palette-commandes")}`)), premiere);
  const nomElement = await edge.evaluate(`[...document.querySelectorAll('.ed-page g[data-role="item"]')].map((g) => g.getAttribute("aria-label")).filter(Boolean)[2] ?? ""`);
  await touche("k", CTRL);
  await edge.until("!!" + sel("palette-commandes"), 3000);
  await ecrire(nomElement);
  await sleep(300);
  const section = await edge.evaluate(`[...document.querySelectorAll('.cm-titre')].map((t) => t.textContent).join(" · ")`);
  await touche("Enter");
  await sleep(700);
  const choisi = await edge.evaluate(`(() => { const s = document.querySelector('.ed-page .scene-selection'); return { panneau: document.querySelector('[data-essai="panneau-droit"]')?.dataset.panneau ?? null, contour: !!s }; })()`);
  constater("8. palette : aller à un élément par son nom (choisi sur la page, format ouvert)", choisi.panneau === "format" && choisi.contour, `« ${nomElement} » · sections ${section}`);
  await capture("26-palette-element");
  deja = await presents();
  await touche("k", CTRL);
  await edge.until("!!" + sel("palette-commandes"), 3000);
  await ecrire("exporter pdf");
  await sleep(300);
  await touche("Enter");
  const pdfPalette = await telecharge(".pdf", deja);
  constater("8. palette : « exporter pdf » lance le même export que le menu", !!pdfPalette, pdfPalette?.nom ?? "aucun fichier");
  await touche("k", CTRL);
  await edge.until("!!" + sel("palette-commandes"), 3000);
  await ecrire("zzqx");
  await sleep(300);
  constater("8. palette : saisie sans réponse → « Aucun résultat »", !!(await edge.evaluate(`!!${sel("palette-vide")}`)));
  await touche("Escape");
  await edge.until(`!${sel("palette-commandes")}`, 3000);
  // Aide : feuille des raccourcis (?), panneau d'aide (F1), préférences (Ctrl+,).
  await edge.evaluate(`document.activeElement?.blur()`);
  await touche("?", MAJ);
  constater("8. « ? » ouvre la feuille des raccourcis, ceux de l'éditeur en tête", !!(await edge.until("!!" + sel("raccourcis"), 3000)) && /Document ouvert/.test(await texte(`document.querySelector('.ai-groupe h3')`)), await texte(`document.querySelector('.ai-groupe h3')`));
  await capture("27-raccourcis");
  await touche("Escape");
  await sleep(300);
  await touche("F1");
  const aide = await edge.until(`${sel("panneau-aide")}?.textContent ?? ""`, 3000);
  constater("8. F1 : aide en six étapes, formats lus, ce que devient la page à la mise à jour", /six étapes/.test(aide) && /Primavera P6/.test(aide) && /mise à jour/i.test(aide) && (await edge.evaluate(`document.querySelectorAll('.ai-gestes li').length`)) === 6);
  await capture("28-aide");
  await touche("F1");
  await sleep(300);
  await touche(",", CTRL);
  constater("8. Ctrl+, ouvre les préférences", !!(await edge.until("!!" + sel("preferences"), 3000)));
  await edge.click(`[...document.querySelectorAll('[data-essai="preferences"] [role="radio"]')].find((b) => b.textContent === "Réduit")`);
  await sleep(300);
  const mouvement = await edge.evaluate(`document.documentElement.dataset.mouvement ?? "systeme"`);
  await capture("29-preferences");
  await edge.click(`[...document.querySelectorAll('[data-essai="preferences"] [role="radio"]')].find((b) => b.textContent === "Selon le système")`);
  await edge.click(sel("rejouer-visite"));
  const rejouee = await edge.until("!!" + sel("visite"), 4000);
  await capture("30-visite-rejouee");
  await touche("Escape");
  constater("8. préférences : mouvement réduit appliqué ; « Rejouer la visite » la relance, Échap la quitte", mouvement === "reduit" && !!rejouee && !!(await edge.until(`!${sel("visite")}`, 3000)), mouvement);

  // ─── 9. Réserves de l'inventaire jouées dans l'application : exemple (frise, quatre sous-projets), puis un P6 à jalons.
  await touche("F1");
  constater("9. aide (F1) : les détails d'une phase ou d'un jalon s'ouvrent au survol, sans touche", /pointeur posé sur une phase ou un jalon montre ses détails/.test(await edge.until(`${sel("panneau-aide")}?.textContent ?? ""`, 3000) ?? ""));
  await touche("F1");
  await sleep(300);
  await edge.click(`document.querySelector('.ed-accueil')`);
  await edge.until("!!" + sel("exemple"), 8000);
  await sleep(600);
  await edge.click(sel("exemple"));
  await edge.until(pageDessinee, 15000);
  await sleep(1200);
  await sansMessages();
  /** Ouvre la palette, cherche, exécute la première réponse. */
  const commande = async (saisie) => { await touche("k", CTRL); await edge.until("!!" + sel("palette-commandes"), 3000); await ecrire(saisie); await sleep(300); const libelle = await texte(`document.querySelector('.cm-commande.active .cm-libelle')`); await touche("Enter"); await sleep(600); return libelle; };

  // F21 : une barre glissée verticalement sur la ligne d'une autre barre du même sous-projet qu'elle ne chevauche pas.
  const paire = await edge.evaluate(`(() => { const barre = (g) => { const t = [...g.querySelectorAll("rect, path")].filter((e) => !e.hasAttribute("stroke-dasharray") && !["none", null].includes(e.getAttribute("fill"))).map((e) => e.getBoundingClientRect()).sort((p, q) => q.width - p.width)[0]; return t && { id: g.dataset.id, x: t.left, y: t.top, l: t.width, h: t.height }; }; const b = [...document.querySelectorAll('.ed-page g[data-role="item"]')].filter((g) => g.dataset.id.startsWith("s1:")).map(barre).filter(Boolean); for (const a of b) for (const c of b) if (Math.abs(a.y - c.y) > 8 && (c.x > a.x + a.l + 24 || a.x > c.x + c.l + 24)) return { a, c }; return null; })()`);
  // La barre est d'abord choisie d'un clic : le panneau de format s'ouvre et le zoom « ajusté » se recalcule ; choisie au début du glisser, la page changerait d'échelle sous le pointeur (D11).
  if (paire) { await cliquer({ x: paire.c.x + paire.c.l / 2, y: paire.c.y + paire.c.h / 2 }); await sleep(700); }
  const c0 = paire ? await barreEcran(paire.c.id) : null, a0 = paire ? await barreEcran(paire.a.id) : null;
  const cPage0 = paire ? await barrePage(paire.c.id) : null;
  if (paire) await glisser({ x: c0.x + c0.l / 2, y: c0.y + c0.h / 2 }, { x: c0.x + c0.l / 2, y: a0.y + a0.h / 2 });
  // Comparaison en px de page : la frise se range de nouveau après le dépôt.
  const cPage = paire ? await barrePage(paire.c.id) : null, aPage = paire ? await barrePage(paire.a.id) : null;
  constater("9. F21 : barre déposée sur la ligne d'une autre (barre choisie d'abord), dates inchangées", !!cPage && !!aPage && Math.abs(cPage.y + cPage.h / 2 - aPage.y - aPage.h / 2) < 1 && Math.abs(cPage.x - cPage0.x) < 0.5, paire ? `${paire.c.id} sur la ligne de ${paire.a.id} : centre ${(cPage0.y + cPage0.h / 2).toFixed(0)} → ${(cPage.y + cPage.h / 2).toFixed(0)} px de page (ligne visée ${(aPage.y + aPage.h / 2).toFixed(0)})` : "aucune paire");
  await edge.evaluate(`document.querySelector('[data-essai="canevas"]').focus()`);
  await touche("Escape");
  await capture("32-depot-ligne");

  // F22 : axe répété en bas, par la palette.
  const cellules = () => edge.evaluate(`document.querySelectorAll('.ed-page g[data-role="celluleAxe"]').length`);
  const cellulesAvant = await cellules();
  const libelleAxe = await commande("axe en bas");
  constater("9. F22 : « Répéter l'axe du temps en bas » double les cellules de l'axe", /axe/i.test(libelleAxe) && (await cellules()) === 2 * cellulesAvant, `« ${libelleAxe} » : ${cellulesAvant} → ${await cellules()} cellules`);

  // F38, F44 : page A4 découpée en pages ; le PDF a une page par page de la scène, chacune à son format.
  // En gantt (un élément par ligne), la page est assez haute pour que le format A4 la découpe.
  await edge.click(`[...document.querySelectorAll('[data-essai="barre-outils"] [role="radio"]')].find((b) => b.textContent === "Gantt")`);
  await sleep(500);
  await commande("proprietes page");
  await edge.click(`document.querySelector('[data-essai="page-format"] .liste-declencheur')`);
  await edge.until(`document.querySelector('[role="option"]')`);
  await edge.click(`[...document.querySelectorAll('[role="option"]')].find((o) => o.textContent.trim().startsWith("A4"))`);
  await sleep(700);
  await edge.click(sel("panneau-proprietes"));
  await sleep(400);
  const decoupe = await edge.evaluate(`(() => { const v = document.querySelector('.ed-page').getAttribute("viewBox").split(" ").map(Number); const ys = [...document.querySelectorAll('.ed-page .ed-coupure')].map((l) => Number(l.getAttribute("y1"))).sort((a, b) => a - b); const bornes = [0, ...ys, v[3]]; return { largeur: v[2], hauteurs: bornes.slice(1).map((y, i) => y - bornes[i]) }; })()`);
  await capture("33-a4-pages");
  const pdfA4 = await exporter("PDF vectoriel", ".pdf");
  const lu = pdfA4 ? lirePagesPdf(pdfA4.octets) : { pages: 0, formats: [] };
  // A4 à l'italienne : 297 × 210 mm, soit 1 122,5 × 793,7 px de page ou 841,9 × 595,3 points ; chaque page de la scène est une feuille entière.
  const A4 = [1122.52, 793.7];
  const enA4 = (l, h, echelle = 1) => Math.abs(l - A4[0] * echelle) < 1.5 && Math.abs(h - A4[1] * echelle) < 1.5;
  const auFormat = lu.formats.every((f) => enA4(f[2] - f[0], f[3] - f[1], 0.75));
  constater("9. F38, F44 : page A4 découpée (coupures de l'éditeur) ; PDF d'autant de pages, chacune en A4", decoupe.hauteurs.length > 1 && lu.pages === decoupe.hauteurs.length && auFormat, `${decoupe.hauteurs.length} pages de ${decoupe.largeur} × ${decoupe.hauteurs.map((h) => Math.round(h)).join(" / ")} px ; PDF ${lu.pages} pages ${lu.formats.map((f) => `${Math.round(f[2] - f[0])}×${Math.round(f[3] - f[1])}`).join(" / ")} pt`);

  // F48 : « Imprimer » prépare un document d'impression dans un cadre caché ; il a une feuille par page, à son format.
  await sansMessages();
  await edge.click(sel("exporter"));
  await choisirMenu("Imprimer");
  const imprime = await edge.until(`[...document.querySelectorAll('iframe[srcdoc]')].at(-1)?.srcdoc ?? ""`, 5000);
  const feuilles = [...(imprime ?? "").matchAll(/@page p\d+ \{ size: ([\d.]+)px ([\d.]+)px/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const fichierImpression = join(travail, "impression-recette.html");
  await writeFile(fichierImpression, imprime ?? "");
  constater("9. F48 : document d'impression préparé, une feuille par page de la scène, à son format", feuilles.length === decoupe.hauteurs.length && feuilles.every(([l, h]) => enA4(l, h)), feuilles.map(([l, h]) => `${Math.round(l)}×${Math.round(h)}`).join(" / "));
  await sleep(3000);
  const cadreRestant = await edge.evaluate(`document.querySelectorAll('iframe[srcdoc]').length`);
  // Sans tête, la fin d'impression (afterprint) n'arrive jamais : le cadre en cours reste, celui de l'impression précédente (étape 6) doit être parti.
  constater("9. F48 : un seul cadre d'impression sur la page (celui de l'étape 6 retiré par la nouvelle impression)", cadreRestant === 1, `${cadreRestant} cadre(s) 3 s après « Imprimer »`);

  // F52 : « Réinitialiser les préférences » rend habillage, mouvement et largeur d'un panneau au défaut, garde un gabarit enregistré ; « Annuler » remet tout.
  await panneau("gabarits");
  await edge.click(sel("enregistrer-gabarit"));
  await edge.until("!!" + sel("nom-gabarit"), 3000);
  await edge.click(`document.querySelector('[data-essai="nom-gabarit"] input')`);
  await edge.fill("Gabarit recette");
  await edge.click(sel("valider-gabarit"));
  await sleep(500);
  const separateur = `document.querySelector('.ed-droite .separateur')`;
  await edge.evaluate(`${separateur}.focus()`);
  for (let i = 0; i < 4; i++) await touche("ArrowLeft");
  const lirePreferences = () => edge.evaluate(`({ habillage: document.documentElement.dataset.habillage ?? "clair", mouvement: document.documentElement.dataset.mouvement ?? "systeme", largeur: Number(${separateur}?.getAttribute("aria-valuenow")), gabarit: (localStorage.getItem("master-plan:gabarits") ?? "").includes("Gabarit recette") && [...document.querySelectorAll('[data-essai^="gabarit-"]')].some((c) => c.dataset.essai === "gabarit-Gabarit recette") })`);
  await touche(",", CTRL);
  await edge.until("!!" + sel("preferences"), 3000);
  await edge.click(`[...document.querySelectorAll('[data-essai="preferences"] [role="radio"]')].find((b) => b.textContent === "Réduit")`);
  await sleep(300);
  const prefsAvant = await lirePreferences();
  await edge.click(sel("reinitialiser"));
  await sleep(1200);
  const prefsReinit = await lirePreferences();
  await capture("34-preferences-reinitialisees");
  await edge.click(`[...document.querySelectorAll('.message button')].find((b) => b.textContent.trim() === "Annuler")`);
  await sleep(1200);
  const prefsRendues = await lirePreferences();
  constater("9. F52 : réinitialiser rend habillage, mouvement et largeur du panneau au défaut et garde le gabarit ; « Annuler » remet tout", prefsAvant.habillage === "sombre" && prefsAvant.mouvement === "reduit" && prefsAvant.largeur > 340 && prefsAvant.gabarit && prefsReinit.habillage === "clair" && prefsReinit.mouvement === "systeme" && prefsReinit.largeur === 340 && prefsReinit.gabarit && JSON.stringify(prefsRendues) === JSON.stringify(prefsAvant), `avant ${JSON.stringify(prefsAvant)} ; réinitialisé ${JSON.stringify(prefsReinit)} ; annulé ${JSON.stringify(prefsRendues)}`);
  await touche("Escape");
  await sleep(300);
  await edge.click(sel("panneau-gabarits"));
  await sleep(300);

  // F06 : copie de Test.xer dont les activités de durée nulle sont des jalons P6 ; lue par l'assistant, ses jalons paraissent sur la page.
  const xerJalons = jalonsXer(await readFile(join(jeu, "Test.xer"), "latin1"));
  const fichierXer = join(travail, "Jalons P6.xer");
  await writeFile(fichierXer, xerJalons.xer, "latin1");
  await edge.click(sel("menu-document"));
  await choisirMenu("Nouveau document");
  await edge.until("!!" + sel("champ-assistant"), 8000);
  await edge.files('[data-essai="champ-assistant"]', [fichierXer]);
  const recu = await edge.until(`(() => { const p = document.querySelector('[data-essai="planning-recu"]'); return p?.dataset.etat === "lu" ? p.textContent : ""; })()`, 20000);
  await edge.click(sel("suivant"));
  await edge.until(`document.querySelectorAll('.as-gabarit svg.scene').length >= 8`, 15000);
  await edge.click(sel("suivant"));
  await edge.until("!!" + sel("comptes"));
  await edge.click(sel("creer"));
  await edge.until(pageDessinee, 15000);
  await sleep(800);
  const jalonsPage = await edge.evaluate(`document.querySelectorAll('.ed-page g[data-role="jalon"]').length`);
  const etatJalons = await barreEtat();
  constater(`9. F06 : jalons P6 (TT_Mile, TT_FinMile) lus et dessinés`, new RegExp(`${xerJalons.jalons}\\s*jalons`).test(recu ?? "") && new RegExp(`${xerJalons.jalons}\\s*jalons`).test(etatJalons) && jalonsPage >= xerJalons.jalons, `${xerJalons.jalons} activités changées en jalons ; assistant « ${(recu ?? "").match(/\d+\s*jalons/)?.[0]} » ; barre d'état « ${etatJalons.match(/\d+\s*jalons/)?.[0]} » ; ${jalonsPage} jalons dessinés`);
  await capture("35-jalons-p6");

  constater("aucune limite d'erreur déclenchée", !(await edge.evaluate(`!!document.querySelector('[data-essai="limite-erreur"]')`)));
  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.join(" | "));

  // F48, en dernier (l'onglet quitte l'application) : le document d'impression préparé à l'étape 9, imprimé en PDF par Edge à ses règles @page.
  // Le document ouvert est d'abord enregistré : non enregistré, l'application retient la sortie de la page (fenêtre « Quitter le site ? » qui bloquerait la navigation).
  const avantSortie = await presents();
  await edge.evaluate(`document.querySelector('[data-essai="canevas"]').focus()`);
  await touche("s", CTRL);
  await telecharge(".masterplan", avantSortie);
  await edge.until(`${sel("etat-enregistrement")}?.dataset.etat === "propre"`, 5000);
  await edge.goto(pathToFileURL(fichierImpression).href);
  const { data } = await edge.send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true });
  const imprimePdf = lirePagesPdf(Buffer.from(data, "base64"));
  constater("9. F48 : Edge imprime le document en PDF : une page par feuille, chacune à son format", imprimePdf.pages === feuilles.length && imprimePdf.formats.every((f) => enA4(f[2] - f[0], f[3] - f[1], 0.75)), `${imprimePdf.pages} pages ${imprimePdf.formats.map((f) => `${Math.round(f[2] - f[0])}×${Math.round(f[3] - f[1])}`).join(" / ")} pt`);
} catch (e) {
  constater("scénario mené au bout", false, e.message);
  await edge.screenshot(join(captures, "11-echec.png")).catch(() => undefined);
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

// Scénario Edge des phases et jalons saisis (F54) sur la page construite, à la vraie souris et au vrai clavier, avec le jeu d'essai : création avec ses valeurs, page, détails au survol, édition au crayon, mise à jour, glissement, exports, habillage sombre.
//   node saisie.mjs <atelier\dist\index.html> <dossier des captures>
import { mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const [page, captures] = process.argv.slice(2).map((a) => resolve(a));
const jeu = resolve(import.meta.dirname, "jeu-essai");
// fflate de l'atelier (dossier parent de dist\) : ouvrir le PowerPoint et le classeur exportés.
const { unzipSync, strFromU8 } = createRequire(join(dirname(dirname(page)), "package.json"))("fflate");
const travail = join(captures, "saisie");
const telechargements = join(travail, "telechargements");
await rm(travail, { recursive: true, force: true });
await mkdir(telechargements, { recursive: true });

const edge = await launch({ port: 9391, width: 1600, height: 900, profile: join(travail, "profil-edge") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok: !!ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const sel = (essai, extra = "") => `document.querySelector('[data-essai="${essai}"]${extra}')`;
const texte = (expression) => edge.evaluate(`(${expression})?.textContent ?? ""`);
const capture = async (nom) => { await sleep(500); await edge.screenshot(join(captures, `manuel-${nom}.png`)); };
const ALT = 1;
const CODES = { ArrowLeft: 37, ArrowRight: 39, Enter: 13, Escape: 27 };
/** Frappe d'une touche nommée avec modificateurs. */
async function touche(key, modifiers = 0) {
  const base = { key, code: key, windowsVirtualKeyCode: CODES[key], modifiers };
  await edge.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
  await edge.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  await sleep(250);
}
const ecrire = async (t) => { await edge.send("Input.insertText", { text: t }); await sleep(150); };
const choisirMenu = async (libelle) => { await edge.until(`document.querySelector('.menu-element')`); await edge.click(`[...document.querySelectorAll('.menu-element')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(libelle)}))`); await sleep(250); };
const pageDessinee = `!!document.querySelector('.ed-centre svg [data-id]')`;
const barreEtat = () => texte(sel("barre-etat"));
const panneau = async (nom) => { await edge.click(sel(`panneau-${nom}`)); await edge.until(`!!document.querySelector('[data-panneau="${nom}"]')`, 4000); await sleep(400); };
// Une date de la page : AAAA-MM-JJ, comptée comme de l'UTC (R-dates-flottantes).
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const JOUR = 86_400_000;
/** Pose une date dans le n-ième champ de date d'un bloc (le sélecteur du système ne se pilote pas sans tête). */
const poserDate = (bloc, n, valeur) => edge.evaluate(`(() => { const champ = document.querySelectorAll('${bloc} input[type="date"]')[${n}]; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(champ, "${valeur}"); champ.dispatchEvent(new Event("input", { bubbles: true })); return champ.value; })()`);
const lireDates = (bloc) => edge.evaluate(`[...document.querySelectorAll('${bloc} input[type="date"]')].map((c) => c.value)`);
/** Remplace la valeur du champ d'avancement d'un bloc, au clavier. */
async function poserAvancement(bloc, valeur) {
  await edge.click(`document.querySelector('${bloc} input[inputmode="decimal"]')`);
  await edge.fill(String(valeur));
  await sleep(200);
  await edge.evaluate(`document.activeElement?.blur()`);
  await sleep(200);
}
/** Ligne d'un élément dans la liste du rattachement, par le début de son nom. */
const ligneElement = (nom) => `[...document.querySelectorAll('.aff-element')].find((e) => e.querySelector('.aff-element-nom')?.textContent.startsWith(${JSON.stringify(nom)}))`;
/** Ouvre l'édition au crayon d'un élément : il est choisi s'il ne l'est pas (un clic sur l'élément choisi le replie), puis son crayon. */
async function ouvrirEdition(nom) {
  if ((await edge.evaluate(`${ligneElement(nom)}?.getAttribute("aria-expanded")`)) !== "true") await edge.click(ligneElement(nom));
  await sleep(300);
  if (!(await edge.evaluate(`!!document.querySelector('[data-essai="edition"] [data-essai="valeurs"]')`))) await edge.click(`${ligneElement(nom)}.parentElement.querySelector('[data-essai="modifier-element"]')`);
  await edge.until(`document.querySelector('[data-essai="edition"] [data-essai="valeurs"]')`, 3000);
  await sleep(1200);
}
const groupe = (id) => `document.querySelector('.ed-page g[data-id="${id}"]')`;
/** Boîte à l'écran du tracé plein le plus large d'un élément (sa barre, sans l'ancienne position en pointillés). */
const barreEcran = (id) => edge.evaluate(`(() => { const t = [...document.querySelectorAll('.ed-page g[data-id="${id}"] rect, .ed-page g[data-id="${id}"] path')].filter((e) => !e.hasAttribute("stroke-dasharray") && !["none", null].includes(e.getAttribute("fill"))).map((e) => e.getBoundingClientRect()).sort((a, b) => b.width - a.width)[0]; return t ? { x: t.left, y: t.top, l: t.width, h: t.height } : null; })()`);
/** Détails au simple survol d'un élément : rend leur texte, puis le pointeur s'en va. */
async function bulleDe(id) {
  const b = await barreEcran(id);
  await edge.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: b.x + Math.min(8, b.l / 2), y: b.y + b.h / 2, button: "none", buttons: 0 });
  await sleep(80);
  await edge.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: b.x + Math.min(9, b.l / 2), y: b.y + b.h / 2, button: "none", buttons: 0 });
  return (await edge.until(`document.querySelector('.scene-bulle')?.textContent`, 3000)) ?? "";
}
const partir = async () => { await edge.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 450, button: "none", buttons: 0 }); await edge.until(`!document.querySelector('.scene-bulle')`, 2000); };
/** Éléments du panneau de rattachement qui dépassent son bord droit. */
const debords = () => edge.evaluate(`(() => { const p = document.querySelector('.ed-gauche'); const r = p.getBoundingClientRect(); return [...p.querySelectorAll("*")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > r.right + 1; }).map((e) => e.className || e.tagName).slice(0, 5); })()`);
const bilan = async () => (await texte(`document.querySelector('.aff-bilan')`)).replace(/\s+/g, " ");
/** Mise à jour par Test.mpp inchangé : écran des changements ouvert. */
async function ouvrirChangements() {
  await edge.click(sel("mettre-a-jour"));
  await edge.until("!!" + sel("mise-a-jour"));
  await edge.files('[data-essai="champ-mise-a-jour"]', [join(jeu, "Test.mpp")]);
  await edge.until(`${sel("ligne-mise-a-jour")}?.textContent.includes("Rapproché")`, 15000);
  await edge.click(sel("voir-changements"));
  await edge.until("!!" + sel("changements"), 8000);
  await sleep(900);
}
const presents = async () => new Map(await Promise.all((await readdir(telechargements)).map(async (n) => [n, (await stat(join(telechargements, n))).mtimeMs])));
/** Lance un export du menu « Exporter » et attend son fichier ; rend ses octets. */
async function exporter(libelle, fin) {
  const avant = await presents();
  await edge.until(`!${sel("exporter")}.disabled && ${sel("exporter")}.getAttribute("aria-busy") !== "true"`, 30000);
  await edge.click(sel("exporter"));
  await choisirMenu(libelle);
  return telecharge(fin, avant);
}
async function telecharge(fin, avant) {
  const limite = Date.now() + 30000;
  while (Date.now() < limite) {
    for (const n of (await readdir(telechargements)).filter((x) => x.endsWith(fin) && !x.endsWith(".crdownload"))) {
      const s = await stat(join(telechargements, n));
      if (s.size > 0 && (!avant.has(n) || s.mtimeMs > avant.get(n))) { await sleep(300); return readFile(join(telechargements, n)); }
    }
    await sleep(150);
  }
  return null;
}

const PHASE = "Concertation publique", JALON = "Accord du comité";
try {
  await edge.downloads(telechargements);
  await edge.goto(pathToFileURL(page).href);
  await edge.evaluate(`window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined; true`);
  await edge.until("!!" + sel("nouveau"), 10000);
  await sleep(600);

  // ─── 1. Document sur Test.mpp, gabarit par défaut ; la visite guidée est passée.
  const donnees = { items: [], files: [join(jeu, "Test.mpp")], dragOperationsMask: 1 };
  for (const type of ["dragEnter", "dragOver", "drop"]) await edge.send("Input.dispatchDragEvent", { type, x: 800, y: 450, data: donnees });
  await edge.until("!!" + sel("planning-recu", '[data-etat="lu"]'), 20000);
  await edge.click(sel("suivant"));
  await edge.until(`document.querySelectorAll('.as-gabarit svg.scene').length >= 8`, 15000);
  await edge.click(sel("suivant"));
  await edge.until("!!" + sel("comptes"));
  await edge.click(sel("creer"));
  constater("document créé sur Test.mpp", !!(await edge.until(pageDessinee, 15000)));
  if (await edge.until("!!" + sel("visite-passer"), 5000)) await edge.click(sel("visite-passer"));
  await edge.until(`!${sel("visite")}`, 3000);
  const bilanAvant = await bilan();

  // ─── 2. « + Saisie » : phase saisie avec ses valeurs.
  await edge.click(sel("nouvelle-saisie"));
  await edge.until(`document.querySelector('.aff-creation [data-essai="valeurs"]')`, 3000);
  await sleep(500);
  const proposees = await lireDates(".aff-creation");
  const genres = await edge.evaluate(`[...document.querySelectorAll('.aff-creation [role="radio"]')].map((b) => b.textContent + (b.getAttribute("aria-checked") === "true" ? "*" : "")).join(" | ")`);
  constater("F54 « + Saisie » : formulaire avec phase ou jalon, nom, début et fin proposés (trente jours), avancement", proposees.length === 2 && Date.parse(proposees[1]) - Date.parse(proposees[0]) === 30 * JOUR && /Phase saisie\*/.test(genres), `${genres} ; ${proposees.join(" → ")}`);
  const debut = Date.parse(proposees[0]);
  await edge.evaluate(`document.querySelector('.aff-creation input:not([type="date"]):not([inputmode="decimal"])').focus()`);
  await ecrire(PHASE);
  await poserDate(".aff-creation", 1, iso(debut + 75 * JOUR));
  await poserAvancement(".aff-creation", 40);
  // Le formulaire entier à l'écran : la liste des phases revient en haut.
  await edge.evaluate(`document.querySelector('.aff-liste').scrollTop = 0; true`);
  await capture("01-creation-clair");
  const debordCreation = await debords();
  await edge.click(sel("creer-saisie"));
  const idPhase = await edge.until(`${ligneElement(PHASE)}?.dataset.element`, 4000);
  const ligne = await edge.evaluate(`${ligneElement(PHASE)}?.textContent ?? ""`);
  const edition = await lireDates('[data-essai="edition"]');
  constater("F54 phase saisie créée, choisie, marquée « saisie », édition ouverte sur ses valeurs", !!idPhase && /saisie$/.test(ligne) && edition.join() === [iso(debut), iso(debut + 75 * JOUR)].join(), `${idPhase} « ${ligne} » ; édition ${edition.join(" → ")}`);
  constater("F54 rien ne déborde du panneau pendant la création", debordCreation.length === 0, debordCreation.join(", "));
  const barre = await barreEcran(idPhase);
  constater("R-element-saisi : la phase saisie se dessine sur la page", !!barre && barre.l > 20, barre ? `${Math.round(barre.l)} px de large` : "aucune barre");
  constater("R-element-saisi : tâches lues et non rattachées inchangées, une phase de plus", (await bilan()).replace(/\d+ phases?/, "") === bilanAvant.replace(/\d+ phases?/, ""), `${bilanAvant} → ${await bilan()}`);
  const consigne = await texte(`document.querySelector('.aff-consigne')`);
  constater("R-element-saisi : phase saisie choisie, « Rattacher » reste grisé (aucune tâche ne s'y rattache)", !/Rattacher à/.test(consigne), consigne.slice(0, 80));

  // ─── 3. Jalon saisi, atteint.
  await edge.click(sel("nouvelle-saisie"));
  await edge.until(`document.querySelector('.aff-creation [data-essai="valeurs"]')`, 3000);
  await edge.click(`[...document.querySelectorAll('.aff-creation [role="radio"]')].find((b) => b.textContent === "Jalon saisi")`);
  await sleep(300);
  constater("F54 jalon saisi : une seule date, « Atteint » au lieu de l'avancement", (await lireDates(".aff-creation")).length === 1 && (await edge.evaluate(`!!document.querySelector('.aff-creation [role="switch"]')`)));
  await edge.evaluate(`document.querySelector('.aff-creation input:not([type="date"]):not([inputmode="decimal"])').focus()`);
  await ecrire(JALON);
  await poserDate(".aff-creation", 0, iso(debut + 20 * JOUR));
  await edge.click(`document.querySelector('.aff-creation [role="switch"]')`);
  await capture("02-creation-jalon-clair");
  await edge.click(sel("creer-saisie"));
  const idJalon = await edge.until(`${ligneElement(JALON)}?.dataset.element`, 4000);
  const jalon = await edge.until(`${groupe(idJalon)}?.dataset.role`, 3000);
  constater("R-element-saisi : jalon saisi créé et dessiné en jalon", jalon === "jalon", `${idJalon} : ${jalon}`);
  await capture("03-page-clair");

  // ─── 4. Détails au survol et édition au crayon.
  await edge.click(ligneElement(PHASE));
  await sleep(500);
  const info = await bulleDe(idPhase);
  constater("F34 détails d'une phase saisie : dates, avancement, « Valeurs saisies, sans tâche »", /Avancement\s*40/.test(info) && /Valeurs\s*saisies, sans tâche/.test(info) && !/Tâche rattachée/.test(info), info.slice(0, 160));
  await capture("04-bulle-clair");
  await partir();
  await ouvrirEdition(PHASE);
  await poserAvancement('[data-essai="edition"]', 60);
  await sleep(300);
  const apresEdition = await bulleDe(idPhase);
  constater("F54 édition au crayon : avancement changé à 60 %, la page suit", /Avancement\s*60/.test(apresEdition), apresEdition.slice(0, 120));
  await partir();
  const debordEdition = await debords();
  constater("F54 rien ne déborde du panneau pendant l'édition", debordEdition.length === 0, debordEdition.join(", "));
  await capture("05-edition-clair");

  // ─── 5. Mise à jour : les valeurs saisies sont reprises, sans glissement.
  await ouvrirChangements();
  const synthese = await texte(sel("synthese"));
  constater("R-saisie-par-mise-a-jour : l'écran des changements ne dit aucune phase glissée (les valeurs saisies sont reprises)", /aucune phase n'a glissé|Aucun changement/.test(synthese), synthese.slice(0, 140));
  await capture("06-changements-clair");
  await edge.click(sel("valider"));
  await edge.until(`!${sel("changements")} && ${pageDessinee}`, 10000);
  await sleep(800);
  const etat = await barreEtat();
  const reprise = await bulleDe(idPhase);
  await partir();
  constater("R-saisie-par-mise-a-jour : nouvelle mise à jour (2 sur 2), phase saisie reprise à l'identique, glissement nul", /2 sur 2/.test(etat) && /Avancement\s*60/.test(reprise) && /Glissement\s*aucun/.test(reprise), `${etat.slice(0, 60)} ; ${reprise.slice(0, 160)}`);

  // ─── 6. Fin changée dans la mise à jour affichée : glissement de vingt jours.
  await ouvrirEdition(PHASE);
  const libelleEdition = await edge.evaluate(`[...document.querySelectorAll('[data-essai="edition"] .aff-etiquette')].at(-1)?.textContent ?? ""`);
  await poserDate('[data-essai="edition"]', 1, iso(debut + 95 * JOUR));
  await sleep(500);
  const pointilles = await edge.evaluate(`document.querySelectorAll('.ed-page g[data-id="${idPhase}"] [stroke-dasharray]').length`);
  const glisse = await bulleDe(idPhase);
  constater("R-glissement d'une phase saisie : ancienne position en pointillés, « Glissement +20 j » dans ses détails", pointilles > 0 && /Glissement\s*\+20/.test(glisse), `${pointilles} tracés en pointillés ; « ${libelleEdition} » ; ${glisse.slice(0, 160)}`);
  await capture("07-glissement-page-clair");
  await partir();
  await panneau("instantanes");
  const lignesGlissement = await edge.evaluate(`[...document.querySelectorAll('[data-essai="ligne-glissement"]')].map((l) => l.textContent.trim()).join(" | ")`);
  constater("R-glissement : la phase saisie est listée dans les glissements de la mise à jour (+20 j)", new RegExp(`${PHASE}.*20`).test(lignesGlissement), lignesGlissement.slice(0, 140));
  await capture("08-glissement-mises-a-jour-clair");
  await edge.click(sel("panneau-instantanes"));
  await sleep(300);
  await edge.evaluate(`document.activeElement?.blur()`);
  await touche("ArrowLeft", ALT);
  await sleep(600);
  const premiere = await lireDates('[data-essai="edition"]');
  await touche("ArrowRight", ALT);
  await sleep(600);
  constater("R-saisie-par-mise-a-jour : la première mise à jour garde sa fin, la seconde la sienne", premiere[1] === iso(debut + 75 * JOUR) && (await lireDates('[data-essai="edition"]'))[1] === iso(debut + 95 * JOUR), `1 sur 2 : ${premiere.join(" → ")} ; 2 sur 2 : ${(await lireDates('[data-essai="edition"]')).join(" → ")}`);

  // ─── 7. Exports : CSV, Excel, PowerPoint, correspondance.
  const csv = await exporter("CSV", ".csv");
  const ligneCsv = csv ? csv.toString("utf8").split(/\r?\n/).find((l) => l.includes(PHASE)) ?? "" : "";
  const fr = (ms) => iso(ms).split("-").reverse().join("/");
  constater("F49 CSV : la phase saisie, ses dates et son écart", ligneCsv.includes(fr(debut)) && ligneCsv.includes(fr(debut + 95 * JOUR)) && /;20$/.test(ligneCsv), ligneCsv);
  const xlsx = await exporter("Excel", ".xlsx");
  const classeur = xlsx ? Object.entries(unzipSync(new Uint8Array(xlsx))).filter(([n]) => n.endsWith(".xml")).map(([, o]) => strFromU8(o)).join("") : "";
  constater("F46 Excel : la phase et le jalon saisis y figurent", classeur.includes(PHASE) && classeur.includes(JALON), `${xlsx?.length ?? 0} octets`);
  const pptx = await exporter("PowerPoint", ".pptx");
  const diapo = pptx ? strFromU8(unzipSync(new Uint8Array(pptx))["ppt/slides/slide1.xml"]) : "";
  constater("F45 PowerPoint : la phase saisie est une forme de la diapositive", diapo.includes(PHASE), `${pptx?.length ?? 0} octets`);
  const avantCorrespondance = await presents();
  await edge.click(sel("exporter-correspondance"));
  const correspondance = await telecharge(".csv", avantCorrespondance);
  const ligneCorr = correspondance ? correspondance.toString("utf8").split(/\r?\n/).find((l) => l.includes(PHASE)) ?? "" : "";
  constater("F11 correspondance : « Phase saisie », sans tâche, avec ses dates", ligneCorr.includes("Phase saisie;;;") && ligneCorr.includes(fr(debut + 95 * JOUR)), ligneCorr);

  // ─── 8. Habillage sombre : mêmes écrans.
  await edge.click(sel("habillage"));
  await edge.until(`document.documentElement.dataset.habillage === "sombre"`, 4000);
  await sleep(500);
  await edge.click(sel("nouvelle-saisie"));
  await edge.until(`document.querySelector('.aff-creation [data-essai="valeurs"]')`, 3000);
  await capture("11-creation-sombre");
  await edge.click(`[...document.querySelectorAll('.aff-creation button')].find((b) => b.textContent.trim() === "Annuler")`);
  await sleep(400);
  await ouvrirEdition(PHASE);
  // L'édition est restée ouverte depuis l'étape 6 : la liste défile jusqu'à elle, comme le ferait la molette.
  await edge.evaluate(`document.querySelector('.aff-element-bloc.ouvert').scrollIntoView({ block: "start", behavior: "instant" }); true`);
  await capture("12-edition-sombre");
  await bulleDe(idPhase);
  await capture("13-bulle-glissement-sombre");
  await partir();
  await panneau("instantanes");
  await capture("14-glissement-mises-a-jour-sombre");
  await edge.click(sel("panneau-instantanes"));
  await sleep(300);
  await ouvrirChangements();
  await capture("15-changements-sombre");
  await edge.click(sel("annuler-maj"));
  await edge.until(`!${sel("changements")}`, 5000);
  constater("habillage sombre : création, édition, détails, glissements et changements capturés", /2 sur 2/.test(await barreEtat()));

  constater("aucune limite d'erreur déclenchée", !(await edge.evaluate(`!!document.querySelector('[data-essai="limite-erreur"]')`)));
  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.join(" | "));
} catch (e) {
  constater("scénario mené au bout", false, e.message);
  await edge.screenshot(join(captures, "manuel-echec.png")).catch(() => undefined);
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

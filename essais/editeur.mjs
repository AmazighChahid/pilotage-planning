// Scénario Edge de l'éditeur, à la vraie souris : choisir, déposer un élément sur une autre ligne, poser un texte sur une phase, le déplacer, l'étirer, mettre à jour le planning (le texte suit sa phase), rattacher, période, couloirs, liens (tracés : choisis, type changé, supprimés ; lus : laissés), menus (élément, objet, lien, fond, couloir), ellipse, trait et ses poignées, encadré, ordre, suppression d'un élément automatique, annuler, rétablir, zoom.
//   node editeur.mjs <banc.html> <dossier des captures> [<profil d'Edge>]
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const [page, captures, profil] = process.argv.slice(2);
await mkdir(captures, { recursive: true });
const edge = await launch({ port: 9356, width: 1600, height: 1000, profile: profil ?? join(captures, "profil-edge") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const etat = async () => JSON.parse(await edge.evaluate(`document.querySelector('[data-essai="etat"]').textContent`));
const capture = (nom) => edge.screenshot(join(captures, `06-${nom}.png`));
const JOUR = 86400000;
const CTRL = 2, MAJ = 8;

/** Point de la page (px de page) en px d'écran. */
const ecran = (x, y) => edge.evaluate(`(() => { const m = document.querySelector('.ed-page').getScreenCTM(); const p = new DOMPoint(${x}, ${y}).matrixTransform(m); return { x: p.x, y: p.y }; })()`);
/** Échelle de la page à l'écran. */
const zoom = () => edge.evaluate(`document.querySelector('.ed-page').getScreenCTM().a`);
/** Glisser à la souris, par petits pas ; `pendant` est appelé avant le relâchement (capture du geste en cours). */
async function glisser(a, b, { pas = 14, modifiers = 0, pendant } = {}) {
  await edge.mouse("mouseMoved", a.x, a.y, { modifiers });
  await edge.mouse("mousePressed", a.x, a.y, { buttons: 1, modifiers });
  for (let i = 1; i <= pas; i++) { await edge.mouse("mouseMoved", a.x + ((b.x - a.x) * i) / pas, a.y + ((b.y - a.y) * i) / pas, { buttons: 1, modifiers }); await sleep(12); }
  await sleep(60);
  if (pendant) await pendant();
  await edge.mouse("mouseReleased", b.x, b.y, { modifiers });
  await sleep(220);
}
const cliquer = async (p, modifiers = 0) => { await edge.mouse("mouseMoved", p.x, p.y, { modifiers }); await edge.mouse("mousePressed", p.x, p.y, { buttons: 1, modifiers }); await edge.mouse("mouseReleased", p.x, p.y, { modifiers }); await sleep(180); };
async function doubleClic(p) {
  await edge.mouse("mouseMoved", p.x, p.y);
  for (const n of [1, 2]) { await edge.mouse("mousePressed", p.x, p.y, { buttons: 1, clickCount: n }); await edge.mouse("mouseReleased", p.x, p.y, { clickCount: n }); }
  await sleep(250);
}
async function clicDroit(p) {
  await edge.mouse("mouseMoved", p.x, p.y);
  await edge.mouse("mousePressed", p.x, p.y, { button: "right", buttons: 2 });
  await edge.mouse("mouseReleased", p.x, p.y, { button: "right" });
  await sleep(350);
}
/** Frappe d'une touche nommée (Delete, F2, z…) avec modificateurs. */
async function touche(key, modifiers = 0) {
  const codes = { Delete: 46, F2: 113, Enter: 13, Escape: 27, z: 90, y: 89, d: 68, a: 65, ArrowRight: 39, ArrowDown: 40 };
  const base = { key, code: key.length === 1 ? "Key" + key.toUpperCase() : key, windowsVirtualKeyCode: codes[key], modifiers };
  await edge.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
  await edge.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  await sleep(200);
}
const ecrire = async (texte) => { await edge.send("Input.insertText", { text: texte }); await sleep(120); };
/** Centre d'un élément de menu ouvert, par son libellé. */
const elementMenu = (debut) => edge.center(`[...document.querySelectorAll('.menu .menu-element')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(debut)}))`);
/** Point d'un lien, en px d'écran, où le pointeur ne touche que lui : ni barre, ni texte, ni objet à 8 px alentour ; le lien est d'abord amené à l'écran ; exécuté dans la page. */
function chercherPoint(g) {
  g.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  const p = g.querySelector("path"), longueur = p.getTotalLength(), m = p.getScreenCTM();
  const seul = (x, y) => { const el = document.elementFromPoint(x, y); if (!el || el.tagName === "text") return false; const h = el.closest("[data-id]"); return !h || h === g || ["ligne", "couloir", "lien"].includes(h.getAttribute("data-role")); };
  for (let k = 1; k < 60; k++) {
    const q = p.getPointAtLength((longueur * k) / 60), s = new DOMPoint(q.x, q.y).matrixTransform(m);
    if ([[0, 0], [0, 8], [0, -8], [8, 0], [-8, 0]].every(([dx, dy]) => seul(s.x + dx, s.y + dy))) return { x: s.x, y: s.y };
  }
  return null;
}
const pointSurLien = (id) => edge.evaluate(`(${chercherPoint})(document.querySelector('.ed-page g[data-role="lien"][data-id="${id}"]'))`);
/** Panneau de droite du banc ouvert, ou null. */
const panneau = () => edge.evaluate(`document.querySelector('[data-essai="panneau"]')?.dataset.panneau ?? null`);
const fermerPanneau = async () => { await cliquer(await edge.center(`document.querySelector('[data-essai="fermer-panneau"]')`)); await sleep(150); };
const pxJour = (geo) => (geo.x1 - geo.x0) / ((geo.t1 - geo.t0) / JOUR);
const centreBarre = (g) => ({ x: (g.x1 + g.x2) / 2, y: g.yb + g.hb / 2 });
const PHASE = "s1:27";

try {
  await edge.goto(pathToFileURL(page).href);
  await edge.until(`document.querySelector('.ed-page [data-id]')`, 15000);
  await sleep(400);
  let e = await etat();
  constater("page de l'exemple affichée, zoom ajusté à la largeur", e.sources.length === 4 && e.zoom === "ajuste" && !!e.geo, `${Object.keys(e.geo.items).length} éléments dessinés`);
  await capture("1-canevas");

  // 0. D11 : glisser une barre non choisie vers la ligne d'une autre, zoom ajusté, panneau fermé : rien ne bouge sous le pointeur.
  const APPRO_B = "s2:22", VOISIN_B = "s2:1";
  const ab = e.geo.items[APPRO_B], vb = e.geo.items[VOISIN_B];
  const echelleAvant = await zoom(), panneauAvant = await panneau();
  let echellePendant = 0, panneauPendant = "?";
  const departB = await ecran((ab.x1 + ab.x2) / 2, ab.yb + ab.hb / 2), arriveeB = await ecran((ab.x1 + ab.x2) / 2, vb.yb + vb.hb / 2);
  await glisser(departB, arriveeB, { pendant: async () => { echellePendant = await zoom(); panneauPendant = await panneau(); await capture("37-glisser-panneau-ferme"); } });
  e = await etat();
  const echelleApres = await zoom();
  constater("D11 : glisser une barre non choisie, panneau fermé : même échelle avant, pendant et après le geste", panneauAvant === null && Math.abs(echellePendant - echelleAvant) < 1e-3 && Math.abs(echelleApres - echelleAvant) < 1e-3, `panneau ${panneauAvant}, échelle ${echelleAvant.toFixed(3)} / ${echellePendant.toFixed(3)} / ${echelleApres.toFixed(3)}`);
  constater("D11 : aucun panneau ouvert pendant ni après le glisser, la barre est choisie", panneauPendant === null && (await panneau()) === null && e.selection.ids.join() === APPRO_B);
  constater("D11 : la barre est sur la ligne visée", e.geo.items[APPRO_B].ligne === e.geo.items[VOISIN_B].ligne, `${ab.ligne} → ${e.geo.items[APPRO_B].ligne}`);
  await touche("z", CTRL);
  e = await etat();
  constater("Ctrl+Z : le dépôt est annulé", !e.retouches[APPRO_B]?.ligne && e.geo.items[APPRO_B].ligne === ab.ligne);

  // 1. Choisir un élément : sélection, panneau de format ; D10 : le panneau fermé se rouvre au clic sur l'élément déjà choisi, et par Entrée.
  let g = e.geo.items[PHASE];
  await cliquer(await ecran(...Object.values(centreBarre(g))));
  e = await etat();
  constater("clic sur une phase : choisie, panneau de format ouvert", e.selection.genre === "element" && e.selection.ids.join() === PHASE && e.panneau === "format", JSON.stringify(e.selection));
  await capture("2-selection");
  await fermerPanneau();
  constater("D10 : panneau de format fermé par sa croix", (await etat()).panneau === null);
  await cliquer(await ecran(...Object.values(centreBarre((await etat()).geo.items[PHASE]))));
  e = await etat();
  constater("D10 : nouveau clic sur l'élément déjà choisi : panneau de format rouvert", e.panneau === "format" && e.selection.ids.join() === PHASE);
  await fermerPanneau();
  await edge.evaluate(`document.querySelector('[data-essai="canevas"]').focus()`);
  await touche("Enter");
  e = await etat();
  constater("D10 : Entrée sur l'élément choisi : panneau de format rouvert", e.panneau === "format" && !(await edge.evaluate(`!!document.querySelector('[data-essai="saisie"]')`)));

  // 2. Glisser la phase vers le bas avec Maj : une ligne à elle ; puis y déposer la phase « Essais », qui la suit sans la chevaucher.
  const origine = g.ligne;
  const xg = (g.x1 + g.x2) / 2;
  await glisser(await ecran(xg, g.yb + g.hb / 2), await ecran(xg, g.yb + g.hb / 2 + 34), { modifiers: MAJ, pendant: () => capture("3-depot-a-part-en-cours") });
  e = await etat();
  const seule = Object.values(e.geo.items).filter((x) => x.ligne === e.geo.items[PHASE].ligne).length;
  constater("phase glissée avec Maj : une ligne à elle seule (retouche « ligne »)", !!e.retouches[PHASE]?.ligne && e.geo.items[PHASE].ligne !== origine && seule === 1, `${origine} → ${e.geo.items[PHASE].ligne}`);
  constater("glisser vertical : les dates ne bougent pas", Math.abs(e.geo.items[PHASE].x1 - g.x1) < 0.01);
  const ESSAIS = "s1:32", essais = e.geo.items[ESSAIS], cible = e.geo.items[PHASE];
  await glisser(await ecran((essais.x1 + essais.x2) / 2, essais.yb + essais.hb / 2), await ecran((essais.x1 + essais.x2) / 2, cible.yb + cible.hb / 2), { pendant: () => capture("3-depot-en-cours") });
  e = await etat();
  constater("phase déposée sur la ligne d'une autre : elles partagent la ligne", e.geo.items[ESSAIS].ligne === e.geo.items[PHASE].ligne && e.retouches[ESSAIS]?.ligne === e.retouches[PHASE].ligne, e.geo.items[ESSAIS].ligne);
  await capture("4-depot");

  // 3. Poser un texte sur la phase : tracé depuis sa barre, rattaché à elle, écrit sur place.
  g = e.geo.items[PHASE];
  const nObjets = e.objets.length;
  await cliquer(await edge.center(`document.querySelector('[data-outil="texte"]')`));
  e = await etat();
  constater("outil texte : pose en cours", e.pose === "texte");
  await glisser(await ecran(g.x1 + 30, g.yb + g.hb / 2), await ecran(g.x1 + 190, g.yb + g.hb / 2 - 30));
  await edge.until(`document.querySelector('[data-essai="saisie"] textarea')`, 2000);
  await ecrire("Démarrage du chantier");
  await capture("5-texte-en-saisie");
  await touche("Enter", CTRL);
  e = await etat();
  let texte = e.objets[e.objets.length - 1];
  constater("texte posé, rattaché à la phase sous lui, écrit sur place", e.objets.length === nObjets + 1 && texte.type === "texte" && texte.ancre.type === "element" && texte.ancre.element === PHASE && texte.texte === "Démarrage du chantier", JSON.stringify(texte.ancre));
  constater("objet choisi, panneau de l'objet ouvert, pose terminée", e.selection.genre === "objet" && e.selection.ids[0] === texte.id && e.panneau === "objet" && e.pose === null);

  // 3 bis. D10, D11 pour un objet : panneau fermé, glisser sans changer l'échelle ni ouvrir de panneau ; clic simple, Entrée : panneau de l'objet.
  await fermerPanneau();
  const rectTexte = `document.querySelector('.ed-page g[data-id="${texte.id}"] rect')`;
  const echelleObjet = await zoom(), ancreAvant = JSON.stringify(texte.ancre);
  let echelleObjetPendant = 0, panneauObjetPendant = "?";
  const pObjet = await edge.center(rectTexte);
  await glisser(pObjet, { x: pObjet.x + 30, y: pObjet.y }, { pendant: async () => { echelleObjetPendant = await zoom(); panneauObjetPendant = await panneau(); } });
  e = await etat();
  constater("D11 : objet glissé, panneau fermé : même échelle, aucun panneau ouvert, objet déplacé", Math.abs(echelleObjetPendant - echelleObjet) < 1e-3 && Math.abs((await zoom()) - echelleObjet) < 1e-3 && panneauObjetPendant === null && e.panneau === null && JSON.stringify(e.objets.find((o) => o.id === texte.id).ancre) !== ancreAvant);
  await touche("z", CTRL);
  await cliquer(await edge.center(rectTexte));
  e = await etat();
  constater("D10 : clic simple sur l'objet choisi : panneau de l'objet rouvert", e.panneau === "objet" && e.selection.ids.join() === texte.id && JSON.stringify(e.objets.find((o) => o.id === texte.id).ancre) === ancreAvant);
  await fermerPanneau();
  await edge.evaluate(`document.querySelector('[data-essai="canevas"]').focus()`);
  await touche("Enter");
  e = await etat();
  constater("D10 : Entrée sur l'objet choisi : panneau de l'objet rouvert", e.panneau === "objet");
  texte = e.objets.find((o) => o.id === texte.id);

  // 4. Le déplacer : il reste rattaché à la phase, son décalage change.
  const avant = texte.ancre;
  const pt = await ecran(g.x1 + 30 + 40, g.yb + g.hb / 2 - 15);
  await glisser(pt, { x: pt.x + 50, y: pt.y - 26 }, { pendant: () => capture("6-deplacement-en-cours") });
  e = await etat();
  texte = e.objets.find((o) => o.id === texte.id);
  const z1 = await zoom();
  constater("texte déplacé : toujours rattaché à la phase, décalage en jours et en px mis à jour (R-ancre)", texte.ancre.type === "element" && texte.ancre.element === PHASE && Math.abs((texte.ancre.dj - avant.dj) * pxJour(e.geo) - 50 / z1) < 8 && Math.abs(texte.ancre.dy - avant.dy + 26 / z1) < 8, `dj ${avant.dj.toFixed(2)} → ${texte.ancre.dj.toFixed(2)}, dy ${avant.dy.toFixed(1)} → ${texte.ancre.dy.toFixed(1)}`);

  // 5. L'étirer par la poignée d'angle.
  const l0 = texte.l;
  const poignee = await edge.center(`document.querySelector('[data-poignee="se"]')`);
  await glisser(poignee, { x: poignee.x + 70, y: poignee.y + 8 }, { pendant: () => capture("7-etirement-en-cours") });
  e = await etat();
  texte = e.objets.find((o) => o.id === texte.id);
  constater("texte étiré par sa poignée : plus large, toujours sur la phase", texte.l > l0 + 40 / z1 && texte.ancre.type === "element", `l ${l0} → ${Math.round(texte.l)}`);
  await capture("8-texte-pose");

  // 6. Mise à jour du planning : la phase glisse de 30 jours, le texte la suit.
  const geo1 = e.geo, debut1 = geo1.t0 + ((geo1.items[PHASE].x1 - geo1.x0) / (geo1.x1 - geo1.x0)) * (geo1.t1 - geo1.t0);
  const xTexte = async (id) => Number(await edge.evaluate(`document.querySelector('.ed-page g[data-id="${id}"] rect').getAttribute('x')`));
  const xAvant = await xTexte(texte.id);
  await cliquer(await edge.center(`document.querySelector('[data-essai="maj"]')`));
  e = await etat();
  const geo2 = e.geo, debut2 = geo2.t0 + ((geo2.items[PHASE].x1 - geo2.x0) / (geo2.x1 - geo2.x0)) * (geo2.t1 - geo2.t0);
  const texte2 = e.objets.find((o) => o.id === texte.id), xApres = await xTexte(texte.id);
  constater("mise à jour : un instantané de plus, la phase glisse de 30 jours", e.instantanes === 2 && Math.round((debut2 - debut1) / JOUR) === 30, `${Math.round((debut2 - debut1) / JOUR)} j`);
  constater("mise à jour : le texte garde son rattachement (R-mise-a-jour)", JSON.stringify(texte2.ancre) === JSON.stringify(texte.ancre));
  constater("mise à jour : le texte a suivi sa phase (même écart en jours depuis son début)", Math.abs(xApres - (geo2.items[PHASE].x1 + texte.ancre.dj * pxJour(geo2))) < 0.6 && xApres > xAvant, `x ${xAvant.toFixed(1)} → ${xApres.toFixed(1)}`);
  await capture("9-apres-mise-a-jour");

  // 7. Rattacher le texte à une période par le menu contextuel.
  const pTexte = await edge.center(`document.querySelector('.ed-page g[data-id="${texte.id}"] rect')`);
  await clicDroit(pTexte);
  constater("clic droit sur un objet : menu de l'objet", await edge.evaluate(`[...document.querySelectorAll('.menu .menu-element')].some((b) => b.textContent.includes('Rattacher à'))`));
  const rattacher = await elementMenu("Rattacher à");
  await edge.mouse("mouseMoved", rattacher.x - 20, rattacher.y);
  await edge.mouse("mouseMoved", rattacher.x, rattacher.y);
  await edge.until(`[...document.querySelectorAll('.menu .menu-element')].some((b) => b.textContent.startsWith('Une période'))`, 2000);
  await sleep(250);
  await capture("10-menu-rattacher");
  const periodeMenu = await elementMenu("Une période");
  await edge.mouse("mouseMoved", periodeMenu.x - 40, periodeMenu.y);
  await cliquer(periodeMenu);
  e = await etat();
  const texte3 = e.objets.find((o) => o.id === texte.id);
  const xRattache = await xTexte(texte.id);
  constater("rattaché à une période sans bouger (dates au jour près)", texte3.ancre.type === "periode" && texte3.ancre.debut % JOUR === 0 && Math.abs(xRattache - xApres) <= pxJour(e.geo) / 2 + 0.01, `${new Date(texte3.ancre.debut).toISOString().slice(0, 10)}, x ${xApres.toFixed(1)} → ${xRattache.toFixed(1)}`);

  // 8. Poser une période en glissant sur l'axe.
  const nPeriodes = e.objets.filter((o) => o.type === "bande").length;
  await cliquer(await edge.center(`document.querySelector('[data-outil="bande"]')`));
  const xa = e.geo.x0 + (e.geo.x1 - e.geo.x0) * 0.62, xb = xa + 45 * pxJour(e.geo);
  const yAxe = e.geo.items[PHASE].y - 20;
  await glisser(await ecran(xa, yAxe), await ecran(xb, yAxe + 30), { pendant: () => capture("11-periode-en-cours") });
  e = await etat();
  const bande = e.objets.filter((o) => o.type === "bande").at(-1);
  const duree = bande && (bande.ancre.fin - bande.ancre.debut) / JOUR;
  constater("période posée en glissant : ancrée sur ses dates, au jour près", e.objets.filter((o) => o.type === "bande").length === nPeriodes + 1 && bande.ancre.type === "periode" && Math.abs(duree - 45) <= 1, `${duree} j`);
  await capture("12-periode");

  // 9. Renommer un couloir au double-clic.
  const couloir = await edge.center(`document.querySelector('.ed-page g[data-role="couloir"][data-id="source=s1"] text')`);
  await doubleClic(couloir);
  const champCouloir = await edge.until(`!!document.querySelector('[data-essai="saisie"] input')`, 2000);
  await edge.key("a", CTRL);
  await ecrire("Lot A — génie civil");
  await capture("13-couloir-en-saisie");
  await touche("Enter");
  e = await etat();
  constater("couloir renommé sur place (nomsCouloirs)", !!champCouloir && e.nomsCouloirs["source=s1"] === "Lot A — génie civil", JSON.stringify(e.nomsCouloirs));

  // 10. Glisser le couloir sous le suivant : l'ordre des sources change.
  const c1 = await edge.center(`document.querySelector('.ed-page g[data-role="couloir"][data-id="source=s1"] rect')`);
  const c2 = await edge.evaluate(`(() => { const r = document.querySelector('.ed-page g[data-role="couloir"][data-id="source=s2"] rect').getBoundingClientRect(); return { x: r.left + 20, y: r.bottom - 6 }; })()`);
  await glisser({ x: c1.x, y: c1.y }, { x: c1.x, y: c2.y }, { pendant: () => capture("14-couloir-en-cours") });
  e = await etat();
  constater("couloir glissé : l'ordre des sources suit", e.sources.join() === "s2,s1,s3,s4", e.sources.join());

  // 11. Menu contextuel d'un élément : masquer.
  const autre = Object.entries(e.geo.items).find(([id, x]) => id.startsWith("s3:") && x.x2 - x.x1 > 30)[0];
  await clicDroit(await ecran(...Object.values(centreBarre(e.geo.items[autre]))));
  await capture("15-menu-element");
  constater("clic droit sur un élément : menu (format, nature, masquer, majeur, représentation, encadré, supprimer)", await edge.evaluate(`['Format', 'Nature', 'Masquer', 'Jalon majeur', 'Représentation', 'Rendre aux réglages', 'Ajouter un encadré', 'Supprimer'].every((t) => [...document.querySelectorAll('.menu .menu-element')].some((b) => b.textContent.includes(t)))`));
  await cliquer(await elementMenu("Masquer"));
  e = await etat();
  constater("menu : élément masqué (retouche)", e.retouches[autre]?.masque === true && !e.geo.items[autre], autre);

  // 12. Annuler, rétablir au clavier.
  await touche("z", CTRL);
  e = await etat();
  constater("Ctrl+Z : l'élément revient", !e.retouches[autre]?.masque && !!e.geo.items[autre]);
  await touche("y", CTRL);
  e = await etat();
  constater("Ctrl+Y : il est de nouveau masqué", e.retouches[autre]?.masque === true);
  await touche("z", CTRL);

  // 13. Lien tracé à la main entre deux éléments.
  e = await etat();
  const deux = Object.entries(e.geo.items).filter(([id, x]) => id.startsWith("s4:") && x.x2 - x.x1 > 30).sort((a, b) => a[1].x1 - b[1].x1);
  await cliquer(await edge.center(`document.querySelector('[data-outil="lien"]')`));
  const [deId, de] = deux[0], versId = "s4:27", vers = e.geo.items[versId];
  await glisser(await ecran(de.x2 - 15, de.yb + de.hb / 2), await ecran(vers.x1 + 30, vers.yb + vers.hb / 2), { pendant: () => capture("16-lien-en-cours") });
  e = await etat();
  constater("lien tracé à la souris : de la fin de l'un au début de l'autre", e.liens.length === 1 && e.liens[0].de === deId && e.liens[0].vers === versId && e.liens[0].type === "FD", JSON.stringify(e.liens[0] ?? null));

  // 14. Libellé d'un élément glissé à la main.
  const libelle = await edge.evaluate(`(() => { const t = [...document.querySelectorAll('.ed-page g[data-calque="textes"] > text')].find((x) => x.textContent === 'Réception'); if (!t) return null; const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (libelle) {
    const avantRetouches = JSON.stringify(e.retouches);
    await glisser(libelle, { x: libelle.x + 24, y: libelle.y - 14 });
    e = await etat();
    const touchee = Object.entries(e.retouches).find(([, r]) => r.libelle);
    constater("libellé glissé : retouche « libelle » (dx, dy)", !!touchee && JSON.stringify(e.retouches) !== avantRetouches, JSON.stringify(touchee?.[1].libelle ?? null));
  } else constater("libellé glissé : libellé « Réception » trouvé hors barre", false);

  // 15. Rectangle de sélection sur le fond, puis Échap.
  const bas = await ecran(e.geo.x1 - 4, e.geo.items[PHASE].y + 200);
  await glisser(await ecran(e.geo.x0 + 2, e.geo.items[PHASE].y - 8), { x: bas.x, y: bas.y }, { pendant: () => capture("17-rectangle-en-cours") });
  e = await etat();
  constater("rectangle de sélection : plusieurs éléments choisis", e.selection.genre === "element" && e.selection.ids.length > 2, `${e.selection.ids.length} éléments`);
  await touche("Escape");
  e = await etat();
  constater("Échap vide la sélection", e.selection.genre === null);
  await touche("a", CTRL);
  e = await etat();
  constater("Ctrl+A choisit tous les éléments", e.selection.genre === "element" && e.selection.ids.length === Object.keys(e.geo.items).length);
  await touche("Escape");

  // 16. Objet : Ctrl+D duplique, flèches déplacent, Suppr supprime.
  await cliquer(await edge.center(`document.querySelector('.ed-page g[data-id="${texte.id}"] rect')`));
  const n0 = (await etat()).objets.length;
  await touche("d", CTRL);
  e = await etat();
  const copie = e.objets.at(-1);
  constater("Ctrl+D : copie décalée, même rattachement, choisie", e.objets.length === n0 + 1 && copie.ancre.type === texte3.ancre.type && e.selection.ids.join() === copie.id);
  const yCopie = copie.ancre.y;
  await touche("ArrowDown", MAJ);
  await touche("ArrowDown");
  e = await etat();
  constater("flèches : 10 px avec Maj, puis 1 px", Math.abs(e.objets.at(-1).ancre.y - yCopie - 11) < 0.01, `${yCopie} → ${e.objets.at(-1).ancre.y}`);
  await touche("Delete");
  e = await etat();
  constater("Suppr : l'objet choisi est supprimé", e.objets.length === n0 && e.selection.genre === null);

  // 17. Zoom : bouton, molette avec Ctrl, ajusté.
  // Jusqu'à ce que la page déborde du canevas : le zoom à la molette peut alors garder le point visé sous le pointeur.
  do await cliquer(await edge.center(`document.querySelector('[data-essai="zoom-plus"]')`)); while ((await etat()).zoom < 1.2);
  e = await etat();
  const zb = e.zoom;
  constater("zoom avant au bouton", typeof zb === "number" && zb > z1, `${z1.toFixed(3)} → ${zb}`);
  const centre = await ecran(e.geo.items[PHASE].x1, e.geo.items[PHASE].yb);
  await edge.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: centre.x, y: centre.y, deltaX: 0, deltaY: -400, modifiers: CTRL });
  await sleep(300);
  e = await etat();
  const apresMolette = await ecran(e.geo.items[PHASE].x1, e.geo.items[PHASE].yb);
  constater("Ctrl+molette : zoom autour du pointeur", e.zoom > zb && Math.hypot(apresMolette.x - centre.x, apresMolette.y - centre.y) < 3, `${zb} → ${e.zoom}, point dérivé de ${Math.hypot(apresMolette.x - centre.x, apresMolette.y - centre.y).toFixed(1)} px`);
  await capture("18-zoom");
  await cliquer(await edge.center(`document.querySelector('[data-essai="zoom-ajuste"]')`));
  e = await etat();
  constater("zoom ajusté à la largeur", e.zoom === "ajuste");
  await capture("19-final");

  // 18. Édition sur place du titre et d'un libellé court.
  await doubleClic(await edge.center(`document.querySelector('.ed-page g[data-id="titre"] text')`));
  await edge.until(`!!document.querySelector('[data-essai="saisie"] input')`, 2000);
  await edge.key("a", CTRL);
  await ecrire("Programme 2026-2027");
  await touche("Enter");
  e = await etat();
  constater("titre modifié sur place au double-clic", e.titre.texte === "Programme 2026-2027");
  const realD = e.geo.items["s4:27"];
  await doubleClic(await ecran(realD.x1 + (realD.x2 - realD.x1) * 0.6, realD.yb + realD.hb / 2));
  await edge.until(`!!document.querySelector('[data-essai="saisie"] input')`, 2000);
  await capture("22-libelle-en-saisie");
  await edge.key("a", CTRL);
  await ecrire("Réal. D");
  await touche("Enter");
  e = await etat();
  constater("libellé court modifié sur place au double-clic sur l'élément", e.courts["s4:27"] === "Réal. D", JSON.stringify(e.courts));

  // 19. Ctrl+clic, entrée de légende.
  await cliquer(await ecran(...Object.values(centreBarre(e.geo.items["s4:1"]))));
  await cliquer(await ecran(...Object.values(centreBarre(e.geo.items["s4:27"]))), CTRL);
  e = await etat();
  constater("Ctrl+clic : deux éléments choisis", e.selection.genre === "element" && e.selection.ids.length === 2, e.selection.ids.join());
  await cliquer(await edge.center(`document.querySelector('.ed-page g[data-role="legende"]')`));
  e = await etat();
  constater("clic sur une entrée de légende : choisie", e.selection.genre === "legende" && e.selection.ids.length === 1, e.selection.ids.join());

  // 20. Rectangle et flèche tracés, image posée d'un clic.
  const n1 = e.objets.length, coin = await ecran(e.geo.x0 + 40, e.geo.items["s4:1"].y + 4);
  await cliquer(await edge.center(`document.querySelector('[data-outil="rect"]')`));
  await glisser(coin, { x: coin.x + 90, y: coin.y + 40 }, { pendant: () => capture("23-rectangle-en-cours") });
  await cliquer(await edge.center(`document.querySelector('[data-outil="fleche"]')`));
  await glisser({ x: coin.x + 120, y: coin.y + 40 }, { x: coin.x + 220, y: coin.y });
  e = await etat();
  const [rect, fleche] = e.objets.slice(n1);
  const z2 = await zoom();
  constater("rectangle tracé à la souris", rect?.type === "rect" && Math.abs(rect.l - 90 / z2) < 3 && Math.abs(rect.h - 40 / z2) < 3, rect && `${Math.round(rect.l)} × ${Math.round(rect.h)}`);
  constater("flèche tracée : son vecteur va du point de départ au point d'arrivée", fleche?.type === "fleche" && Math.abs(fleche.l - 100 / z2) < 3 && Math.abs(fleche.h + 40 / z2) < 3, fleche && `(${Math.round(fleche.l)}, ${Math.round(fleche.h)})`);
  await cliquer(await edge.center(`document.querySelector('[data-outil="image"]')`));
  await cliquer({ x: coin.x + 260, y: coin.y });
  await edge.files('input[data-essai="fichier-image"]', [join(captures, "06-1-canevas.png")]);
  await edge.until(`JSON.parse(document.querySelector('[data-essai="etat"]').textContent).objets.some((o) => o.type === "image")`, 4000);
  e = await etat();
  const image = e.objets.find((o) => o.type === "image");
  constater("image posée d'un clic : lue du fichier, 200 px au plus", !!image && image.image.startsWith("data:image/png") && Math.max(image.l, image.h) === 200, image && `${image.l} × ${image.h}`);
  await capture("24-formes-image");

  // 21. Lien tracé : choisi d'un clic sur son tracé, type changé par le menu, supprimé par Suppr, rétabli par « Annuler » du message.
  e = await etat();
  const appro = e.geo.items["s1:22"], real = e.geo.items["s1:32"], nLiens = e.liens.length;
  await cliquer(await edge.center(`document.querySelector('[data-outil="lien"]')`));
  await glisser(await ecran(appro.x2 - 15, appro.yb + appro.hb / 2), await ecran(real.x1 + 8, real.yb + real.hb / 2));
  e = await etat();
  const lien = e.liens.at(-1);
  constater("second lien tracé, entre deux lignes", e.liens.length === nLiens + 1 && lien.de === "s1:22" && lien.vers === "s1:32" && lien.type === "FD", JSON.stringify(lien));
  await touche("Escape");
  const pLien = await pointSurLien(lien.id);
  if (!pLien) throw new Error(`aucun point du lien ${lien.id} hors des barres`);
  await edge.mouse("mouseMoved", pLien.x, pLien.y);
  await sleep(150);
  await capture("25-lien-survol");
  await cliquer(pLien);
  e = await etat();
  constater("clic sur le tracé d'un lien : choisi et allumé", e.selection.genre === "lien" && e.selection.ids.join() === lien.id && (await edge.evaluate(`document.querySelectorAll('.ed-lien-choisi').length`)) === 1, JSON.stringify(e.selection));
  await capture("26-lien-choisi");
  await clicDroit(pLien);
  constater("menu d'un lien tracé : quatre types et « Supprimer le lien »", await edge.evaluate(`['Fin → début', 'Début → début', 'Fin → fin', 'Début → fin', 'Supprimer le lien'].every((t) => [...document.querySelectorAll('.menu .menu-element')].some((b) => b.textContent.includes(t)))`));
  await capture("27-menu-lien");
  await cliquer(await elementMenu("Début → début"));
  e = await etat();
  constater("menu : type du lien changé (début → début)", e.liens.find((l) => l.id === lien.id)?.type === "DD");
  // Début → début : le tracé change, le point aussi.
  const pDD = await pointSurLien(lien.id);
  if (!pDD) throw new Error(`aucun point du lien ${lien.id} (début → début) hors des barres`);
  await cliquer(pDD);
  await capture("27b-lien-dd-choisi");
  await touche("Delete");
  e = await etat();
  const messageLien = await edge.evaluate(`[...document.querySelectorAll('.message')].some((m) => m.textContent.includes('Lien supprimé') && m.querySelector('.message-action')?.textContent === 'Annuler')`);
  constater("Suppr : lien tracé supprimé, message avec « Annuler »", !e.liens.some((l) => l.id === lien.id) && e.selection.genre === null && messageLien);
  await capture("28-lien-supprime");
  await cliquer(await edge.center(`[...document.querySelectorAll('.message')].find((m) => m.textContent.includes('Lien supprimé')).querySelector('.message-action')`));
  e = await etat();
  constater("« Annuler » du message : le lien revient", e.liens.some((l) => l.id === lien.id && l.type === "DD"));

  // 22. Lien lu dans le planning (prédécesseur) : il se choisit, ne se supprime pas ; son menu propose de masquer les liens des plannings.
  await cliquer(await edge.center(`document.querySelector('[data-essai="affichage"]')`));
  await sleep(250);
  await cliquer(await elementMenu("Liens des plannings"));
  // En frise, les liens des plannings filent sous les barres de leur ligne ; en gantt, ils passent entre les lignes.
  const disposition = async (nom) => { await cliquer(await edge.center(`[...document.querySelectorAll('[role="radiogroup"][aria-label="Disposition"] button')].find((b) => b.textContent.includes('${nom}'))`)); await sleep(250); };
  await disposition("Gantt");
  // L'exemple n'a pas de prédécesseur entre deux éléments : le banc en donne un au planning C (Études d'exécution → Essais).
  await cliquer(await edge.center(`document.querySelector('[data-essai="lien-lu"]')`));
  await sleep(250);
  const LU = "lien:s3:17>s3:32";
  const pLu = await pointSurLien(LU);
  const lu = pLu && { id: LU, ...pLu };
  if (!lu) throw new Error("aucun lien des plannings prenable hors des barres");
  await cliquer(lu);
  const avantLu = (await etat()).liens.length;
  await touche("Delete");
  e = await etat();
  constater("Suppr sur un lien lu : rien n'est supprimé, le message le dit", e.selection.genre === "lien" && e.liens.length === avantLu && e.afficher.liens === true && (await edge.evaluate(`[...document.querySelectorAll('.message')].some((m) => m.textContent.includes('ne se supprime pas'))`)), lu.id);
  await clicDroit(lu);
  await capture("29-menu-lien-lu");
  constater("menu d'un lien lu : le dit, sans « Supprimer », avec « Masquer les liens des plannings »", await edge.evaluate(`document.querySelector('.menu').textContent.includes('Lien lu dans le planning') && ![...document.querySelectorAll('.menu .menu-element')].some((b) => b.textContent.includes('Supprimer'))`));
  await cliquer(await elementMenu("Masquer les liens des plannings"));
  e = await etat();
  constater("menu : liens des plannings masqués", e.afficher.liens === false);
  await disposition("Frise");

  // 23. Ellipse, trait et encadré tracés ; poignées d'un trait.
  e = await etat();
  const base = await ecran(e.geo.x0 + (e.geo.x1 - e.geo.x0) * 0.5, e.geo.items["s3:1"].y + 6);
  const z3 = await zoom(), n2 = e.objets.length;
  await cliquer(await edge.center(`document.querySelector('[data-outil="ellipse"]')`));
  await glisser(base, { x: base.x + 80, y: base.y + 44 }, { pendant: () => capture("30-ellipse-en-cours") });
  e = await etat();
  const ellipse = e.objets.at(-1);
  constater("ellipse tracée à la souris", e.objets.length === n2 + 1 && ellipse.type === "ellipse" && Math.abs(ellipse.l - 80 / z3) < 3 && Math.abs(ellipse.h - 44 / z3) < 3, `${Math.round(ellipse.l)} × ${Math.round(ellipse.h)}`);
  await cliquer(await edge.center(`document.querySelector('[data-outil="ligne"]')`));
  await glisser({ x: base.x + 110, y: base.y + 10 }, { x: base.x + 200, y: base.y + 10 });
  e = await etat();
  let trait = e.objets.at(-1);
  constater("trait tracé à la souris, choisi", trait.type === "ligne" && Math.abs(trait.l - 90 / z3) < 3 && Math.abs(trait.h) < 3 && e.selection.ids.join() === trait.id, `(${Math.round(trait.l)}, ${Math.round(trait.h)})`);
  constater("trait choisi : deux poignées à ses bouts", (await edge.evaluate(`[...document.querySelectorAll('[data-poignee]')].map((p) => p.dataset.poignee).join()`)) === "debut,fin");
  const bout = await edge.center(`document.querySelector('[data-poignee="fin"]')`);
  await glisser(bout, { x: bout.x + 30, y: bout.y + 36 }, { pendant: () => capture("31-trait-poignee-en-cours") });
  e = await etat();
  const trait2 = e.objets.find((o) => o.id === trait.id);
  constater("poignée de fin d'un trait : le vecteur change, le départ reste", Math.abs(trait2.l - trait.l - 30 / z3) < 3 && Math.abs(trait2.h - trait.h - 36 / z3) < 3 && JSON.stringify(trait2.ancre) === JSON.stringify(trait.ancre), `(${Math.round(trait2.l)}, ${Math.round(trait2.h)})`);
  const depart = await edge.center(`document.querySelector('[data-poignee="debut"]')`);
  await glisser(depart, { x: depart.x - 20, y: depart.y - 12 });
  e = await etat();
  const trait3 = e.objets.find((o) => o.id === trait.id);
  constater("poignée de départ d'un trait : le départ bouge, l'arrivée reste", Math.abs(trait3.l - trait2.l - 20 / z3) < 3 && Math.abs(trait3.h - trait2.h - 12 / z3) < 3, `(${Math.round(trait3.l)}, ${Math.round(trait3.h)})`);
  await cliquer(await edge.center(`document.querySelector('[data-outil="encadre"]')`));
  await glisser({ x: base.x + 230, y: base.y }, { x: base.x + 370, y: base.y + 40 });
  await edge.until(`!!document.querySelector('[data-essai="saisie"] textarea')`, 2000);
  await ecrire("Note : réserve levée");
  await capture("32-encadre-en-saisie");
  await touche("Enter", CTRL);
  e = await etat();
  const encadre = e.objets.at(-1);
  constater("encadré tracé à la souris et écrit sur place", encadre.type === "encadre" && encadre.texte === "Note : réserve levée" && Math.abs(encadre.l - 140 / z3) < 3, `${Math.round(encadre.l)} × ${Math.round(encadre.h)}, ${encadre.ancre.type}`);
  await capture("33-ellipse-trait-encadre");

  // 24. Ordre : arrière-plan puis avancer d'un plan, par le menu de l'ellipse.
  const rang = (id, liste) => liste.findIndex((o) => o.id === id);
  // Bord gauche de l'ellipse, relevé à chaque fois : mise en arrière, elle passe sous ses voisines.
  const pEllipse = () => edge.evaluate(`(() => { const r = document.querySelector('.ed-page g[data-id="${ellipse.id}"] ellipse').getBoundingClientRect(); return { x: r.left + r.width * 0.12, y: r.top + r.height / 2 }; })()`);
  const ordre = async (libelle) => {
    await clicDroit(await pEllipse());
    const o = await elementMenu("Ordre");
    await edge.mouse("mouseMoved", o.x - 20, o.y);
    await edge.mouse("mouseMoved", o.x, o.y);
    await edge.until(`[...document.querySelectorAll('.menu .menu-element')].some((b) => b.textContent.startsWith(${JSON.stringify(libelle)}))`, 2000);
    await sleep(200);
    const choix = await elementMenu(libelle);
    await edge.mouse("mouseMoved", choix.x - 40, choix.y);
    await cliquer(choix);
    return etat();
  };
  e = await ordre("Mettre à l'arrière-plan");
  constater("menu Ordre : ellipse à l'arrière-plan (première des objets)", rang(ellipse.id, e.objets) === 0);
  e = await ordre("Avancer d'un plan");
  constater("menu Ordre : avancer d'un plan (deuxième)", rang(ellipse.id, e.objets) === 1);
  const avantDernier = e.objets.length;
  e = await ordre("Mettre au premier plan");
  constater("menu Ordre : premier plan (dernière)", rang(ellipse.id, e.objets) === avantDernier - 1);

  // 25. Menu du fond : insérer une ellipse ici ; menu du couloir : rendre le nom calculé.
  const n3 = e.objets.length, fond = await ecran(e.taille.l / 2, 5);
  await clicDroit(fond);
  await capture("34-menu-fond");
  constater("menu du fond : insérer ici, propriétés du graphique, tout afficher", await edge.evaluate(`['Texte', 'Encadré', 'Rectangle', 'Ellipse', 'Flèche', 'Propriétés du graphique', 'Tout afficher'].every((t) => [...document.querySelectorAll('.menu .menu-element')].some((b) => b.textContent.includes(t)))`));
  await cliquer(await elementMenu("Ellipse"));
  e = await etat();
  const inseree = e.objets.at(-1);
  constater("menu du fond : ellipse insérée au point du clic", e.objets.length === n3 + 1 && inseree.type === "ellipse" && inseree.ancre.type === "page" && Math.abs(inseree.ancre.x - e.taille.l / 2) < 1 && Math.abs(inseree.ancre.y - 5) < 1, JSON.stringify(inseree.ancre));
  await touche("Delete");
  const couloirA = await edge.center(`document.querySelector('.ed-page g[data-role="couloir"][data-id="source=s1"] text')`);
  await clicDroit(couloirA);
  await capture("35-menu-couloir");
  constater("menu du couloir : renommer, rendre le nom calculé, masquer ses phases et jalons", await edge.evaluate(`['Renommer', 'Rendre le nom calculé', 'Masquer ses phases et jalons'].every((t) => [...document.querySelectorAll('.menu .menu-element')].some((b) => b.textContent.includes(t)))`));
  await cliquer(await elementMenu("Rendre le nom calculé"));
  e = await etat();
  constater("menu du couloir : nom calculé rendu", e.nomsCouloirs["source=s1"] === undefined, JSON.stringify(e.nomsCouloirs));

  // 26. Suppr sur un élément automatique : il va dans Source.retirees (il ne reviendra pas à la mise à jour), le message propose « Annuler ».
  const AUTO = "s3:17";
  await cliquer(await ecran(...Object.values(centreBarre(e.geo.items[AUTO]))));
  await touche("Delete");
  e = await etat();
  const messageElement = await edge.evaluate(`[...document.querySelectorAll('.message')].some((m) => m.textContent.includes('Phase ou jalon supprimé') && m.querySelector('.message-action')?.textContent === 'Annuler')`);
  constater("Suppr sur un élément automatique : retiré, sa tâche notée dans Source.retirees, message avec « Annuler »", !e.geo.items[AUTO] && e.retirees.s3.includes("17") && messageElement, JSON.stringify(e.retirees.s3));
  await capture("36-element-supprime");
  await cliquer(await edge.center(`[...document.querySelectorAll('.message')].find((m) => m.textContent.includes('Phase ou jalon supprimé')).querySelector('.message-action')`));
  e = await etat();
  constater("« Annuler » du message : l'élément revient, sa tâche sort de Source.retirees", !!e.geo.items[AUTO] && !e.retirees.s3.includes("17"));

  // 27. Barre d'outils : disposition, couleur, affichage ; pages matérialisées.
  await cliquer(await edge.center(`[...document.querySelectorAll('[role="radiogroup"][aria-label="Disposition"] button')].find((b) => b.textContent.includes('Gantt'))`));
  e = await etat();
  constater("barre d'outils : disposition gantt", e.disposition === "gantt");
  await cliquer(await edge.center(`document.querySelector('[data-essai="couleur"]')`));
  await sleep(250);
  await cliquer(await elementMenu("Par sous-projet"));
  e = await etat();
  constater("barre d'outils : couleur par sous-projet", e.couleurPar === "source");
  await cliquer(await edge.center(`document.querySelector('[data-essai="affichage"]')`));
  await sleep(250);
  await capture("20-menu-affichage");
  await cliquer(await elementMenu("Légende"));
  e = await etat();
  constater("barre d'outils : bascule de la légende", e.afficher.legende === false);
  await cliquer(await edge.center(`document.querySelector('[data-essai="a4"]')`));
  await sleep(300);
  e = await etat();
  const coupures = await edge.evaluate(`document.querySelectorAll('.ed-coupure').length`);
  constater("pages matérialisées quand la scène en a plusieurs", e.pages > 1 && coupures === e.pages - 1, `${e.pages} pages, ${coupures} coupure(s)`);
  await capture("21-gantt-pages");

  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.join(" | "));
} catch (erreur) {
  constater("scénario mené jusqu'au bout", false, erreur.stack);
  await capture("erreur").catch(() => {});
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

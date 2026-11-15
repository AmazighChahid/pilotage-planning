// Scénario Edge du lot 9 (écran des changements, instantanés, éléments masqués), sur le banc src\panneaux\instantanes\banc.tsx.
//   node instantanes.mjs <banc.html> <dossier des captures>
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const [page, captures] = process.argv.slice(2);
await mkdir(captures, { recursive: true });
const edge = await launch({ port: 9359, width: 1700, height: 1000, profile: join(tmpdir(), "mplan-instantanes-edge") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const bilan = async () => JSON.parse(await edge.evaluate(`document.querySelector('[data-essai="bilan"]').textContent`));
const essai = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const capture = (nom) => edge.screenshot(join(captures, `09-${nom}.png`));
const texteDe = (expr) => edge.evaluate(`(${expr})?.textContent ?? null`);
// Premier élément du sélecteur dont le texte commence par `texte`.
const parTexte = (selecteur, texte) => `[...document.querySelectorAll(${JSON.stringify(selecteur)})].find((e) => e.textContent.trim().startsWith(${JSON.stringify(texte)}))`;
const compte = async (nature) => Number(await texteDe(`document.querySelector('[data-essai="compte-${nature}"] b')`));
const lignesDetail = () => edge.evaluate(`[...document.querySelectorAll('[data-essai="ligne-detail"]')].map((l) => l.querySelector('.pastille').textContent)`);
const menuInstantane = async (id, action) => {
  await edge.click(`document.querySelector('[data-essai="instantane"][data-id="${id}"] [data-essai="menu-instantane"]')`);
  await edge.until(`document.querySelector('[role="menuitem"]')`);
  await sleep(200);
  await edge.click(parTexte('[role="menuitem"]', action));
  await sleep(300);
};
const valider = async () => { await edge.click(essai("valider")); await edge.until(`!document.querySelector('[data-essai="changements"]')`); await sleep(500); };

try {
  await edge.goto(pathToFileURL(page).href);
  await edge.until(`document.querySelector('[data-essai="apercu"] svg [data-id]')`, 15000);
  await sleep(700);
  let b = await bilan();
  const origine = { fin: b.finRealisation, encadre: b.encadreDepuisRealisation, bande: b.bande };
  constater("mise à jour en attente : écran des changements, rien d'appliqué", b.attente && b.instantanes.length === 1, JSON.stringify(origine));
  const comptes = { glisse: await compte("glisse"), ajoute: await compte("ajoute"), retire: await compte("retire"), datee: await compte("datee"), nouvelle: await compte("nouvelle"), disparue: await compte("disparue"), renommee: await compte("renommee") };
  constater("bilan : 5 éléments glissés, 1 nouveau, 1 retiré ; 13 dates, 1 nouvelle, 1 disparue, 1 renommée", JSON.stringify(comptes) === JSON.stringify({ glisse: 5, ajoute: 1, retire: 1, datee: 13, nouvelle: 1, disparue: 1, renommee: 1 }), JSON.stringify(comptes));
  const libelle = await edge.evaluate(`[...document.querySelectorAll('.chg-reglages input')].map((i) => i.value)`);
  constater("date et libellé proposés d'après la date d'état", libelle[0] === "2026-12-20" && libelle[1] === "Décembre 2026", JSON.stringify(libelle));
  constater("aperçu de la page dessiné, glissements montrés", await edge.evaluate(`document.querySelector('[data-essai="apercu"] svg').textContent.includes('Position précédente')`));
  await capture("1-changements");

  await edge.click(essai("compte-datee"));
  await sleep(300);
  const natures = await lignesDetail();
  constater("filtre « dates changées » : le détail ne garde que les dates", natures.length === 13 && natures.every((n) => n === "Dates"), `${natures.length} lignes`);
  await edge.click(`document.querySelector('[data-essai="glisse"]')`);
  await sleep(300);
  await capture("2-detail-dates");
  await edge.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(300);
  await capture("3-clair");
  await edge.evaluate(`delete document.documentElement.dataset.habillage`);

  await valider();
  b = await bilan();
  constater("valider en nouvel instantané : deux instantanés, l'affiché est le nouveau", b.instantanes.length === 2 && b.courant === b.instantanes[1].id && b.instantanes[1].libelle === "Décembre 2026", JSON.stringify(b.instantanes));
  constater("la page montre les glissements", b.glissements && b.glisses >= 5 && (await edge.evaluate(`document.querySelector('main svg').textContent.includes('Position précédente')`)), `${b.glisses} items glissés`);
  constater("R-ancre : l'encadré a suivi sa phase, la période est restée sur ses dates", b.finRealisation !== origine.fin && b.encadreDepuisRealisation === origine.encadre && b.bande === origine.bande, `fin ${origine.fin} → ${b.finRealisation}, encadré à ${b.encadreDepuisRealisation} j du début, bande ${b.bande}`);
  const message = await texteDe(`document.querySelector('.message .message-texte')`);
  constater("message de validation avec « Annuler »", message === "3 phases et 2 jalons ont glissé, le plus fort écart : 30 jours." && (await edge.evaluate(`!!document.querySelector('.message .message-action')`)), message);
  await capture("4-apres-validation");

  await edge.click(`document.querySelector('.message .message-action')`);
  await sleep(400);
  b = await bilan();
  constater("« Annuler » du message rend le document d'avant", b.instantanes.length === 1 && b.finRealisation === origine.fin, JSON.stringify(b.instantanes));

  await edge.click(essai("attendre"));
  await edge.until(`document.querySelector('[data-essai="changements"]')`);
  await sleep(400);
  await edge.click(parTexte('.chg-reglages [role="radio"]', "Remplacer"));
  await sleep(400);
  constater("mode « remplacer » : le bouton le dit", (await texteDe(essai("valider"))) === "Valider en remplacement");
  await capture("5-remplacer");
  await valider();
  b = await bilan();
  constater("valider en remplacement : un seul instantané, renommé, plannings remplacés", b.instantanes.length === 1 && b.instantanes[0].libelle === "Décembre 2026" && b.finRealisation !== origine.fin && b.glisses === 0, JSON.stringify(b.instantanes));

  await edge.click(essai("annuler"));
  await sleep(300);
  await edge.click(essai("attendre"));
  await edge.until(`document.querySelector('[data-essai="changements"]')`);
  await sleep(300);
  await valider();
  b = await bilan();
  const [ancien, recent] = b.instantanes;
  constater("annuler le remplacement puis valider en nouvel instantané", b.instantanes.length === 2 && b.courant === recent.id);
  const ordre = await edge.evaluate(`[...document.querySelectorAll('[data-essai="instantane"]')].map((l) => l.dataset.id)`);
  constater("liste du plus récent au plus ancien", JSON.stringify(ordre) === JSON.stringify([recent.id, ancien.id]), JSON.stringify(ordre));
  const glissements = await edge.evaluate(`document.querySelectorAll('[data-essai="ligne-glissement"]').length`);
  constater("tableau des glissements de l'instantané affiché", glissements === 5, `${glissements} lignes`);
  await edge.click(`document.querySelector('[data-essai="ligne-glissement"]')`);
  await sleep(200);
  b = await bilan();
  constater("clic sur un glissement : l'élément est choisi sur la page", b.selection.length === 1 && b.selection[0] === (await edge.evaluate(`document.querySelector('[data-essai="ligne-glissement"]').dataset.id`)), JSON.stringify(b.selection));
  await capture("6-instantanes");
  // Alt+← et Alt+→ sont écoutés au niveau de l'application (palette de commandes, lot 11) : la recette les joue ; ici, les boutons du panneau.
  await edge.click(essai("precedent"));
  await sleep(300);
  b = await bilan();
  constater("bouton précédent : instantané précédent affiché", b.courant === ancien.id && b.glisses === 0, b.courant);
  await edge.click(essai("suivant"));
  await sleep(300);
  b = await bilan();
  constater("bouton suivant : retour au plus récent", b.courant === recent.id);
  await edge.click(essai("precedent"));
  await sleep(200);
  await edge.click(`document.querySelector('[data-essai="instantane"][data-id="${recent.id}"] .ins-item-corps')`);
  await sleep(200);
  b = await bilan();
  constater("bouton précédent, puis clic dans la liste", b.courant === recent.id);

  await edge.click(`document.querySelector('[data-essai="instantane"][data-id="${recent.id}"] [data-essai="modifier-instantane"]')`);
  await sleep(300);
  await edge.fill("Point de décembre");
  await edge.key("Enter");
  await sleep(300);
  b = await bilan();
  constater("renommer un instantané (saisie, Entrée)", b.instantanes[1].libelle === "Point de décembre", b.instantanes[1].libelle);

  await edge.click(`document.querySelector('[data-essai="instantane"][data-id="${ancien.id}"] [data-essai="modifier-instantane"]')`);
  await sleep(300);
  await edge.evaluate(`(() => { const champ = document.querySelector('[data-essai="edition-instantane"] input[type="date"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(champ, "2026-11-15"); champ.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await sleep(200);
  await capture("7-edition");
  await edge.click(essai("enregistrer-instantane"));
  await sleep(300);
  b = await bilan();
  constater("changer la date d'un instantané (un seul pas)", b.instantanes[0].date === "2026-11-15" && b.instantanes[0].libelle === ancien.libelle, JSON.stringify(b.instantanes[0]));

  await menuInstantane(ancien.id, "Comparer à celui-ci");
  b = await bilan();
  constater("comparer à un instantané choisi", b.comparerA === ancien.id);

  await menuInstantane(ancien.id, "Supprimer");
  b = await bilan();
  constater("supprimer un instantané", b.instantanes.length === 1 && b.comparerA === null);
  await edge.click(`document.querySelector('[data-essai="instantane"] [data-essai="menu-instantane"]')`);
  await edge.until(`document.querySelector('[role="menuitem"]')`);
  constater("le dernier instantané ne se supprime pas", await edge.evaluate(`${parTexte('[role="menuitem"]', "Supprimer")}.disabled`));
  await edge.key("Escape");
  await sleep(300);
  await edge.click(`document.querySelector('.message .message-action')`);
  await sleep(300);
  b = await bilan();
  constater("« Annuler » du message rend l'instantané supprimé", b.instantanes.length === 2);

  await edge.click(essai("masquer"));
  await sleep(300);
  constater("masquer un élément : il figure aux éléments masqués", (await edge.evaluate(`!!document.querySelector('[data-essai="masque"][data-id="s1:27"]')`)) && (await bilan()).masques.includes("s1:27"));
  const retirees = await edge.evaluate(`[...document.querySelectorAll('[data-essai="retiree"]')].map((l) => l.dataset.cle)`);
  constater("éléments supprimés à la main, par source", JSON.stringify(retirees) === JSON.stringify(["s4:22", "s4:26"]), JSON.stringify(retirees));
  constater("tâches non rattachées par source, avec « Ouvrir l'affectation »", (await edge.evaluate(`document.querySelectorAll('[data-essai="non-rattachees"] [data-essai="ouvrir-affectation"]').length`)) > 0);
  await capture("8-masques");
  await edge.click(`document.querySelector('[data-essai="ouvrir-affectation"]')`);
  await sleep(200);
  b = await bilan();
  constater("« Ouvrir l'affectation » ouvre le panneau sur la source", b.affectation[0] === "tiers" && b.affectation[1] === "s4", JSON.stringify(b.affectation));
  await edge.click(`document.querySelector('[data-essai="masque"][data-id="s1:27"] [data-essai="afficher"]')`);
  await sleep(300);
  b = await bilan();
  constater("« Afficher » rétablit l'élément masqué", !b.masques.includes("s1:27"));
  const avant = b.elements;
  await edge.click(`document.querySelector('[data-essai="retiree"][data-cle="s4:22"] [data-essai="retablir"]')`);
  await sleep(300);
  b = await bilan();
  constater("« Rétablir » recrée l'élément supprimé à la main", b.elements === avant + 1 && JSON.stringify(b.retirees.s4) === JSON.stringify(["26"]), JSON.stringify(b.retirees));
  await capture("9-masques-retabli");

  await edge.click(essai("masquer"));
  await sleep(200);
  await edge.click(essai("regle-filtre"));
  await sleep(400);
  b = await bilan();
  const groupes = await edge.evaluate(`[...document.querySelectorAll('[data-essai="groupe-masques"]')].map((g) => [g.dataset.raison, g.querySelector('.mq-raison').textContent, g.querySelectorAll('[data-essai="masque"]').length, !!g.querySelector('[data-essai="tout-afficher"], [data-essai="vers-regles"], [data-essai="vers-filtre"]')])`);
  constater("masqués regroupés par raison : à la main, règle nommée, filtre ; chacun avec son geste", JSON.stringify(groupes.map((g) => g.slice(0, 2))) === JSON.stringify([["retouche", "Masqués à la main"], ["regle", "Règle « Masquer la réception »"], ["filtre", "Filtre d'affichage"]]) && groupes.every((g) => g[3]) && groupes.reduce((n, g) => n + g[2], 0) === b.masques.length, JSON.stringify(groupes));
  await capture("10-masques-regle-filtre");
  await edge.click(`document.querySelector('[data-essai="vers-regles"]')`);
  await sleep(200);
  constater("le lien d'une règle ouvre le panneau des règles", (await bilan()).panneau === "regles");
  await edge.click(`document.querySelector('[data-essai="vers-filtre"]')`);
  await sleep(200);
  constater("le lien du filtre ouvre les propriétés du graphique", (await bilan()).panneau === "proprietes");
  await edge.click(`document.querySelector('[data-essai="tout-afficher"]')`);
  await sleep(300);
  b = await bilan();
  constater("« Tout afficher » retire les masques posés à la main", !b.masques.includes("s1:27") && !b.masques.includes("s3:27"));

  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.join(" | "));
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

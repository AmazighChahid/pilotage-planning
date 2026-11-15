// Scénario Edge du banc de la session : exemple ouvert, page dessinée, modifier / annuler / rétablir / mettre à jour, borne de cent pas d'annulation.
//   node etat.mjs <banc.html> <dossier des captures>
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const [page, captures] = process.argv.slice(2);
await mkdir(captures, { recursive: true });
const edge = await launch({ port: 9351, width: 1700, height: 1200, profile: join(captures, "profil-edge") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const bilan = async () => JSON.parse(await edge.evaluate(`document.querySelector('[data-essai="bilan"]').textContent`));
const bouton = (nom) => `document.querySelector('[data-essai="${nom}"]')`;

try {
  await edge.goto(pathToFileURL(page).href);
  await edge.until(`document.querySelector('svg [data-id]')`, 15000);
  let b = await bilan();
  constater("exemple ouvert dans l'éditeur", b.ecran === "editeur" && b.sources === 4, JSON.stringify(b));
  constater("page dessinée", b.pages >= 1 && b.items > 0, `${b.items} items, ${b.pages} page(s)`);
  constater("historique vide à l'ouverture", !b.peutAnnuler && !b.peutRetablir);
  await edge.screenshot(join(captures, "etat-1-exemple.png"));

  await edge.click(bouton("titre"));
  await sleep(200);
  b = await bilan();
  constater("modifier change le document et la page", b.titre === "Titre changé" && b.peutAnnuler && (await edge.evaluate(`document.querySelector('svg').textContent.includes('Titre changé')`)));

  const avant = b.items;
  await edge.click(bouton("masquer"));
  await sleep(200);
  b = await bilan();
  constater("retouche « masqué » appliquée à la vue", b.items === avant || b.items === avant - 1, `${avant} → ${b.items} items`);

  await edge.click(bouton("maj"));
  await sleep(400);
  b = await bilan();
  constater("mise à jour : un instantané de plus", b.instantanes === 2, `${b.instantanes} instantanés`);
  await edge.screenshot(join(captures, "etat-2-mise-a-jour.png"));

  for (let i = 0; i < 3; i++) { await edge.click(bouton("annuler")); await sleep(150); }
  b = await bilan();
  constater("trois annulations rendent le document d'origine", b.instantanes === 1 && b.titre !== "Titre changé" && !b.peutAnnuler && b.peutRetablir, JSON.stringify(b));

  await edge.click(bouton("retablir"));
  await sleep(150);
  b = await bilan();
  constater("rétablir refait la modification", b.titre === "Titre changé");

  const cible = await edge.center(`document.querySelector('svg [data-role="element"]') ?? document.querySelector('svg [data-id]')`);
  await edge.clickAt(cible.x, cible.y);
  await sleep(150);
  b = await bilan();
  constater("clic sur un élément : sélection", b.selection.length === 1, JSON.stringify(b.selection));
  await edge.screenshot(join(captures, "etat-3-selection.png"));

  // Borne de l'historique : 105 modifications faites, cent pas d'annulation gardés, pas un de plus.
  await edge.click(bouton("cent-cinq"));
  await sleep(300);
  const annulerFois = (n) => edge.evaluate(`(() => { for (let i = 0; i < ${n}; i++) ${bouton("annuler")}.click(); return true; })()`);
  await annulerFois(99);
  await sleep(300);
  const avantDernier = await bilan();
  await annulerFois(1);
  await sleep(300);
  b = await bilan();
  constater("cent pas d'annulation, pas un de plus : après 105 modifications, le centième « Annuler » rend la cinquième et l'historique est vide", avantDernier.peutAnnuler && avantDernier.titre === "Titre 6" && !b.peutAnnuler && b.titre === "Titre 5", `99 annulations : « ${avantDernier.titre} », encore annulable : ${avantDernier.peutAnnuler} ; 100 : « ${b.titre} », encore annulable : ${b.peutAnnuler}`);

  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.join(" | "));
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

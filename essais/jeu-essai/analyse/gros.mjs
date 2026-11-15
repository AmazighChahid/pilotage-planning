// Gros jeu d'essai d'Analyse planning, pour la tenue en charge : versions mensuelles d'un même planning P6 de 15 000 activités, écrites en XER dans un dossier de l'atelier, jamais dans le dépôt.
// Lancer : node gros.mjs <dossier> [--activites 15000] [--versions 2] [--graine 26] [--ajoutees 300] [--supprimees 200]
// Le planning se fabrique dans source\src\analyse\calcul\essais\grosPlanning.ts (le même que l'essai de charge sous Vitest) : Node 23.6 ou plus le charge sans compilation.
// Même graine, mêmes options : mêmes fichiers, octet pour octet. Noms inventés, aucune donnée réelle.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ici = fileURLToPath(new URL(".", import.meta.url));
const { fabriquerGros, enOctets, GROS_DEFAUT } = await import(pathToFileURL(join(ici, "..", "..", "..", "source", "src", "analyse", "calcul", "essais", "grosPlanning.ts")).href);

const [dossier, ...reste] = process.argv.slice(2);
if (!dossier) throw new Error("Dossier de sortie manquant : node gros.mjs <dossier de l'atelier> [--activites 15000] [--versions 2] [--graine 26].");
const sortie = resolve(dossier);
// Le dépôt ne garde jamais ces fichiers.
if (sortie.toLowerCase().startsWith(resolve(ici, "..", "..", "..").toLowerCase())) throw new Error(`Dossier « ${sortie} » dans le dépôt : le gros jeu s'écrit dans l'atelier (%LOCALAPPDATA%\\Temp\\<atelier>).`);
const options = { ...GROS_DEFAUT };
for (let i = 0; i < reste.length; i += 2) {
  const cle = reste[i].replace(/^--/, "");
  if (!(cle in options)) throw new Error(`Option inconnue « ${reste[i]} » ; options : ${Object.keys(options).map((c) => `--${c}`).join(", ")}.`);
  options[cle] = Number(reste[i + 1]);
}

mkdirSync(sortie, { recursive: true });
const depart = performance.now();
for (const v of fabriquerGros(options)) {
  const chemin = join(sortie, `${v.nom}.xer`);
  const octets = enOctets(v.xer);
  writeFileSync(chemin, octets);
  const c = v.compte;
  console.log(`${chemin} : ${(octets.length / 1e6).toFixed(1)} Mo, date d'état ${v.dateEtat} ; ${c.activites} activités (${c.jalons} jalons, ${c.niveauxEffort} niveaux d'effort, ${c.contraintes} contraintes, ${c.terminees} terminées, ${c.enCours} en cours), ${c.wbs} nœuds de WBS ; ${c.liens} liens (FS ${c.parType.PR_FS}, SS ${c.parType.PR_SS}, FF ${c.parType.PR_FF}, SF ${c.parType.PR_SF} ; ${c.decales} décalés) ; ${c.ajoutees} ajoutées, ${c.supprimees} supprimées depuis la version précédente`);
}
console.log(`Fabriqué en ${Math.round(performance.now() - depart)} ms.`);

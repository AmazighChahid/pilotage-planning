// Scénario Edge du socle d'Analyse planning (lot D) sur la page construite : accueil, étude d'exemple, rail, dépôt de Test.xer, fichiers refusé, identique et tableau CSV, choix de M et de M-1, paramètre modifié puis annulé, journal, titre, enregistrer et rouvrir, récentes, palette, aide, composants communs (#communs), largeurs de 1 000 à 1 600 px, habillage clair ; parité : clés sans correspondance (SA-10), version remplacée (SA-47), durée de lecture et premier calcul (SA-39), deux dépôts rapprochés (SA-42), tâches lues (GP-03, GP-04), notes (SA-24), à propos (SA-138, SA-139 ; gestion de projet, licence et journal des versions), lignes affichées de la grille (onAffichees).
//   node socle.mjs [dist-analyse\analyse.html] [dossier de travail] [port de débogage]
// Profil d'Edge, téléchargements, fichiers fabriqués et captures restent dans le dossier de travail (par défaut %LOCALAPPDATA%\Temp\mplan-an-d\essai) ; port par défaut : 9371.
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "../cdp.mjs";

const page = resolve(process.argv[2] ?? join(process.env.LOCALAPPDATA, "Temp", "mplan-an-d", "dist-analyse", "analyse.html"));
const atelier = resolve(process.argv[3] ?? join(process.env.LOCALAPPDATA, "Temp", "mplan-an-d", "essai"));
const port = Number(process.argv[4] ?? 9371);
const captures = join(atelier, "captures");
const jeu = resolve(import.meta.dirname, "..", "jeu-essai");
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
/** Écrit Test.xer augmenté de lignes : chaque ajout reprend la première ligne de sa table pour les colonnes non données (octets gardés tels quels par la lecture en latin1). */
async function xerAugmente(chemin, ajouts) {
  const lignes = (await readFile(join(jeu, "Test.xer"), "latin1")).split("\n");
  for (const [table, valeurs] of ajouts) {
    const debut = lignes.findIndex((l) => l.replace("\r", "") === `%T\t${table}`);
    const colonnes = lignes[debut + 1].replace("\r", "").split("\t").slice(1);
    const modele = lignes[debut + 2].replace("\r", "").split("\t").slice(1);
    let fin = debut + 2;
    while (lignes[fin]?.startsWith("%R")) fin++;
    lignes.splice(fin, 0, ["%R", ...colonnes.map((c, j) => valeurs[c] ?? modele[j] ?? "")].join("\t"));
  }
  await mkdir(join(chemin, ".."), { recursive: true });
  await writeFile(chemin, lignes.join("\n"), "latin1");
}
// XER à deux projets : un second projet exporté, avec son nœud WBS et une activité.
const deuxProjets = join(atelier, "Deux projets.xer");
await xerAugmente(deuxProjets, [["PROJECT", { proj_id: "99", proj_short_name: "AUTRE", last_recalc_date: "2026-12-17 17:00" }], ["PROJWBS", { wbs_id: "900", proj_id: "99", wbs_short_name: "AUTRE", wbs_name: "Second projet" }], ["TASK", { task_id: "901", proj_id: "99", wbs_id: "900", task_code: "B10", task_name: "Activité du second projet" }]]);
// Même nom que Test.xer, contenu différent (une activité de plus dans le même projet) : SA-47.
const remplacement = join(atelier, "remplacement", "Test.xer");
await xerAugmente(remplacement, [["TASK", { task_id: "902", task_code: "Z99", task_name: "Activité ajoutée au remplacement" }]]);
// Gros planning (15 000 activités) pour la file des lectures (SA-42) : fabriqué une fois dans le dossier de travail par jeu-essai\analyse\gros.mjs.
const dossierGros = join(atelier, "gros");
if (!(await readdir(dossierGros).catch(() => [])).some((n) => n.endsWith(".xer"))) execFileSync(process.execPath, [join(jeu, "analyse", "gros.mjs"), dossierGros, "--versions", "1"], { stdio: "inherit" });
// Copié sous un nom qu'aucune version ne porte : sinon il attendrait le choix de remplacer (SA-47).
const gros = join(dossierGros, "Gros planning.xer");
await copyFile(join(dossierGros, (await readdir(dossierGros)).find((n) => n.endsWith(".xer") && n !== "Gros planning.xer")), gros);
const schema19 = join(atelier, "Schema 19.csv");
await writeFile(schema19, "﻿" + [["ID Tache", "Nom de la tache", "Duree (j)", "Debut planifie", "Fin planifiee", "Debut reel", "Fin reelle", "% acheve", "Critique (O/N)", "Jalon (O/N)", "Contrainte", "Contrainte dure (O/N)", "Ressources", "Predecesseurs", "Marge", "Tache sommaire", "Notes", "Baseline Finish", "Status date"], ["A1", "Etudes", "abc", "05/01/2026", "27/02/2026", "05/01/2026", "27/02/2026", "100", "N", "N", "", "N", "", "", "0", "N", "", "", "15/09/2026"], ["A2", "Travaux", "20", "02/03/2026", "30/04/2026", "02/03/2026", "", "50", "O", "N", "", "N", "", "A1FD", "0", "N", "", "", "15/09/2026"]].map((l) => l.join(";")).join("\n") + "\n");
/** Dépôt sans attente : le geste part avant que la page ne commence la lecture du dépôt précédent. */
async function deposerVite(fichier, x = 800, y = 500) {
  const donnees = { items: [], files: [fichier], dragOperationsMask: 1 };
  for (const type of ["dragEnter", "dragOver", "drop"]) await edge.send("Input.dispatchDragEvent", { type, x, y, data: donnees });
}

const edge = await launch({ port, width: 1600, height: 1000, profile: join(atelier, "profil-edge") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
const sel = (essai, extra = "") => `document.querySelector('[data-essai="${essai}"]${extra}')`;
const tous = (essai) => `[...document.querySelectorAll('[data-essai="${essai}"]')]`;
const texte = (expression) => edge.evaluate(`(${expression})?.textContent ?? ""`);
const capture = async (nom) => { await sleep(450); await edge.screenshot(join(captures, nom)); };
/** Clique l'élément de menu ouvert dont le libellé commence par `libelle`. */
const choisirMenu = async (libelle) => { await edge.until(`!!document.querySelector('.menu-element')`); await edge.click(`[...document.querySelectorAll('.menu-element')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(libelle)}))`); await sleep(250); };
/** Va à un écran par le rail, et attend la fin de la transition de vue. */
const aller = async (ecran) => { await edge.click(sel(`rail-${ecran}`)); const la = await edge.until("!!" + sel(`ecran-${ecran}`)); await sleep(400); return !!la; };
/** Dépose un fichier du disque au milieu de la page : un vrai glisser-déposer. */
async function deposer(fichier, x = 800, y = 500) {
  const donnees = { items: [], files: [fichier], dragOperationsMask: 1 };
  await edge.send("Input.dispatchDragEvent", { type: "dragEnter", x, y, data: donnees });
  await edge.send("Input.dispatchDragEvent", { type: "dragOver", x, y, data: donnees });
  const voile = !!(await edge.until("!!" + sel("voile-depot"), 3000));
  // Un vrai glisser survole la page sans cesse ; ici chaque survol est envoyé à la main. Le navigateur ne lâche que sur l'élément qu'il vient de survoler : si la page bouge encore sous le pointeur (une carte qui se retire), il prend le geste pour sorti et le lâcher se perd ; le geste rentre alors de nouveau.
  for (let essai = 0; essai < 5; essai++) {
    if (essai) await edge.send("Input.dispatchDragEvent", { type: "dragEnter", x, y, data: donnees });
    await edge.send("Input.dispatchDragEvent", { type: "dragOver", x, y, data: donnees });
    await sleep(250);
    await edge.send("Input.dispatchDragEvent", { type: "drop", x, y, data: donnees });
    if (await edge.until("!" + sel("voile-depot"), 1200)) break;
  }
  return voile;
}
/** Attend un fichier téléchargé nouveau dont le nom finit par `fin` ; rend son nom et sa taille. */
async function telecharge(fin, avant, delai = 20000) {
  const limite = Date.now() + delai;
  while (Date.now() < limite) {
    for (const n of (await readdir(telechargements)).filter((n) => n.endsWith(fin) && !avant.has(n))) {
      const taille = (await stat(join(telechargements, n))).size;
      if (taille > 0) return { nom: n, taille };
    }
    await sleep(150);
  }
  return null;
}
const presents = async () => new Set(await readdir(telechargements));
/** État du cadre : titre, enregistrement, versions M et M-1, cible, nombre de versions listées. */
const cadre = () => edge.evaluate(`({ titre: ${sel("titre-etude")}?.querySelector("b")?.textContent ?? null, fichier: ${sel("titre-etude")}?.querySelector("small")?.textContent ?? null, etat: ${sel("etat-enregistrement")}?.dataset.etat ?? null, m: ${sel("menu-m")}?.querySelector("b")?.textContent ?? null, m1: ${sel("menu-m1")}?.querySelector("b")?.textContent ?? null, cible: ${sel("cible")}?.querySelector("b")?.textContent ?? null, versions: ${tous("version")}.length, roles: ${tous("version")}.map((v) => v.dataset.role).join(",") })`);
const messages = () => edge.evaluate(`[...document.querySelectorAll('.message .message-texte')].map((m) => m.textContent).join(" | ")`);
const parametre = () => edge.evaluate(`(() => { const p = ${sel("parametre")}; return p ? { cle: p.dataset.cle, valeur: Number(p.dataset.valeur), modifie: p.dataset.modifie === "true", champ: p.querySelector("input").value } : null; })()`);
/** Largeurs essayées sur l'écran affiché : aucun défilement horizontal, rien de la barre du haut hors de la fenêtre ; une capture par largeur. */
async function largeurs(nom) {
  const vu = [];
  for (const l of [1000, 1280, 1600]) {
    await edge.send("Emulation.setDeviceMetricsOverride", { width: l, height: 860, deviceScaleFactor: 1, mobile: false });
    await sleep(500);
    const deborde = await edge.evaluate(`document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.ec-barre *')].some((e) => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1)`);
    vu.push(`${l} px ${deborde ? "déborde" : "tient"}`);
    await capture(`D-l-${nom}-${l}.png`);
  }
  await edge.send("Emulation.clearDeviceMetricsOverride");
  await sleep(400);
  return vu;
}

try {
  await edge.downloads(telechargements);
  await edge.goto(pathToFileURL(page).href);
  // Sans tête, la fenêtre d'enregistrement du système ne se manipule pas : l'enregistrement passe par le téléchargement.
  await edge.evaluate(`window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined; true`);
  constater("A01 accueil affiché : nouvelle étude, ouvrir, exemple, récentes vides", !!(await edge.until("!!" + sel("exemple"), 10000)) && (await edge.evaluate(`!!${sel("nouvelle")} && !!${sel("ouvrir")} && !!${sel("recents")}`)), await texte(`${sel("recents")}.querySelector("h3")`));
  await capture("D-01-accueil.png");
  await edge.click(sel("ouvrir-apropos"));
  const cadrage = await edge.until(`${sel("apropos-cadrage")}?.textContent`, 4000);
  await sleep(400);
  await capture("D-01c-apropos.png");
  await edge.click(`[...${sel("apropos")}.querySelectorAll('[role="tab"]')].find((t) => t.textContent.includes("Mode d'emploi"))`);
  const etapes = await edge.until(`${sel("apropos-emploi")}?.querySelectorAll("li").length`, 3000);
  await edge.key("Escape");
  const aproposFerme = !!(await edge.until("!" + sel("apropos"), 3000));
  constater("SA-138, SA-139 « À propos de l'outil » depuis l'accueil : cadrage (couvert, non couvert), mode d'emploi en huit étapes", /2MLA/.test(cadrage ?? "") && /ne couvre pas/.test(cadrage ?? "") && etapes === 8 && aproposFerme, `${etapes} étapes ; ${(cadrage ?? "").slice(0, 90)}`);

  // Nouvelle étude par deux plannings choisis à l'accueil, de formats différents (jeu d'essai fabriqué : M en XER, M-1 en XML).
  await edge.files('[data-essai="champ-plannings"]', [join(jeu, "analyse", "M-1.xml"), join(jeu, "analyse", "M.xer")]);
  await edge.until(`!!${sel("ecran-plannings")} && ${tous("version")}.length === 2 && ${tous("lecture")}.length === 0`, 30000);
  await sleep(700);
  let c = await cadre();
  const formats = await edge.evaluate(`${tous("version")}.map((v) => v.dataset.role + " " + v.querySelector('.an-version-nom').textContent).join(" | ")`);
  constater("A01, A03 nouvelle étude par deux plannings de formats différents : ouverte sur Plannings, titre repris du planning, la plus récente en M", c.versions === 2 && c.roles === "m,m1" && c.titre !== "Nouvelle étude" && /^m M\.xer/.test(formats) && /m1 M-1\.xml/.test(formats), `${c.titre} ; ${formats}`);
  await capture("D-01b-nouvelle-etude.png");
  const sansCles = await texte(`${tous("constat-versions")}.find((c) => /par leur clé/.test(c.textContent))`);
  const alerteBarre = await edge.evaluate(`${sel("alerte-cles")}?.getAttribute("aria-label") ?? ""`);
  constater("SA-10 M.xer contre M-1.xml : aucune clé commune, alerte en clair sur Plannings et dans la barre du haut, deux versions du même format conseillées", /Seules \d+ des \d+ tâches de M-1 se retrouvent dans M/.test(sansCles) && /pas du même format/.test(sansCles) && /n'a alors pas de sens/.test(sansCles) && alerteBarre === sansCles, sansCles);
  await edge.click(sel("retour-accueil"));
  const reprise = await edge.until(`${sel("reprise")}?.textContent`, 8000);
  await sleep(500);
  constater("A02 brouillon gardé sans enregistrement : l'accueil propose de reprendre l'étude", /n'a pas été enregistrée/.test(reprise ?? ""), reprise ?? "aucune reprise proposée");
  await edge.click(sel("reprendre"));
  await edge.until("!!" + sel("ecran-synthese"), 8000);
  await sleep(500);
  constater("A02 étude reprise par son brouillon : mêmes versions", (await cadre()).m === c.m && (await cadre()).m1 === c.m1, JSON.stringify(await cadre()));
  await edge.click(sel("retour-accueil"));
  await edge.until("!!" + sel("exemple"), 8000);
  await sleep(500);

  // Étude d'exemple : elle s'ouvre sur la synthèse, M et M-1 choisies, cible rappelée ; l'indicateur du premier calcul est guetté.
  await edge.evaluate(`window.calculVu = false; new MutationObserver(() => { if (document.querySelector('[data-essai="calcul-en-cours"]')) window.calculVu = true; }).observe(document.body, { childList: true, subtree: true }); true`);
  await edge.click(sel("exemple"));
  await edge.until("!!" + sel("ecran-synthese"), 8000);
  await sleep(500);
  c = await cadre();
  constater("A01 exemple : étude ouverte, M et M-1 les deux versions les plus récentes, cible rappelée, non enregistrée", c.titre === "Extension de l'atelier de montage" && c.m === "Octobre 2026" && c.m1 === "Septembre 2026" && c.cible === "Fin de projet" && c.etat === "modifie", JSON.stringify(c));
  await capture("D-02-exemple-synthese.png");
  const premierCalcul = await edge.evaluate(`({ vu: window.calculVu, reste: !!${sel("calcul-en-cours")} })`);

  // Rail : chaque écran s'affiche, son entrée est marquée, les écrans à venir montrent leur état vide.
  const vus = [];
  for (const ecran of ["qualite", "ecarts", "chemins", "gantt", "2mla", "rapport", "parametres", "plannings", "synthese"]) {
    const la = await aller(ecran);
    const etat = await edge.evaluate(`({ courant: ${sel(`rail-${ecran}`)}?.getAttribute("aria-current") === "page", titre: document.querySelector('.pg-titres h1')?.textContent ?? "", vide: !!${sel("ecran-vide")}, panne: !!${sel("limite-erreur")} })`);
    vus.push(`${ecran}${la && etat.courant && !etat.panne ? "" : " ÉCHEC"} (${etat.titre}${etat.vide ? ", vide" : ""})`);
  }
  constater("A66 rail : les neuf écrans s'affichent, entrée courante marquée, aucune panne", vus.every((v) => !v.includes("ÉCHEC")), vus.join(" · "));
  await edge.evaluate(`window.calculVu = false; true`);
  await aller("ecarts");
  const revisite = await edge.evaluate("window.calculVu");
  constater("SA-39 premier calcul d'un écran : indicateur posé puis retiré à la première visite, absent quand l'écran revient", premierCalcul.vu && !premierCalcul.reste && !revisite, `première visite ${premierCalcul.vu ? "indicateur posé" : "aucun indicateur"}, revisite ${revisite ? "indicateur" : "aucun"}`);
  await aller("qualite");
  await capture("D-03-ecran-vide.png");
  await edge.key("ArrowDown", 1);
  const parClavier = !!(await edge.until("!!" + sel("ecran-ecarts"), 3000));
  await sleep(400);
  constater("A66 raccourci Alt+↓ : écran suivant du rail", parClavier);

  // Dépôt de Test.xer depuis un autre écran : retour aux plannings, lecture, version ajoutée, M et M-1 recalculées.
  const voile = await deposer(join(jeu, "Test.xer"));
  await edge.until(`!!${sel("ecran-plannings")} && ${tous("version")}.length === 3`, 20000);
  await sleep(700);
  c = await cadre();
  const ajout = await messages();
  constater("A03 dépôt de Test.xer n'importe où : voile, écran Plannings, version lue et ajoutée, avec de quoi annuler", voile && c.versions === 3 && /ajoutée/.test(ajout) && (await edge.evaluate(`!!document.querySelector('.message-action')`)), `${ajout} ; M ${c.m}, M-1 ${c.m1} ; rôles ${c.roles}`);
  constater("SA-39 lecture : nombre de tâches lues et durée dans le message", /39 tâches lues dans «\sTest\.xer\s» en \d+([,.]\d)?\s(ms|s)/.test(ajout), ajout);
  const xer = await edge.evaluate(`${tous("version")}.map((v) => v.querySelector('.an-version-nom b').textContent + " · " + v.querySelector('.an-chiffres').textContent).join(" | ")`);
  constater("A04 versions listées : fichier, format, date d'état, tâches", /Test\.xer/.test(xer) && /tâches/.test(xer), xer);
  await capture("D-04-plannings-trois-versions.png");
  await edge.click(`${tous("version")}.find((v) => v.textContent.includes("Test.xer")).querySelector('[data-essai="voir-taches"]')`);
  await edge.until(`!!${sel("grille-taches")}?.querySelector('.gr-ligne')`, 5000);
  await edge.evaluate(`${sel("taches-lues")}.scrollIntoView({ block: "start" }); true`);
  await sleep(500);
  const vue = await edge.evaluate(`(() => { const g = ${sel("grille-taches")}; return { compte: g.querySelector('[data-essai="grille-compte"]').textContent, titres: [...g.querySelectorAll('.gr-titre')].map((t) => t.textContent).join(","), liens: [...g.querySelectorAll('.gr-ligne')].some((l) => /\\([^)]+\\) (FD|DD|FF|DF)/.test(l.textContent)), nom: g.querySelectorAll('.gr-ligne')[1].querySelectorAll('.gr-cellule')[1].textContent }; })()`);
  await capture("D-04b-taches-lues.png");
  await edge.click(`${sel("grille-taches")}.querySelector('.gr-recherche input')`);
  await edge.fill(vue.nom);
  await sleep(500);
  const trouve = await texte(`${sel("grille-taches")}.querySelector('[data-essai="grille-compte"]')`);
  const dejaTaches = await presents();
  await edge.click(`${sel("grille-taches")}.querySelector('[data-essai="grille-export"]')`);
  const csvTaches = await telecharge(".csv", dejaTaches);
  await edge.click(`[...${sel("grille-taches")}.querySelectorAll('.gr-ligne')].find((l) => l.querySelectorAll('.gr-cellule')[1].textContent === ${JSON.stringify(vue.nom)})`);
  const ficheVue = await edge.until(`${sel("fiche-nom")}?.textContent`, 3000);
  await edge.key("Escape");
  await edge.until("!" + sel("fiche-tache"), 3000);
  await edge.click(sel("fermer-taches"));
  const vueFermee = !!(await edge.until("!" + sel("taches-lues"), 3000));
  constater("GP-03, GP-04 tâches lues d'une version : grille des 39 tâches et de leurs champs, prédécesseurs en clair, recherche, export CSV, fiche au clic", /^39 lignes/.test(vue.compte) && ["Clé", "Niv.", "Durée", "Marge tot.", "Critique", "Jalon", "Récap.", "Contrainte", "Ressources", "Prédécesseurs"].every((t) => vue.titres.includes(t)) && vue.liens && /^\d+ sur 39 lignes/.test(trouve) && !!csvTaches && ficheVue === vue.nom && vueFermee, `${vue.compte} ; recherche « ${vue.nom} » : ${trouve} ; ${csvTaches ? csvTaches.nom : "aucun CSV"} ; fiche « ${ficheVue} » ; liens en clair : ${vue.liens} ; colonnes : ${vue.titres}`);

  // Contrôles de lecture : fichier identique, fichier abîmé, tableau à vérifier.
  await deposer(join(jeu, "Test.xer"));
  const identique = await edge.until(`${sel("fichier-identique")}?.textContent`, 20000);
  constater("A05 fichier identique à une version : dit en clair, confirmation demandée", /identique à la version/.test(identique ?? ""), identique ?? "aucune carte");
  await capture("D-05-fichier-identique.png");
  await edge.click(sel("ecarter-lecture"));
  await edge.until(`${tous("lecture")}.length === 0`);
  const tachesDeTest = () => edge.evaluate(`${tous("version")}.find((v) => v.textContent.includes("Test.xer"))?.querySelector('.an-chiffres b')?.textContent ?? ""`);
  const roleTest = () => edge.evaluate(`${tous("version")}.find((v) => v.textContent.includes("Test.xer"))?.dataset.role ?? ""`);
  const avantRemplacement = { taches: await tachesDeTest(), role: await roleTest(), versions: (await cadre()).versions };
  await deposer(remplacement);
  const homonyme = await edge.until(`${sel("homonyme")}?.textContent`, 20000);
  await capture("D-05c-remplacer.png");
  const choix = await edge.evaluate(`!!${sel("remplacer-version")} && /nouvelle version/.test(${sel("ajouter-lecture")}?.textContent ?? "")`);
  await edge.click(sel("remplacer-version"));
  await edge.until(`${tous("lecture")}.length === 0`, 5000);
  await sleep(500);
  const apresRemplacement = { taches: await tachesDeTest(), role: await roleTest(), versions: (await cadre()).versions, message: await messages(), dateFichier: await edge.evaluate(`${tous("version")}.find((v) => v.textContent.includes("Test.xer"))?.querySelector('[data-essai="date-fichier"]')?.textContent ?? ""`) };
  await edge.click(`[...document.querySelectorAll('.message')].find((m) => m.textContent.includes("remplacée")).querySelector('.message-action')`);
  await sleep(500);
  const annule = await tachesDeTest();
  constater("SA-47 fichier du nom d'une version, contenu différent : « Remplacer cette version » ou « Ajouter comme nouvelle version » ; remplacée, elle garde son rôle ; annulable", /porte le nom de la version «\sNovembre 2026\s»/.test(homonyme ?? "") && choix && avantRemplacement.taches === "39" && apresRemplacement.taches === "40" && apresRemplacement.role === avantRemplacement.role && apresRemplacement.versions === avantRemplacement.versions && /remplacée/.test(apresRemplacement.message) && annule === "39" && /Le fichier déposé \(du [\d/]+ à [\d:]+\) est plus récent que celui de la version \(du [\d/]+ à [\d:]+\)/.test(homonyme ?? "") && /^fichier du [\d/]+ à [\d:]+$/.test(apresRemplacement.dateFichier), `${apresRemplacement.dateFichier} ; ${avantRemplacement.taches} → ${apresRemplacement.taches} → annulé ${annule} tâches ; rôle ${avantRemplacement.role} → ${apresRemplacement.role} ; ${apresRemplacement.versions} versions`);
  await deposer(abime);
  const refus = await edge.until(`${sel("lecture", '[data-etape="refuse"]')}?.querySelector('.erreur-corps p')?.textContent`, 20000);
  constater("A05 fichier abîmé : lecture refusée, cause dite", !!refus, refus ?? "aucune carte refusée");
  await edge.click(sel("ecarter-lecture"));
  await edge.until(`${tous("lecture")}.length === 0`);
  // XER à deux projets : le choix du projet est proposé, l'autre projet se relit aussitôt.
  await deposer(deuxProjets);
  const projets = await edge.until(`${sel("projets-xer")} ? ${sel("lecture")}.querySelector('.an-chiffres').textContent : ""`, 20000);
  await edge.click(`${sel("projets-xer")}.querySelector('.liste-declencheur')`);
  await edge.until(`document.querySelectorAll('.option').length >= 2`, 3000);
  const offerts = await edge.evaluate(`[...document.querySelectorAll('.option')].map((o) => o.textContent).join(" | ")`);
  await edge.click(`[...document.querySelectorAll('.option')].find((o) => o.textContent.includes("AUTRE"))`);
  const second = await edge.until(`/^1\\stâche/.test(${sel("lecture", '[data-etape="attente"]')}?.querySelector('.an-chiffres')?.textContent ?? "") && ${sel("lecture")}.querySelector('.as-carte-nom small').textContent`, 10000);
  constater("A05 XER à plusieurs projets : les projets sont proposés, le projet choisi est relu", /39\stâches/.test(projets ?? "") && /PROJECT/.test(offerts) && /AUTRE/.test(offerts) && /Second projet/.test(second ?? ""), `${offerts} ; ${second}`);
  await capture("D-05b-projets-xer.png");
  const dureeCarte = await texte(sel("duree-lecture"));
  constater("SA-39 carte d'un fichier lu : nombre de tâches lues et durée", /^\d+\stâches lues en \d+([,.]\d)?\s(ms|s)$/.test(dureeCarte.trim()), dureeCarte);
  await edge.click(sel("ecarter-lecture"));
  await edge.until(`${tous("lecture")}.length === 0`);
  await edge.files('[data-essai="champ-plannings"]', [tableau]);
  const corr = await edge.until(`!!${sel("lecture", '[data-etape="attente"]')} && !!${sel("correspondance")}`, 20000);
  const roles = await edge.evaluate(`[...document.querySelectorAll('.as-table th.retenue small')].map((s) => s.textContent).join(", ")`);
  constater("A03 tableau CSV choisi par le champ de fichiers : colonnes proposées, aperçu, en attente de vérification", !!corr && /Nom de la tâche/.test(roles) && /Début/.test(roles), roles);
  await capture("D-06-correspondance.png");
  await edge.click(sel("ajouter-lecture"));
  await edge.until(`${tous("version")}.length === 4`, 10000);
  await sleep(600);
  c = await cadre();
  const sansDate = await edge.evaluate(`${tous("version")}.find((v) => v.textContent.includes("Essai tableau.csv"))?.querySelector('[data-essai="avertissements"]')?.textContent ?? ""`);
  constater("A03 tableau ajouté : quatrième version, hors analyse faute de date d'état, avertissement dit", c.versions === 4 && c.roles.split(",").filter((r) => r === "hors").length === 2 && /avertissement/.test(sansDate), `rôles ${c.roles} ; ${sansDate}`);

  // Avertissements de l'analyse : carte du fichier reçu, puis ligne de sa version ; date d'état prise dans « Status date » (SA-28) ; l'ajout est ensuite annulé.
  await edge.files('[data-essai="champ-plannings"]', [schema19]);
  await edge.until(`!!${sel("lecture", '[data-etape="attente"]')}`, 20000);
  await sleep(400);
  const carteAvert = await edge.evaluate(`${sel("lecture")}.querySelector('[data-essai="avertissements"]')?.textContent ?? ""`);
  await edge.click(sel("ajouter-lecture"));
  await edge.until(`${tous("lecture")}.length === 0`, 10000);
  await sleep(600);
  const ligne19 = `${tous("version")}.find((v) => v.textContent.includes("Schema 19.csv"))`;
  const ligneAvert = await edge.evaluate(`${ligne19}?.querySelector('[data-essai="avertissements"]')?.textContent ?? ""`);
  const date19 = await edge.evaluate(`${ligne19}?.querySelector('input[type="date"]')?.value ?? ""`);
  constater("Avertissements de l'analyse (nombre illisible d'un tableau) sur la carte du fichier reçu et sur la ligne de sa version, après ceux de la lecture ; SA-28 date d'état de la colonne « Status date »", /Nombres illisibles/.test(carteAvert) && /Nombres illisibles/.test(ligneAvert) && date19 === "2026-09-15", `carte : ${carteAvert.slice(0, 140)} ; ligne : ${ligneAvert.slice(0, 80)} ; date d'état ${date19}`);
  await edge.click(sel("annuler"));
  await edge.until(`${tous("version")}.length === 4`, 5000);
  await sleep(400);

  // Retrait d'une version, avec annulation par le message.
  await edge.click(`${tous("version")}.find((v) => v.textContent.includes("Essai tableau.csv")).querySelector('[data-essai="retirer-version"]')`);
  await edge.until(`${tous("version")}.length === 3`);
  const retrait = await messages();
  await edge.click(`[...document.querySelectorAll('.message')].find((m) => m.textContent.includes("retirée")).querySelector('.message-action')`);
  await edge.until(`${tous("version")}.length === 4`);
  constater("A04 retrait d'une version : message, puis « Annuler » la rend", /retirée de l'étude/.test(retrait) && (await cadre()).versions === 4, retrait);

  // Date d'état corrigée (saisie posée dans le champ de date, le sélecteur du navigateur ne se pilote pas) : la version entre dans l'ordre des dates.
  await edge.evaluate(`(() => { const champ = ${tous("version")}.find((v) => v.textContent.includes("Essai tableau.csv")).querySelector('input[type="date"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(champ, "2026-08-31"); champ.dispatchEvent(new Event("input", { bubbles: true })); champ.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
  await sleep(500);
  const corrigee = await edge.evaluate(`${tous("version")}.find((v) => v.textContent.includes("Essai tableau.csv"))?.querySelector('.champ-aide')?.textContent ?? ""`);
  constater("A04 date d'état corrigée : dite corrigée, celle du fichier rappelée", /Corrigée/.test(corrigee), corrigee);

  // M et M-1 par les menus de la barre du haut.
  const avant = await cadre();
  await edge.click(sel("menu-m"));
  await choisirMenu("Septembre 2026");
  let apres = await cadre();
  const mChange = apres.m === "Septembre 2026";
  await edge.click(sel("menu-m1"));
  await choisirMenu("Aucune");
  const sansComparaison = (await cadre()).m1 === "Aucune";
  await edge.click(sel("menu-m1"));
  await choisirMenu("Octobre 2026");
  apres = await cadre();
  const constat = await texte(sel("constat-versions"));
  constater("A04 choix de M et de M-1 par les menus : M changée, analyse sans comparaison, puis M-1 plus récente que M signalée", mChange && sansComparaison && apres.m === "Septembre 2026" && apres.m1 === "Octobre 2026" && /plus récente que M/.test(constat), `${avant.m} / ${avant.m1} → ${apres.m} / ${apres.m1} ; ${constat}`);
  await capture("D-07-versions-a-l-envers.png");
  await edge.click(sel("echanger-versions"));
  await sleep(400);
  apres = await cadre();
  constater("A04 « Échanger M et M-1 » : l'ordre des dates est rétabli", apres.m === "Octobre 2026" && apres.m1 === "Septembre 2026" && !(await edge.evaluate("!!" + sel("constat-versions"))), `${apres.m} / ${apres.m1}`);
  const largeursPlannings = await largeurs("plannings");
  constater("écran Plannings de 1 000 à 1 600 px : rien ne déborde", largeursPlannings.every((v) => v.endsWith("tient")), largeursPlannings.join(", "));

  // Paramètres : un seuil modifié, annulé, rétabli, puis son groupe rendu aux valeurs par défaut.
  await aller("parametres");
  const p0 = await parametre();
  if (!p0) constater("A08 paramètres : au moins un seuil défini", false, "la liste DEFINITIONS est vide");
  else {
    const voulue = p0.valeur + 7;
    await edge.click(`${sel("parametre")}.querySelector("input")`);
    await edge.fill(String(voulue));
    await sleep(300);
    const p1 = await parametre();
    const soustitre = await texte(`document.querySelector('.pg-titres p')`);
    await capture("D-08-parametre-modifie.png");
    await edge.click(`document.querySelector('.pg-titres h1')`);
    await edge.click(sel("annuler"));
    await sleep(300);
    const p2 = await parametre();
    await edge.click(sel("retablir"));
    await sleep(300);
    const p3 = await parametre();
    await edge.click(`${sel("groupe-parametres")}.querySelector('[data-essai="rendre-groupe"]')`);
    await sleep(300);
    const p4 = await parametre();
    constater("A08 paramètre modifié, annulé, rétabli, groupe rendu aux valeurs par défaut", p1.valeur === voulue && p1.modifie && /1\sseuil modifié/.test(soustitre) && p2.valeur === p0.valeur && !p2.modifie && p3.valeur === voulue && p4.valeur === p0.valeur && !p4.modifie, `${p0.cle} : ${p0.valeur} → ${p1.valeur} (${soustitre}) → annulé ${p2.valeur} → rétabli ${p3.valeur} → groupe rendu ${p4.valeur}`);
  }
  const groupes = await edge.evaluate(`${tous("groupe-parametres")}.map((g) => g.dataset.groupe + " " + g.querySelectorAll('[data-essai="parametre"]').length).join(", ")`);
  const notes = await edge.evaluate(`${tous("parametre")}.every((p) => p.querySelector('.an-parametre-note').textContent.length > 0)`);
  constater("A08 seuils par groupe, chacun avec son unité et sa note d'usage", groupes.length > 0 && notes, groupes);
  await edge.click(`[...document.querySelectorAll('[role="tab"]')].find((t) => t.textContent.includes("Limites"))`);
  const limites = await edge.until(`${sel("limites")}?.querySelectorAll('.an-limites li').length`);
  constater("A22 limites de l'outil", limites === 4, `${limites} limites`);
  await capture("D-09-limites.png");
  // Commandes de l'écran dans la palette (useCommandesEcran) : « journal » trouve celle de Paramètres, Entrée ouvre l'onglet.
  await edge.key("k", 2);
  await edge.until("!!" + sel("palette-commandes"), 3000);
  await sleep(300);
  const sections = await edge.evaluate(`[...document.querySelectorAll('.cm-titre')].map((t) => t.textContent).join(", ")`);
  await edge.send("Input.insertText", { text: "journal" });
  await sleep(300);
  const commandeEcran = await texte(`document.querySelector('.cm-commande.active .cm-libelle')`);
  await edge.key("Enter");
  const ongletJournal = !!(await edge.until("!!" + sel("journal"), 4000));
  constater("A66 commandes d'un écran dans la palette : « Sur cet écran » en tête, « journal » ouvre l'onglet Journal", sections.startsWith("Sur cet écran") && /journal/.test(commandeEcran) && ongletJournal, `${sections} ; ${commandeEcran}`);
  const journal = await edge.until(`${sel("journal")}?.querySelector('.gr-ligne') ? [...${sel("journal")}.querySelectorAll('.gr-ligne')].map((l) => l.textContent).join(" | ") : ""`);
  constater("A10 journal : la lecture de Test.xer y figure, avec sa durée et son nombre de tâches", /Lecture de.*Test\.xer/.test(journal ?? "") && /ms|\ss/.test(journal ?? ""), journal ?? "journal vide");
  await capture("D-10-journal.png");
  const largeursParametres = await largeurs("parametres");
  constater("écran Paramètres de 1 000 à 1 600 px : rien ne déborde", largeursParametres.every((v) => v.endsWith("tient")), largeursParametres.join(", "));

  // Titre modifié sur place.
  await edge.click(sel("titre-etude"));
  await edge.until("!!" + sel("titre-saisie"));
  await edge.fill("Étude d'essai du socle");
  await edge.key("Enter");
  await sleep(300);
  c = await cadre();
  constater("A02 titre de l'étude modifié sur place", c.titre === "Étude d'essai du socle", c.titre ?? "");

  // Enregistrer, revenir à l'accueil, rouvrir le fichier.
  const deja = await presents();
  await edge.click(sel("enregistrer"));
  const enregistre = await telecharge(".analyse", deja);
  await edge.until(`${sel("etat-enregistrement")}?.dataset.etat === "propre"`);
  c = await cadre();
  constater("A02 enregistrer : fichier .analyse écrit, état « Enregistrée », nom du fichier rappelé", !!enregistre && c.etat === "propre" && /\.analyse$/.test(c.fichier ?? ""), enregistre ? `${enregistre.nom}, ${enregistre.taille} octets` : "aucun fichier");
  await capture("D-11-enregistree.png");
  await edge.click(sel("retour-accueil"));
  await edge.until("!!" + sel("recent"), 8000);
  await sleep(500);
  const recents = await edge.evaluate(`${tous("recent")}.map((r) => r.textContent).join(" | ")`);
  constater("A01 études récentes : l'étude enregistrée y figure, avec ses versions", /Étude d'essai du socle/.test(recents) && /4\sversions/.test(recents), recents);
  await capture("D-12-accueil-recentes.png");
  if (enregistre) {
    await edge.files('[data-essai="champ-ouvrir"]', [join(telechargements, enregistre.nom)]);
    await edge.until("!!" + sel("ecran-synthese"), 15000);
    await sleep(500);
    await aller("plannings");
    c = await cadre();
    constater("A02 rouvrir le .analyse : même étude, mêmes versions, même choix de M et de M-1, enregistrée", c.titre === "Étude d'essai du socle" && c.versions === 4 && c.m === "Octobre 2026" && c.m1 === "Septembre 2026" && c.etat === "propre" && c.cible === "Fin de projet", JSON.stringify(c));
  }
  // Récentes : l'étude se rouvre aussi d'un clic, par son brouillon.
  await edge.click(sel("retour-accueil"));
  await edge.until("!!" + sel("recent"), 8000);
  await sleep(500);
  await edge.click(`${tous("recent")}.find((r) => r.textContent.includes("Étude d'essai du socle")).querySelector('.ac-recent-ouvrir')`);
  const rouverte = !!(await edge.until("!!" + sel("ecran-synthese"), 10000));
  await sleep(500);
  constater("A01 étude récente rouverte d'un clic", rouverte && (await cadre()).titre === "Étude d'essai du socle");

  // Palette de commandes : Ctrl+K, recherche tolérante, Entrée.
  await edge.key("k", 2);
  const palette = !!(await edge.until("!!" + sel("palette-commandes"), 3000));
  await sleep(300);
  await edge.send("Input.insertText", { text: "aller à qualit" });
  await sleep(300);
  const premiere = await texte(`document.querySelector('.cm-commande.active .cm-libelle')`);
  await capture("D-13-palette.png");
  await edge.key("Enter");
  const parPalette = !!(await edge.until("!!" + sel("ecran-qualite"), 4000));
  await sleep(400);
  constater("A66 palette (Ctrl+K) : « aller à qualit » trouve « Aller à Qualité », Entrée y mène", palette && /Qualité/.test(premiere) && parPalette, premiere);
  await edge.key("k", 2);
  await edge.until("!!" + sel("palette-commandes"), 3000);
  await sleep(300);
  await edge.send("Input.insertText", { text: "habillage" });
  await sleep(300);
  await edge.key("Enter");
  const clairParPalette = !!(await edge.until(`document.documentElement.dataset.habillage === "clair"`, 4000));
  await sleep(600);
  constater("A67 palette : « habillage » bascule l'habillage clair", clairParPalette);
  await capture("D-14-clair-ecran-vide.png");

  // Aide de l'écran et réglage du mouvement.
  await edge.click(sel("ouvrir-aide"));
  const aide = await edge.until(`${sel("aide")}?.textContent`, 3000);
  constater("A66 aide de l'écran : contenu, gestes, raccourcis ; A67 réglage du mouvement", /Qualité/.test(aide ?? "") && /Ctrl/.test(aide ?? "") && /Mouvement/.test(aide ?? ""), (aide ?? "").slice(0, 120));
  await capture("D-15-aide.png");
  await edge.click(sel("aide-apropos"));
  await edge.until("!!" + sel("apropos"), 3000);
  await sleep(400);
  await edge.click(`[...${sel("apropos")}.querySelectorAll('[role="tab"]')].find((t) => t.textContent.includes("Conventions"))`);
  const conventions = await edge.until(`${sel("apropos-conventions")}?.textContent`, 3000);
  await edge.click(`[...${sel("apropos")}.querySelectorAll('[role="tab"]')].find((t) => t.textContent.includes("Limites"))`);
  const limitesApropos = await edge.until(`${sel("apropos-limites")}?.querySelectorAll('li').length`, 3000);
  await capture("D-15b-apropos-limites.png");
  // Gestion de projet ; licence et versions : version de package.json, date de construction, ABII et SIREN, auteur, licence Apache 2.0 complète, journal d'Analyse planning.
  await edge.click(`[...${sel("apropos")}.querySelectorAll('[role="tab"]')].find((t) => t.textContent.includes("Gestion de projet"))`);
  const gestion = await edge.until(`${sel("apropos-gestion")}?.textContent`, 3000);
  await capture("D-15c-apropos-gestion.png");
  await edge.click(`[...${sel("apropos")}.querySelectorAll('[role="tab"]')].find((t) => t.textContent.includes("Licence et versions"))`);
  await edge.until("!!" + sel("apropos-licence"), 3000);
  await edge.click(`${sel("apropos-licence")}.querySelector('[data-essai="licence-complete"]')`);
  const texteLicence = await edge.until(`${sel("apropos-licence")}.querySelector('[data-essai="texte-licence"]')?.textContent`, 3000);
  const mentions = await edge.evaluate(`document.querySelector('[role="dialog"]')?.textContent ?? ""`);
  await capture("D-15d-apropos-licence.png");
  const versionAttendue = JSON.parse(await readFile(resolve(import.meta.dirname, "..", "..", "source", "package.json"), "utf8")).version;
  constater("À propos : gestion de projet (horizons, 2MLA, revue, indicateurs) ; version, date de construction, ABII et SIREN, auteur, licence Apache 2.0 complète, journal d'Analyse planning", /Horizons de planification/.test(gestion ?? "") && /S\+1 à S\+3/.test(gestion ?? "") && /PPC/.test(gestion ?? "") && /Pareto des causes/.test(gestion ?? "") && mentions.includes(`Version ${versionAttendue}`) && /construite le \d{2}\/\d{2}\/\d{4}/.test(mentions) && mentions.includes("SIREN 849 614 557") && /Auteur\s*:\s*Jonathan Benabdallah/.test(mentions) && /Apache License\s+Version 2\.0, January 2004/.test(texteLicence ?? "") && mentions.includes(`${versionAttendue} — `) && mentions.includes("Première version d’Analyse planning"), `version ${versionAttendue} ; licence ${texteLicence?.length ?? 0} caractères ; gestion ${gestion?.length ?? 0} caractères`);
  await edge.key("Escape");
  await edge.until("!" + sel("apropos"), 3000);
  constater("SA-138, SA-139 « À propos » depuis l'aide : conventions et règles en clair, limites", /Jours ouvrés/.test(conventions ?? "") && /Clé d'activité/.test(conventions ?? "") && limitesApropos === 4, `${limitesApropos} limites`);
  await edge.key("Escape");
  await sleep(300);

  // Habillage par le bouton : retour au sombre, puis clair sur les plannings.
  await edge.click(sel("habillage"));
  const sombre = !!(await edge.until(`document.documentElement.dataset.habillage === "sombre"`, 4000));
  await sleep(600);
  await aller("plannings");
  await edge.click(sel("habillage"));
  const clair = !!(await edge.until(`document.documentElement.dataset.habillage === "clair"`, 4000));
  await sleep(600);
  constater("A67 habillage basculé par le bouton : sombre, puis clair", sombre && clair);
  await capture("D-16-clair-plannings.png");
  await aller("parametres");
  await capture("D-17-clair-parametres.png");
  // Deux dépôts rapprochés : le second part avant la fin de la lecture du premier ; chacun est lu à son tour, sans se mêler.
  await aller("plannings");
  const n = (await cadre()).versions;
  await deposer(join(jeu, "analyse", "M.xer"));
  await deposer(join(jeu, "analyse", "M-1.xer"), 760, 460);
  await edge.until(`!!${sel("ecran-plannings")} && ${tous("version")}.length === ${n + 2} && ${tous("lecture")}.length === 0`, 30000);
  await sleep(600);
  const rapproches = await edge.evaluate(`${tous("version")}.filter((v) => /M(-1)?\\.xer/.test(v.querySelector('.an-version-nom b').textContent)).map((v) => v.querySelector('.an-version-nom b').textContent + " = " + v.querySelector('.an-version-champs input').value).join(" | ")`);
  constater("SA-42 deux dépôts rapprochés : lus l'un après l'autre, deux versions, chacune avec son fichier et sa date d'état", /M\.xer = 19 novembre 2026/.test(rapproches) && /M-1\.xer = 22 octobre 2026/.test(rapproches), `${n} → ${(await cadre()).versions} versions ; ${rapproches}`);
  constater("aucune limite d'erreur déclenchée dans l'application", !(await edge.evaluate("!!" + sel("limite-erreur"))));

  // Composants communs, sur leur banc (#communs) : grille, fiche d'une tâche, graphiques.
  await edge.goto(pathToFileURL(page).href + "#communs");
  await edge.until("!!" + sel("banc-communs"), 10000);
  await sleep(1200);
  await capture("D-20-communs-clair.png");
  const tuiles = await edge.evaluate(`[...document.querySelectorAll('.tu')].map((t) => t.querySelector('.tu-libelle').textContent + " " + t.dataset.valeur).join(", ")`);
  constater("Tuile : valeurs affichées, non mesuré dit", /Tâches de M 61/.test(tuiles) && /Nouvelles 3/.test(tuiles) && /Supprimées 2/.test(tuiles), tuiles);
  await edge.click(sel("tuile-nouvelles"));
  constater("Tuile cliquable", /nouvelles/.test(await texte(sel("tuile-choisie"))));
  const marques = await edge.evaluate(`({ barres: ${sel("barres")}.querySelectorAll('path').length, couchees: ${sel("barres-couchees")}.querySelectorAll('path').length, lignes: ${sel("courbe")}.querySelectorAll('.gq-ligne').length, points: ${sel("courbe")}.querySelectorAll('.gq-point').length, seuils: document.querySelectorAll('.gq-seuil').length, legendes: document.querySelectorAll('.gq-legende').length })`);
  constater("Barres et Courbe : marques, seuils et légendes tracés", marques.barres === 8 && marques.couchees >= 5 && marques.lignes === 2 && marques.points === 30 && marques.seuils === 2 && marques.legendes === 2, JSON.stringify(marques));
  const zoneCourbe = await edge.center(`${sel("courbe")}.querySelector('svg')`);
  await edge.mouse("mouseMoved", zoneCourbe.x, zoneCourbe.y);
  const bulle = await edge.until(`${sel("courbe")}.querySelector('.gq-bulle')?.textContent`, 3000);
  await capture("D-21-courbe-survol.png");
  constater("Courbe : infobulle et repère au survol", !!bulle && (await edge.evaluate(`!!${sel("courbe")}.querySelector('.gq-repere')`)), bulle ?? "");
  const zoneBarres = await edge.center(`${sel("barres")}.querySelector('svg')`);
  await edge.clickAt(zoneBarres.x - zoneBarres.w / 4, zoneBarres.y);
  const phase = await texte(sel("tuile-choisie"));
  constater("Barres : clic sur une catégorie", /Études|Achats|Travaux|Essais/.test(phase), phase);

  // Grille : 61 tâches, recherche, pastille, tri, ligne cliquée, fiche, lien suivi, Échap.
  const compte = () => texte(`${sel("grille")}.querySelector('[data-essai="grille-compte"]')`);
  const premiereLigne = () => texte(`${sel("grille")}.querySelector('.gr-ligne .gr-cellule:nth-child(3)')`);
  const total = await compte();
  await edge.click(`${sel("grille")}.querySelector('.gr-recherche input')`);
  await edge.fill("fabrication equipements");
  await edge.until(`${sel("grille")}.querySelectorAll('.gr-ligne').length === 1`, 3000);
  const cherche = `${await compte()} : ${await premiereLigne()}`;
  const afficheesRecherche = await texte(sel("grille-affichees"));
  await edge.fill("");
  await edge.click(sel("filtre-critiques"));
  await sleep(300);
  const critiques = await compte();
  await edge.click(sel("filtre-critiques"));
  await edge.click(sel("trier-fin"));
  await edge.click(sel("trier-fin"));
  await sleep(300);
  const derniere = await premiereLigne();
  const afficheesTri = await texte(sel("grille-affichees"));
  constater("Grille onAffichees : lignes affichées rendues dans l'ordre affiché, après recherche puis tri", afficheesRecherche === "Affichées : 1 · Fabrication des équipements" && afficheesTri === `Affichées : 61 · ${derniere}`, `${afficheesRecherche} ; ${afficheesTri}`);
  constater("Grille : compte, recherche sans accents, pastille de filtre, tri décroissant", /61 lignes/.test(total) && /^1 sur 61 lignes : Fabrication des équipements/.test(cherche) && /sur 61 lignes/.test(critiques) && /Essais et réception/.test(derniere), `${total} ; ${cherche} ; critiques ${critiques} ; dernière fin : ${derniere}`);
  await edge.click(`[...${sel("grille")}.querySelectorAll('.gr-ligne')].find((l) => l.textContent.includes("Montage des équipements"))`);
  const fiche = await edge.until(`${sel("fiche-nom")}?.textContent`, 3000);
  await sleep(500);
  const champs = await texte(sel("fiche-champs"));
  await capture("D-22-fiche-tache.png");
  constater("FicheTache : champs de M-1 et de M côte à côte, écart de dates chiffré, liens listés", fiche === "Montage des équipements" && /Septembre 2026/.test(champs) && /Octobre 2026/.test(champs) && /\+\d+\sj/.test(champs) && (await edge.evaluate(`${tous("fiche-lien")}.length`)) >= 3, `${fiche} ; ${champs.slice(0, 160)}`);
  const notesFiche = await texte(sel("fiche-notes"));
  constater("SA-24 FicheTache : notes de la tâche, celles de M-1 et de M quand elles diffèrent", /M-1 · Septembre 2026/.test(notesFiche) && /pont de l'atelier/.test(notesFiche) && /M · Octobre 2026/.test(notesFiche) && /grue mobile/.test(notesFiche), notesFiche.slice(0, 160));
  await edge.click(`${tous("fiche-lien")}.find((l) => l.textContent.includes("Équipements livrés"))`);
  const suivie = await edge.until(`${sel("fiche-nom")}?.textContent === "Équipements livrés"`, 3000);
  await edge.key("Escape");
  const fermee = !!(await edge.until("!" + sel("fiche-tache"), 3000));
  constater("FicheTache : un lien ouvre la fiche de la tâche liée, Échap ferme le tiroir", !!suivie && fermee);

  // 15 000 lignes : la grille n'en monte que quelques dizaines, défile et trie.
  await edge.click(`[...${sel("banc-grille")}.querySelectorAll('[role="radio"]')].find((b) => b.textContent.includes("15 000"))`);
  await edge.until(`/15\\s000 lignes/.test(${sel("grille")}.querySelector('[data-essai="grille-compte"]').textContent)`, 8000);
  const depart = Date.now();
  await edge.click(sel("trier-nom"));
  await edge.until(`${sel("grille")}.querySelector('[data-essai="trier-nom"]').classList.contains("actif")`, 8000);
  const tri = Date.now() - depart;
  await edge.evaluate(`${sel("grille")}.querySelector('.gr-defile').scrollTo({ top: 300000 }); true`);
  await sleep(400);
  const montees = await edge.evaluate(`({ lignes: ${sel("grille")}.querySelectorAll('.gr-ligne').length, rang: Number(${sel("grille")}.querySelector('.gr-ligne').dataset.rang), entete: Math.round(${sel("grille")}.querySelector('.gr-entete').getBoundingClientRect().top - ${sel("grille")}.querySelector('.gr-defile').getBoundingClientRect().top) })`);
  await capture("D-23-grille-15000.png");
  constater("Grille de 15 000 lignes : virtualisée, en-tête collant, tri rapide", montees.lignes < 80 && montees.rang > 8000 && montees.entete === 0 && tri < 3000, `${montees.lignes} lignes montées, rang ${montees.rang}, tri en ${tri} ms`);
  const dejaCsv = await presents();
  await edge.click(`${sel("grille")}.querySelector('[data-essai="grille-export"]')`);
  const csv = await telecharge(".csv", dejaCsv);
  constater("Grille : export CSV des lignes affichées", !!csv && csv.taille > 500000, csv ? `${csv.nom}, ${csv.taille} octets` : "aucun fichier");
  await edge.click(sel("habillage"));
  await edge.until(`document.documentElement.dataset.habillage === "sombre"`, 4000);
  await sleep(700);
  await edge.evaluate(`${sel("banc-communs")}.scrollTo({ top: 0 }); true`);
  await capture("D-24-communs-sombre.png");
  // File des lectures (SA-42), jouée en dernier : le gros planning alourdit l'étude. Retour à l'application, étude d'exemple, écran Plannings.
  await edge.goto(pathToFileURL(page).href);
  await edge.until("!!" + sel("exemple"), 10000);
  await sleep(500);
  await edge.click(sel("exemple"));
  await edge.until("!!" + sel("ecran-synthese"), 10000);
  await sleep(500);
  await aller("plannings");
  // File des lectures : le gros planning, puis aussitôt un petit ; la carte du petit attend (« ouverture ») tant que le gros n'a pas fini sa lecture et ses contrôles.
  await edge.evaluate(`window.fileLectures = []; new MutationObserver(() => { for (const c of document.querySelectorAll('[data-essai="lecture"]')) { const cle = c.querySelector('.as-carte-nom b').textContent + " : " + c.dataset.etape; if (!window.fileLectures.includes(cle)) window.fileLectures.push(cle); } }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-etape"] }); true`);
  const nGros = (await cadre()).versions;
  const nomGros = gros.split(/[\\/]/).pop();
  await deposerVite(gros);
  await deposerVite(join(jeu, "analyse", "M.xml"));
  await edge.until(`${tous("version")}.length === ${nGros + 2} && ${tous("lecture")}.length === 0`, 180000);
  await sleep(600);
  const file = await edge.evaluate("window.fileLectures");
  const rang = (cle) => file.indexOf(cle);
  const attendu = rang("M.xml : ouverture") >= 0 && rang(`${nomGros} : lecture`) >= 0 && rang("M.xml : ouverture") < rang(`${nomGros} : controles`) && rang(`${nomGros} : controles`) < rang("M.xml : lecture");
  constater("SA-42 file des lectures : déposé aussitôt après le gros planning, le petit attend la fin de sa lecture et de ses contrôles, puis se lit ; deux versions ajoutées", attendu, file.join(" → "));
  constater("aucune erreur dans la console", edge.errors.length === 0, edge.errors.join(" | "));
} catch (e) {
  constater("scénario mené au bout", false, e.message);
  await edge.screenshot(join(captures, "D-echec.png")).catch(() => undefined);
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

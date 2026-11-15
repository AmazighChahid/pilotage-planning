// Essais du Gantt d'un chemin : le document fabriqué passe le moteur et la mise en page de Master plan, et la scène porte les barres attendues (R-gantt, A38 à A46, A49) ; réglages posés sur un Gantt fabriqué et report des retouches.
import { describe, expect, it } from "vitest";
import { sceneEnSvg, vueEnExcel } from "../../exports";
import { mesureApprochee, mettreEnPage } from "../../miseEnPage";
import { ajouterObjet, modifierGraphique, modifierLegende, modifierNature } from "../../modele";
import { calculerVue } from "../../moteur";
import { JOUR, type DocumentMP, type Prim, type Scene } from "../../types";
import { CIBLES_EXEMPLE, exempleGantt, PROVISIONS_EXEMPLE } from "./essais/cheminGantt";
import { aM1, CHAMP_ECART_DUREE, CHAMP_ECART_FIN, colorerLignes, commenter, COULEURS_LIGNE, documentGantt, echelleDe, fusionGantt, GRIS_PILOTAGE, lignesDesElements, lireOptions, marquerCritiques, OPTIONS_GANTT, phasesDuGantt, refaireGantt, reglerEchelle, reglerVisionM1, reporter, retenirLignes, ROUGE_PROVISION, toutesLesLignes, type EntreeGantt, type OptionsGantt } from "./gantt";
import { commentaire, phases, visionM1 } from "./phases";

const ex = exempleGantt();
const CIBLE = CIBLES_EXEMPLE[0];
const ENTREE: EntreeGantt = { titre: `Gantt · ${CIBLE.nom}`, taches: ex.cheminDe(CIBLE.cle), m: { planning: ex.m, date: ex.dateM }, m1: { planning: ex.m1, date: ex.dateM1 }, provisions: PROVISIONS_EXEMPLE };
const options = (o: Partial<OptionsGantt> = {}): OptionsGantt => ({ ...OPTIONS_GANTT, niveau: 2, ...o });
const gantt = (o: Partial<OptionsGantt> = {}, entree: EntreeGantt = ENTREE) => documentGantt(entree, options(o));
/** Le document passe le moteur puis la mise en page de Master plan. */
const dessiner = (doc: DocumentMP) => { const vue = calculerVue(doc); return { vue, scene: mettreEnPage(doc, vue, mesureApprochee) }; };

type Groupe = Extract<Prim, { t: "groupe" }>;
type Texte = Extract<Prim, { t: "texte" }>;
const groupes = (s: Scene, role?: string): Groupe[] => s.calques.flatMap((c) => c.prims.filter((p): p is Groupe => p.t === "groupe" && (!role || p.role === role)));
const aplatir = (prims: Prim[]): Prim[] => prims.flatMap((p) => (p.t === "groupe" ? aplatir(p.enfants) : [p]));
const textes = (s: Scene): Texte[] => aplatir(s.calques.flatMap((c) => c.prims)).filter((p): p is Texte => p.t === "texte");
/** Couleurs pleines des rectangles d'un élément dessiné. */
const fonds = (s: Scene, id: string): string[] => aplatir(groupes(s, "item").filter((g) => g.id === id)).flatMap((p) => (p.t === "rect" && p.fond ? [p.fond] : []));
/** Éléments du document par ligne, dans l'ordre des lignes de la scène : nom de la phase et natures. */
const lignesDessinees = (doc: DocumentMP, s: Scene) => [...s.geo.lignes].sort((a, b) => a.y - b.y).map((l) => {
  const ids = Object.keys(s.geo.items).filter((id) => s.geo.items[id].ligne === l.cle).sort((a, b) => s.geo.items[a].x1 - s.geo.items[b].x1);
  const elements = ids.map((id) => doc.graphique.elements.find((e) => e.id === id)!);
  return { nom: elements[0].nom, natures: elements.map((e) => e.nature), cles: elements.flatMap((e) => e.cles), ids };
});

describe("document du Gantt", () => {
  it("R-gantt : un document Master plan — une source (M), M-1 en instantané précédent, un élément par segment, une ligne par phase", () => {
    const doc = gantt();
    expect(doc.sources).toHaveLength(1);
    expect(doc.instantanes.map((i) => i.date)).toEqual([ex.dateM1, ex.dateM]);
    expect(doc.courant).toBe(doc.instantanes[1].id);
    expect(doc.graphique.comparerA).toBe(doc.instantanes[0].id);
    const { vue, scene } = dessiner(doc);
    const lignes = lignesDessinees(doc, scene);
    expect(lignes.map((l) => [l.nom, l.natures.join("+")])).toEqual([["Études", "pilotage+provision"], ["Approvisionnements", "pilotage+provision+pilotage"], ["Travaux", "pilotage+provision"], ["Essais et mise en service", "pilotage"]]);
    expect(vue.items).toHaveLength(8);
    expect(vue.items.every((i) => !i.masque)).toBe(true);
    // Chaque tâche du chemin est liée à un seul élément : le sien.
    expect(lignes.flatMap((l) => l.cles).sort()).toEqual(ENTREE.taches.map((t) => t.cle).sort());
  });

  it("R-gantt : les éléments sont liés aux tâches du planning, chaque barre est à ses dates", () => {
    const doc = gantt();
    const { vue } = dessiner(doc);
    const etudes = phases(ENTREE.taches, 2, PROVISIONS_EXEMPLE)[0];
    const pilotage = vue.items.find((i) => i.segments.some((s) => s.cle === "11"))!;
    expect(pilotage.segments.map((s) => s.cle)).toEqual(etudes.segments[0].taches.map((t) => t.cle));
    expect([pilotage.debut, pilotage.fin]).toEqual([etudes.segments[0].debut, etudes.segments[0].fin]);
  });

  it("A38 : les lignes suivent l'ordre du temps, à tous les niveaux ; le nom de la phase est écrit une fois par ligne", () => {
    for (const niveau of [0, 1, 2, 3, 4] as const) {
      const doc = gantt({ niveau });
      const { scene } = dessiner(doc);
      const attendues = phases(ENTREE.taches, niveau, PROVISIONS_EXEMPLE);
      expect(lignesDessinees(doc, scene).map((l) => l.nom)).toEqual(attendues.map((p) => p.nom));
      for (const nom of new Set(attendues.map((p) => p.nom))) expect(textes(scene).filter((t) => t.texte.startsWith(nom) && !!t.halo || t.texte === nom).length).toBeGreaterThanOrEqual(attendues.filter((p) => p.nom === nom).length);
    }
    expect(dessiner(gantt({ niveau: 0 })).scene.geo.lignes).toHaveLength(31);
    expect(dessiner(gantt({ niveau: 1 })).scene.geo.lignes).toHaveLength(8);
    expect(dessiner(gantt({ niveau: 3 })).scene.geo.lignes).toHaveLength(1);
  });

  it("A38 : un chemin vide donne un document sans élément, que le moteur dessine sans erreur", () => {
    const doc = gantt({}, { ...ENTREE, taches: [] });
    expect(doc.graphique.elements).toEqual([]);
    expect(dessiner(doc).scene.geo.lignes).toEqual([]);
  });

  it("A44 : pilotage en gris, provision en rouge, jalon en losange", () => {
    const doc = gantt({ niveau: 0 });
    const { scene } = dessiner(doc);
    const element = (cle: string) => doc.graphique.elements.find((e) => e.cles.includes(cle))!;
    expect(fonds(scene, element("11").id)).toContain(GRIS_PILOTAGE);
    expect(fonds(scene, element("19").id)).toContain(ROUGE_PROVISION);
    expect(fonds(scene, element("19").id)).not.toContain(GRIS_PILOTAGE);
    expect(element("24").genre).toBe("jalon");
    const jalon = groupes(scene, "jalon").find((g) => g.id === element("24").id)!;
    expect(jalon.enfants.some((p) => p.t === "chemin" && p.symbole === "losange")).toBe(true);
  });

  it("A41 : la date de référence est celle de l'instantané de M, tracée sur la page", () => {
    const { vue, scene } = dessiner(gantt());
    expect(vue.dateEtat).toBe(ex.dateM);
    const x = scene.geo.x0 + ((ex.dateM - scene.geo.t0) / (scene.geo.t1 - scene.geo.t0)) * (scene.geo.x1 - scene.geo.x0);
    const trait = scene.calques.find((c) => c.nom === "liens")!.prims.find((p) => p.t === "ligne" && p.x1 === p.x2);
    expect(trait && trait.t === "ligne" && Math.abs(trait.x1 - x) < 0.01).toBe(true);
  });

  it("A40 : échelle — unités d'après la durée du chemin, ou choisies ; bornes du chemin, ou saisies", () => {
    const auto = gantt();
    expect(auto.graphique.axe.auto).toBe(true);
    expect(echelleDe(auto)).toBe("trimestres");
    const { scene } = dessiner(auto);
    expect(scene.geo.t0).toBeLessThanOrEqual(ENTREE.taches[0].debut);
    expect(scene.geo.t1).toBeGreaterThanOrEqual(ENTREE.taches[ENTREE.taches.length - 1].fin);
    const debut = Date.UTC(2026, 0, 1), fin = Date.UTC(2028, 0, 1);
    const saisie = gantt({ echelle: { unites: ["annee", "mois", null], debut, fin } });
    expect(saisie.graphique.axe.niveaux.map((n) => (n.afficher ? n.unite : null))).toEqual(["annee", "mois", null]);
    expect([dessiner(saisie).scene.geo.t0, dessiner(saisie).scene.geo.t1]).toEqual([debut, fin]);
    expect(echelleDe(reglerEchelle(auto, ["mois", "semaine", "jour"]))).toBe("jours");
    expect(echelleDe(saisie)).toBeNull();
  });

  it("A40 (GG-12) : en-têtes de l'axe — années, semestres, trimestres ; mois, semaines numérotées à l'ISO, jours", () => {
    const longue = textes(dessiner(gantt({ echelle: { unites: ["annee", "semestre", "trimestre"], debut: Date.UTC(2026, 0, 1), fin: Date.UTC(2028, 0, 1) } })).scene).map((t) => t.texte);
    for (const attendu of ["2026", "2027", "S1", "S2", "T1", "T2", "T3", "T4"]) expect(longue).toContain(attendu);
    // 2026 compte 53 semaines ISO : le lundi 28/12/2026 ouvre la S53, le lundi 04/01/2027 la S01.
    const courte = textes(dessiner(gantt({ niveau: 0, echelle: { unites: ["mois", "semaine", "jour"], debut: Date.UTC(2026, 11, 14), fin: Date.UTC(2027, 0, 18) } })).scene).map((t) => t.texte);
    for (const attendu of ["décembre 2026", "janvier 2027", "S51", "S52", "S53", "S01", "S02"]) expect(courte).toContain(attendu);
    expect(courte).not.toContain("S54");
  });

  it("A43 (GP-59) : vision M-1 — un jalon glissé garde son losange précédent, en pointillés, à sa date de M-1", () => {
    const doc = gantt({ niveau: 0, visionM1: true });
    const { scene } = dessiner(doc);
    const glisses = ENTREE.taches.filter((t) => t.jalon && t.m1 && t.m1.fin !== t.fin);
    expect(glisses.length).toBeGreaterThan(0);
    const x = (t: number) => scene.geo.x0 + ((t - scene.geo.t0) / (scene.geo.t1 - scene.geo.t0)) * (scene.geo.x1 - scene.geo.x0);
    for (const t of glisses) {
      const element = doc.graphique.elements.find((e) => e.cles.includes(t.cle))!;
      const groupe = groupes(scene, "jalon").find((g) => g.id === element.id)!;
      const fantome = groupe.enfants.find((p): p is Extract<Prim, { t: "chemin" }> => p.t === "chemin" && p.tirets === "3 2" && p.fond === "none");
      expect(fantome?.symbole).toBe("losange");
      expect(Math.abs(fantome!.boite!.x + fantome!.boite!.l / 2 - x(t.m1!.fin))).toBeLessThan(0.5);
    }
    // Un jalon resté à sa date n'a pas de losange précédent.
    const fixe = ENTREE.taches.find((t) => t.jalon && t.m1 && t.m1.fin === t.fin);
    if (fixe) expect(groupes(scene, "jalon").find((g) => g.id === doc.graphique.elements.find((e) => e.cles.includes(fixe.cle))!.id)!.enfants.some((p) => p.t === "chemin" && p.tirets === "3 2")).toBe(false);
  });

  it("A43 : vision M-1 — position précédente par l'instantané précédent, écarts de fin et de durée par phase en colonnes", () => {
    const doc = gantt({ visionM1: true });
    const { vue, scene } = dessiner(doc);
    expect(doc.graphique.afficher.glissements).toBe(true);
    expect(vue.items.every((i) => i.precedent !== null)).toBe(true);
    // Position précédente : un cadre en pointillés derrière chaque barre glissée.
    expect(aplatir(groupes(scene, "item")).filter((p) => p.t === "rect" && p.tirets === "3 2").length).toBeGreaterThanOrEqual(6);
    expect(doc.graphique.colonnes.map((c) => c.champ)).toEqual([CHAMP_ECART_FIN, CHAMP_ECART_DUREE]);
    // Études : l'avant-projet sommaire a pris 8 jours ouvrés de plus que dans M-1, de fin comme de durée.
    const etudes = visionM1(phases(ENTREE.taches, 2, PROVISIONS_EXEMPLE)[0])!;
    expect([etudes.ecartFin, etudes.ecartDuree]).toEqual([12, 12]);
    expect(textes(scene).filter((t) => t.texte === "+12 j")).toHaveLength(2);
    // L'écart par élément du moteur est éteint : les écarts se lisent par phase.
    expect(textes(scene).filter((t) => !!t.halo && /^[+−]\d+ j$/.test(t.texte))).toEqual([]);
    expect(doc.graphique.afficher.ecarts).toBe(false);
  });

  it("A43 : phase absente de M-1 ; sans M-1, ni instantané précédent ni vision", () => {
    const { scene } = dessiner(gantt({ niveau: 0, visionM1: true }));
    expect(textes(scene).filter((t) => t.texte === "absente de M-1")).toHaveLength(1);
    const seul = gantt({ visionM1: true }, { ...ENTREE, m1: null });
    expect(seul.instantanes).toHaveLength(1);
    expect(aM1(seul)).toBe(false);
    expect(seul.graphique.afficher.glissements).toBe(false);
    expect(seul.graphique.colonnes).toEqual([]);
    expect(dessiner(seul).vue.items.every((i) => i.precedent === null)).toBe(true);
  });

  it("A43 : la vision M-1 s'affiche et s'efface sur un Gantt fabriqué, écarts de fin et de durée au choix", () => {
    const doc = gantt();
    const avec = reglerVisionM1(doc, { visionM1: true, ecartsFin: false, ecartsDuree: true });
    expect(avec.graphique.afficher.glissements).toBe(true);
    expect(avec.graphique.colonnes.map((c) => c.champ)).toEqual([CHAMP_ECART_DUREE]);
    expect(lireOptions(avec)).toMatchObject({ visionM1: true, ecartsFin: false, ecartsDuree: true });
    const sans = reglerVisionM1(avec, { visionM1: false, ecartsFin: true, ecartsDuree: true });
    expect(sans.graphique.afficher.glissements).toBe(false);
    expect(sans.graphique.colonnes).toEqual([]);
  });

  it("R-pilotage : en vue pilotage, une barre par phase, sans provision, aux dates avancées ; M-1 se lit dans la même vue", () => {
    const doc = gantt({ pilotage: true, visionM1: true });
    const { vue, scene } = dessiner(doc);
    const attendues = phasesDuGantt(ENTREE.taches, { niveau: 2, pilotage: true }, PROVISIONS_EXEMPLE);
    const lignes = lignesDessinees(doc, scene);
    expect(lignes.map((l) => l.natures.join("+"))).toEqual(["pilotage", "pilotage", "pilotage", "pilotage"]);
    expect(lignes.map((l) => vue.items.find((i) => i.id === l.ids[0])!.debut)).toEqual(attendues.map((p) => p.debut));
    expect(doc.graphique.elements.flatMap((e) => e.cles).some((c) => PROVISIONS_EXEMPLE.includes(c))).toBe(false);
    // La cible finit plus tôt de toutes les provisions du chemin : 10 + 15 + 15 jours ouvrés, soit 56 jours de calendrier.
    const fin = Math.max(...vue.items.map((i) => i.fin));
    expect((ENTREE.taches[ENTREE.taches.length - 1].fin - fin) / JOUR).toBe(56);
    expect(vue.items.every((i) => i.precedent !== null)).toBe(true);
    expect(doc.graphique.titre.sousTitre).toContain("vue pilotage");
  });

  it("R-pilotage : au détail, une provision se réduit à un losange", () => {
    const doc = gantt({ niveau: 0, pilotage: true });
    expect(doc.graphique.elements.find((e) => e.cles.includes("19"))!.genre).toBe("jalon");
    expect(dessiner(doc).scene.geo.lignes).toHaveLength(31);
  });

  it("A42 : bandeau « Planning au … » en sous-titre : pilotage, provision, reste à faire, durée totale", () => {
    const sousTitre = gantt().graphique.titre.sousTitre;
    expect(sousTitre).toMatch(/^Planning au \d{2}\/\d{2}\/2026 · pilotage 348 j ouvrés · provision 40 j ouvrés · reste [\d,]+ mois, dont \d+ % de provision · durée totale [\d,]+ mois$/);
  });
});

describe("couleurs, chemin critique, légende, commentaires", () => {
  it("A44 : couleur par ligne — les neuf couleurs du classeur ; les provisions restent rouges", () => {
    expect(COULEURS_LIGNE).toEqual(["#FF7C80", "#70CEF0", "#25CD59", "#D5D5D5", "#FF9900", "#47D8D5", "#A6C280", "#BE8DEF", "#537953"]);
    const doc = gantt({ couleurs: { "Travaux#1": 3 } });
    const { vue, scene } = dessiner(doc);
    const travaux = lignesDessinees(doc, scene)[2];
    expect(travaux.natures).toEqual(["ligne3", "provision"]);
    expect(travaux.ids.map((id) => vue.items.find((i) => i.id === id)!.style.couleur)).toEqual([COULEURS_LIGNE[2], ROUGE_PROVISION]);
  });

  it("A44 : une ligne se colore et se décolore sur un Gantt fabriqué", () => {
    const doc = gantt();
    const { scene } = dessiner(doc);
    const ligne = lignesDesElements(doc, [lignesDessinees(doc, scene)[1].ids[0]]);
    const colore = colorerLignes(doc, ligne, 9);
    expect(lignesDessinees(colore, dessiner(colore).scene)[1].natures).toEqual(["ligne9", "provision", "ligne9"]);
    expect(lireOptions(colore).couleurs).toEqual({ "Approvisionnements#1": 9 });
    expect(lireOptions(colorerLignes(colore, ligne, null)).couleurs).toEqual({});
    expect(toutesLesLignes(doc)).toHaveLength(4);
  });

  it("A44 : trait du chemin critique sur les lignes marquées", () => {
    const doc = gantt({ critiques: ["Études#1"] });
    const { vue, scene } = dessiner(doc);
    expect(doc.graphique.afficher.critique).toBe(true);
    expect(vue.items.filter((i) => i.critique).map((i) => i.nom)).toEqual(["Études", "Études"]);
    expect(aplatir(groupes(scene, "item")).filter((p) => p.t === "rect" && p.trait === "#F26B43").length).toBeGreaterThanOrEqual(2);
    // Marquer une autre ligne, puis tout démarquer : le trait s'éteint avec la dernière ligne.
    const lignes = toutesLesLignes(doc);
    const deux = marquerCritiques(doc, [lignes[2]], true);
    expect(lireOptions(deux).critiques.sort()).toEqual(["Travaux#1", "Études#1"]);
    const aucun = marquerCritiques(deux, lignes, false);
    expect(lireOptions(aucun).critiques).toEqual([]);
    expect(aucun.graphique.afficher.critique).toBe(false);
    // Le planning de l'étude n'est pas touché.
    expect(ex.m.taches.some((t) => t.champs.critique !== undefined)).toBe(false);
  });

  it("A45 : légende — couleurs nommées, provisions, chemin critique, M-1, date de référence", () => {
    const { scene } = dessiner(gantt({ visionM1: true, critiques: ["Études#1"], couleurs: { "Travaux#1": 2 } }));
    const entrees = groupes(scene, "legende").map((g) => aplatir([g]).find((p): p is Texte => p.t === "texte")!.texte);
    expect(entrees).toEqual(expect.arrayContaining(["Pilotage", "Couleur 2", "Provisions", "Chemin critique", "Planification précédente (M-1)", "Date de référence"]));
    expect(groupes(dessiner(gantt({ legende: false })).scene, "legende")).toEqual([]);
  });

  it("A46 : commentaires de phase en encadrés rattachés à leur ligne, posés et retirés", () => {
    const doc = gantt({ commentaires: true });
    const attendues = phases(ENTREE.taches, 2, PROVISIONS_EXEMPLE);
    expect(doc.graphique.objets.map((o) => [o.id, o.type, o.texte])).toEqual(attendues.map((p) => [`com:${p.cle}`, "encadre", commentaire(p)]));
    const { scene } = dessiner(doc);
    const encadres = groupes(scene, "objet");
    expect(encadres).toHaveLength(4);
    expect(lireOptions(doc).commentaires).toBe(true);
    // Chaque encadré tient dans sa ligne, sous la barre, et dans la page : il ne couvre ni la ligne suivante ni le bord droit.
    const lignes = [...scene.geo.lignes].sort((a, b) => a.y - b.y);
    encadres.forEach((e, i) => {
      expect(e.boite.y).toBeGreaterThan(lignes[i].y);
      expect(e.boite.y + e.boite.h).toBeLessThanOrEqual(lignes[i].y + lignes[i].h + 1);
      expect(e.boite.x + e.boite.l).toBeLessThanOrEqual(scene.geo.x1 + 8);
    });
    const sans = commenter(doc, null);
    expect(sans.graphique.objets).toEqual([]);
    expect(sans.graphique.hauteurLigne).toBe(gantt().graphique.hauteurLigne);
    expect(commenter(sans, attendues).graphique).toEqual(doc.graphique);
    // Au détail, un commentaire d'une ligne : les lignes restent basses.
    expect(gantt({ niveau: 0, commentaires: true }).graphique.hauteurLigne).toBeLessThan(50);
  });

  it("A50 : la scène du Gantt passe les exports de Master plan (SVG, Excel)", async () => {
    const doc = gantt({ visionM1: true });
    const { vue, scene } = dessiner(doc);
    const svg = sceneEnSvg(scene);
    expect(svg).toContain("Approvisionnements");
    expect(svg).toContain(ROUGE_PROVISION);
    expect((await vueEnExcel(doc, vue)).size).toBeGreaterThan(2000);
  });
});

describe("fusion", () => {
  const chemins = CIBLES_EXEMPLE.map((c) => ({ cible: c.cle, nom: c.nom, taches: ex.cheminDe(c.cle) }));
  const entree = { titre: "Gantt fusionné", chemins, m: ENTREE.m, m1: ENTREE.m1, provisions: PROVISIONS_EXEMPLE };
  // Au niveau 1 : le chemin de l'autorisation (53) passe avant le génie civil qu'elle ouvre, celui des équipements secondaires (62) avant le montage, la communication (72), sans lien, à la suite.
  const FUSION = ["Avant-projet", "Projet détaillé", "Consultations", "Fabrication", "Réglementaire", "Génie civil", "Équipements secondaires", "Montage", "Essais", "Mise en service", "Communication"];

  it("A49 : les phases d'un chemin prédécesseur s'insèrent avant la phase qui en dépend ; un chemin sans lien est gardé à la suite", () => {
    const { doc, isoles } = fusionGantt(entree, options({ niveau: 1 }));
    const { scene } = dessiner(doc);
    const lignes = lignesDessinees(doc, scene);
    expect(lignes.map((l) => l.nom)).toEqual(FUSION);
    expect(lignes[4].cles).toEqual(["51", "52", "53"]);
    expect(lignes[6].cles).toEqual(["61", "62"]);
    expect(isoles.map((c) => c.cible)).toEqual(["72"]);
  });

  it("A49 : une tâche commune à plusieurs chemins n'est dessinée qu'une fois", () => {
    const { doc } = fusionGantt(entree, options());
    const cles = doc.graphique.elements.flatMap((e) => e.cles);
    expect(new Set(cles).size).toBe(cles.length);
    expect(cles).toHaveLength(31 + 3 + 2 + 2);
    // Un chemin tout entier contenu dans un autre n'ajoute aucune ligne, et n'est pas dit sans lien.
    const prefixe = { cible: "29", nom: "Transport sur site", taches: ex.cheminDe("29") };
    const r = fusionGantt({ ...entree, chemins: [chemins[0], prefixe] }, options());
    expect(dessiner(r.doc).scene.geo.lignes).toHaveLength(4);
    expect(r.isoles).toEqual([]);
  });

  it("A49 : chaque chemin d'origine a sa couleur, nommée de son nom dans la légende", () => {
    const { doc } = fusionGantt(entree, options());
    const natureDe = (cle: string) => doc.graphique.elements.find((e) => e.cles.includes(cle))!.nature;
    expect(["11", "51", "61", "71"].map(natureDe)).toEqual(["ligne1", "ligne2", "ligne3", "ligne4"]);
    expect(natureDe("27")).toBe("provision");
    expect(doc.graphique.natures.filter((n) => /^ligne[1-4]$/.test(n.id)).map((n) => n.nom)).toEqual(CIBLES_EXEMPLE.map((c) => c.nom));
    const entrees = groupes(dessiner(doc).scene, "legende").map((g) => aplatir([g]).find((p): p is Texte => p.t === "texte")!.texte);
    expect(entrees).toEqual(expect.arrayContaining(CIBLES_EXEMPLE.map((c) => c.nom)));
  });

  it("A49 : l'ordre donné ne change pas le résultat ; un seul chemin donne son Gantt", () => {
    const inverse = fusionGantt({ ...entree, chemins: [...chemins].reverse() }, options({ niveau: 1 }));
    expect(lignesDessinees(inverse.doc, dessiner(inverse.doc).scene).map((l) => l.nom)).toEqual(FUSION);
    const seul = fusionGantt({ ...entree, chemins: [chemins[0]] }, options());
    expect(dessiner(seul.doc).scene.geo.lignes).toHaveLength(4);
  });
});

describe("report des retouches", () => {
  it("A51 : un Gantt refabriqué garde les réglages changés à la main, les couleurs de ligne, les objets posés sur la page", () => {
    const fabrique = gantt();
    const lignes = toutesLesLignes(fabrique);
    let retouche = modifierGraphique(fabrique, { page: { ...fabrique.graphique.page, format: "16:9" } });
    retouche = modifierLegende(retouche, { position: "droite" });
    retouche = modifierNature(retouche, "ligne4", { nom: "Lot 4" });
    retouche = reglerVisionM1(retouche, { visionM1: true, ecartsFin: true, ecartsDuree: false });
    retouche = colorerLignes(retouche, [lignes[0]], 4);
    retouche = marquerCritiques(retouche, [lignes[3]], true);
    retouche = commenter(retouche, phases(ENTREE.taches, 2, PROVISIONS_EXEMPLE));
    retouche = ajouterObjet(retouche, { type: "texte", ancre: { type: "page", x: 40, y: 12 }, l: 160, h: 26, texte: "Note posée à la main", styleTexte: { police: "Arial", taille: 10, gras: false, italique: false, couleur: "#3F3F3F", alignement: "gauche" }, fond: null, contour: null, epaisseur: 1, tirets: false, opacite: 1, image: null, instantane: null });
    // Une provision de moins : la ligne Études n'a plus qu'un segment.
    const suite = refaireGantt({ ...ENTREE, provisions: ["27", "38"] }, options(), { fabrique, retouche });
    const g = suite.doc.graphique;
    expect(g.page.format).toBe("16:9");
    expect(g.legende.position).toBe("droite");
    expect(g.natures.find((n) => n.id === "ligne4")!.nom).toBe("Lot 4");
    expect(g.afficher.glissements).toBe(true);
    expect(g.colonnes.map((c) => c.champ)).toEqual([CHAMP_ECART_FIN]);
    expect(g.objets.map((o) => o.texte)).toContain("Note posée à la main");
    expect(g.objets.filter((o) => o.id.startsWith("com:"))).toHaveLength(4);
    expect(lireOptions(suite.doc)).toMatchObject({ couleurs: { "Études#1": 4 }, critiques: ["Essais et mise en service#1"], commentaires: true });
    const { scene } = dessiner(suite.doc);
    expect(lignesDessinees(suite.doc, scene)[0].natures).toEqual(["ligne4"]);
    // Le bandeau, lui, est recalculé : il n'a pas été touché à la main.
    expect(g.titre.sousTitre).toContain("provision 30 j ouvrés");
    // Le Gantt tel que fabriqué sert de base au report suivant : il ne porte pas les objets posés à la main.
    expect(suite.fabrique.graphique.objets.map((o) => o.texte)).not.toContain("Note posée à la main");
  });

  it("A51 : une couleur de ligne survit à un aller et retour de niveau ; retirée à son niveau, elle ne revient pas", () => {
    const fabrique2 = gantt();
    const ligne = toutesLesLignes(fabrique2)[1];
    const colore = colorerLignes(fabrique2, [ligne], 3);
    const phase = Object.keys(lireOptions(colore).couleurs)[0];
    let retenues = retenirLignes({ couleurs: {}, critiques: [] }, colore);
    const niveau1 = refaireGantt(ENTREE, options({ niveau: 1, ...retenues }), { fabrique: fabrique2, retouche: colore });
    expect(lireOptions(niveau1.doc).couleurs[phase]).toBeUndefined();
    retenues = retenirLignes(retenues, niveau1.doc);
    const retour = refaireGantt(ENTREE, options({ niveau: 2, ...retenues }), { fabrique: niveau1.fabrique, retouche: niveau1.doc });
    expect(lireOptions(retour.doc).couleurs).toEqual({ [phase]: 3 });
    // Décolorée au niveau 2 puis aller et retour : elle reste grise.
    const decolore = colorerLignes(retour.doc, [ligne], null);
    retenues = retenirLignes(retenues, decolore);
    const encore1 = refaireGantt(ENTREE, options({ niveau: 1, ...retenues }), { fabrique: retour.fabrique, retouche: decolore });
    retenues = retenirLignes(retenues, encore1.doc);
    expect(lireOptions(refaireGantt(ENTREE, options({ niveau: 2, ...retenues }), { fabrique: encore1.fabrique, retouche: encore1.doc }).doc).couleurs).toEqual({});
  });

  it("A51 : sans retouche, refabriquer rend le Gantt fabriqué", () => {
    const fabrique = gantt();
    const nouveau = gantt({ niveau: 1 });
    expect(reporter(fabrique, fabrique, nouveau).graphique).toEqual(nouveau.graphique);
  });
});

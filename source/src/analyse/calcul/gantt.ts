// Gantt d'un chemin (R-gantt) : le document Master plan que le moteur dessine — une source (le planning M), M-1 en instantané précédent, un élément par segment, une ligne par phase ; fusion de plusieurs chemins liés ; réglages d'affichage posés sur un Gantt fabriqué, et leur report quand il est refabriqué.
import { produce } from "immer";
import { ajouterJours, ajouterObjet, ajouterSource, changerNature, creerDocument, creerPhase, debutMois, formater, GABARITS, indexer, lier, mettreAJour, modifierGraphique, planningDe, retoucher } from "../../modele";
import { JOUR, type ChampSource, type ColonneTexte, type DocumentMP, type Element, type Graphique, type Instant, type Nature, type NiveauAxe, type Objet, type PlanningLu, type Retouches, type Selection, type UniteAxe, type Valeur } from "../../types";
import { chiffrer, commentaire, enPilotage, phases, visionM1, type Chiffrage, type Niveau, type Phase, type TacheDuChemin, type VisionM1 } from "./phases";

// ─────────────────────────────────────────────────────────────── Entrées et options

/** Un planning et sa date de référence (« Planning au … ») : sa date d'état. */
export interface VersionGantt { planning: PlanningLu; date: Instant }

export interface EntreeGantt {
  /** Titre de la page : le nom de la cible. */
  titre: string;
  /** Chemin de la cible, de son origine à la cible. */
  taches: TacheDuChemin[];
  m: VersionGantt;
  m1: VersionGantt | null;
  /** Clés des tâches marquées provision. */
  provisions: string[];
}

/** Échelle de temps : unités des trois niveaux de l'axe, du plus large au plus fin (null : niveau non affiché) ; bornes saisies, ou null pour celles du chemin. */
export interface EchelleGantt { unites: [UniteAxe | null, UniteAxe | null, UniteAxe | null]; debut: Instant | null; fin: Instant | null }

export interface OptionsGantt {
  niveau: Niveau;
  /** Vue pilotage : barres sans provisions (R-pilotage). */
  pilotage: boolean;
  /** Vision M-1 : position précédente des barres et des jalons ; ses écarts par phase, en colonnes. */
  visionM1: boolean;
  ecartsFin: boolean;
  ecartsDuree: boolean;
  /** null : unités choisies d'après la durée du chemin, bornes du chemin. */
  echelle: EchelleGantt | null;
  commentaires: boolean;
  legende: boolean;
  /** Couleur de ligne, de 1 à 9, par clé de phase ; sans couleur, le gris du pilotage. */
  couleurs: Record<string, number>;
  /** Clés des phases tracées en chemin critique. */
  critiques: string[];
}
export const OPTIONS_GANTT: OptionsGantt = { niveau: 1, pilotage: false, visionM1: false, ecartsFin: true, ecartsDuree: true, echelle: null, commentaires: false, legende: true, couleurs: {}, critiques: [] };

/** Couleurs du classeur, reprises en RVB : pilotage (132, 151, 176), provision (255, 0, 0), jalon (204, 132, 0), et les neuf couleurs de ligne AP1 à AP9. */
export const GRIS_PILOTAGE = "#8497B0";
export const ROUGE_PROVISION = "#FF0000";
export const ORANGE_JALON = "#CC8400";
export const COULEURS_LIGNE = ["#FF7C80", "#70CEF0", "#25CD59", "#D5D5D5", "#FF9900", "#47D8D5", "#A6C280", "#BE8DEF", "#537953"];

/** Échelles proposées ; la première qui convient à la durée du chemin est celle d'un Gantt neuf. */
export const ECHELLES: { id: string; nom: string; unites: EchelleGantt["unites"]; /** Durée du chemin, en jours, à partir de laquelle l'échelle convient. */ depuis: number }[] = [
  { id: "semestres", nom: "Années, semestres, trimestres", unites: ["annee", "semestre", "trimestre"], depuis: 1100 },
  { id: "trimestres", nom: "Années, trimestres, mois", unites: ["annee", "trimestre", "mois"], depuis: 240 },
  { id: "mois", nom: "Années, mois, semaines", unites: ["annee", "mois", "semaine"], depuis: 75 },
  { id: "jours", nom: "Mois, semaines, jours", unites: ["mois", "semaine", "jour"], depuis: 0 },
];

const GABARIT = "Gantt simple";
const SOURCE = "s1";
const SELECTION: Selection = { mode: "manuelle", champ: null, niveau: null, filtre: null, jalons: false };
const NATURE_PILOTAGE = "pilotage", NATURE_PROVISION = "provision";
const natureLigne = (couleur: number) => `ligne${couleur}`;
/** Champs calculés que le Gantt ajoute aux tâches de son planning : écarts de la phase depuis M-1, écrits en texte. */
export const CHAMP_ECART_FIN = "gantt:ecartFin";
export const CHAMP_ECART_DUREE = "gantt:ecartDuree";
const CHAMPS_ECARTS: ChampSource[] = [{ id: CHAMP_ECART_FIN, titre: "Écart de fin", type: "texte" }, { id: CHAMP_ECART_DUREE, titre: "Écart de durée", type: "texte" }];
const COLONNE_FIN: ColonneTexte = { champ: CHAMP_ECART_FIN, titre: "Écart de fin", largeur: 84 };
const COLONNE_DUREE: ColonneTexte = { champ: CHAMP_ECART_DUREE, titre: "Écart de durée", largeur: 92 };
// Identifiant des encadrés de commentaire que le Gantt pose : « com: » puis la clé de la phase.
const COMMENTAIRE = "com:";
const INSECABLE = " ";
// Hauteur d'une ligne du Gantt ; largeur et corps des encadrés de commentaire, en px de page.
const HAUTEUR_LIGNE = 22, LARGEUR_COMMENTAIRE = 270, CORPS_COMMENTAIRE = 9;

// ─────────────────────────────────────────────────────────────── Phases dessinées

// Une ligne du Gantt : sa phase, sa couleur de 1 à 9 (null : gris du pilotage), son trait de chemin critique.
interface Ligne { phase: Phase; couleur: number | null; critique: boolean }

// Chemin tel que la vue le date : en vue pilotage, redaté sans ses provisions.
const vue = (taches: TacheDuChemin[], options: Pick<OptionsGantt, "niveau" | "pilotage">, provisions: string[]): TacheDuChemin[] => (options.pilotage ? enPilotage(taches, options.niveau, provisions) : taches);

// Phases de tâches déjà datées par la vue ; en vue pilotage, une provision réduite à un instant ne se dessine pas : seule une phase qui n'a qu'elles les garde, en jalon.
function lignesDe(taches: TacheDuChemin[], options: Pick<OptionsGantt, "niveau" | "pilotage">, provisions: string[]): Phase[] {
  if (!options.pilotage) return phases(taches, options.niveau, provisions);
  const marquees = new Set(provisions);
  return phases(taches, options.niveau, []).map((p) => {
    const restent = p.taches.filter((t) => !marquees.has(t.cle));
    return restent.length && !p.jalon ? { ...p, segments: [{ ...p.segments[0], taches: restent }] } : p;
  });
}

/** Phases que le Gantt dessine pour un chemin : celles du niveau choisi, ou leur vue pilotage. */
export function phasesDuGantt(taches: TacheDuChemin[], options: Pick<OptionsGantt, "niveau" | "pilotage">, provisions: string[]): Phase[] {
  return lignesDe(vue(taches, options, provisions), options, provisions);
}

// ─────────────────────────────────────────────────────────────── Textes

const nombre = (n: number, decimales = 0): string => n.toFixed(decimales).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, INSECABLE);
const enMois = (jours: number): string => `${nombre(jours / (365 / 12), 1)}${INSECABLE}mois`;
const ecart = (jours: number): string => `${jours > 0 ? "+" : jours < 0 ? "−" : ""}${Math.abs(jours)}${INSECABLE}j`;

/** Bandeau « Planning au … » : pilotage et provision en jours ouvrés, reste à faire et part de provision, durée totale. */
export function bandeau(c: Chiffrage, reference: Instant, pilotage: boolean): string {
  const parts = [`Planning au ${formater(reference, "JJ/MM/AAAA")}`, `pilotage ${nombre(c.pilotage)}${INSECABLE}j ouvrés`, `provision ${nombre(c.provision)}${INSECABLE}j ouvrés`];
  if (c.reste !== null) parts.push(`reste ${enMois(c.reste)}${c.partProvision === null ? "" : `, dont ${Math.round(c.partProvision)}${INSECABLE}% de provision`}`);
  parts.push(`durée totale ${enMois(c.duree)}`);
  if (pilotage) parts.push("vue pilotage, sans les provisions");
  return parts.join(" · ");
}

// Écarts d'une phase depuis M-1, tels que les colonnes les écrivent.
const ecartsDe = (v: VisionM1 | null): Record<string, Valeur> => (v ? { [CHAMP_ECART_FIN]: ecart(v.ecartFin), [CHAMP_ECART_DUREE]: ecart(v.ecartDuree) } : { [CHAMP_ECART_FIN]: "absente de M-1", [CHAMP_ECART_DUREE]: "—" });

// ─────────────────────────────────────────────────────────────── Réglages du graphique

// Libellé de chaque unité de l'axe ; en premier niveau, le mois dit son année.
const FORMATS: Record<UniteAxe, string> = { annee: "AAAA", semestre: "S", trimestre: "T", mois: "MMM", semaine: "SEM", jour: "J" };
const niveauxAxe = (unites: EchelleGantt["unites"]): Graphique["axe"]["niveaux"] => unites.map((unite, k): NiveauAxe => (unite === null ? { afficher: false, unite: "mois", format: FORMATS.mois } : { afficher: true, unite, format: k === 0 && unite === "mois" ? "MMMM AAAA" : FORMATS[unite] })) as Graphique["axe"]["niveaux"];

// Natures du Gantt : elles donnent leur couleur aux barres et leur nom à la légende.
function natures(noms: Record<number, string>): Nature[] {
  return [{ id: NATURE_PILOTAGE, nom: "Pilotage", couleur: GRIS_PILOTAGE }, ...COULEURS_LIGNE.map((couleur, i) => ({ id: natureLigne(i + 1), nom: noms[i + 1] ?? `Couleur ${i + 1}`, couleur })), { id: NATURE_PROVISION, nom: "Provisions", couleur: ROUGE_PROVISION }];
}

const colonnesEcarts = (o: Pick<OptionsGantt, "visionM1" | "ecartsFin" | "ecartsDuree">): ColonneTexte[] => (o.visionM1 ? [...(o.ecartsFin ? [COLONNE_FIN] : []), ...(o.ecartsDuree ? [COLONNE_DUREE] : [])] : []);

// Tout ce que le Gantt règle sur le graphique du gabarit.
function reglages(g: Graphique, page: Page, options: OptionsGantt): Partial<Graphique> {
  const taches = page.lignes.flatMap((l) => l.phase.taches);
  const duree = taches.length ? (Math.max(...taches.map((t) => t.fin)) - Math.min(...taches.map((t) => t.debut))) / JOUR : 0;
  const echelle = options.echelle ?? { unites: ECHELLES.find((e) => duree >= e.depuis)!.unites, debut: null, fin: null };
  const visionM1 = options.visionM1 && page.m1 !== null;
  return {
    page: { ...g.page, largeur: 1280 },
    titre: { afficher: true, texte: page.titre, sousTitre: page.sousTitre, chiffres: false },
    axe: { ...g.axe, auto: echelle.debut === null && echelle.fin === null, debut: echelle.debut, fin: echelle.fin, niveaux: niveauxAxe(echelle.unites), weekends: echelle.unites.includes("jour") },
    hauteurLigne: HAUTEUR_LIGNE,
    barre: { ...g.barre, couleur: GRIS_PILOTAGE, forme: "rectangle", hauteur: 12, gras: true },
    jalon: { ...g.jalon, couleur: ORANGE_JALON, symbole: "losange", tailleSymbole: 12 },
    couleurPar: "nature",
    natures: natures(page.noms),
    // Les lignes se suivent dans l'ordre de leur clé, qui commence par leur rang.
    tri: { champ: "ligne", sens: "croissant" },
    colonnes: colonnesEcarts({ ...options, visionM1 }),
    afficher: { ...g.afficher, avancement: false, dates: "aucune", datesJalons: true, dateEtat: true, liens: false, legende: options.legende, glissements: visionM1, ecarts: false, critique: page.lignes.some((l) => l.critique) },
    legende: { position: "bas", titre: "", textes: { "auto:etat": "Date de référence", "auto:glissement": "Planification précédente (M-1)", "auto:critique": "Chemin critique" }, masquees: [] },
  };
}

// ─────────────────────────────────────────────────────────────── Fabrication

// Ce qu'une page de Gantt dessine : ses lignes dans l'ordre, ses deux plannings, le nom donné à chaque couleur de ligne.
interface Page { titre: string; sousTitre: string; lignes: Ligne[]; m: VersionGantt; m1: VersionGantt | null; noms: Record<number, string> }

const cleLigne = (rang: number, phase: string): string => `${String(rang + 1).padStart(3, "0")} ${phase}`;
/** Clé de la phase d'une ligne du Gantt ; null pour une ligne que le Gantt n'a pas posée. */
export const phaseDeLigne = (ligne: string | undefined): string | null => /^\d+ (.*)$/s.exec(ligne ?? "")?.[1] ?? null;

// Planning tel que le document le garde : les seules tâches du Gantt, aux dates de la vue, avec leurs champs calculés ; le planning d'origine reste intact. Garder tout le planning ferait peser chaque Gantt gardé autant que deux versions (14 Mo pour 15 000 tâches).
function preparer(planning: PlanningLu, dates: Map<string, { debut: Instant; fin: Instant }>, champs: Map<string, Record<string, Valeur>>, declares: ChampSource[]): PlanningLu {
  const taches = planning.taches.flatMap((t) => {
    const d = dates.get(t.cle), c = champs.get(t.cle);
    return d || c ? [{ ...t, ...(d ? { debut: d.debut, fin: d.fin } : {}), champs: { ...t.champs, ...c } }] : [];
  });
  return { ...planning, taches, champs: [...planning.champs.filter((c) => !declares.some((d) => d.id === c.id)), ...declares] };
}

// Élément lié à ses tâches, avec sa nature et ses retouches ; son identifiant est celui du dernier élément du document rendu.
function poser(doc: DocumentMP, nom: string, genre: Element["genre"], taches: TacheDuChemin[], nature: string | null, retouches: Retouches): DocumentMP {
  const cree = creerPhase(doc, SOURCE, nom, genre);
  const id = cree.graphique.elements[cree.graphique.elements.length - 1].id;
  return retoucher(changerNature(taches.reduce((d, t) => lier(d, id, t.cle), cree), id, nature), id, retouches);
}

// Document d'une page de Gantt : gabarit, plannings (M-1 d'abord, en instantané précédent), réglages, une ligne par phase, un élément par segment.
function fabriquer(page: Page, options: OptionsGantt): DocumentMP {
  const gabarit = GABARITS.find((g) => g.nom === GABARIT);
  if (!gabarit) throw new Error(`Gantt d'un chemin : le gabarit « ${GABARIT} » manque aux gabarits de Master plan (${GABARITS.map((g) => g.nom).join(", ")}).`);
  const taches = page.lignes.flatMap((l) => l.phase.taches);
  const champs = new Map<string, Record<string, Valeur>>();
  for (const l of page.lignes) {
    const calcules = { critique: l.critique, ...(page.m1 ? ecartsDe(visionM1(l.phase)) : {}) };
    for (const t of l.phase.taches) champs.set(t.cle, calcules);
  }
  const m = preparer(page.m.planning, new Map(taches.map((t) => [t.cle, { debut: t.debut, fin: t.fin }])), champs, page.m1 ? CHAMPS_ECARTS : []);
  const source = { nom: m.titre || m.fichier, selection: SELECTION, correspondance: null };
  let doc = creerDocument(page.titre, gabarit);
  if (page.m1) {
    const m1 = preparer(page.m1.planning, new Map(taches.flatMap((t) => (t.m1 ? [[t.cle, { debut: t.m1.debut, fin: t.m1.fin }] as const] : []))), new Map(), []);
    doc = ajouterSource(doc, m1, { ...source, date: page.m1.date });
    doc = mettreAJour(doc, { [SOURCE]: m }, { mode: "nouveau", date: page.m.date, libelle: `M · ${formater(page.m.date, "JJ/MM/AAAA")}` });
  } else doc = ajouterSource(doc, m, { ...source, date: page.m.date });
  // La comparaison vise l'instantané de M-1 par son identifiant : elle tient même si les deux dates d'état sont inversées.
  doc = modifierGraphique(doc, { ...reglages(doc.graphique, page, options), comparerA: doc.instantanes.find((i) => i.id !== doc.courant)?.id ?? null });
  page.lignes.forEach((l, rang) => {
    const ligne = cleLigne(rang, l.phase.cle);
    if (l.phase.jalon) {
      doc = poser(doc, l.phase.nom, "jalon", l.phase.taches, null, { ligne });
      return;
    }
    const pilotage = l.couleur === null ? NATURE_PILOTAGE : natureLigne(l.couleur);
    // Le nom de la phase s'écrit une fois, à droite de son dernier segment.
    l.phase.segments.forEach((s, i) => { doc = poser(doc, l.phase.nom, "tache", s.taches, s.type === "provision" ? NATURE_PROVISION : pilotage, { ligne, style: { libelle: i === l.phase.segments.length - 1 ? "droite" : "aucune" } }); });
  });
  return options.commentaires ? commenter(doc, page.lignes.map((l) => l.phase)) : doc;
}

/** Gantt du chemin d'une cible (A38 à A46) : un document Master plan valide pour le moteur, prêt pour le canevas et les exports. */
export function documentGantt(entree: EntreeGantt, options: OptionsGantt): DocumentMP {
  const lignes = phasesDuGantt(entree.taches, options, entree.provisions).map((phase): Ligne => ({ phase, couleur: options.couleurs[phase.cle] ?? null, critique: options.critiques.includes(phase.cle) }));
  const chiffres = chiffrer(phases(entree.taches, options.niveau, entree.provisions), entree.m.date);
  return fabriquer({ titre: entree.titre, sousTitre: bandeau(chiffres, entree.m.date, options.pilotage), lignes, m: entree.m, m1: entree.m1, noms: {} }, options);
}

// ─────────────────────────────────────────────────────────────── Fusion

/** Chemin d'une cible, pour la fusion. */
export interface CheminGantt { cible: string; nom: string; taches: TacheDuChemin[] }
export interface EntreeFusion { titre: string; chemins: CheminGantt[]; m: VersionGantt; m1: VersionGantt | null; provisions: string[] }

// Tâches en aval d'une tâche : ses successeurs directs et indirects, par les liens du planning.
function avalDe(planning: PlanningLu): (cle: string) => Set<string> {
  const suivants = new Map<string, string[]>();
  for (const t of planning.taches) for (const l of t.liens) (suivants.get(l.de) ?? suivants.set(l.de, []).get(l.de)!).push(t.cle);
  return (cle) => {
    const vus = new Set<string>(), file = [cle];
    for (let k = 0; k < file.length; k++) for (const s of suivants.get(file[k]) ?? []) if (!vus.has(s)) { vus.add(s); file.push(s); }
    return vus;
  };
}

/** Fusion de plusieurs Gantt liés en un seul (A49) : le chemin le plus en aval d'abord ; les phases d'un chemin prédécesseur s'insèrent avant la première ligne qui dépend de sa cible ; une tâche commune n'est dessinée qu'une fois ; un chemin sans lien avec les autres est gardé à la suite, et rendu dans `isoles` ; chaque chemin a sa couleur, nommée de son nom. */
export function fusionGantt(entree: EntreeFusion, options: OptionsGantt): { doc: DocumentMP; isoles: CheminGantt[] } {
  const chemins = entree.chemins.filter((c) => c.taches.length);
  const enAval = avalDe(entree.m.planning);
  const aval = new Map(chemins.map((c) => [c.cible, enAval(c.cible)]));
  const amont = (c: CheminGantt) => chemins.filter((x) => x !== c && aval.get(x.cible)!.has(c.cible)).length;
  const suite = (c: CheminGantt) => chemins.filter((x) => x !== c && aval.get(c.cible)!.has(x.cible)).length;
  const fin = (c: CheminGantt) => c.taches[c.taches.length - 1].fin;
  // Ordre du classeur : le plus de prédécesseurs parmi les chemins, puis le moins de successeurs, puis la fin la plus tardive, puis l'ordre donné.
  const ordre = [...chemins].sort((a, b) => amont(b) - amont(a) || suite(a) - suite(b) || fin(b) - fin(a));
  const lignes: Ligne[] = [], isoles: CheminGantt[] = [], placees = new Set<string>();
  ordre.forEach((c, rang) => {
    const restantes = vue(c.taches, options, entree.provisions).filter((t) => !placees.has(t.cle));
    const couleur = (entree.chemins.indexOf(c) % COULEURS_LIGNE.length) + 1;
    const nouvelles = lignesDe(restantes, options, entree.provisions).map((p): Ligne => {
      const cle = `${c.cible}›${p.cle}`;
      return { phase: { ...p, cle }, couleur: options.couleurs[cle] ?? couleur, critique: options.critiques.includes(cle) };
    });
    const point = lignes.findIndex((l) => l.phase.taches.some((t) => aval.get(c.cible)!.has(t.cle)));
    if (rang > 0 && point < 0 && nouvelles.length) isoles.push(c);
    lignes.splice(point < 0 ? lignes.length : point, 0, ...nouvelles);
    for (const t of restantes) placees.add(t.cle);
  });
  const reference = ordre[0];
  const sousTitre = reference ? `${reference.nom} — ${bandeau(chiffrer(phases(reference.taches, options.niveau, entree.provisions), entree.m.date), entree.m.date, options.pilotage)}` : "";
  const noms = Object.fromEntries(entree.chemins.map((c, i) => [(i % COULEURS_LIGNE.length) + 1, c.nom]));
  return { doc: fabriquer({ titre: entree.titre, sousTitre, lignes, m: entree.m, m1: entree.m1, noms }, options), isoles };
}

// ─────────────────────────────────────────────────────────────── Réglages posés sur un Gantt fabriqué

/** Vrai si le Gantt porte un planning M-1 à comparer. */
export const aM1 = (doc: DocumentMP): boolean => doc.instantanes.length > 1;

/** Clés de ligne (celles de la scène) des éléments donnés : les lignes à colorer ou à marquer d'après la sélection. */
export function lignesDesElements(doc: DocumentMP, elements: string[]): string[] {
  return [...new Set(elements.flatMap((id) => doc.graphique.retouches[id]?.ligne ?? []))];
}

/** Toutes les lignes que le Gantt a posées. */
export const toutesLesLignes = (doc: DocumentMP): string[] => lignesDesElements(doc, doc.graphique.elements.map((e) => e.id)).filter((l) => phaseDeLigne(l) !== null);

const surLignes = (doc: DocumentMP, lignes: string[]): Element[] => doc.graphique.elements.filter((e) => lignes.includes(doc.graphique.retouches[e.id]?.ligne ?? ""));

/** Couleur de ligne (A44) : les barres de pilotage des lignes prennent la couleur donnée, de 1 à 9 ; null rend le gris ; les provisions restent rouges. */
export function colorerLignes(doc: DocumentMP, lignes: string[], couleur: number | null): DocumentMP {
  const nature = couleur === null ? NATURE_PILOTAGE : natureLigne(couleur);
  return surLignes(doc, lignes).filter((e) => e.genre === "tache" && e.nature !== NATURE_PROVISION && e.nature !== nature).reduce((d, e) => changerNature(d, e.id, nature), doc);
}

/** Trait du chemin critique (A44) : marque ou démarque les tâches des lignes dans le planning du document ; le trait s'affiche tant qu'une ligne est marquée. */
export function marquerCritiques(doc: DocumentMP, lignes: string[], critique: boolean): DocumentMP {
  const cles = new Set(surLignes(doc, lignes).flatMap((e) => e.cles));
  const liees = new Set(doc.graphique.elements.flatMap((e) => e.cles));
  const base = planningDe(doc, SOURCE)?.taches ?? [];
  return produce(doc, (d) => {
    const taches = d.instantanes.find((i) => i.id === d.courant)!.plannings[SOURCE].taches;
    base.forEach((t, i) => { if (cles.has(t.cle)) taches[i].champs.critique = critique; });
    d.graphique.afficher.critique = critique || base.some((t) => liees.has(t.cle) && !cles.has(t.cle) && t.champs.critique === true);
  });
}

/** Vision M-1 (A43) : position précédente des barres et des jalons, et colonnes des écarts de fin et de durée par phase. */
export function reglerVisionM1(doc: DocumentMP, vision: Pick<OptionsGantt, "visionM1" | "ecartsFin" | "ecartsDuree">): DocumentMP {
  const autres = doc.graphique.colonnes.filter((c) => c.champ !== CHAMP_ECART_FIN && c.champ !== CHAMP_ECART_DUREE);
  return modifierGraphique(doc, { afficher: { ...doc.graphique.afficher, glissements: vision.visionM1, ecarts: false }, colonnes: [...autres, ...colonnesEcarts(vision)] });
}

/** Échelle de temps (A40) : unités des trois niveaux de l'axe ; les bornes restent celles du document. */
export function reglerEchelle(doc: DocumentMP, unites: EchelleGantt["unites"]): DocumentMP {
  return modifierGraphique(doc, { axe: { ...doc.graphique.axe, niveaux: niveauxAxe(unites), weekends: unites.includes("jour") } });
}

/** Échelle proposée que montre l'axe du document ; null s'il a été réglé autrement. */
export function echelleDe(doc: DocumentMP): string | null {
  const unites = doc.graphique.axe.niveaux.map((n) => (n.afficher ? n.unite : null)).join();
  return ECHELLES.find((e) => e.unites.join() === unites)?.id ?? null;
}

// Fin de l'axe automatique du moteur : le premier jour du mois qui suit l'instant, ou l'instant s'il est un premier du mois.
const finMois = (instant: Instant): Instant => (debutMois(instant) === instant ? instant : debutMois(ajouterJours(debutMois(instant), 31)));
// Hauteur d'un encadré : ses lignes de texte coupées à sa largeur (chasse moyenne d'un caractère : la moitié du corps), comme la mise en page les compte.
const hauteurCommentaire = (texte: string): number => texte.split("\n").reduce((n, ligne) => n + Math.max(1, Math.ceil((ligne.length * CORPS_COMMENTAIRE * 0.5) / (LARGEUR_COMMENTAIRE - 14))), 0) * CORPS_COMMENTAIRE * 1.3 + 10;

/** Commentaires de phase (A46) : un encadré par phase, sous le début de sa ligne, qui liste ses tâches et leur durée ; les lignes prennent la hauteur du plus long, pour qu'aucun ne couvre la ligne suivante. null les retire et rend aux lignes leur hauteur. */
export function commenter(doc: DocumentMP, lignes: Phase[] | null): DocumentMP {
  const g = doc.graphique;
  const autres = g.objets.filter((o) => !o.id.startsWith(COMMENTAIRE));
  if (!lignes) return autres.length === g.objets.length ? doc : modifierGraphique(doc, { objets: autres, hauteurLigne: HAUTEUR_LIGNE });
  // Premier élément posé sur la ligne de chaque phase : l'encadré part de son début.
  const porteurs = new Map<string, string>();
  for (const e of g.elements) { const phase = phaseDeLigne(g.retouches[e.id]?.ligne); if (phase !== null && !porteurs.has(phase)) porteurs.set(phase, e.id); }
  // Place approchée d'un jour sur la page : un encadré qui sortirait à droite de la zone du temps recule d'autant.
  const dates = lignes.flatMap((p) => [p.debut, p.fin]);
  const t0 = !g.axe.auto && g.axe.debut !== null ? g.axe.debut : debutMois(Math.min(...dates)), t1 = !g.axe.auto && g.axe.fin !== null ? g.axe.fin : finMois(Math.max(...dates));
  const zone = g.page.largeur - 2 * g.page.marge - g.colonnes.reduce((somme, c) => somme + c.largeur, 0), pxJour = zone / Math.max(1, (t1 - t0) / JOUR);
  const encadres = lignes.flatMap((phase): Objet[] => {
    const element = porteurs.get(phase.cle);
    if (element === undefined) return [];
    const depasse = ((phase.debut - t0) / JOUR) * pxJour + LARGEUR_COMMENTAIRE - zone;
    return [{ id: `${COMMENTAIRE}${phase.cle}`, type: "encadre", ancre: { type: "element", element, dj: depasse > 0 ? -depasse / pxJour : 0, dy: HAUTEUR_LIGNE - 2 }, l: LARGEUR_COMMENTAIRE, h: 20, texte: commentaire(phase), styleTexte: { police: g.barre.police, taille: CORPS_COMMENTAIRE, gras: false, italique: false, couleur: "#3F3F3F", alignement: "gauche" }, fond: "#FFFFFF", contour: "#8D889A", epaisseur: 1, tirets: false, opacite: 1, image: null, instantane: null }];
  });
  return modifierGraphique(doc, { objets: [...autres, ...encadres], hauteurLigne: Math.ceil(HAUTEUR_LIGNE + 2 + Math.max(0, ...encadres.map((o) => hauteurCommentaire(o.texte)))) });
}

/** Options qu'un Gantt fabriqué porte dans son document : celles que l'écran règle sans le refabriquer. */
export function lireOptions(doc: DocumentMP): Pick<OptionsGantt, "visionM1" | "ecartsFin" | "ecartsDuree" | "commentaires" | "legende" | "couleurs" | "critiques"> {
  const g = doc.graphique;
  const taches = indexer(planningDe(doc, SOURCE)?.taches ?? []);
  const couleurs: Record<string, number> = {}, critiques = new Set<string>();
  for (const e of g.elements) {
    const phase = phaseDeLigne(g.retouches[e.id]?.ligne);
    if (phase === null) continue;
    const couleur = /^ligne(\d)$/.exec(e.nature ?? "");
    if (couleur) couleurs[phase] = Number(couleur[1]);
    if (e.cles.some((c) => taches.get(c)?.champs.critique === true)) critiques.add(phase);
  }
  const visionM1 = g.afficher.glissements;
  return { visionM1, ecartsFin: !visionM1 || g.colonnes.some((c) => c.champ === CHAMP_ECART_FIN), ecartsDuree: !visionM1 || g.colonnes.some((c) => c.champ === CHAMP_ECART_DUREE), commentaires: g.objets.some((o) => o.id.startsWith(COMMENTAIRE)), legende: g.afficher.legende, couleurs, critiques: [...critiques] };
}

/** Couleurs et traits critiques retenus d'un niveau à l'autre : ceux du document remplacent les retenus de ses propres lignes, les autres restent pour un retour à leur niveau. */
export function retenirLignes(retenues: Pick<OptionsGantt, "couleurs" | "critiques">, doc: DocumentMP): Pick<OptionsGantt, "couleurs" | "critiques"> {
  const lus = lireOptions(doc), presentes = new Set(toutesLesLignes(doc).map(phaseDeLigne));
  return {
    couleurs: { ...Object.fromEntries(Object.entries(retenues.couleurs).filter(([cle]) => !presentes.has(cle))), ...lus.couleurs },
    critiques: [...retenues.critiques.filter((cle) => !presentes.has(cle)), ...lus.critiques],
  };
}

// ─────────────────────────────────────────────────────────────── Report des retouches

// Ce qui tient aux éléments d'un Gantt : refabriqué, jamais reporté d'un coup.
const STRUCTURE: (keyof Graphique)[] = ["elements", "retouches", "objets", "liens", "nomsCouloirs"];
const egal = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const estRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Reporte sur un Gantt refabriqué ce qui a été changé à la main dans le précédent depuis sa fabrication : réglages du graphique (page, axe, affichage, légende, noms des couleurs…) propriété par propriété, et objets posés sur la page ou sur une période. Les retouches des barres ne se reportent pas : les barres ne sont plus les mêmes. */
export function reporter(fabrique: DocumentMP, retouche: DocumentMP, nouveau: DocumentMP): DocumentMP {
  const avant = fabrique.graphique, apres = retouche.graphique;
  const correctif: Record<string, unknown> = {};
  for (const cle of Object.keys(apres) as (keyof Graphique)[]) {
    if (STRUCTURE.includes(cle) || egal(avant[cle], apres[cle])) continue;
    const a: unknown = avant[cle], b: unknown = apres[cle], n: unknown = nouveau.graphique[cle];
    correctif[cle] = estRecord(a) && estRecord(b) && estRecord(n) ? { ...n, ...Object.fromEntries(Object.entries(b).filter(([k, v]) => !egal(a[k], v))) } : b;
  }
  const connus = new Set(avant.objets.map((o) => o.id));
  const poses = apres.objets.filter((o) => !connus.has(o.id) && !o.id.startsWith(COMMENTAIRE) && o.ancre.type !== "element");
  return poses.reduce((d, o) => ajouterObjet(d, o), modifierGraphique(nouveau, correctif as Partial<Graphique>));
}

/** Refabrique le Gantt d'un chemin dont les entrées ou la structure (niveau, vue pilotage) ont changé : les options que porte le document retouché sont relues, ses retouches reportées. Couleurs et traits critiques donnés en options (ceux des lignes d'un autre niveau) s'ajoutent à ceux du document. Rend le Gantt tel que fabriqué, base du prochain report, et le Gantt à afficher. */
export function refaireGantt(entree: EntreeGantt, options: OptionsGantt, precedent: { fabrique: DocumentMP; retouche: DocumentMP }): { fabrique: DocumentMP; doc: DocumentMP } {
  const lus = lireOptions(precedent.retouche);
  const lues = { ...options, ...lus, couleurs: { ...options.couleurs, ...lus.couleurs }, critiques: [...new Set([...options.critiques, ...lus.critiques])] };
  const fabrique = documentGantt(entree, lues), doc = reporter(precedent.fabrique, precedent.retouche, fabrique);
  // Les commentaires sont reposés après le report : la hauteur des lignes suit les phases refaites, pas celles d'avant.
  return { fabrique, doc: lues.commentaires ? commenter(doc, phasesDuGantt(entree.taches, lues, entree.provisions)) : doc };
}

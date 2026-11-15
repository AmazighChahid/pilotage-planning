// Adaptateur d'essai : du JSON MPXJ de Test.mpp, un document et sa vue, comme la maquette validée (quatre sous-projets, B, C et D copies décalées de A). Le moteur du lot 2 fera la vraie vue.
import { ajouterJours, ecartJours, lireIso } from "../modele";
import { type DocumentMP, type Graphique, type Instant, type ItemVue, type LienLu, type Style, type TacheLue, type TypeLien, type Vue } from "../types";

interface TacheMpxj {
  unique_id: number;
  name?: string;
  outline_level?: number;
  parent_task_unique_id?: number;
  summary?: boolean;
  milestone?: boolean;
  start: string;
  finish: string;
  percent_complete?: number;
  actual_finish?: string;
  critical?: boolean;
  baseline_start?: string;
  baseline_finish?: string;
  predecessors?: { predecessor_task_unique_id: number; type: string }[];
}
export interface JsonMpxj { property_values: { status_date?: string; project_title?: string }; tasks: TacheMpxj[] }

/** Instant flottant d'une date MPXJ « 2026-01-05T08:00:00.0 ». */
const instant = (s: string): Instant => lireIso(s) ?? 0;
const TYPES: Record<string, TypeLien> = { FS: "FD", SS: "DD", FF: "FF", SF: "DF" };

/** Natures des phases et leurs couleurs, devinées du nom comme dans la maquette. */
const NATURES = {
  etudes: { nom: "Études", couleur: "#4B2882" },
  marches: { nom: "Contractualisation", couleur: "#009CBC" },
  appro: { nom: "Approvisionnement", couleur: "#FBAE40" },
  travaux: { nom: "Travaux", couleur: "#F26B43" },
  essais: { nom: "Essais et réception", couleur: "#8A63C9" },
};
type Nature = keyof typeof NATURES;
const natureDe = (nom: string): Nature => (/consultation|march/i.test(nom) ? "marches" : /appro/i.test(nom) ? "appro" : /réalisation|travaux/i.test(nom) ? "travaux" : /essai|réception/i.test(nom) ? "essais" : "etudes");
const courtDe = (nom: string) => { const p = /\(([^)]+)\)/.exec(nom); if (p) return p[1]; const i = nom.indexOf(" et "); return nom.length > 18 && i > 0 ? nom.slice(0, i) : nom; };

const STYLE_BARRE: Style = { couleur: "#4B2882", couleurReste: null, bordure: null, forme: "arrondie", motif: "plein", hauteur: 16, symbole: "losange", tailleSymbole: 11, police: "Aptos", taille: 10.5, gras: true, italique: false, couleurTexte: "#3F3F3F", libelle: "auto", opacite: 1 };
const STYLE_JALON: Style = { ...STYLE_BARRE, couleur: "#2A164A", taille: 9.5 };

/** Graphique du gabarit par défaut, « frise par sous-projet », réglé comme la maquette validée. */
export function graphiqueFrise(): Graphique {
  return {
    gabarit: "Frise par sous-projet",
    page: { format: "auto", largeur: 1080, hauteur: null, marge: 22, fond: "#FFFFFF", zebre: true },
    titre: { afficher: true, texte: "Planning directeur — rang 0", sousTitre: "", chiffres: true },
    entete: { gauche: "", centre: "", droite: "" },
    pied: { gauche: "Jeu d'essai : les sous-projets B, C et D sont des copies décalées de Test.mpp", centre: "", droite: "Master plan · source Test.mpp" },
    logo: null,
    axe: { auto: true, debut: null, fin: null, niveaux: [{ afficher: true, unite: "annee", format: "AAAA" }, { afficher: true, unite: "trimestre", format: "T" }, { afficher: true, unite: "mois", format: "MMM" }], bas: false, exercice: 1, quadrillage: "niveau2", weekends: false },
    disposition: "frise",
    couloirs: [{ champ: "source", tri: "source", afficherLibelle: true }],
    lignePar: null,
    tri: null,
    colonnes: [],
    hauteurLigne: 22,
    barre: { ...STYLE_BARRE },
    jalon: { ...STYLE_JALON },
    palette: Object.values(NATURES).map((n) => n.couleur),
    natures: Object.entries(NATURES).map(([id, n]) => ({ id, nom: n.nom, couleur: n.couleur })),
    couleurPar: "nature",
    afficher: { avancement: true, pourcentage: false, reference: false, echeance: false, critique: false, dates: "aucune", datesJalons: true, jalonsMajeurs: true, jalonsSurLignes: true, liens: false, dateEtat: true, legende: true, glissements: true },
    comparerA: null,
    regles: [],
    filtre: null,
    elements: [],
    retouches: {},
    nomsCouloirs: {},
    objets: [
      { id: "o1", type: "bande", ancre: { type: "periode", debut: Date.UTC(2026, 7, 3), fin: Date.UTC(2026, 7, 29), y: 0 }, l: 0, h: 0, texte: "Trêve estivale", styleTexte: { police: "Aptos", taille: 10, gras: true, italique: false, couleur: "#3F3F3F", alignement: "centre" }, fond: "#FBAE40", contour: null, epaisseur: 1, tirets: false, opacite: 0.2, image: null, instantane: null },
      { id: "o2", type: "encadre", ancre: { type: "element", element: "A-6", dj: 40, dy: 40 }, l: 150, h: 0, texte: "Point d'attention : démarrage des travaux", styleTexte: { police: "Aptos", taille: 10, gras: false, italique: false, couleur: "#3F3F3F", alignement: "gauche" }, fond: "#FFFFFF", contour: "#F26B43", epaisseur: 1.5, tirets: false, opacite: 1, image: null, instantane: null },
    ],
    liens: [],
    legende: { position: "bas", titre: "", textes: {}, masquees: [] },
  };
}

/** Réglages du gantt : une phase par ligne, barres plus fines, nom et dates à droite, colonnes de dates ; l'encadré passe à gauche de sa phase, comme dans la maquette. */
export function versGantt(g: Graphique): Graphique {
  const objets = g.objets.map((o) => (o.ancre.type === "element" ? { ...o, ancre: { ...o.ancre, dj: -170, dy: 14 } } : o));
  return { ...g, objets, disposition: "gantt", hauteurLigne: 20, barre: { ...g.barre, hauteur: 12, gras: false }, colonnes: [{ champ: "debut", titre: "Début", largeur: 62 }, { champ: "fin", titre: "Fin", largeur: 62 }], afficher: { ...g.afficher, dates: "debutFin", datesJalons: false, liens: true } };
}

const SOURCES = [
  { id: "A", nom: "Sous-projet A", decalage: 0, variante: "" },
  { id: "B", nom: "Sous-projet B", decalage: 76, variante: "fusion" },
  { id: "C", nom: "Sous-projet C", decalage: -48, variante: "" },
  { id: "D", nom: "Sous-projet D", decalage: 160, variante: "partiel" },
];

/** Document et vue d'essai ; `maj` simule une mise à jour : date d'état +30 jours, fin du sous-projet A glissée de 30 jours. */
export function jeuEssai(json: JsonMpxj, options: { maj?: boolean; graphique?: Graphique } = {}): { doc: DocumentMP; vue: Vue } {
  const etatBase = instant(json.property_values.status_date ?? "2026-11-19T17:00");
  const etat = (maj: boolean) => ajouterJours(etatBase, maj ? 30 : 0);
  const brutes = json.tasks.filter((t) => t.unique_id !== 0);
  const g = options.graphique ?? graphiqueFrise();
  const items: ItemVue[] = [];
  const plannings: DocumentMP["instantanes"][number]["plannings"] = {};

  // Tâches d'un sous-projet : dates décalées ; la mise à jour simulée fait glisser de 30 jours la fin du sous-projet A.
  const tachesDe = (sp: (typeof SOURCES)[number], maj: boolean): Map<string, TacheLue & { finie: boolean }> => {
    const e = etat(maj), m = new Map<string, TacheLue & { finie: boolean }>();
    brutes.forEach((t, i) => {
      const dec = sp.decalage + (maj && sp.id === "A" && t.unique_id >= 27 ? 30 : 0);
      const debut = ajouterJours(instant(t.start), dec), fin = ajouterJours(instant(t.finish), dec);
      const reel = sp.id === "A";
      const avancement = reel ? (maj && t.unique_id === 27 ? 40 : (t.percent_complete ?? 0)) : fin <= e ? 100 : debut >= e ? 0 : Math.round(((e - debut) / (fin - debut)) * 100);
      const liens: LienLu[] = (t.predecessors ?? []).map((p) => ({ de: String(p.predecessor_task_unique_id), type: TYPES[p.type] ?? "FD", decalage: 0 }));
      const champs = { critique: t.critical ?? false, debutRef: t.baseline_start ? ajouterJours(instant(t.baseline_start), dec) : null, finRef: t.baseline_finish ? ajouterJours(instant(t.baseline_finish), dec) : null };
      m.set(String(t.unique_id), { cle: String(t.unique_id), numero: t.unique_id, rang: i + 1, nom: t.name ?? "", niveau: t.outline_level ?? 1, parent: t.parent_task_unique_id ? String(t.parent_task_unique_id) : null, recap: !!t.summary, jalon: !!t.milestone, debut, fin, avancement, champs, liens, finie: reel ? !!t.actual_finish : fin <= e });
    });
    return m;
  };

  for (const sp of SOURCES) {
    const T = tachesDe(sp, !!options.maj), A = options.maj ? tachesDe(sp, false) : null;
    plannings[sp.id] = { dateEtat: etat(!!options.maj), taches: [...T.values()], champs: [] };
    // Phases : les récapitulatives de premier niveau ; B fusionne les deux premières, D n'a pas d'approvisionnement.
    let phases = [...T.values()].filter((t) => t.niveau === 1).map((t, i) => ({ id: `${sp.id}-${i + 1}`, nom: t.nom, court: courtDe(t.nom), nature: natureDe(t.nom), cles: [t.cle] }));
    if (sp.variante === "fusion") phases = [{ id: phases[0].id, nom: "Avant-projet (APS + APD)", court: "Avant-projet", nature: "etudes", cles: [...phases[0].cles, ...phases[1].cles] }, ...phases.slice(2)];
    if (sp.variante === "partiel") phases = phases.filter((p) => p.nature !== "appro");
    // Élément qui couvre une tâche : le sien, ou celui d'une de ses récapitulatives (R-couverture).
    const proprietaire = (cle: string | null) => { for (let c = cle; c; c = T.get(c)?.parent ?? null) { const p = phases.find((x) => x.cles.includes(c!)); if (p) return p; } return null; };
    const etendue = (cles: string[], taches: Map<string, TacheLue>) => { const s = cles.map((c) => taches.get(c)!); return { debut: Math.min(...s.map((x) => x.debut!)), fin: Math.max(...s.map((x) => x.fin!)) }; };
    const precedent = (cles: string[]) => { if (!A) return null; const p = etendue(cles, A), c = etendue(cles, T); return { ...p, glissement: ecartJours(p.fin, c.fin) }; };
    // Liens d'une phase : prédécesseurs de ses tâches couverts par une autre phase.
    const liensDe = (soi: string) => {
      const dedans = [...T.values()].filter((t) => proprietaire(t.cle)?.id === soi);
      const de = new Set(dedans.flatMap((t) => t.liens.map((l) => proprietaire(l.de)?.id)).filter((id): id is string => !!id && id !== soi));
      return [...de].map((id) => ({ de: id, type: "FD" as TypeLien }));
    };
    const base = (id: string, nom: string) => ({ id, source: sp.id, nom, provenance: {}, masque: false, raisonMasque: null, couloirs: [sp.id], ligne: null, echeance: null });
    for (const p of phases) {
      const segments = p.cles.map((c) => { const t = T.get(c)!; return { cle: c, nom: t.nom, debut: t.debut!, fin: t.fin!, avancement: t.avancement ?? 0 }; });
      const { debut, fin } = etendue(p.cles, T);
      const duree = segments.reduce((s, x) => s + (x.fin - x.debut), 0);
      const t0 = T.get(p.cles[0])!;
      const refs = p.cles.map((c) => T.get(c)!.champs).filter((c) => c.debutRef !== null);
      items.push({
        ...base(p.id, p.nom), genre: "tache", court: p.court, segments, debut, fin,
        avancement: segments.reduce((s, x) => s + x.avancement * (x.fin - x.debut), 0) / duree, atteint: false,
        reference: refs.length ? { debut: Math.min(...refs.map((c) => c.debutRef as number)), fin: Math.max(...refs.map((c) => c.finRef as number)) } : null,
        critique: t0.champs.critique === true, precedent: precedent(p.cles), champs: { nom: p.nom, source: sp.nom, nature: NATURES[p.nature].nom, debut, fin },
        style: { ...g.barre, couleur: NATURES[p.nature].couleur }, majeur: false, porteur: null, liens: liensDe(p.id), legende: p.nature,
      });
    }
    // Jalons couverts par une phase : posés sur elle (R-jalon-porteur) ; deux sont des jalons majeurs.
    for (const t of [...T.values()].filter((x) => x.jalon)) {
      const p = proprietaire(t.cle);
      if (!p) continue;
      items.push({
        ...base(`${sp.id}-j${t.cle}`, t.nom), genre: "jalon", court: t.nom, segments: [{ cle: t.cle, nom: t.nom, debut: t.fin!, fin: t.fin!, avancement: t.avancement ?? 0 }], debut: t.fin!, fin: t.fin!,
        avancement: t.avancement ?? 0, atteint: t.finie, reference: null, critique: false, precedent: precedent([t.cle]), champs: { nom: t.nom, source: sp.nom, debut: t.fin, fin: t.fin },
        style: { ...g.jalon }, majeur: /^(Fin de projet|Bon pour exécution)/.test(t.nom), porteur: p.id, liens: [], legende: null,
      });
    }
  }

  const doc: DocumentMP = {
    version: 1, id: "essai", titre: json.property_values.project_title ?? "Essai", cree: 0, modifie: 0,
    sources: SOURCES.map((s) => ({ id: s.id, nom: s.nom, fichier: "Test.mpp", format: "mpp", selection: { mode: "niveau", champ: null, niveau: 1, filtre: null, jalons: true }, correspondance: null, retirees: [] })),
    instantanes: [{ id: "i1", libelle: "Essai", date: etat(!!options.maj), importe: 0, plannings }],
    courant: "i1",
    graphique: g,
  };
  const natures = [...new Set(items.filter((i) => i.legende).map((i) => i.legende as Nature))];
  const ordre = Object.keys(NATURES) as Nature[];
  const vue: Vue = {
    instantane: "i1", dateEtat: etat(!!options.maj), items, nonRattachees: [], bilan: {},
    legende: ordre.filter((n) => natures.includes(n)).map((n) => ({ cle: n, texte: NATURES[n].nom, couleur: NATURES[n].couleur, genre: "tache", symbole: null })),
    nomsCouloirs: Object.fromEntries(SOURCES.map((s) => [s.id, s.nom])),
  };
  return { doc, vue };
}

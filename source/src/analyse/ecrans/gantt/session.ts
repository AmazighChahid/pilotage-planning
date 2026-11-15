// Session du Gantt à l'écran : le Gantt de la cible fabriqué, puis refabriqué quand ses entrées ou sa structure changent, retouches reportées ; un Gantt gardé montré à sa place ; annuler et rétablir ramènent les réglages et les provisions du document revenu ; retouches non gardées signalées et proposées à garder quand on quitte la cible ; exports, Gantt cochés, série et commandes de la palette.
import { useEffect, useMemo, useRef, useState } from "react";
import { useActions, useSession } from "../../../etat";
import { telecharger } from "../../../fichiers";
import { modifierGraphique, modifierLegende } from "../../../modele";
import type { DocumentMP, Graphique, Instant, PlanningLu } from "../../../types";
import { formaterNombre, useDire } from "../../../ui";
import type { CommandeEcran } from "../../etat";
import { exporter, FORMATS, ganttEnPdf, ganttEnPptx, nomExport, sceneDe, type FormatExport } from "./exports";
import { colorerLignes, commenter, documentGantt, fusionGantt, lignesDesElements, lireOptions, marquerCritiques, OPTIONS_GANTT, phaseDeLigne, phasesDuGantt, refaireGantt, reglerEchelle, reglerVisionM1, retenirLignes, toutesLesLignes, type CheminGantt, type EchelleGantt, type EntreeGantt, type OptionsGantt, type VersionGantt } from "../../calcul/gantt";
import { NIVEAUX, phases, type Niveau, type Phase, type TacheDuChemin } from "../../calcul/phases";
import type { GanttGarde } from "../../types";

/** Cible d'un chemin : la clé de sa tâche et son nom. */
export interface CibleGantt { cle: string; nom: string }

export interface ProprietesEcranGantt {
  /** Cible du chemin dessiné ; null : aucune cible choisie. */
  cible: CibleGantt | null;
  /** Chemin de la cible, de son origine à la cible (`depuisChemin`). */
  taches: TacheDuChemin[];
  /** Planning M et sa date de référence ; planning M-1, ou null. */
  m: VersionGantt;
  m1: VersionGantt | null;
  /** Clés des tâches marquées provision : la liste gardée de l'étude. */
  provisions: string[];
  onProvisions: (cles: string[]) => void;
  /** Gantt gardés (A47) ; garder ajoute, ou remplace le Gantt de même identifiant. */
  gardes: GanttGarde[];
  onGarder: (gantts: GanttGarde[]) => void;
  onSupprimer: (ids: string[]) => void;
  onRenommer: (id: string, nom: string) => void;
  /** Cibles de la série (A48), avec leur nom ; liste complétée par des clés saisies ou collées, ou réduite d'une cible. */
  cibles: CibleGantt[];
  onAjouterCibles: (cles: string[]) => void;
  onRetirerCible: (cle: string) => void;
  /** Chemin d'une cible, pour la série et la fusion (A49) ; vide : la cible n'a pas de chemin dans M. */
  cheminDe: (cible: string) => TacheDuChemin[];
  /** Ce que dit la page quand il n'y a aucune phase à dessiner (pas de cible, cible absente de M) ; à défaut, le message de l'écran. */
  vide?: { titre: string; texte: string };
  /** Crochet qui reçoit à chaque affichage les commandes de l'écran pour la palette (`useCommandesEcran` de l'étude) ; absent sur le banc. Il ne change pas d'un affichage à l'autre. */
  useCommandes?: (commandes: CommandeEcran[]) => void;
}

/** Réglages qui changent la structure du Gantt : il est refabriqué. Les autres se lisent dans son document. */
export interface Reglages { niveau: Niveau; pilotage: boolean }
export const REGLAGES: Reglages = { niveau: OPTIONS_GANTT.niveau, pilotage: OPTIONS_GANTT.pilotage };

/** Ce dont un Gantt de la cible a été fabriqué, et le document tel que fabriqué (base du report des retouches). */
export interface Fabrication { cible: string; nom: string; signature: string; m: PlanningLu; m1: PlanningLu | null; provisions: string[]; reglages: Reglages; fabrique: DocumentMP }

export type Volet = "provisions" | "graphiques" | "gardes";

const memesCles = (a: string[], b: string[]): boolean => a.length === b.length && [...a].sort().join("\u0001") === [...b].sort().join("\u0001");
const signature = (p: ProprietesEcranGantt): string => `${p.m.date}|${p.m1?.date ?? ""}|${p.taches.map((t) => `${t.cle}:${t.debut}:${t.fin}:${t.duree}:${t.m1 ? `${t.m1.debut}:${t.m1.fin}` : ""}`).join(",")}`;
const entreeDe = (p: ProprietesEcranGantt): EntreeGantt | null => (p.cible && p.taches.length ? { titre: p.cible.nom, taches: p.taches, m: p.m, m1: p.m1, provisions: p.provisions } : null);
const voulue = (p: ProprietesEcranGantt, reglages: Reglages) => ({ cible: p.cible?.cle ?? "", nom: p.cible?.nom ?? "", signature: signature(p), m: p.m.planning, m1: p.m1?.planning ?? null, provisions: p.provisions, reglages });

/** Gantt de la cible à l'ouverture de l'écran ; null sans cible ou sans chemin. */
export function fabriquerDepart(p: ProprietesEcranGantt): Fabrication | null {
  const entree = entreeDe(p);
  return entree && { ...voulue(p, REGLAGES), fabrique: documentGantt(entree, { ...OPTIONS_GANTT, ...REGLAGES }) };
}

/** Identifiant du Gantt gardé d'une cible : garder de nouveau le remplace. */
export const idGantt = (cible: string): string => `gantt-${cible}`;

/** Même contenu : la session de Master plan recopie le document à chaque modification, seules ses parties gardent leur identité. */
const memeContenu = (a: DocumentMP, b: DocumentMP): boolean => a.graphique === b.graphique && a.instantanes === b.instantanes && a.titre === b.titre;

export function useGantt(p: ProprietesEcranGantt, depart: Fabrication | null) {
  const session = useSession();
  const actions = useActions();
  const dire = useDire();
  const { doc, vue, scene } = session;
  const [reglages, setReglages] = useState<Reglages>(depart?.reglages ?? REGLAGES);
  /** Gantt gardé montré à la place de celui de la cible. */
  const [affiche, setAffiche] = useState<string | null>(null);
  const [volet, setVolet] = useState<Volet | null>(null);
  const memoire = useRef(new WeakMap<DocumentMP, Fabrication>());
  const fab = useRef<Fabrication | null>(depart);
  /** Couleurs de ligne et traits critiques posés à la main, gardés d'un niveau à l'autre pour la cible affichée. */
  const retenues = useRef<Pick<OptionsGantt, "couleurs" | "critiques">>({ couleurs: {}, critiques: [] });
  // Gantt de la cible, mis de côté tant qu'un Gantt gardé est montré.
  const cote = useRef<{ doc: DocumentMP; fab: Fabrication } | null>(null);
  const garde = affiche === null ? null : (p.gardes.find((g) => g.id === affiche) ?? null);

  // ─── Retouches non gardées

  /** Vrai si le Gantt d'une cible porte des retouches à la main que son Gantt gardé n'a pas : il diffère de sa fabrication et du Gantt gardé de la cible. */
  const nonGarde = (d: DocumentMP, f: Fabrication): boolean => {
    const gardeCible = p.gardes.find((g) => g.id === idGantt(f.cible));
    return !memeContenu(d, f.fabrique) && !(gardeCible && memeContenu(d, gardeCible.doc));
  };
  /** Le Gantt d'une cible qu'on quitte avec des retouches non gardées : un message propose de le garder, sans rien bloquer. */
  function proposerGarde(d: DocumentMP, f: Fabrication) {
    if (!nonGarde(d, f)) return;
    const avant = p.gardes.find((g) => g.id === idGantt(f.cible)), onGarder = p.onGarder;
    dire(`Le Gantt de « ${f.nom} » portait des retouches non gardées.`, { ton: "avertissement", duree: 12000, action: { libelle: "Garder", executer: () => onGarder([{ id: idGantt(f.cible), nom: avant?.nom ?? f.nom, cibles: [f.cible], cree: Date.now(), doc: d }]) } });
  }
  /** État du dernier affichage, lu quand l'écran se démonte. */
  const dernier = useRef({ doc, affiche, proposerGarde });
  dernier.current = { doc, affiche, proposerGarde };
  useEffect(() => () => {
    const { doc: d, affiche: a, proposerGarde: proposer } = dernier.current;
    const quitte = a === null ? (d && fab.current ? { doc: d, fab: fab.current } : null) : cote.current;
    if (quitte) proposer(quitte.doc, quitte.fab);
  }, []);

  // Document revenu par annuler ou rétablir : il ramène les réglages et les provisions dont il a été fabriqué ; un document neuf (retouche) hérite de la fabrication en cours.
  useEffect(() => {
    if (!doc || affiche !== null || !fab.current) return;
    const sienne = memoire.current.get(doc);
    if (!sienne) { memoire.current.set(doc, fab.current); return; }
    if (sienne === fab.current) return;
    fab.current = sienne;
    setReglages(sienne.reglages);
    if (!memesCles(sienne.provisions, p.provisions)) p.onProvisions(sienne.provisions);
  }, [doc, affiche]);

  // Entrées ou réglages changés : Gantt neuf pour une autre cible, Gantt refabriqué avec ses retouches pour la même.
  const cleEntree = `${p.cible?.cle ?? ""}|${signature(p)}|${[...p.provisions].sort().join(",")}`;
  useEffect(() => {
    if (affiche !== null) return;
    const entree = entreeDe(p);
    if (!entree) {
      if (doc && fab.current) proposerGarde(doc, fab.current);
      fab.current = null;
      if (doc) actions.fermerDocument();
      return;
    }
    const f = fab.current, v = voulue(p, reglages);
    if (f && f.cible === v.cible && f.signature === v.signature && f.m === v.m && f.m1 === v.m1 && f.reglages === reglages && memesCles(f.provisions, v.provisions)) return;
    const options = { ...OPTIONS_GANTT, ...reglages };
    if (!f || !doc || f.cible !== v.cible) {
      if (f && doc) proposerGarde(doc, f);
      retenues.current = { couleurs: {}, critiques: [] };
      const fabrique = documentGantt(entree, options);
      fab.current = { ...v, fabrique };
      memoire.current.set(fabrique, fab.current);
      actions.ouvrirDocument(fabrique, null);
      return;
    }
    // Couleurs et traits critiques des lignes d'un autre niveau : retenus pour un retour à ce niveau.
    retenues.current = retenirLignes(retenues.current, doc);
    const suite = refaireGantt(entree, { ...options, ...retenues.current }, { fabrique: f.fabrique, retouche: doc });
    fab.current = { ...v, fabrique: suite.fabrique };
    actions.modifier(() => suite.doc);
  }, [cleEntree, p.m.planning, p.m1?.planning, reglages, affiche]);

  // Le Gantt gardé montré a été supprimé : retour à celui de la cible.
  useEffect(() => { if (affiche !== null && !garde) revenir(); }, [affiche, garde]);
  // Un panneau de Master plan qui s'ouvre (format d'une barre choisie) prend la place du volet.
  useEffect(() => { if (session.panneau) setVolet(null); }, [session.panneau]);

  const ouvrirVolet = (v: Volet | null) => {
    if (v) actions.ouvrirPanneau(null);
    setVolet(v);
  };

  // ─── Gantt gardés

  const ouvrirGarde = (g: GanttGarde) => {
    if (affiche === null && doc && fab.current) cote.current = { doc, fab: fab.current };
    setAffiche(g.id);
    actions.ouvrirDocument(g.doc, null);
  };
  function revenir() {
    const c = cote.current;
    cote.current = null;
    setAffiche(null);
    fab.current = c?.fab ?? null;
    if (c) { memoire.current.set(c.doc, c.fab); actions.ouvrirDocument(c.doc, null); } else actions.fermerDocument();
  }
  const garder = () => {
    if (!doc) return;
    if (garde) {
      p.onGarder([{ ...garde, doc }]);
      dire(`Retouches gardées dans « ${garde.nom} ».`, { ton: "succes" });
      return;
    }
    if (!p.cible) return;
    const id = idGantt(p.cible.cle), avant = p.gardes.find((g) => g.id === id);
    // Garder de nouveau la même cible remplace son Gantt, sous le nom qu'on lui avait donné.
    p.onGarder([{ id, nom: avant?.nom ?? p.cible.nom, cibles: [p.cible.cle], cree: Date.now(), doc }]);
    dire(avant ? `Gantt de « ${p.cible.nom} » gardé : il remplace le précédent.` : `Gantt de « ${p.cible.nom} » gardé.`, { ton: "succes", action: avant ? { libelle: "Annuler", executer: () => p.onGarder([avant]) } : { libelle: "Annuler", executer: () => p.onSupprimer([id]) } });
  };
  const renommerGarde = (g: GanttGarde, nom: string) => {
    const propre = nom.trim();
    if (!propre || propre === g.nom) return;
    p.onRenommer(g.id, propre);
    dire(`« ${g.nom} » renommé « ${propre} ».`, { ton: "succes", action: { libelle: "Annuler", executer: () => p.onRenommer(g.id, g.nom) } });
  };
  const supprimerGardes = (ids: string[]) => {
    const retires = p.gardes.filter((g) => ids.includes(g.id));
    if (!retires.length) return;
    p.onSupprimer(ids);
    dire(retires.length > 1 ? `${retires.length} Gantt gardés supprimés.` : `Gantt « ${retires[0].nom} » supprimé.`, { action: { libelle: "Annuler", executer: () => p.onGarder(retires) } });
  };
  const nomCible = (cle: string): string => p.cibles.find((c) => c.cle === cle)?.nom ?? (p.cible?.cle === cle ? p.cible.nom : (p.m.planning.taches.find((t) => t.cle === cle)?.nom ?? cle));
  /** Fusion des Gantt gardés choisis (A49) : les chemins de leurs cibles, refaits sur le planning M, en un Gantt gardé qui s'ouvre. */
  const fusionner = (ids: string[]) => {
    const cibles = [...new Set(p.gardes.filter((g) => ids.includes(g.id)).flatMap((g) => g.cibles))];
    let chemins: CheminGantt[];
    try {
      chemins = cibles.map((cible) => ({ cible, nom: nomCible(cible), taches: p.cheminDe(cible) }));
    } catch (e) {
      dire(`Fusion impossible : ${e instanceof Error ? e.message : String(e)}`, { ton: "erreur" });
      return;
    }
    const { doc: fusion, isoles } = fusionGantt({ titre: `Fusion · ${chemins.map((c) => c.nom).join(" + ")}`, chemins, m: p.m, m1: p.m1, provisions: p.provisions }, { ...OPTIONS_GANTT, ...reglages });
    const g: GanttGarde = { id: `fusion-${cibles.join("+")}`, nom: `Fusion de ${cibles.length} chemins`, cibles, cree: Date.now(), doc: fusion };
    p.onGarder([g]);
    ouvrirGarde(g);
    const sansChemin = chemins.filter((c) => !c.taches.length).length;
    dire(`${cibles.length - sansChemin} chemins fusionnés${isoles.length ? ` ; ${isoles.length > 1 ? `${isoles.length} sans lien avec les autres, placés` : `« ${isoles[0].nom} » sans lien avec les autres, placé`} à la suite` : ""}${sansChemin ? ` ; ${sansChemin} cible${sansChemin > 1 ? "s" : ""} sans chemin dans M, ignorée${sansChemin > 1 ? "s" : ""}` : ""}.`, { ton: isoles.length || sansChemin ? "avertissement" : "succes" });
  };
  /** Gantt d'une cible de la série (A48), au niveau et avec la vision M-1 choisis ; null : la cible n'a pas de chemin dans M. */
  const ganttDeSerie = (cible: CibleGantt, options: Pick<OptionsGantt, "niveau" | "visionM1">): GanttGarde | null => {
    const taches = p.cheminDe(cible.cle);
    const id = idGantt(cible.cle);
    // Le Gantt déjà gardé pour la cible est remplacé, sous le nom qu'on lui avait donné.
    return taches.length ? { id, nom: p.gardes.find((x) => x.id === id)?.nom ?? cible.nom, cibles: [cible.cle], cree: Date.now(), doc: documentGantt({ titre: cible.nom, taches, m: p.m, m1: p.m1, provisions: p.provisions }, { ...OPTIONS_GANTT, ...options }) } : null;
  };

  // ─── Réglages

  const fige = garde !== null;
  const options = useMemo(() => (doc ? lireOptions(doc) : null), [doc]);
  /** Phases du chemin au niveau choisi, à ses dates : chiffrage, graphiques, liste des provisions. */
  const phasesChemin = useMemo<Phase[]>(() => phases(p.taches, reglages.niveau, p.provisions), [cleEntree, reglages.niveau]);
  /** Phases que le Gantt dessine : les mêmes, ou leur vue pilotage. */
  const phasesVue = useMemo<Phase[]>(() => phasesDuGantt(p.taches, reglages, p.provisions), [cleEntree, reglages]);
  const lignesChoisies = doc && session.selection.genre === "element" ? lignesDesElements(doc, session.selection.ids).filter((l) => phaseDeLigne(l) !== null) : [];

  const regler = (partiel: Partial<Reglages>) => {
    const suite = { ...reglages, ...partiel };
    if (suite.niveau === reglages.niveau && suite.pilotage === reglages.pilotage) return;
    const avant = reglages;
    setReglages(suite);
    const n = phasesDuGantt(p.taches, suite, p.provisions).length;
    const quoi = partiel.niveau !== undefined ? `Niveau ${NIVEAUX[suite.niveau].nom.toLowerCase()} : ${n} ligne${n > 1 ? "s" : ""}.` : suite.pilotage ? "Vue pilotage : les barres sans leurs provisions, avancées d'autant." : "Vue complète : pilotage et provisions.";
    dire(quoi, { action: { libelle: "Annuler", executer: () => setReglages(avant) } });
  };
  const basculerProvision = (t: TacheDuChemin) => {
    const avant = p.provisions, marquee = avant.includes(t.cle);
    p.onProvisions(marquee ? avant.filter((c) => c !== t.cle) : [...avant, t.cle]);
    dire(marquee ? `« ${t.nom} » n'est plus une provision.` : `« ${t.nom} » marquée provision.`, { action: { libelle: "Annuler", executer: () => p.onProvisions(avant) } });
  };
  /** Retire des provisions de l'étude, d'un chemin ou d'un autre, avec de quoi annuler. */
  const retirerProvisions = (cles: string[], nom: string) => {
    const avant = p.provisions;
    if (!cles.some((c) => avant.includes(c))) return;
    p.onProvisions(avant.filter((c) => !cles.includes(c)));
    dire(`${nom} retirée${cles.length > 1 ? "s" : ""} des provisions de l'étude.`, { action: { libelle: "Annuler", executer: () => p.onProvisions(avant) } });
  };
  const demarquerTout = () => {
    const avant = p.provisions, duChemin = new Set(p.taches.map((t) => t.cle));
    if (!avant.some((c) => duChemin.has(c))) return;
    p.onProvisions(avant.filter((c) => !duChemin.has(c)));
    dire("Provisions du chemin démarquées.", { action: { libelle: "Annuler", executer: () => p.onProvisions(avant) } });
  };
  const sansLigne = () => dire("Choisir d'abord, sur la page, une barre de la ligne à régler.", { ton: "info" });
  const colorer = (couleur: number | null) => {
    if (!lignesChoisies.length) return sansLigne();
    actions.modifier((d) => colorerLignes(d, lignesChoisies, couleur));
  };
  /** Trait du chemin critique : sur les lignes choisies, à défaut sur toutes ; un second appui le retire. */
  const tracerCritique = () => {
    if (!doc || !options) return;
    const lignes = lignesChoisies.length ? lignesChoisies : toutesLesLignes(doc);
    const marquees = lignes.every((l) => options.critiques.includes(phaseDeLigne(l) ?? ""));
    actions.modifier((d) => marquerCritiques(d, lignes, !marquees));
  };
  const reglerVision = (partiel: Partial<Pick<OptionsGantt, "visionM1" | "ecartsFin" | "ecartsDuree">>) => {
    if (options) actions.modifier((d) => reglerVisionM1(d, { visionM1: options.visionM1, ecartsFin: options.ecartsFin, ecartsDuree: options.ecartsDuree, ...partiel }));
  };
  const reglerLegende = (partiel: { afficher?: boolean; position?: Graphique["legende"]["position"] }) => actions.modifier((d) => {
    const place = partiel.position ? modifierLegende(d, { position: partiel.position }) : d;
    return modifierGraphique(place, { afficher: { ...place.graphique.afficher, legende: partiel.afficher ?? true } });
  });
  const reglerUnites = (unites: EchelleGantt["unites"]) => actions.modifier((d) => reglerEchelle(d, unites));
  const commenterPhases = () => {
    if (options) actions.modifier((d) => commenter(d, options.commentaires ? null : phasesVue));
  };

  /** Le Gantt affiché porte des retouches à la main que rien ne garde. */
  const retouchesNonGardees = doc !== null && (garde ? !memeContenu(doc, garde.doc) : fab.current !== null && nonGarde(doc, fab.current));

  // ─── Exports (barre, palette)

  const [exportEnCours, setExportEnCours] = useState<FormatExport | "groupe" | null>(null);
  /** Un Gantt au format demandé (A50, A51), téléchargé. */
  const exporterGantt = async (format: FormatExport) => {
    if (!doc || !vue || !scene || exportEnCours) return;
    const libelle = FORMATS.find((f) => f.format === format)?.libelle ?? format;
    setExportEnCours(format);
    try {
      const blob = await exporter(format, doc, vue, scene);
      const nom = nomExport(doc.titre, format);
      telecharger(nom, blob);
      dire(`« ${nom} » ${format === "masterplan" ? "écrit : l'ouvrir dans Master plan pour continuer la mise en page" : "exporté"} (${formaterNombre(Math.max(1, Math.round(blob.size / 1024)))} ko).`, { ton: "succes" });
    } catch (e) {
      dire(`Export ${libelle} impossible : ${e instanceof Error ? e.message : String(e)}`, { ton: "erreur" });
    } finally {
      setExportEnCours(null);
    }
  };

  // ─── Gantt cochés : fusion, export groupé (volet, palette)

  const [coches, setCoches] = useState<string[]>([]);
  const cochesGardes = p.gardes.filter((x) => coches.includes(x.id));
  const cocher = (id: string) => setCoches((avant) => (avant.includes(id) ? avant.filter((c) => c !== id) : [...avant, id]));
  /** Les Gantt cochés en un PowerPoint (une diapositive chacun) ou un PDF (une page chacun). */
  const exporterGroupe = async (format: "pptx" | "pdf") => {
    if (!cochesGardes.length || exportEnCours) return;
    setExportEnCours("groupe");
    try {
      await souffler();
      const scenes = cochesGardes.map((x) => sceneDe(x.doc));
      const titre = `Gantt gardés (${cochesGardes.length})`, nom = nomExport(titre, format);
      const blob = format === "pptx" ? await ganttEnPptx(scenes, titre) : await ganttEnPdf(scenes);
      telecharger(nom, blob);
      dire(`« ${nom} » exporté : ${cochesGardes.length} Gantt, ${format === "pptx" ? "une diapositive" : "une page"} chacun (${formaterNombre(Math.max(1, Math.round(blob.size / 1024)))} ko).`, { ton: "succes" });
    } catch (e) {
      dire(`Export ${format === "pptx" ? "PowerPoint" : "PDF"} des ${cochesGardes.length} Gantt impossible : ${e instanceof Error ? e.message : String(e)}`, { ton: "erreur" });
    } finally {
      setExportEnCours(null);
    }
  };

  // ─── Série (volet, palette)

  /** Cibles de la liste laissées hors de la série : une cible ajoutée y entre d'office. */
  const [exclues, setExclues] = useState<string[]>([]);
  const [niveauSerie, setNiveauSerie] = useState<Niveau>(reglages.niveau);
  const [visionSerie, setVisionSerie] = useState(false);
  /** Part faite de la série en cours ; null hors génération. */
  const [avance, setAvance] = useState<number | null>(null);
  const ciblesSerie = p.cibles.filter((c) => !exclues.includes(c.cle));
  const exclure = (cle: string) => setExclues((avant) => (avant.includes(cle) ? avant.filter((c) => c !== cle) : [...avant, cle]));
  /** Série (A48) : un Gantt gardé par cible retenue, au niveau et avec la vision M-1 choisis ; celui d'une cible déjà gardée est remplacé. */
  const generer = async () => {
    if (avance !== null || !ciblesSerie.length) return;
    const faits: GanttGarde[] = [], sansChemin: string[] = [];
    setAvance(0);
    try {
      for (const [i, cible] of ciblesSerie.entries()) {
        await souffler();
        const gantt = ganttDeSerie(cible, { niveau: niveauSerie, visionM1: visionSerie && p.m1 !== null });
        if (gantt) faits.push(gantt); else sansChemin.push(cible.nom);
        setAvance((i + 1) / ciblesSerie.length);
      }
      if (faits.length) p.onGarder(faits);
      const remplaces = faits.filter((f) => p.gardes.some((x) => x.id === f.id)).length;
      dire(`${faits.length} Gantt généré${faits.length > 1 ? "s" : ""} au niveau ${NIVEAUX[niveauSerie].nom.toLowerCase()}${remplaces ? `, dont ${remplaces} remplacé${remplaces > 1 ? "s" : ""}` : ""}${sansChemin.length ? ` ; sans chemin dans M : ${sansChemin.join(", ")}` : ""}.`, { ton: sansChemin.length ? "avertissement" : "succes" });
    } catch (e) {
      dire(`Série interrompue après ${faits.length} Gantt : ${e instanceof Error ? e.message : String(e)}`, { ton: "erreur" });
    } finally {
      setAvance(null);
    }
  };

  // ─── Commandes de la palette (Ctrl+K)

  const detail = "Gantt";
  const commandes: CommandeEcran[] = [
    ...(doc && !fige && reglages.niveau < 4 ? [{ id: "niveau-suivant", libelle: `Niveau suivant : ${NIVEAUX[reglages.niveau + 1].nom}`, detail, cles: "regrouper phases niveau", icone: "chevronDroite", executer: () => regler({ niveau: (reglages.niveau + 1) as Niveau }) } satisfies CommandeEcran] : []),
    ...(doc && !fige && reglages.niveau > 0 ? [{ id: "niveau-precedent", libelle: `Niveau précédent : ${NIVEAUX[reglages.niveau - 1].nom}`, detail, cles: "détailler phases niveau", icone: "chevronGauche", executer: () => regler({ niveau: (reglages.niveau - 1) as Niveau }) } satisfies CommandeEcran] : []),
    ...(doc && !fige ? [{ id: "pilotage", libelle: reglages.pilotage ? "Vue complète : pilotage et provisions" : "Vue pilotage : barres sans provisions", detail, cles: "provisions pilotage", icone: "pont", executer: () => regler({ pilotage: !reglages.pilotage }) } satisfies CommandeEcran] : []),
    ...(options && p.m1 && doc && doc.instantanes.length > 1 ? [{ id: "vision", libelle: options.visionM1 ? "Effacer la vision M-1" : "Afficher la vision M-1", detail, cles: "m-1 précédent écarts glissement", icone: "versions", executer: () => reglerVision({ visionM1: !options.visionM1 }) } satisfies CommandeEcran] : []),
    ...(doc ? [{ id: "garder", libelle: fige ? "Garder les retouches du Gantt" : "Garder le Gantt", detail, cles: "figer enregistrer gardé", icone: "epingle", executer: garder } satisfies CommandeEcran] : []),
    ...(doc ? FORMATS.map((f): CommandeEcran => ({ id: `exporter-${f.format}`, libelle: f.format === "masterplan" ? "Ouvrir dans Master plan (.masterplan)" : `Exporter le Gantt en ${f.libelle}`, detail, cles: `exporter ${f.format}`, icone: f.format === "masterplan" ? "exporter" : "telecharger", executer: () => void exporterGantt(f.format) })) : []),
    ...(ciblesSerie.length ? [{ id: "serie", libelle: `Lancer la série : ${ciblesSerie.length} Gantt`, detail, cles: "générer cibles série", icone: "versions", executer: () => { ouvrirVolet("gardes"); void generer(); } } satisfies CommandeEcran] : []),
    ...(cochesGardes.length > 1 ? [{ id: "fusionner", libelle: `Fusionner les ${cochesGardes.length} Gantt cochés`, detail, cles: "fusion chemins liés", icone: "comparer", executer: () => fusionner(coches) } satisfies CommandeEcran] : []),
  ];

  return { p, session, actions, doc, vue, scene, reglages, regler, fige, garde, options, phasesChemin, phasesVue, lignesChoisies, volet, ouvrirVolet, ouvrirGarde, revenir, garder, renommerGarde, supprimerGardes, fusionner, nomCible, basculerProvision, retirerProvisions, demarquerTout, colorer, tracerCritique, reglerVision, reglerLegende, reglerUnites, commenterPhases, retouchesNonGardees, exportEnCours, exporterGantt, coches, cocher, setCoches, cochesGardes, exporterGroupe, exclues, exclure, niveauSerie, setNiveauSerie, visionSerie, setVisionSerie, avance, ciblesSerie, generer, commandes };
}

// Rend la main au navigateur : la barre de progression se dessine entre deux Gantt.
const souffler = () => new Promise<void>((suite) => setTimeout(suite));

export type Gantt = ReturnType<typeof useGantt>;

/** Date d'une tâche du planning M, pour la liste des cibles de la série. */
export const datesDe = (planning: PlanningLu, cle: string): { debut: Instant | null; fin: Instant | null } => {
  const t = planning.taches.find((x) => x.cle === cle);
  return { debut: t?.debut ?? null, fin: t?.fin ?? null };
};

// Catalogue de la palette : tout ce que font les boutons et les menus de l'écran courant, absent quand c'est impossible ; les phases et jalons de la page, pour y aller par leur nom ; l'aide.
import { ouvrirAide, rejouerVisite } from "../aide/etat";
import { PANNEAUX } from "../ecrans/cadre/BarreHaut";
import { useExports } from "../ecrans/cadre/Exporter";
import { useParcours } from "../ecrans/parcours";
import { BASCULES, champsCouleur, DATES_BARRES } from "../editeur/BarreOutils";
import { palier, useLocal } from "../editeur/local";
import { SELECTION_VIDE, useActions, useSession, type PanneauDroit, type Pose } from "../etat";
import { afficherInstantane, modifierGraphique } from "../modele";
import type { Graphique } from "../types";
import { basculerHabillage, useDire, useHabillage, type NomIcone } from "../ui";
import type { Commande } from "./resultats";

const texteDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Outils de pose, dans l'ordre de la barre d'outils. */
const OUTILS: { type: Pose; libelle: string; icone: NomIcone; cles?: string }[] = [
  { type: "texte", libelle: "Insérer un texte", icone: "texte" },
  { type: "rect", libelle: "Insérer un rectangle", icone: "rectangle", cles: "forme" },
  { type: "ellipse", libelle: "Insérer une ellipse", icone: "ellipse", cles: "forme cercle rond" },
  { type: "ligne", libelle: "Insérer un trait", icone: "trait", cles: "ligne" },
  { type: "fleche", libelle: "Insérer une flèche", icone: "fleche" },
  { type: "encadre", libelle: "Insérer un encadré de commentaire", icone: "commentaire", cles: "bulle note" },
  { type: "bande", libelle: "Insérer une période", icone: "calendrier", cles: "bande ombrée axe" },
  { type: "image", libelle: "Insérer une image", icone: "image", cles: "logo photo" },
  { type: "lien", libelle: "Tracer un lien entre deux phases ou jalons", icone: "lien", cles: "dépendance prédécesseur flèche" },
];

/** Panneaux de droite ouverts depuis la barre du haut. */
const DE_LA_BARRE: NonNullable<PanneauDroit>[] = ["proprietes", "regles", "instantanes", "masques", "gabarits"];
/** Onglets du panneau des propriétés, ouverts directement par la palette. */
const ONGLETS: { id: string; libelle: string; cles: string }[] = [{ id: "page", libelle: "Page", cles: "format marges fond titre logo en-tête pied zébrage" }, { id: "axe", libelle: "Axe du temps", cles: "échelle unités exercice bornes week-ends" }, { id: "structure", libelle: "Structure", cles: "couloirs sous-projets regroupement tri colonnes lignes" }, { id: "barres", libelle: "Barres", cles: "forme motif hauteur libellé style" }, { id: "jalons", libelle: "Jalons", cles: "symbole losange majeurs" }, { id: "couleurs", libelle: "Couleurs", cles: "palette natures" }, { id: "affichage", libelle: "Affichage", cles: "avancement référence échéance critique dates" }, { id: "legende", libelle: "Légende", cles: "entrées position" }, { id: "filtre", libelle: "Filtre d'affichage", cles: "masquer conditions" }];
/** Nom court de chaque export, pour « Exporter en … ». */
const COURTS: Record<string, string> = { png: "PNG", jpg: "JPG", svg: "SVG", pdf: "PDF", pptx: "PowerPoint", xlsx: "Excel", csv: "CSV" };

/** Toutes les commandes de l'écran courant ; calculé à l'ouverture de la palette seulement. */
export function useCommandes(): Commande[] {
  const session = useSession();
  const actions = useActions();
  const parcours = useParcours();
  const exports = useExports();
  const local = useLocal();
  const dire = useDire();
  const habillage = useHabillage();
  const { doc, vue, scene } = session;
  const commande = (section: Commande["section"], id: string, libelle: string, icone: NomIcone, executer: () => void, autres: Partial<Commande> = {}): Commande => ({ id: `${section}:${id}`, section, libelle, icone, executer, ...autres });

  const aide: Commande[] = [
    commande("aide", "aide", "Aide : le processus en six étapes", "aide", () => ouvrirAide("aide"), { raccourci: "F1", cles: "mode d'emploi formats" }),
    commande("aide", "raccourcis", "Raccourcis clavier", "clavier", () => ouvrirAide("raccourcis"), { raccourci: "?", cles: "touches" }),
    commande("aide", "preferences", "Préférences", "engrenage", () => ouvrirAide("preferences"), { raccourci: "Ctrl+,", cles: "réglages mouvement animation" }),
    commande("aide", "visite", "Rejouer la visite guidée", "presenter", rejouerVisite, { cles: "découverte tutoriel" }),
    commande("aide", "apropos", "À propos de Master plan", "info", () => ouvrirAide("apropos"), { cles: "version licence mentions légales journal des versions auteur" }),
    commande("aide", "habillage", habillage === "sombre" ? "Passer en habillage clair" : "Passer en habillage sombre", habillage === "sombre" ? "soleil" : "lune", () => {
      basculerHabillage({ x: innerWidth / 2, y: innerHeight / 2 }).catch((e: unknown) => dire(`Bascule d'habillage impossible : ${texteDe(e)}`, { ton: "erreur" }));
    }, { cles: "thème sombre clair couleurs" }),
  ];
  const nouveau = commande("document", "nouveau", "Nouveau document", "plus", () => parcours.nouveau(), { cles: "créer plannings assistant", poids: session.ecran === "accueil" ? 30 : 5 });
  const ouvrir = commande("document", "ouvrir", "Ouvrir un document…", "dossierOuvert", parcours.ouvrir, { raccourci: "Ctrl+O", cles: "masterplan", poids: session.ecran === "accueil" ? 20 : 5 });

  if (session.ecran === "accueil") {
    const recents = (parcours.recents ?? []).map((r) => commande("document", `recent:${r.id}`, `Rouvrir « ${r.titre} »`, "historique", () => void parcours.rouvrir(r.id), { detail: r.fichier ?? "jamais enregistré", cles: "récent" }));
    return [
      nouveau,
      ouvrir,
      commande("document", "exemple", "Essayer avec l'exemple", "tableauDeBord", parcours.essayerExemple, { cles: "démonstration", poids: 10 }),
      ...(parcours.reprise ? [commande("document", "reprendre", `Reprendre « ${parcours.reprise.doc.titre} »`, "historique", () => void parcours.reprendre(), { detail: "modifications non enregistrées", poids: 40 })] : []),
      ...recents,
      ...aide,
    ];
  }
  if (session.ecran !== "editeur" || !doc || !vue || !scene) return [nouveau, ouvrir, ...aide];

  const enregistrer = commande("document", "enregistrer", "Enregistrer", "enregistrer", () => void parcours.enregistrer(), { raccourci: "Ctrl+S", poids: 25 });
  if (session.attente?.mode === "miseAJour") return [enregistrer, commande("document", "abandonner", "Abandonner la mise à jour", "fermer", () => actions.attendre(null), { poids: 30 }), ...aide];

  const g = doc.graphique, a = g.afficher;
  const changer = (correctif: Partial<Graphique>) => actions.modifier((d) => modifierGraphique(d, correctif));
  const fichier: Commande[] = [
    enregistrer,
    commande("document", "enregistrerSous", "Enregistrer sous…", "enregistrer", () => void parcours.enregistrer(true), { raccourci: "Ctrl+Maj+S" }),
    commande("document", "mettreAJour", "Mettre à jour avec les nouveaux plannings…", "actualiser", () => parcours.demanderMiseAJour(), { cles: "échéance actualiser importer", poids: 20 }),
    commande("document", "plannings", "Plannings du document…", "versions", () => parcours.demanderPlannings(), { cles: "sous-projets ajouter retirer renommer sélection tâches", poids: 15 }),
    commande("document", "anonyme", "Copie anonymisée du document…", "oeilBarre", () => void parcours.copieAnonymisee(), { cles: "anonymiser partager confidentiel" }),
    nouveau,
    ouvrir,
    commande("document", "fermer", "Fermer et revenir à l'accueil", "accueil", parcours.fermer),
  ];

  const edition: Commande[] = [
    ...(session.peutAnnuler ? [commande("edition", "annuler", "Annuler", "annuler", actions.annuler, { raccourci: "Ctrl+Z", poids: 20 })] : []),
    ...(session.peutRetablir ? [commande("edition", "retablir", "Rétablir", "retablir", actions.retablir, { raccourci: "Ctrl+Y", poids: 10 })] : []),
    commande("edition", "tout", "Choisir toutes les phases et tous les jalons", "coche", () => actions.choisir({ genre: "element", ids: Object.keys(scene.geo.items) }), { raccourci: "Ctrl+A", cles: "sélectionner tout" }),
    ...(session.selection.ids.length ? [commande("edition", "aucun", "Ne rien choisir", "fermer", () => actions.choisir(SELECTION_VIDE), { raccourci: "Échap", cles: "désélectionner" })] : []),
  ];

  const inserer: Commande[] = [
    ...OUTILS.filter((o) => o.type !== session.pose).map((o) => commande("inserer", o.type, o.libelle, o.icone, () => actions.poser(o.type), { cles: `objet poser ${o.cles ?? ""}` })),
    ...(session.pose ? [commande("inserer", "relacher", "Relâcher l'outil de pose", "fermer", () => actions.poser(null), { raccourci: "Échap", poids: 10 })] : []),
  ];

  const couleurs: { valeur: string | null; libelle: string }[] = [{ valeur: "nature", libelle: "nature" }, { valeur: "source", libelle: "sous-projet" }, ...champsCouleur(doc).map((c) => ({ valeur: c.id, libelle: c.titre })), { valeur: null, libelle: "aucun champ (couleur des styles)" }];
  const miseEnForme: Commande[] = [
    commande("miseEnForme", "disposition", g.disposition === "frise" ? "Disposition gantt : une phase par ligne" : "Disposition frise : plusieurs phases par ligne", "lignes", () => changer({ disposition: g.disposition === "frise" ? "gantt" : "frise" }), { cles: "disposition frise gantt", poids: 10 }),
    ...couleurs.filter((c) => c.valeur !== g.couleurPar).map((c) => commande("miseEnForme", `couleur:${c.valeur ?? "aucune"}`, `Colorer les barres par ${c.libelle}`, "graphiqueBarres", () => changer({ couleurPar: c.valeur }), { cles: "couleur par champ palette" })),
  ];

  const affichage: Commande[] = [
    ...BASCULES.map((b) => commande("affichage", b.id, `${b.active(g) ? "Masquer" : "Afficher"} ${b.nom}`, b.active(g) ? "oeilBarre" : "oeil", () => changer(b.basculer(g)), { cles: b.cles })),
    ...DATES_BARRES.filter((d) => d.valeur !== a.dates).map((d) => commande("affichage", `dates:${d.valeur}`, `Dates des barres : ${d.nom}`, "calendrier", () => changer({ afficher: { ...a, dates: d.valeur } }))),
  ];

  const ouvrirPanneau = (p: NonNullable<PanneauDroit>, onglet?: string) => {
    // En plein écran, le rattachement cache les panneaux de droite : il repasse en volet.
    if (session.affectation === "plein") actions.reglerAffectation("tiers");
    actions.ouvrirPanneau(p, onglet);
  };
  const avecChoix: NonNullable<PanneauDroit>[] = session.selection.genre === "element" ? ["format"] : session.selection.genre === "objet" ? ["objet"] : [];
  const panneaux: Commande[] = [
    ...[...DE_LA_BARRE, ...avecChoix].map((p) => (session.panneau === p
      ? commande("panneaux", p, `Fermer le panneau « ${PANNEAUX[p].titre} »`, PANNEAUX[p].icone, () => actions.ouvrirPanneau(null))
      : commande("panneaux", p, PANNEAUX[p].titre, PANNEAUX[p].icone, () => ouvrirPanneau(p), { poids: p === "proprietes" ? 10 : 0 }))),
    ...ONGLETS.map((o) => commande("panneaux", `proprietes:${o.id}`, `Propriétés du graphique : ${o.libelle}`, "reglages", () => ouvrirPanneau("proprietes", o.id), { cles: o.cles })),
    ...(session.affectation !== "tiers" ? [commande("panneaux", "affectation:tiers", "Rattachement des tâches en volet", "panneauGauche", () => actions.reglerAffectation("tiers"), { cles: "phases rattacher tâches" })] : []),
    ...(session.affectation !== "plein" ? [commande("panneaux", "affectation:plein", "Rattachement des tâches en plein écran", "pleinEcran", () => actions.reglerAffectation("plein"), { cles: "phases rattacher tâches" })] : []),
    ...(session.affectation !== "masque" ? [commande("panneaux", "affectation:masque", "Masquer le rattachement des tâches", "panneauGauche", () => actions.reglerAffectation("masque"))] : []),
  ];

  const rang = doc.instantanes.findIndex((i) => i.id === doc.courant);
  const afficher = (id: string) => actions.modifier((d) => afficherInstantane(d, id));
  const instantanes: Commande[] = [
    ...(rang > 0 ? [commande("instantanes", "precedent", "Mise à jour précédente", "chevronGauche", () => afficher(doc.instantanes[rang - 1].id), { raccourci: "Alt+←", detail: doc.instantanes[rang - 1].libelle, poids: 10 })] : []),
    ...(rang < doc.instantanes.length - 1 ? [commande("instantanes", "suivant", "Mise à jour suivante", "chevronDroite", () => afficher(doc.instantanes[rang + 1].id), { raccourci: "Alt+→", detail: doc.instantanes[rang + 1].libelle, poids: 10 })] : []),
    ...doc.instantanes.filter((i) => i.id !== doc.courant).map((i) => commande("instantanes", `afficher:${i.id}`, `Afficher la mise à jour « ${i.libelle} »`, "versions", () => afficher(i.id), { cles: "version échéance" })),
  ];

  const exporter: Commande[] = exports.enCours ? [] : exports.actions.filter((x) => x.id !== "anonyme").map((x) => commande("exporter", x.id, COURTS[x.id] ? `Exporter en ${COURTS[x.id]}` : x.libelle, x.icone, x.lancer, { detail: COURTS[x.id] ? x.libelle : undefined, cles: "exporter télécharger fichier" }));

  const z = session.zoom === "ajuste" ? local.zoomAjuste : session.zoom;
  const zoom: Commande[] = session.affectation === "plein" ? [] : [
    ...(z < 4 ? [commande("zoom", "plus", "Zoom avant", "zoomPlus", () => actions.zoomer(palier(z, 1)), { raccourci: "Ctrl+molette", cles: "agrandir" })] : []),
    ...(z > 0.25 ? [commande("zoom", "moins", "Zoom arrière", "zoomMoins", () => actions.zoomer(palier(z, -1)), { cles: "réduire" })] : []),
    ...(session.zoom !== "ajuste" ? [commande("zoom", "ajuste", "Ajuster la page à la largeur", "colonnes", () => actions.zoomer("ajuste"))] : []),
    commande("zoom", "page", "Page entière", "pleinEcran", () => actions.zoomer(local.zoomPage)),
    ...(session.zoom !== 1 ? [commande("zoom", "reel", "Taille réelle (100 %)", "recherche", () => actions.zoomer(1))] : []),
  ];

  // Phases et jalons dessinés sur la page : y aller les choisit, ouvre leur format et les amène à l'écran.
  const sources = new Map(doc.sources.map((s) => [s.id, s.nom]));
  const allerA = (id: string) => {
    if (session.affectation === "plein") actions.reglerAffectation("tiers");
    actions.choisir({ genre: "element", ids: [id] });
    actions.ouvrirPanneau("format");
    requestAnimationFrame(() => document.querySelector(`.ed-centre [data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" }));
  };
  const elements: Commande[] = vue.items.filter((i) => !i.masque && scene.geo.items[i.id]).map((i) => commande("elements", i.id, i.nom, i.genre === "jalon" ? "drapeau" : "graphiqueBarres", () => allerA(i.id), { detail: `${i.genre === "jalon" ? "Jalon" : "Phase"} · ${sources.get(i.source) ?? ""}`, cles: `${i.court} ${sources.get(i.source) ?? ""}` }));

  return [...fichier, ...edition, ...inserer, ...miseEnForme, ...affichage, ...panneaux, ...instantanes, ...exporter, ...zoom, ...elements, ...aide];
}

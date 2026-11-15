// Barre d'outils de l'éditeur : insérer un objet ou un lien, disposition, couleur des barres, bascules d'affichage (liste partagée avec la palette), zoom ; boutons de panneaux fournis par le cadre, avant l'insertion et après le zoom.
import type { ReactNode } from "react";
import { useActions, useSession, type Pose } from "../etat";
import { champsDisponibles, modifierGraphique, planningDe, titreDe } from "../modele";
import type { DocumentMP, Graphique, Objet } from "../types";
import { Bouton, BoutonIcone, Menu, Segmente, type ElementMenu, type NomIcone } from "../ui";
import { palier, useLocal } from "./local";

/** Outils d'insertion, dans l'ordre de la barre. */
const OUTILS: { type: Objet["type"]; icone: NomIcone; libelle: string }[] = [
  { type: "texte", icone: "texte", libelle: "Texte : tracer sa zone, ou cliquer" },
  { type: "rect", icone: "rectangle", libelle: "Rectangle" },
  { type: "ellipse", icone: "ellipse", libelle: "Ellipse" },
  { type: "ligne", icone: "trait", libelle: "Trait (Maj : à 45°)" },
  { type: "fleche", icone: "fleche", libelle: "Flèche (Maj : à 45°)" },
  { type: "encadre", icone: "commentaire", libelle: "Encadré de commentaire" },
  { type: "bande", icone: "calendrier", libelle: "Période : glisser sur l'axe du temps" },
  { type: "image", icone: "image", libelle: "Image : cliquer où la poser" },
];

/** Bascule d'affichage : groupe et libellé du menu Affichage, nom dit par la palette (« Afficher … »), état lu dans le graphique et correctif qui l'inverse. */
export interface BasculeAffichage {
  id: string;
  groupe: "Phases" | "Jalons" | "Page";
  libelle: string;
  nom: string;
  cles?: string;
  active: (g: Graphique) => boolean;
  basculer: (g: Graphique) => Partial<Graphique>;
}
// Bascule d'une case de `afficher`.
const affichee = (cle: Exclude<keyof Graphique["afficher"], "dates" | "ecarts">, groupe: BasculeAffichage["groupe"], libelle: string, nom: string, cles?: string): BasculeAffichage => ({ id: cle, groupe, libelle, nom, cles, active: (g) => g.afficher[cle], basculer: (g) => ({ afficher: { ...g.afficher, [cle]: !g.afficher[cle] } }) });

/** Liste unique des bascules d'affichage : le menu Affichage les range sous leur groupe, la palette les propose une à une. */
export const BASCULES: BasculeAffichage[] = [
  affichee("avancement", "Phases", "Avancement", "l'avancement", "pourcentage achevé"),
  affichee("pourcentage", "Phases", "Pourcentage d'avancement", "le pourcentage d'avancement"),
  affichee("reference", "Phases", "Référence", "la référence", "baseline planifié"),
  affichee("echeance", "Phases", "Échéances", "les échéances", "deadline"),
  affichee("critique", "Phases", "Chemin critique", "le chemin critique"),
  affichee("glissements", "Phases", "Glissements", "les glissements", "retard écart mise à jour précédente"),
  affichee("liens", "Phases", "Liens des plannings", "les liens des plannings", "prédécesseurs dépendances"),
  affichee("datesJalons", "Jalons", "Dates des jalons", "les dates des jalons"),
  affichee("jalonsMajeurs", "Jalons", "Ligne des jalons majeurs", "la ligne des jalons majeurs"),
  affichee("jalonsSurLignes", "Jalons", "Jalons sur les lignes", "les jalons sur les lignes"),
  affichee("dateEtat", "Page", "Date d'état", "la date d'état", "aujourd'hui trait"),
  affichee("legende", "Page", "Légende", "la légende"),
  { id: "zebre", groupe: "Page", libelle: "Zébrage des lignes", nom: "le zébrage des lignes", active: (g) => g.page.zebre, basculer: (g) => ({ page: { ...g.page, zebre: !g.page.zebre } }) },
  { id: "weekends", groupe: "Page", libelle: "Week-ends ombrés", nom: "les week-ends ombrés", active: (g) => g.axe.weekends, basculer: (g) => ({ axe: { ...g.axe, weekends: !g.axe.weekends } }) },
  { id: "axeBas", groupe: "Page", libelle: "Axe du temps répété en bas", nom: "l'axe du temps répété en bas", active: (g) => g.axe.bas, basculer: (g) => ({ axe: { ...g.axe, bas: !g.axe.bas } }) },
  { id: "titre", groupe: "Page", libelle: "Titre", nom: "le titre", active: (g) => g.titre.afficher, basculer: (g) => ({ titre: { ...g.titre, afficher: !g.titre.afficher } }) },
  { id: "chiffres", groupe: "Page", libelle: "Chiffres clés", nom: "les chiffres clés", active: (g) => g.titre.chiffres, basculer: (g) => ({ titre: { ...g.titre, chiffres: !g.titre.chiffres } }) },
];
/** Dates écrites près des barres : libellé du sous-menu, et ce que dit la palette après « Dates des barres : ». */
export const DATES_BARRES: { valeur: Graphique["afficher"]["dates"]; libelle: string; nom: string }[] = [{ valeur: "aucune", libelle: "Aucune", nom: "aucune" }, { valeur: "fin", libelle: "Fin", nom: "la fin" }, { valeur: "debutFin", libelle: "Début et fin", nom: "début et fin" }];

/** Champs texte des plannings du document, sans doublon : ceux qui peuvent colorer les barres. */
export function champsCouleur(doc: DocumentMP) {
  const champs = doc.sources.flatMap((s) => planningDe(doc, s.id)?.champs ?? []);
  const vus = new Set<string>(["source", "nature", "nom"]);
  return champsDisponibles(champs).filter((c) => (c.type === "texte" || c.type === "indicateur") && !vus.has(c.id) && vus.add(c.id)).map((c) => ({ id: c.id, titre: titreDe(c.id, champs) }));
}

/** `debut` et `fin` : boutons de panneaux posés par le cadre ; avec eux, les outils se centrent et le zoom se cale à droite. */
export function BarreOutils({ debut, fin }: { debut?: ReactNode; fin?: ReactNode }) {
  const session = useSession();
  const actions = useActions();
  const local = useLocal();
  const { doc } = session;
  if (!doc) return <div className="ed-barre" role="toolbar" aria-label="Outils de l'éditeur" />;
  const g = doc.graphique, a = g.afficher;
  const changer = (correctif: Partial<Graphique>) => actions.modifier((d) => modifierGraphique(d, correctif));
  const outil = (type: Pose) => actions.poser(session.pose === type ? null : type);
  const z = session.zoom === "ajuste" ? local.zoomAjuste : session.zoom;
  const champs = champsCouleur(doc);
  const titreCouleur = g.couleurPar === null ? "Aucune" : g.couleurPar === "nature" ? "Nature" : g.couleurPar === "source" ? "Sous-projet" : titreDe(g.couleurPar, doc.sources.flatMap((s) => planningDe(doc, s.id)?.champs ?? []));
  const couleurs: ElementMenu[] = [
    { libelle: "Par nature", coche: g.couleurPar === "nature", action: () => changer({ couleurPar: "nature" }) },
    { libelle: "Par sous-projet", coche: g.couleurPar === "source", action: () => changer({ couleurPar: "source" }) },
    { type: "sousMenu", libelle: "Par champ", icone: "colonnes", elements: champs.map((c) => ({ libelle: c.titre, coche: g.couleurPar === c.id, action: () => changer({ couleurPar: c.id }) })) },
    { type: "separateur" },
    { libelle: "Aucune : couleur des styles", coche: g.couleurPar === null, action: () => changer({ couleurPar: null }) },
  ];
  // Menu Affichage : chaque groupe sous son titre ; les dates des barres en sous-menu, à la fin des phases.
  const affichage: ElementMenu[] = (["Phases", "Jalons", "Page"] as const).flatMap((groupe): ElementMenu[] => [
    { type: "titre", libelle: groupe },
    ...BASCULES.filter((b) => b.groupe === groupe).map((b): ElementMenu => ({ libelle: b.libelle, coche: b.active(g), action: () => changer(b.basculer(g)) })),
    ...(groupe === "Phases" ? [{ type: "sousMenu", libelle: "Dates des barres", icone: "calendrier", elements: DATES_BARRES.map((d) => ({ libelle: d.libelle, coche: a.dates === d.valeur, action: () => changer({ afficher: { ...a, dates: d.valeur } }) })) } as const] : []),
  ]);
  const zooms: ElementMenu[] = [
    ...[0.5, 0.75, 1, 1.5, 2, 4].map((v): ElementMenu => ({ libelle: `${v * 100} %`, coche: session.zoom === v, action: () => actions.zoomer(v) })),
    { type: "separateur" },
    { libelle: "Ajuster à la largeur", icone: "colonnes", coche: session.zoom === "ajuste", action: () => actions.zoomer("ajuste") },
    { libelle: "Page entière", icone: "pleinEcran", action: () => actions.zoomer(local.zoomPage) },
  ];

  return (
    <div className={`ed-barre${debut || fin ? " ed-barre-centree" : ""}`} role="toolbar" aria-label="Outils de l'éditeur" data-essai="barre-outils">
      <div className="ed-barre-milieu">
        {debut && <>{debut}<span className="ed-separateur" aria-hidden="true" /></>}
        <div className="ed-groupe" role="group" aria-label="Insérer">
          {OUTILS.map((o) => <BoutonIcone key={o.type} icone={o.icone} libelle={o.libelle} taille="petit" placementInfobulle="bottom" actif={session.pose === o.type} data-outil={o.type} onClick={() => outil(o.type)} />)}
          <BoutonIcone icone="lien" libelle="Lien : glisser d'une phase ou d'un jalon à l'autre" taille="petit" placementInfobulle="bottom" actif={session.pose === "lien"} data-outil="lien" onClick={() => outil("lien")} />
        </div>
        <span className="ed-separateur" aria-hidden="true" />
        <Segmente taille="petit" libelle="Disposition" valeur={g.disposition} options={[{ valeur: "frise", libelle: "Frise" }, { valeur: "gantt", libelle: "Gantt" }]} onChange={(disposition) => changer({ disposition })} />
        <span className="ed-separateur" aria-hidden="true" />
        <Menu elements={couleurs}>
          <Bouton variante="discret" taille="petit" icone="graphiqueBarres" iconeFin="chevronBas" data-essai="couleur">{`Couleur : ${titreCouleur}`}</Bouton>
        </Menu>
        <Menu elements={affichage}>
          <Bouton variante="discret" taille="petit" icone="oeil" iconeFin="chevronBas" data-essai="affichage">Affichage</Bouton>
        </Menu>
      </div>
      <div className="ed-barre-cote">
        <div className="ed-groupe ed-zoom" role="group" aria-label="Zoom">
          <BoutonIcone icone="zoomMoins" libelle="Zoom arrière" taille="petit" placementInfobulle="bottom" data-essai="zoom-moins" disabled={z <= 0.25} onClick={() => actions.zoomer(palier(z, -1))} />
          <Menu elements={zooms}>
            <button type="button" className="ed-zoom-valeur" data-essai="zoom-valeur" aria-label="Zoom">{`${Math.round(z * 100)} %`}</button>
          </Menu>
          <BoutonIcone icone="zoomPlus" libelle="Zoom avant" raccourci="Ctrl+molette" taille="petit" placementInfobulle="bottom" data-essai="zoom-plus" disabled={z >= 4} onClick={() => actions.zoomer(palier(z, 1))} />
          <BoutonIcone icone="pleinEcran" libelle="Ajuster à la largeur" taille="petit" placementInfobulle="bottom" actif={session.zoom === "ajuste"} data-essai="zoom-ajuste" onClick={() => actions.zoomer("ajuste")} />
        </div>
        {fin && <><span className="ed-separateur" aria-hidden="true" />{fin}</>}
      </div>
    </div>
  );
}

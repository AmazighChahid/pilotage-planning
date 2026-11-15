// Écran Gantt (A38 à A51) : le Gantt du chemin de la cible sur le canevas de Master plan, dans une session Master plan locale à l'écran ; barre de réglages de l'analyse, outils et panneaux de format de Master plan, volets des provisions, des graphiques et des Gantt gardés. L'écran reçoit tout par ses propriétés.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { BarreOutils, Canevas } from "../../../editeur";
import { FournisseurSession } from "../../../etat";
import { formater } from "../../../modele";
import { Format, FormatObjet } from "../../../panneaux/format";
import { Proprietes } from "../../../panneaux/proprietes";
import { Regles } from "../../../panneaux/regles";
import { BoutonIcone, Compteur, correspond, Icone, Separateur, transitionFerme, transitionImmediate, usePreference, Vide, type NomIcone } from "../../../ui";
import { GRIS_PILOTAGE, ROUGE_PROVISION } from "../../calcul/gantt";
import { chiffrer } from "../../calcul/phases";
import { BarreReglages } from "./BarreReglages";
import { Graphiques } from "./Graphiques";
import { fabriquerDepart, useGantt, type Fabrication, type Gantt, type ProprietesEcranGantt } from "./session";
import { VoletGardes } from "./VoletGardes";
import { VoletProvisions } from "./VoletProvisions";
import "./gantt.css";

// Jours d'un mois de calendrier moyen.
const MOIS = 365 / 12;

/** Volets de l'analyse et panneaux de Master plan montrés à droite de la page : leur titre, leur icône, leur contenu ; les panneaux de format portent leur propre en-tête. */
const VOLETS: Record<string, { titre: string; icone: NomIcone; contenu: ComponentType<{ g: Gantt }>; sansTete?: boolean }> = {
  provisions: { titre: "Provisions du chemin", icone: "indicateur", contenu: VoletProvisions },
  graphiques: { titre: "Graphiques de provisions", icone: "courbe", contenu: Graphiques },
  gardes: { titre: "Gantt gardés, série, fusion", icone: "dossier", contenu: VoletGardes },
  proprietes: { titre: "Propriétés du graphique", icone: "reglages", contenu: Proprietes },
  regles: { titre: "Règles de mise en forme", icone: "filtre", contenu: Regles },
  format: { titre: "Format de l'élément", icone: "modifier", contenu: Format, sansTete: true },
  objet: { titre: "Format de l'objet", icone: "rectangle", contenu: FormatObjet, sansTete: true },
};

export function EcranGantt(p: ProprietesEcranGantt) {
  // Le Gantt de départ est fabriqué une fois ; la session locale le tient ensuite, avec ses retouches et son historique.
  const [depart] = useState(() => fabriquerDepart(p));
  return (
    <FournisseurSession depart={{ doc: depart?.fabrique ?? null, ecran: "editeur", affectation: "masque" }}>
      <Cadre p={p} depart={depart} />
    </FournisseurSession>
  );
}

function Cadre({ p, depart }: { p: ProprietesEcranGantt; depart: Fabrication | null }) {
  const g = useGantt(p, depart);
  const { doc } = g;
  useAnnulerLeGantt(g);
  // Commandes de l'écran dans la palette de l'étude ; sur le banc, personne ne les reçoit.
  (p.useCommandes ?? sansCommandes)(g.commandes);
  const ouvert = g.volet ?? g.session.panneau;
  const volet = ouvert && ouvert in VOLETS ? ouvert : null;
  return (
    <div className="gt" data-essai="gantt-racine" data-niveau={g.reglages.niveau} data-pilotage={g.reglages.pilotage} data-lignes={g.scene?.geo.lignes.length ?? 0} data-garde={g.garde?.id ?? ""} data-volet={volet ?? ""}>
      <BarreReglages g={g} />
      {doc && !g.fige && <Bandeau g={g} />}
      {doc && <div className="gt-outils"><BarreOutils /></div>}
      <div className="gt-corps">
        <section className="gt-page" aria-label="Gantt du chemin">
          {doc ? <Canevas /> : <SansPhase p={p} />}
        </section>
        <AnimatePresence initial={false}>
          {volet && <PanneauDroit key="droite" g={g} volet={volet} />}
        </AnimatePresence>
      </div>
    </div>
  );
}

const sansCommandes: NonNullable<ProprietesEcranGantt["useCommandes"]> = () => undefined;

const estChamp =(cible: EventTarget | null): boolean => cible instanceof HTMLElement && (cible.isContentEditable || cible.matches("input, textarea, select"));

/** Ctrl+Z, Ctrl+Y et Ctrl+Maj+Z annulent et rétablissent le Gantt tant qu'il a un pas à rendre : la frappe est prise avant les écouteurs de la page (ceux de l'étude, s'il y en a), qui ne la reçoivent plus ; sans pas à rendre, elle leur revient. */
function useAnnulerLeGantt(g: Gantt) {
  const etat = useRef(g);
  etat.current = g;
  useEffect(() => {
    const ecouter = (e: KeyboardEvent) => {
      if (estChamp(e.target)) return;
      const { session, actions } = etat.current;
      const annuler = correspond(e, "Ctrl+Z") && session.peutAnnuler, retablir = (correspond(e, "Ctrl+Y") || correspond(e, "Ctrl+Maj+Z")) && session.peutRetablir;
      if (!annuler && !retablir) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (annuler) actions.annuler(); else actions.retablir();
    };
    window.addEventListener("keydown", ecouter, true);
    return () => window.removeEventListener("keydown", ecouter, true);
  }, []);
}

/** Bandeau « Planning au … » (A42) : pilotage et provision du chemin, reste à faire, durée totale ; les nombres défilent quand une provision change. */
function Bandeau({ g }: { g: Gantt }) {
  const c = chiffrer(g.phasesChemin, g.p.m.date);
  return (
    <div className="gt-bandeau" data-essai="bandeau" data-pilotage={c.pilotage} data-provision={c.provision}>
      <span>Planning au <b className="chiffres">{formater(g.p.m.date, "JJ/MM/AAAA")}</b></span>
      <span><i style={{ background: GRIS_PILOTAGE }} />Pilotage <b><Compteur valeur={c.pilotage} /> j ouvrés</b></span>
      <span><i style={{ background: ROUGE_PROVISION }} />Provision <b><Compteur valeur={c.provision} /> j ouvrés</b></span>
      {c.reste !== null && <span>Reste <b><Compteur valeur={c.reste / MOIS} decimales={1} /> mois</b>{c.partProvision !== null && <>, dont <b><Compteur valeur={c.partProvision} /> %</b> de provision</>}</span>}
      <span>Durée totale <b><Compteur valeur={c.duree / MOIS} decimales={1} /> mois</b></span>
      {g.reglages.pilotage && <span className="gt-mention">Vue pilotage : barres sans provisions</span>}
      {g.p.m1 === null && <span className="gt-mention" data-essai="sans-m1">Sans planning M-1 : vision M-1 et évolution des provisions indisponibles</span>}
    </div>
  );
}

/** Message sans phase (A38) : sans cible, ou sans chemin pour la cible. */
function SansPhase({ p }: { p: ProprietesEcranGantt }) {
  return (
    <div className="gt-vide" data-essai="sans-phase">
      {p.vide ? <Vide illustration={p.cible ? "recherche" : "comparaison"} titre={p.vide.titre} texte={p.vide.texte} /> : p.cible
        ? <Vide illustration="recherche" titre="Aucune phase à dessiner" texte={`Le chemin de « ${p.cible.nom} » est vide dans le planning M : la cible n'y est pas, ou n'a pas de date. Le Gantt a besoin d'au moins une activité.`} />
        : <Vide illustration="comparaison" titre="Aucune cible choisie" texte="Choisir une cible dans l'écran Chemins : le Gantt de son chemin se dessine ici, une ligne par phase. Les Gantt gardés restent ouvrables depuis « Gardés »." />}
    </div>
  );
}

/** Panneau de droite : un volet de l'analyse, ou un panneau de Master plan ; largeur réglable et retenue. */
function PanneauDroit({ g, volet }: { g: Gantt; volet: string }) {
  const [largeur, setLargeur] = usePreference("gantt.panneau.largeur", 380);
  const [glisse, setGlisse] = useState(false);
  const { titre, icone, contenu: Contenu, sansTete } = VOLETS[volet];
  const fermer = () => { g.ouvrirVolet(null); g.actions.ouvrirPanneau(null); };
  return (
    <motion.aside className="gt-droite" aria-label={titre} initial={{ width: 0, opacity: 0 }} animate={{ width: largeur, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={glisse ? transitionImmediate : transitionFerme} data-essai="panneau-droit" data-panneau={volet}>
      <Separateur valeur={largeur} onChange={setLargeur} min={320} max={620} cote="droite" libelle="Largeur du panneau de droite" onGlisse={setGlisse} />
      <div className="gt-droite-cadre" style={{ width: largeur }}>
        {!sansTete && (
          <header className="gt-droite-tete">
            <Icone nom={icone} taille={16} />
            <h2>{titre}</h2>
            <BoutonIcone icone="fermer" taille="petit" libelle="Fermer le panneau" onClick={fermer} data-essai="fermer-panneau" />
          </header>
        )}
        <div className="gt-droite-corps" key={volet}>
          <Contenu g={g} />
        </div>
      </div>
    </motion.aside>
  );
}

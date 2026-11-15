// Cadre de l'éditeur : barre du haut, barre d'outils (avec les boutons des panneaux), panneau de rattachement à gauche (volet à largeur réglable, plein écran, masqué), page au centre, panneau de droite, barre d'état ; l'écran des changements prend la place pendant une mise à jour.
import { AnimatePresence, motion } from "motion/react";
import { useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { BarreOutils, Canevas } from "../editeur";
import { useActions, useSession, type PanneauDroit } from "../etat";
import { Affectation } from "../panneaux/affectation";
import { Format, FormatObjet } from "../panneaux/format";
import { Gabarits } from "../panneaux/gabarits";
import { Changements, Instantanes } from "../panneaux/instantanes";
import { Masques } from "../panneaux/masques";
import { Proprietes } from "../panneaux/proprietes";
import { Regles } from "../panneaux/regles";
import { BoutonIcone, Icone, Separateur, transitionFerme, transitionImmediate, usePreference } from "../ui";
import { BarreEtat } from "./cadre/BarreEtat";
import { BarreHaut, DE_LA_BARRE, PANNEAUX } from "./cadre/BarreHaut";
import { MiseAJour } from "./cadre/MiseAJour";
import { PlanningsDocument } from "./cadre/PlanningsDocument";
import { useDepotPage } from "./communs";
import { Limite } from "./Limite";
import { useParcours } from "./parcours";

const COMPOSANTS: Record<NonNullable<PanneauDroit>, ComponentType> = { proprietes: Proprietes, format: Format, objet: FormatObjet, regles: Regles, instantanes: Instantanes, masques: Masques, gabarits: Gabarits };

// Panneaux qui portent leur propre en-tête (nom de l'élément ou de l'objet, fermeture) : le cadre n'en pose pas (D6).
const AVEC_EN_TETE: PanneauDroit[] = ["format", "objet"];

/** Panneau de droite : titre, fermeture, contenu du lot qui le porte ; largeur réglable et retenue. */
function PanneauDeDroite({ panneau }: { panneau: NonNullable<PanneauDroit> }) {
  const actions = useActions();
  const [largeur, setLargeur] = usePreference("panneauDroit.largeur", 340);
  const [glisse, setGlisse] = useState(false);
  const Composant = COMPOSANTS[panneau];
  return (
    <motion.aside className="ed-droite" aria-label={PANNEAUX[panneau].titre} initial={{ width: 0, opacity: 0 }} animate={{ width: largeur, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={glisse ? transitionImmediate : transitionFerme} data-essai="panneau-droit" data-panneau={panneau}>
      <Separateur valeur={largeur} onChange={setLargeur} min={280} max={640} cote="droite" libelle="Largeur du panneau de droite" onGlisse={setGlisse} />
      <div className="ed-droite-cadre" style={{ width: largeur }}>
        {!AVEC_EN_TETE.includes(panneau) && (
        <header className="ed-droite-tete">
          <Icone nom={PANNEAUX[panneau].icone} taille={16} />
          <h2>{PANNEAUX[panneau].titre}</h2>
          <BoutonIcone icone="fermer" taille="petit" libelle="Fermer le panneau" onClick={() => actions.ouvrirPanneau(null)} />
        </header>
        )}
        <div className="ed-droite-corps">
          <Limite nom={PANNEAUX[panneau].titre} compacte key={panneau}>
            <Composant />
          </Limite>
        </div>
      </div>
    </motion.aside>
  );
}

/** Panneau de rattachement : en volet, largeur réglable par son bord et retenue (un tiers du corps tant qu'elle n'a pas été réglée), bornée de 300 px à 70 % du corps ; ou en plein écran. */
function PanneauDeGauche({ plein, corps }: { plein: boolean; corps: number }) {
  const [reglee, setReglee] = usePreference("panneauGauche.largeur", 0);
  const [glisse, setGlisse] = useState(false);
  const min = 300;
  const max = Math.max(min, Math.round(corps * 0.7));
  const largeur = Math.min(max, Math.max(min, reglee || Math.round(corps / 3)));
  return (
    <motion.aside className="ed-gauche" aria-label="Rattachement des tâches" initial={{ width: 0, opacity: 0 }} animate={{ width: plein ? "100%" : largeur, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={glisse ? transitionImmediate : transitionFerme} data-essai="panneau-gauche">
      <Limite nom="Rattachement des tâches" compacte><Affectation /></Limite>
      {!plein && <Separateur valeur={largeur} onChange={setReglee} min={min} max={max} cote="gauche" libelle="Largeur du panneau de rattachement" onGlisse={setGlisse} />}
    </motion.aside>
  );
}

/** Bouton de la barre d'outils qui masque ou affiche le panneau de rattachement. */
function BoutonAffectation() {
  const session = useSession();
  const actions = useActions();
  const masque = session.affectation === "masque";
  return <BoutonIcone icone="panneauGauche" libelle={masque ? "Afficher le rattachement des tâches" : "Masquer le rattachement des tâches"} taille="petit" actif={!masque} onClick={() => actions.reglerAffectation(masque ? "tiers" : "masque")} placementInfobulle="bottom" data-essai="panneau-affectation" />;
}

/** Boutons de la barre d'outils qui ouvrent ou ferment chaque panneau de droite. */
function BoutonsPanneaux() {
  const session = useSession();
  const actions = useActions();
  return (
    <div className="ed-groupe ed-panneaux" role="group" aria-label="Panneaux de droite" data-essai="panneaux-droite">
      {DE_LA_BARRE.map((p) => <BoutonIcone key={p} icone={PANNEAUX[p].icone} libelle={PANNEAUX[p].titre} taille="petit" actif={session.panneau === p} onClick={() => actions.ouvrirPanneau(session.panneau === p ? null : p)} placementInfobulle="bottom" data-essai={`panneau-${p}`} />)}
    </div>
  );
}

export function Editeur() {
  const session = useSession();
  const parcours = useParcours();
  const { gestionnaires, voile } = useDepotPage(parcours.recevoir, parcours.plannings !== null ? { titre: "Déposez les plannings à ajouter", texte: "Chacun devient un sous-projet du document, après lecture et vérification dans la fenêtre des plannings." } : { titre: "Déposez les plannings de la mise à jour", texte: "Ils sont rapprochés des sous-projets par leur nom de fichier. Un document .masterplan s'ouvre à la place de celui-ci." });
  // Largeur du corps : le panneau de rattachement en prend un tiers par défaut et 70 % au plus.
  const corps = useRef<HTMLElement>(null);
  const [largeurCorps, setLargeurCorps] = useState(0);
  useLayoutEffect(() => {
    if (!corps.current) return;
    setLargeurCorps(corps.current.getBoundingClientRect().width);
    const observateur = new ResizeObserver(([e]) => setLargeurCorps(e.contentRect.width));
    observateur.observe(corps.current);
    return () => observateur.disconnect();
  }, [!!session.doc]);
  if (!session.doc) return null;
  const enMiseAJour = session.attente?.mode === "miseAJour";
  const affectation = session.affectation;
  return (
    <div className="ec ed" data-affectation={affectation} {...gestionnaires}>
      <BarreHaut />
      {/* En plein écran, le rattachement prend tout l'écran sous la barre du haut : la barre d'outils de la page se retire. */}
      {!enMiseAJour && affectation !== "plein" && (
        <div className="ed-outils">
          <Limite nom="Barre d'outils" compacte><BarreOutils debut={<BoutonAffectation />} fin={<BoutonsPanneaux />} /></Limite>
        </div>
      )}
      <main ref={corps} className="ed-corps vue-ecran" data-essai="editeur">
        {enMiseAJour ? (
          <div className="ed-changements"><Limite nom="Écran des changements"><Changements /></Limite></div>
        ) : (
          <>
            <AnimatePresence initial={false}>
              {affectation !== "masque" && <PanneauDeGauche key="affectation" plein={affectation === "plein"} corps={largeurCorps} />}
            </AnimatePresence>
            <section className="ed-centre" aria-label="Page">
              <Limite nom="Page" compacte><Canevas /></Limite>
            </section>
            <AnimatePresence initial={false}>
              {session.panneau && affectation !== "plein" && <PanneauDeDroite key="droite" panneau={session.panneau} />}
            </AnimatePresence>
          </>
        )}
      </main>
      <BarreEtat />
      {voile}
      <MiseAJour />
      <PlanningsDocument />
    </div>
  );
}

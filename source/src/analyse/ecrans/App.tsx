// Cadre commun de l'analyse (A66, A67) : session, lectures et parcours des fichiers ; accueil sans étude ; avec une étude, barre du haut, rail de navigation, écran courant dans sa limite d'erreur (son premier calcul signalé au-delà d'une demi-seconde), fiche d'une tâche en tiroir, palette de commandes, raccourcis, dépôt d'un planning n'importe où sur la page. #communs montre le banc des composants communs, #galerie celle du système d'interface.
import { useEffect, useRef, useState, type ComponentType } from "react";
import "../../ecrans/ecrans.css";
import { useDepotPage } from "../../ecrans/communs";
import { Bouton, FournisseurInterface, Galerie, useDire, useRaccourci } from "../../ui";
import { FournisseurEtude, useActions, useSession, type Ecran } from "../etat";
import { choisirCible } from "../modele";
import { Accueil } from "./Accueil";
import "./analyse.css";
import { BarreHaut } from "./BarreHaut";
import { Chemins } from "./Chemins";
import { FicheTache } from "./communs";
import Banc from "./communs/banc";
import { DeuxMla } from "./DeuxMla";
import { Ecarts } from "./Ecarts";
import { Gantt } from "./Gantt";
import { FournisseurLectures } from "./lectures";
import { Limite } from "./Limite";
import { entreeDe, RAIL } from "./navigation";
import { Palette } from "./Palette";
import { Parametres } from "./Parametres";
import { FournisseurParcours, useParcours } from "./parcours";
import { Plannings } from "./Plannings";
import { Preparation } from "./Preparation";
import { Qualite } from "./Qualite";
import { Rail } from "./Rail";
import { Rapport } from "./Rapport";
import { Synthese } from "./Synthese";

/** Composant de chaque écran du rail : un fichier par écran, que son lot remplit sans toucher au cadre. */
const ECRANS: Record<Exclude<Ecran, "accueil">, ComponentType> = { plannings: Plannings, synthese: Synthese, qualite: Qualite, ecarts: Ecarts, chemins: Chemins, gantt: Gantt, "2mla": DeuxMla, rapport: Rapport, parametres: Parametres };
/** Écrans sans calcul de l'analyse : affichés sans indicateur de premier calcul. */
const SANS_CALCUL: Ecran[] = ["plannings", "parametres"];

function Cadre() {
  const session = useSession();
  const actions = useActions();
  const parcours = useParcours();
  const dire = useDire();
  const { etude, ecran } = session;
  // Écrans déjà calculés depuis le dernier changement de M, M-1 ou des paramètres (SA-39).
  const calcules = useRef<{ contexte: unknown[]; ecrans: Set<Ecran> }>({ contexte: [], ecrans: new Set() });
  const contexte = [session.m, session.m1, etude?.parametres];
  if (contexte.some((v, i) => v !== calcules.current.contexte[i])) calcules.current = { contexte, ecrans: new Set(SANS_CALCUL) };
  const { gestionnaires, voile } = useDepotPage(parcours.recevoir, etude ? { titre: "Déposez le planning suivant", texte: "Il s'ajoute à l'étude comme une nouvelle version ; M et M-1 deviennent les deux versions les plus récentes." } : { titre: "Déposez un ou deux plannings", texte: "MS Project, XML, Primavera P6, Excel ou CSV : une étude s'ouvre. Une étude .analyse s'ouvre directement." });

  // Raccourcis de l'étude : annuler, rétablir, écran précédent et suivant du rail.
  const voisin = (pas: number) => {
    const rang = RAIL.findIndex((e) => e.ecran === ecran);
    const cible = RAIL[rang + pas];
    if (rang >= 0 && cible) actions.aller(cible.ecran);
  };
  const ouverte = etude !== null;
  useRaccourci("Ctrl+Z", actions.annuler, { actif: ouverte });
  useRaccourci("Ctrl+Y", actions.retablir, { actif: ouverte });
  useRaccourci("Ctrl+Maj+Z", actions.retablir, { actif: ouverte });
  useRaccourci("Alt+↑", () => voisin(-1), { actif: ouverte });
  useRaccourci("Alt+↓", () => voisin(1), { actif: ouverte });

  if (!etude || ecran === "accueil") {
    return (
      <div className="ec ac an" {...gestionnaires} data-ecran="accueil">
        <Limite nom="Accueil"><Accueil /></Limite>
        {voile}
        <Palette />
      </div>
    );
  }
  const Courant = ECRANS[ecran];
  const prendrePourCible = (cle: string, nom: string) => {
    actions.modifier((e) => choisirCible(e, cle));
    dire(`Cible de l'étude : « ${nom} ».`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  return (
    <div className="ec an" {...gestionnaires} data-ecran={ecran}>
      <BarreHaut />
      <div className="an-corps">
        <Rail />
        <main className="an-ecran vue-ecran" data-essai={`ecran-${ecran}`}>
          <Limite nom={entreeDe(ecran)?.libelle ?? ecran} key={`${etude.id}:${ecran}`}><Preparation premier={!calcules.current.ecrans.has(ecran)} onPret={() => calcules.current.ecrans.add(ecran)}><Courant /></Preparation></Limite>
        </main>
        <FicheTache cle={session.tache} m={session.m} m1={session.m1} onFermer={() => actions.ouvrirTache(null)} onTache={actions.ouvrirTache} pied={(tache) => (
          <>
            <Bouton variante="secondaire" taille="petit" icone="drapeau" disabled={etude.cible === tache.cle} onClick={() => prendrePourCible(tache.cle, tache.nom)} data-essai="fiche-cible">{etude.cible === tache.cle ? "Cible de l'étude" : "Prendre pour cible"}</Bouton>
            <Bouton variante="discret" taille="petit" icone="lien" onClick={() => { if (etude.cible !== tache.cle) prendrePourCible(tache.cle, tache.nom); actions.aller("chemins"); }}>Voir son chemin</Bouton>
          </>
        )} />
      </div>
      {voile}
      <Palette />
    </div>
  );
}

/** Application Analyse planning. */
export function App() {
  const [dieze, setDieze] = useState(location.hash);
  useEffect(() => {
    const suivre = () => setDieze(location.hash);
    window.addEventListener("hashchange", suivre);
    return () => window.removeEventListener("hashchange", suivre);
  }, []);
  return (
    <FournisseurInterface>
      {dieze === "#galerie" ? <Galerie /> : dieze === "#communs" ? <Banc /> : (
        <FournisseurEtude>
          <FournisseurLectures>
            <FournisseurParcours>
              <Cadre />
            </FournisseurParcours>
          </FournisseurLectures>
        </FournisseurEtude>
      )}
    </FournisseurInterface>
  );
}

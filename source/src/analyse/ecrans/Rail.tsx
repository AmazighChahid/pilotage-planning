// Rail de navigation : les neuf écrans de l'étude, dans l'ordre du processus ; la pastille glisse vers l'écran affiché ; le rail se replie en icônes, et le choix est retenu.
import { motion } from "motion/react";
import { useId } from "react";
import { BoutonIcone, Icone, Infobulle, transitionFerme, usePreference } from "../../ui";
import { useActions, useSession } from "../etat";
import { RAIL } from "./navigation";

export function Rail() {
  const { ecran } = useSession();
  const actions = useActions();
  const [replie, setReplie] = usePreference("analyse.rail.replie", false);
  const pastille = useId();
  return (
    <nav className={`an-rail${replie ? " replie" : ""}`} aria-label="Écrans de l'étude" data-essai="rail">
      <ul>
        {RAIL.map((entree) => {
          const actif = entree.ecran === ecran;
          const bouton = (
            <button type="button" className={actif ? "actif" : undefined} aria-current={actif ? "page" : undefined} aria-label={entree.libelle} onClick={() => actions.aller(entree.ecran)} data-essai={`rail-${entree.ecran}`}>
              {actif && <motion.span layoutId={pastille} layoutDependency={ecran} className="an-rail-pastille" transition={transitionFerme} />}
              <Icone nom={entree.icone} taille={18} />
              <span className="an-rail-libelle">{entree.libelle}</span>
            </button>
          );
          return <li key={entree.ecran}>{replie ? <Infobulle contenu={entree.libelle} placement="right">{bouton}</Infobulle> : bouton}</li>;
        })}
      </ul>
      <BoutonIcone icone="panneauGauche" libelle={replie ? "Déplier le rail" : "Replier le rail"} placementInfobulle="right" onClick={() => setReplie(!replie)} data-essai="replier-rail" />
    </nav>
  );
}

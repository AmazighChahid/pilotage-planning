// Écrans de l'application : accueil, assistant de création ou éditeur selon la session, chacun dans sa limite d'erreur ; le parcours des fichiers les entoure ; la palette de commandes et l'aide se posent par-dessus.
import { Aide } from "../aide";
import { Palette } from "../commandes";
import { useSession } from "../etat";
import { Accueil } from "./Accueil";
import { Assistant } from "./assistant/Assistant";
import { Editeur } from "./Editeur";
import "./ecrans.css";
import { Limite } from "./Limite";
import { FournisseurParcours } from "./parcours";

function Ecran() {
  const { ecran, doc } = useSession();
  if (ecran === "assistant") return <Limite nom="Assistant de création"><Assistant /></Limite>;
  if (ecran === "editeur" && doc) return <Limite nom="Éditeur" key={doc.id}><Editeur /></Limite>;
  return <Limite nom="Accueil"><Accueil /></Limite>;
}

export function Ecrans() {
  return (
    <FournisseurParcours>
      <Ecran />
      <Palette />
      <Aide />
    </FournisseurParcours>
  );
}

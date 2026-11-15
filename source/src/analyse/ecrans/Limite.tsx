// Limite d'erreur d'un écran : l'écran en panne montre l'erreur à sa place, avec de quoi s'en sortir (réessayer, télécharger l'étude, revenir à l'accueil) ; le rail, la barre du haut et les autres écrans restent utilisables.
import { Component, type ReactNode } from "react";
import { Bouton, Erreur } from "../../ui";
import { useSession } from "../etat";
import { useParcours } from "./parcours";

interface Proprietes { nom: string; children: ReactNode; secours?: ReactNode }

class Capteur extends Component<Proprietes, { erreur: Error | null }> {
  state: { erreur: Error | null } = { erreur: null };

  static getDerivedStateFromError(erreur: unknown) {
    return { erreur: erreur instanceof Error ? erreur : new Error(String(erreur)) };
  }

  render() {
    const { erreur } = this.state;
    if (!erreur) return this.props.children;
    return (
      <div className="ec-limite" role="alert" data-essai="limite-erreur">
        <Erreur titre={`${this.props.nom} : affichage interrompu`} message="Une erreur a arrêté l'affichage de cet écran ; les autres écrans restent utilisables et le brouillon de l'étude est gardé." detail={`${erreur.name} : ${erreur.message}\n${erreur.stack ?? ""}`} action={{ libelle: "Réessayer", executer: () => this.setState({ erreur: null }) }} />
        {this.props.secours && <div className="ec-limite-secours">{this.props.secours}</div>}
      </div>
    );
  }
}

/** Limite autour d'un écran : l'étude ouverte reste téléchargeable. */
export function Limite({ nom, children }: { nom: string; children: ReactNode }) {
  const { etude } = useSession();
  const parcours = useParcours();
  const secours = (
    <>
      {etude && <Bouton variante="secondaire" taille="petit" icone="telecharger" onClick={parcours.telechargerEtude}>Télécharger l'étude</Bouton>}
      <Bouton variante="discret" taille="petit" icone="accueil" onClick={parcours.fermer}>Retour à l'accueil</Bouton>
    </>
  );
  return <Capteur nom={nom} secours={secours}>{children}</Capteur>;
}

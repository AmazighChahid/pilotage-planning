// Limites d'erreur : un écran ou une zone en panne montre l'erreur à sa place, avec de quoi s'en sortir (document à télécharger, retour à l'accueil), sans couper le reste.
import { Component, type ReactNode } from "react";
import { useSession } from "../etat";
import { Bouton, Erreur } from "../ui";
import { useParcours } from "./parcours";

interface Proprietes { nom: string; children: ReactNode; secours?: ReactNode; compacte?: boolean }

class Capteur extends Component<Proprietes, { erreur: Error | null }> {
  state: { erreur: Error | null } = { erreur: null };

  static getDerivedStateFromError(erreur: unknown) {
    return { erreur: erreur instanceof Error ? erreur : new Error(String(erreur)) };
  }

  render() {
    const { erreur } = this.state;
    if (!erreur) return this.props.children;
    return (
      <div className={`ec-limite${this.props.compacte ? " compacte" : ""}`} role="alert" data-essai="limite-erreur">
        <Erreur titre={`${this.props.nom} : affichage interrompu`} message="Une erreur a arrêté l'affichage de cette partie ; le reste de l'application reste utilisable et le brouillon du document est gardé." detail={`${erreur.name} : ${erreur.message}\n${erreur.stack ?? ""}`} action={{ libelle: "Réessayer", executer: () => this.setState({ erreur: null }) }} />
        {this.props.secours && <div className="ec-limite-secours">{this.props.secours}</div>}
      </div>
    );
  }
}

/** Limite autour d'un écran ou d'un panneau : le document ouvert reste téléchargeable. */
export function Limite({ nom, compacte, children }: { nom: string; compacte?: boolean; children: ReactNode }) {
  const { doc } = useSession();
  const parcours = useParcours();
  const secours = (
    <>
      {doc && <Bouton variante="secondaire" taille="petit" icone="telecharger" onClick={parcours.telechargerDocument}>Télécharger le document</Bouton>}
      {!compacte && <Bouton variante="discret" taille="petit" icone="accueil" onClick={parcours.fermer}>Retour à l'accueil</Bouton>}
    </>
  );
  return <Capteur nom={nom} compacte={compacte} secours={secours}>{children}</Capteur>;
}

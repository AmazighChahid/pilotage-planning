// Accès de la barre de chaque écran, à côté de la bascule d'habillage : menu d'aide (aide, raccourcis, palette, visite, à propos), préférences.
import { useActions } from "../etat";
import { BoutonIcone, Menu } from "../ui";
import { ouvrirAide, rejouerVisite } from "./etat";

/** Menu d'aide et bouton des préférences, posés au bout de la barre de l'accueil, de l'assistant et de l'éditeur. */
export function BarreAide() {
  const actions = useActions();
  return (
    <>
      <Menu placement="bottom-end" elements={[{ type: "titre", libelle: "Aide" }, { libelle: "Aide : le processus", icone: "aide", raccourci: "F1", action: () => ouvrirAide("aide") }, { libelle: "Raccourcis clavier", icone: "clavier", raccourci: "?", action: () => ouvrirAide("raccourcis") }, { libelle: "Palette de commandes", icone: "commande", raccourci: "Ctrl+K", action: () => actions.ouvrirPalette(true) }, { libelle: "Rejouer la visite", icone: "presenter", action: rejouerVisite }, { type: "separateur" }, { libelle: "À propos de Master plan", icone: "info", action: () => ouvrirAide("apropos") }]}>
        <BoutonIcone icone="aide" libelle="Aide" placementInfobulle="bottom" data-essai="menu-aide" />
      </Menu>
      <BoutonIcone icone="engrenage" libelle="Préférences" raccourci="Ctrl+," placementInfobulle="bottom" onClick={() => ouvrirAide("preferences")} data-essai="preferences-ouvrir" />
    </>
  );
}

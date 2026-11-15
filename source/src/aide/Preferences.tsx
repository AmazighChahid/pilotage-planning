// Fenêtre des préférences (Ctrl+,) : habillage sombre ou clair, mouvement (système, réduit, complet), visite à rejouer, réinitialisation avec « Annuler ».
import { basculerHabillage, Bouton, choixMouvement, cleMouvement, Fenetre, habillageCourant, reinitialiserPreferences, restaurerPreferences, Segmente, useDire, useHabillage, usePreference, type ChoixMouvement, type Habillage } from "../ui";
import { rejouerVisite } from "./etat";

/** Préférence de la visite : vraie une fois la visite partie, elle ne repart plus d'elle-même. */
export const CLE_VISITE = "aide.visite";

const MOUVEMENTS: { valeur: ChoixMouvement; libelle: string }[] = [{ valeur: "systeme", libelle: "Selon le système" }, { valeur: "reduit", libelle: "Réduit" }, { valeur: "complet", libelle: "Complet" }];
const AIDE_MOUVEMENT: Record<ChoixMouvement, string> = { systeme: "Suit le réglage d'animation de Windows.", reduit: "Panneaux et fenêtres apparaissent en fondu, sans glisser ni rebondir.", complet: "Toutes les animations, même si Windows les réduit." };

/** Bascule l'habillage par le dévoilement parti du contrôle qui a le focus. */
const basculerDepuisFocus = () => {
  const cadre = document.activeElement instanceof HTMLElement ? document.activeElement.getBoundingClientRect() : new DOMRect(innerWidth / 2, innerHeight / 2, 0, 0);
  return basculerHabillage({ x: cadre.left + cadre.width / 2, y: cadre.top + cadre.height / 2 });
};

export function Preferences({ ouverte, fermer }: { ouverte: boolean; fermer: () => void }) {
  const dire = useDire();
  const habillage = useHabillage();
  const [mouvement, setMouvement] = usePreference(cleMouvement, "systeme");
  const choix = choixMouvement(mouvement);
  const erreur = (e: unknown) => dire(`Habillage non changé : ${e instanceof Error ? e.message : String(e)}`, { ton: "erreur" });
  const changerHabillage = (voulu: Habillage) => { if (voulu !== habillageCourant()) basculerDepuisFocus().catch(erreur); };

  // Toutes les préférences retirées (habillage, mouvement, largeurs des panneaux, visite, commandes récentes), chaque composant qui en lit une est prévenu ; « Annuler » les remet. L'habillage revient au clair, celui par défaut.
  const reinitialiser = () => {
    const etaitSombre = habillageCourant() === "sombre";
    const gardees = reinitialiserPreferences();
    if (etaitSombre) basculerDepuisFocus().catch(erreur);
    dire("Préférences réinitialisées.", { action: { libelle: "Annuler", executer: () => {
      restaurerPreferences(gardees);
      if (etaitSombre && habillageCourant() !== "sombre") basculerHabillage({ x: innerWidth / 2, y: innerHeight / 2 }).catch(erreur);
    } } });
  };

  return (
    <Fenetre ouverte={ouverte} onFermer={fermer} titre="Préférences" description="Retenues sur ce poste, d'une session à l'autre. Elles ne vont pas dans le document." largeur={540} pied={<Bouton variante="principal" onClick={fermer}>Terminé</Bouton>}>
      <div className="ai-preferences" data-essai="preferences">
        <section>
          <h3>Affichage</h3>
          <div className="ai-pref-ligne"><span>Habillage<small>La page du planning garde ses propres couleurs.</small></span><Segmente libelle="Habillage" valeur={habillage} options={[{ valeur: "sombre", libelle: "Sombre", icone: "lune" }, { valeur: "clair", libelle: "Clair", icone: "soleil" }]} onChange={changerHabillage} /></div>
          <div className="ai-pref-ligne"><span>Mouvement<small>{AIDE_MOUVEMENT[choix]}</small></span><Segmente libelle="Mouvement" valeur={choix} options={MOUVEMENTS} onChange={setMouvement} /></div>
        </section>
        <section>
          <h3>Visite guidée</h3>
          <div className="ai-pref-ligne"><span>Cinq repères sur l'éditeur<small>Elle part seule au premier document ouvert, puis seulement à la demande.</small></span><Bouton icone="presenter" onClick={() => { fermer(); rejouerVisite(); }} data-essai="rejouer-visite">Rejouer la visite</Bouton></div>
        </section>
        <section className="ai-pref-fin">
          <Bouton variante="danger" icone="actualiser" onClick={reinitialiser} data-essai="reinitialiser">Réinitialiser les préférences</Bouton>
        </section>
      </div>
    </Fenetre>
  );
}

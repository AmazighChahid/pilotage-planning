// Barre d'état de l'éditeur : bilan (tâches lues, phases, jalons, non rattachées : un bouton qui les montre dans le panneau de rattachement), mise à jour affichée, sous-projets, zoom affiché (il se règle dans la barre d'outils).
import { useActions, useSession } from "../../etat";
import { useLocal } from "../../editeur";
import { montrerNonRattachees } from "../../panneaux/affectation";
import { formaterNombre, Icone } from "../../ui";
import { datePlanning, pluriel } from "../communs";

export function BarreEtat() {
  const { doc, vue, zoom, affectation } = useSession();
  const actions = useActions();
  // Zoom « ajusté » calculé par le canevas d'après sa largeur.
  const { zoomAjuste } = useLocal();
  if (!doc || !vue) return null;
  const bilans = Object.values(vue.bilan);
  const somme = (cle: "lues" | "elements" | "jalons" | "nonRattachees") => bilans.reduce((n, b) => n + b[cle], 0);
  const rang = doc.instantanes.findIndex((i) => i.id === doc.courant);
  const instantane = doc.instantanes[rang];
  const echelle = zoom === "ajuste" ? zoomAjuste : zoom;
  const orphelines = somme("nonRattachees");
  // Le panneau de rattachement s'ouvre (s'il est masqué) sur le premier sous-projet qui a des tâches non rattachées, filtré sur elles.
  const montrer = () => {
    const source = doc.sources.find((s) => (vue.bilan[s.id]?.nonRattachees ?? 0) > 0)?.id ?? null;
    actions.reglerAffectation(affectation === "masque" ? "tiers" : affectation, source);
    montrerNonRattachees();
  };
  const dateAffichee = instantane ? datePlanning(instantane.date) : "";
  return (
    <footer className="ed-etat" data-essai="barre-etat">
      <span className="ed-etat-bloc">
        <span><b className="chiffres">{formaterNombre(somme("lues"))}</b> tâches lues</span>
        <span><b className="chiffres">{formaterNombre(somme("elements"))}</b> phases</span>
        <span><b className="chiffres">{formaterNombre(somme("jalons"))}</b> jalons</span>
        {orphelines > 0
          ? <button type="button" className="ed-etat-lien alerte" onClick={montrer} title="Montrer les tâches non rattachées dans le panneau de rattachement" data-essai="etat-non-rattachees"><Icone nom="avertissement" taille={13} />{pluriel(orphelines, "tâche non rattachée", "tâches non rattachées")}</button>
          : <span className="ed-etat-ok"><Icone nom="coche" taille={13} />toutes les tâches sont rattachées</span>}
      </span>
      <span className="ed-etat-filet" />
      {instantane && (
        <button type="button" className="ed-etat-lien" onClick={() => actions.ouvrirPanneau("instantanes")} title="Ouvrir le panneau des mises à jour" data-essai="instantane-affiche">
          <Icone nom="versions" taille={13} />{instantane.libelle === dateAffichee ? <>Mise à jour du <b>{dateAffichee}</b></> : <>Mise à jour <b>{instantane.libelle}</b> du {dateAffichee}</>}<span className="ed-etat-discret">{rang + 1} sur {doc.instantanes.length}</span>
        </button>
      )}
      <span className="ed-etat-filet" />
      <span>{pluriel(doc.sources.length, "sous-projet")}</span>
      {/* Page cachée par le rattachement en plein écran : pas de zoom à dire. */}
      {affectation !== "plein" && (
        <span className="ed-etat-fin">
          <span className="ed-etat-zoom" data-essai="zoom"><Icone nom="recherche" taille={13} />{formaterNombre(Math.round(echelle * 100))} %{zoom === "ajuste" && <span className="ed-etat-discret">ajusté à la largeur</span>}</span>
        </span>
      )}
    </footer>
  );
}

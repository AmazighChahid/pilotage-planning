// Banc d'essai de la session : le document d'exemple ouvert, sa page dessinée, et les actions de base (modifier, annuler, rétablir, mettre à jour, borne de cent pas d'annulation).
import { useEffect } from "react";
import { dateEtatExemple, documentExemple, miseAJourExemple } from "../exemple";
import { ajouterJours, mettreAJour, modifierGraphique, retoucher } from "../modele";
import { SceneSvg } from "../rendu";
import { Bouton } from "../ui";
import { FournisseurSession, useActions, useSession } from "./index";

function Essai() {
  const session = useSession();
  const actions = useActions();
  // Le document d'exemple s'ouvre au montage, comme « Essayer avec l'exemple » de l'accueil.
  useEffect(() => actions.ouvrirDocument(documentExemple(), null), [actions]);
  const { doc, vue, scene } = session;
  const bilan = { ecran: session.ecran, sources: doc?.sources.length ?? 0, elements: doc?.graphique.elements.length ?? 0, items: vue?.items.length ?? 0, nonRattachees: vue?.nonRattachees.length ?? 0, instantanes: doc?.instantanes.length ?? 0, pages: scene?.pages.length ?? 0, titre: doc?.graphique.titre.texte ?? "", peutAnnuler: session.peutAnnuler, peutRetablir: session.peutRetablir, enregistrement: session.enregistrement, selection: session.selection.ids };

  return (
    <main style={{ display: "grid", gap: "var(--e-4)", padding: "var(--e-6)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--e-3)", alignItems: "center" }}>
        <Bouton data-essai="titre" onClick={() => actions.modifier((d) => modifierGraphique(d, { titre: { ...d.graphique.titre, texte: "Titre changé" } }))}>Changer le titre</Bouton>
        <Bouton data-essai="masquer" onClick={() => actions.modifier((d) => retoucher(d, "s1:27", { masque: true }))}>Masquer s1:27</Bouton>
        <Bouton data-essai="maj" onClick={() => actions.modifier((d) => mettreAJour(d, miseAJourExemple(), { mode: "nouveau", date: ajouterJours(dateEtatExemple(), 30), libelle: "Mise à jour d'essai" }))}>Mettre à jour</Bouton>
        <Bouton data-essai="cent-cinq" onClick={() => { for (let n = 1; n <= 105; n++) actions.modifier((d) => modifierGraphique(d, { titre: { ...d.graphique.titre, texte: `Titre ${n}` } })); }}>105 modifications</Bouton>
        <Bouton data-essai="annuler" disabled={!session.peutAnnuler} onClick={actions.annuler}>Annuler</Bouton>
        <Bouton data-essai="retablir" disabled={!session.peutRetablir} onClick={actions.retablir}>Rétablir</Bouton>
      </div>
      <pre data-essai="bilan" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{JSON.stringify(bilan)}</pre>
      <div style={{ overflow: "auto", border: "1px solid var(--filet)", borderRadius: "var(--rayon-3)" }}>
        {scene && <SceneSvg scene={scene} echelle={1} selection={session.selection.ids} onPointer={(cible, _point, evenement) => { if (evenement.type === "pointerdown") actions.choisir(cible ? { genre: "element", ids: [cible.id] } : { genre: null, ids: [] }); }} />}
      </div>
    </main>
  );
}

export default function Banc() {
  return (
    <FournisseurSession>
      <Essai />
    </FournisseurSession>
  );
}

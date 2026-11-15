// Banc d'essai du lot 9 : le document d'exemple avec une mise à jour en attente (écran des changements), puis la page, le panneau des instantanés et celui des éléments masqués côte à côte.
import { useEffect } from "react";
import { FournisseurSession, useActions, useSession } from "../../etat";
import { documentExemple } from "../../exemple";
import { ajouterRegle, enIso, ecartJours, modifierGraphique, regleVide, retoucher } from "../../modele";
import { SceneSvg } from "../../rendu";
import type { Prim, Scene } from "../../types";
import { Bouton } from "../../ui";
import { Masques } from "../masques";
import { miseAJourEssai } from "./exemple";
import { Changements, Instantanes } from "./index";

/** Date du bord gauche d'un objet sur la page, lue dans la scène par l'échelle du temps. */
function dateObjet(scene: Scene, id: string): number | null {
  const groupe = scene.calques.flatMap((c) => c.prims).find((p): p is Extract<Prim, { t: "groupe" }> => p.t === "groupe" && p.role === "objet" && p.id === id);
  if (!groupe) return null;
  const { t0, t1, x0, x1 } = scene.geo;
  return t0 + ((groupe.boite.x - x0) / (x1 - x0)) * (t1 - t0);
}

function Essai() {
  const session = useSession();
  const actions = useActions();
  const attendre = () => actions.attendre({ mode: "miseAJour", plannings: [{ fichier: "Sous-projet A.mpp", planning: miseAJourEssai().s1, source: "s1" }] });
  // Le document s'ouvre au montage, la mise à jour se met en attente aussitôt.
  useEffect(() => {
    actions.ouvrirDocument(documentExemple(), null);
    attendre();
  }, [actions]);
  const { doc, vue, scene } = session;
  const encadre = doc?.graphique.objets.find((o) => o.type === "encadre");
  const bande = doc?.graphique.objets.find((o) => o.type === "bande");
  const realisation = vue?.items.find((i) => i.id === "s1:27");
  const dateEncadre = scene && encadre ? dateObjet(scene, encadre.id) : null;
  const dateBande = scene && bande ? dateObjet(scene, bande.id) : null;
  const bilan = {
    attente: session.attente !== null,
    instantanes: doc?.instantanes.map((i) => ({ id: i.id, libelle: i.libelle, date: enIso(i.date) })) ?? [],
    courant: doc?.courant ?? null,
    comparerA: doc?.graphique.comparerA ?? null,
    glissements: doc?.graphique.afficher.glissements ?? false,
    glisses: vue?.items.filter((i) => i.precedent && i.precedent.glissement !== 0).length ?? 0,
    elements: doc?.graphique.elements.length ?? 0,
    masques: vue?.items.filter((i) => i.masque).map((i) => i.id) ?? [],
    retirees: Object.fromEntries(doc?.sources.map((s) => [s.id, s.retirees]) ?? []),
    finRealisation: realisation ? enIso(realisation.fin) : null,
    encadreDepuisRealisation: realisation && dateEncadre !== null ? ecartJours(realisation.debut, dateEncadre) : null,
    bande: dateBande !== null ? enIso(dateBande) : null,
    selection: session.selection.ids,
    panneau: session.panneau,
    affectation: [session.affectation, session.sourceAffectation],
    peutAnnuler: session.peutAnnuler,
  };

  return (
    <main style={{ display: "grid", gridTemplateRows: "auto minmax(0, 1fr)", gridTemplateColumns: "minmax(0, 1fr)", height: "100vh" }}>
      <div style={{ display: "flex", gap: "var(--e-2)", alignItems: "center", padding: "6px var(--e-3)", borderBottom: "1px solid var(--filet)" }}>
        <Bouton taille="petit" data-essai="attendre" disabled={session.attente !== null} onClick={attendre}>Mise à jour en attente</Bouton>
        <Bouton taille="petit" data-essai="masquer" onClick={() => actions.modifier((d) => retoucher(d, "s1:27", { masque: true }))}>Masquer Réalisation (A)</Bouton>
        <Bouton taille="petit" data-essai="regle-filtre" onClick={() => actions.modifier((d) => modifierGraphique(ajouterRegle(retoucher(d, "s3:27", { masque: true }), { ...regleVide("Masquer la réception"), masquer: true, filtre: { tous: true, conditions: [{ champ: "nom", op: "egal", valeur: "Réception" }] } }), { filtre: { tous: true, conditions: [{ champ: "source", op: "different", valeur: "Sous-projet D" }] } }))}>Masque, règle et filtre</Bouton>
        <Bouton taille="petit" data-essai="annuler" disabled={!session.peutAnnuler} onClick={actions.annuler}>Annuler</Bouton>
        <Bouton taille="petit" data-essai="retablir" disabled={!session.peutRetablir} onClick={actions.retablir}>Rétablir</Bouton>
        <pre data-essai="bilan" style={{ flex: 1, minWidth: 0, margin: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", fontSize: 10, color: "var(--encre-3)" }}>{JSON.stringify(bilan)}</pre>
      </div>
      {session.attente ? (
        <div style={{ minHeight: 0 }}><Changements /></div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 340px 340px", minHeight: 0 }}>
          <div style={{ minHeight: 0, overflow: "auto", padding: "var(--e-3)", background: "var(--fond)" }}>
            {scene && <SceneSvg scene={scene} echelle={0.6} selection={session.selection.ids} onPointer={(cible, _p, ev) => { if (ev.type === "pointerdown") actions.choisir(cible?.role === "item" || cible?.role === "jalon" ? { genre: "element", ids: [cible.id] } : { genre: null, ids: [] }); }} />}
          </div>
          {[["Instantanés", <Instantanes key="i" />], ["Éléments masqués", <Masques key="m" />]].map(([titre, panneau]) => (
            <aside key={String(titre)} style={{ display: "flex", flexDirection: "column", minHeight: 0, borderLeft: "1px solid var(--filet)", background: "var(--surface)" }}>
              <h2 style={{ display: "flex", alignItems: "center", height: 40, flex: "none", padding: "0 var(--e-4)", fontSize: "var(--texte-m)", borderBottom: "1px solid var(--filet-doux)" }}>{titre}</h2>
              <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>{panneau}</div>
            </aside>
          ))}
        </div>
      )}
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

// Banc d'essai de l'éditeur : le document d'exemple (quatre sous-projets) ouvert, barre d'outils et canevas, et à droite l'état relu par le scénario (sélection, panneau, objets, retouches) avec la mise à jour d'exemple, un lien lu d'essai et le format A4 ; un panneau de droite qui s'ouvre comme dans le cadre et rétrécit le canevas.
import { useEffect } from "react";
import { dateEtatExemple, documentExemple, miseAJourExemple } from "../exemple";
import { FournisseurSession, useActions, useSession } from "../etat";
import { ajouterJours, mettreAJour, modifierGraphique } from "../modele";
import { Bouton, BoutonIcone } from "../ui";
import type { DocumentMP } from "../types";
import { BarreOutils, Canevas } from "./index";

/** Le planning C donne à la tâche 32 (Essais) la tâche 17 (Études d'exécution) pour prédécesseur : un lien lu entre deux éléments, que l'exemple n'a pas. */
const avecLienLu = (doc: DocumentMP): DocumentMP => ({ ...doc, instantanes: doc.instantanes.map((i) => (i.id !== doc.courant ? i : { ...i, plannings: { ...i.plannings, s3: { ...i.plannings.s3, taches: i.plannings.s3.taches.map((t) => (t.cle === "32" ? { ...t, liens: [{ de: "17", type: "FD" as const, decalage: 0 }] } : t)) } } })) });

function Essai() {
  const session = useSession();
  const actions = useActions();
  useEffect(() => actions.ouvrirDocument(documentExemple(), null), [actions]);
  const { doc, scene } = session;
  const g = doc?.graphique;
  // Ce que le scénario relit après chaque geste.
  const etat = {
    selection: session.selection, panneau: session.panneau, pose: session.pose, zoom: session.zoom, peutAnnuler: session.peutAnnuler, peutRetablir: session.peutRetablir,
    instantanes: doc?.instantanes.length ?? 0, sources: doc?.sources.map((s) => s.id) ?? [], titre: g?.titre, disposition: g?.disposition, couleurPar: g?.couleurPar, afficher: g?.afficher,
    objets: g?.objets.map((o) => ({ ...o, image: o.image ? `${o.image.slice(0, 22)}…` : null })) ?? [], retouches: g?.retouches ?? {}, nomsCouloirs: g?.nomsCouloirs ?? {}, liens: g?.liens ?? [], elements: g?.elements.length ?? 0, courts: Object.fromEntries(g?.elements.filter((x) => x.court).map((x) => [x.id, x.court]) ?? []),
    pages: scene?.pages.length ?? 0,
    retirees: Object.fromEntries(doc?.sources.map((x) => [x.id, x.retirees]) ?? []), taille: scene ? { l: scene.largeur, h: scene.hauteur } : null,
    geo: scene ? { items: scene.geo.items, x0: scene.geo.x0, x1: scene.geo.x1, t0: scene.geo.t0, t1: scene.geo.t1, couloirs: scene.geo.couloirs.map((c) => c.cle) } : null,
  };
  return (
    <div style={{ display: "grid", gridTemplateRows: "auto 1fr", gridTemplateColumns: session.panneau ? "1fr 340px 300px" : "1fr 300px", height: "100vh", background: "var(--fond)" }}>
      <div style={{ gridColumn: "1 / -1" }}><BarreOutils /></div>
      <Canevas />
      {/* Panneau de droite comme dans le cadre : ouvert par `session.panneau`, il prend sa largeur au canevas. */}
      {session.panneau && (
        <section data-essai="panneau" data-panneau={session.panneau} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", padding: "var(--e-3)", borderLeft: "1px solid var(--filet)", background: "var(--surface-2)" }}>
          <strong>{`Panneau « ${session.panneau} »`}</strong>
          <BoutonIcone icone="fermer" taille="petit" libelle="Fermer le panneau" data-essai="fermer-panneau" onClick={() => actions.ouvrirPanneau(null)} />
        </section>
      )}
      <aside style={{ display: "grid", gridTemplateRows: "auto 1fr", gap: "var(--e-3)", padding: "var(--e-3)", borderLeft: "1px solid var(--filet)", background: "var(--surface)", minHeight: 0 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--e-2)" }}>
          <Bouton taille="petit" data-essai="maj" onClick={() => actions.modifier((d) => mettreAJour(d, miseAJourExemple(), { mode: "nouveau", date: ajouterJours(dateEtatExemple(), 30), libelle: "Mise à jour d'essai" }))}>Mettre à jour</Bouton>
          <Bouton taille="petit" data-essai="lien-lu" onClick={() => actions.modifier(avecLienLu)}>Lien lu</Bouton>
          <Bouton taille="petit" data-essai="a4" onClick={() => actions.modifier((d) => modifierGraphique(d, { page: { ...d.graphique.page, format: "A4" } }))}>Page A4</Bouton>
          <Bouton taille="petit" icone="annuler" data-essai="annuler" disabled={!session.peutAnnuler} onClick={actions.annuler}>Annuler</Bouton>
          <Bouton taille="petit" icone="retablir" data-essai="retablir" disabled={!session.peutRetablir} onClick={actions.retablir}>Rétablir</Bouton>
        </div>
        <pre data-essai="etat" style={{ margin: 0, overflow: "auto", fontSize: 11, color: "var(--encre-3)", whiteSpace: "pre-wrap" }}>{JSON.stringify(etat, null, 1)}</pre>
      </aside>
    </div>
  );
}

export default function Banc() {
  return (
    <FournisseurSession>
      <Essai />
    </FournisseurSession>
  );
}

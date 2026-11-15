// Banc d'essai du lot 7 : le document d'exemple (quatre sous-projets) plus une source fabriquée de 3 000 tâches et une à cinq niveaux ; panneau d'affectation, page, format d'un élément et format d'un objet côte à côte.
import { useEffect } from "react";
import { FournisseurSession, useActions, useSession } from "../../etat";
import { dateEtatExemple, documentExemple } from "../../exemple";
import { ajouterJours, ajouterSource } from "../../modele";
import { SceneSvg } from "../../rendu";
import type { DocumentMP, PlanningLu, TacheLue } from "../../types";
import { Bouton } from "../../ui";
import { Format, FormatObjet } from "../format";
import { planningProfond } from "./essai-profond";
import { Affectation } from "./index";

/** Planning fabriqué pour la vitesse : 100 récapitulatives de 29 tâches, un jalon à la fin de chacune. */
function grosPlanning(): PlanningLu {
  const depart = ajouterJours(dateEtatExemple(), -400);
  const taches: TacheLue[] = [];
  for (let r = 0; r < 100; r++) {
    const cleRecap = String(1000 + r * 30);
    const debut = ajouterJours(depart, r * 7);
    taches.push({ cle: cleRecap, numero: Number(cleRecap), rang: taches.length + 1, nom: `Lot ${r + 1}`, niveau: 1, parent: null, recap: true, jalon: false, debut, fin: ajouterJours(debut, 60), avancement: 40, champs: {}, liens: [] });
    for (let k = 1; k < 30; k++) {
      const jalon = k === 29;
      const d = ajouterJours(debut, jalon ? 60 : k * 2);
      taches.push({ cle: String(Number(cleRecap) + k), numero: Number(cleRecap) + k, rang: taches.length + 1, nom: jalon ? `Fin du lot ${r + 1}` : `Tâche ${k} du lot ${r + 1}`, niveau: 2, parent: cleRecap, recap: false, jalon, debut: d, fin: jalon ? d : ajouterJours(d, 5), avancement: jalon ? 0 : (k * 7) % 100, champs: {}, liens: [] });
    }
  }
  return { format: "mpp", fichier: "Gros planning.mpp", titre: "Gros planning", dateEtat: dateEtatExemple(), debut: depart, fin: ajouterJours(depart, 800), taches, champs: [], avertissements: [] };
}

/** Document du banc : l'exemple, la source de 3 000 tâches en sélection manuelle (aucun élément : la page n'en change pas), et la source à cinq niveaux. */
function documentBanc(): DocumentMP {
  const gros = ajouterSource(documentExemple(), grosPlanning(), { nom: "Gros planning", selection: { mode: "manuelle", champ: null, niveau: null, filtre: null, jalons: false }, correspondance: null, date: dateEtatExemple() });
  // Source à cinq niveaux pour l'arbre des tâches : ses phases de premier niveau deviennent des éléments.
  return ajouterSource(gros, planningProfond(), { nom: "Projet profond", selection: { mode: "niveau", champ: null, niveau: 1, filtre: null, jalons: false }, correspondance: null, date: dateEtatExemple() });
}

function Essai() {
  const session = useSession();
  const actions = useActions();
  useEffect(() => actions.ouvrirDocument(documentBanc(), null), [actions]);
  const { doc, scene, selection } = session;
  const premier = selection.ids[0];
  const element = selection.genre === "element" ? doc?.graphique.elements.find((e) => e.id === premier) : undefined;
  const bilan = {
    affectation: session.affectation,
    source: session.sourceAffectation,
    selection,
    elements: doc?.graphique.elements.length ?? 0,
    element: element ? { id: element.id, genre: element.genre, nom: element.nom, cles: element.cles, nature: element.nature } : null,
    retouches: premier ? (doc?.graphique.retouches[premier] ?? null) : null,
    objets: doc?.graphique.objets.map((o) => ({ id: o.id, type: o.type, ancre: o.ancre.type, police: o.styleTexte.police })) ?? [],
    peutAnnuler: session.peutAnnuler,
  };
  const plein = session.affectation === "plein";
  const colonnes = session.affectation === "masque" ? "minmax(0, 1fr) 300px 300px" : plein ? "minmax(0, 1fr)" : "33.33vw minmax(0, 1fr) 300px 300px";

  return (
    <main style={{ display: "grid", gridTemplateRows: "auto minmax(0, 1fr)", gridTemplateColumns: "minmax(0, 1fr)", height: "100vh" }}>
      <div style={{ display: "flex", gap: "var(--e-2)", alignItems: "center", padding: "6px var(--e-3)", borderBottom: "1px solid var(--filet)" }}>
        <Bouton taille="petit" data-essai="rouvrir" disabled={session.affectation !== "masque"} onClick={() => actions.reglerAffectation("tiers")}>Affectation des tâches</Bouton>
        <Bouton taille="petit" data-essai="choisir-realisation" onClick={() => actions.choisir({ genre: "element", ids: ["s1:27"] })}>Choisir Réalisation (A)</Bouton>
        <Bouton taille="petit" data-essai="choisir-deux" onClick={() => actions.choisir({ genre: "element", ids: ["s1:1", "s1:12"] })}>Choisir APS et DCE (A)</Bouton>
        <Bouton taille="petit" data-essai="choisir-objet" onClick={() => actions.choisir({ genre: "objet", ids: [doc?.graphique.objets.find((o) => o.type === "encadre")?.id ?? ""] })}>Choisir l'encadré</Bouton>
        <Bouton taille="petit" data-essai="annuler" disabled={!session.peutAnnuler} onClick={actions.annuler}>Annuler</Bouton>
        <pre data-essai="bilan" style={{ flex: 1, minWidth: 0, margin: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", fontSize: 10, color: "var(--encre-3)" }}>{JSON.stringify(bilan)}</pre>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: colonnes, minHeight: 0 }}>
        {session.affectation !== "masque" && <div style={{ minHeight: 0, borderRight: "1px solid var(--filet)" }}><Affectation /></div>}
        {!plein && (
          <>
            <div style={{ minHeight: 0, overflow: "auto", padding: "var(--e-3)", background: "var(--fond)" }}>
              {scene && <SceneSvg scene={scene} echelle={0.62} selection={selection.ids} onPointer={(cible, _p, ev) => { if (ev.type !== "pointerdown") return; actions.choisir(cible?.role === "objet" ? { genre: "objet", ids: [cible.id] } : cible?.role === "item" || cible?.role === "jalon" ? { genre: "element", ids: [cible.id] } : { genre: null, ids: [] }); }} />}
            </div>
            <div style={{ minHeight: 0, borderLeft: "1px solid var(--filet)" }}><Format /></div>
            <div style={{ minHeight: 0, borderLeft: "1px solid var(--filet)" }}><FormatObjet /></div>
          </>
        )}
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

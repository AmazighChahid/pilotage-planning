// Banc d'essai du lot 8 : le document d'exemple, enrichi d'une référence, d'échéances et de tâches critiques, sa page à gauche, les panneaux Propriétés, Règles et Gabarits à droite (largeur réglable par ?largeur=) ; bilan et session (window.banc) lisibles par le scénario Edge.
import { useEffect, useState } from "react";
import { FournisseurSession, useActions, useSession } from "../../etat";
import { documentExemple } from "../../exemple";
import { SceneSvg } from "../../rendu";
import { JOUR, type DocumentMP } from "../../types";
import { Bouton, reinitialiserPreferences, Segmente } from "../../ui";
import { Gabarits } from "../gabarits";
import { Regles } from "../regles";
import { Proprietes } from "./index";

// Largeur du panneau de droite, en px : un quart d'un écran de 1600 px par défaut.
const LARGEUR = Number(new URLSearchParams(location.search).get("largeur") ?? 400);
type Panneau = "proprietes" | "regles" | "gabarits";
// Tâches de l'exemple (N° unique) qui reçoivent une échéance, ou qui sont critiques.
const ECHEANCES = [12, 27, 35];
const CRITIQUES = [17, 22, 27, 29, 30];

/** Le document d'exemple, ses plannings complétés : référence trois semaines plus tôt pour toutes les tâches, échéance dix jours après la fin de quelques-unes, chemin critique (l'exemple ne porte pas ces champs). */
function documentEnrichi(): DocumentMP {
  const doc = documentExemple();
  const recul = 21 * JOUR;
  return { ...doc, instantanes: doc.instantanes.map((i) => ({ ...i, plannings: Object.fromEntries(Object.entries(i.plannings).map(([s, p]) => [s, { ...p, taches: p.taches.map((t) => ({ ...t, champs: { ...t.champs, debutRef: t.debut === null ? null : t.debut - recul, finRef: t.fin === null ? null : t.fin - recul, echeance: t.fin !== null && ECHEANCES.includes(t.numero ?? 0) ? t.fin + 10 * JOUR : null, critique: CRITIQUES.includes(t.numero ?? 0) } })) }])) })) };
}

// Empreinte courte d'un texte : elle change quand le texte change.
function empreinte(texte: string): string {
  let h = 5381;
  for (let i = 0; i < texte.length; i++) h = ((h * 33) ^ texte.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function Essai() {
  const { doc, vue, scene, peutAnnuler, peutRetablir } = useSession();
  const actions = useActions();
  const [panneau, setPanneau] = useState<Panneau>("proprietes");
  useEffect(() => actions.ouvrirDocument(documentEnrichi(), null), [actions]);
  // Le scénario lit le document, la vue et la scène pour placer ses contrôles sur la page dessinée.
  useEffect(() => { Object.assign(window, { banc: { doc, vue, scene } }); }, [doc, vue, scene]);
  const g = doc?.graphique;
  const bilan = g && vue && { graphique: empreinte(JSON.stringify(g)), gabarit: g.gabarit, disposition: g.disposition, regles: g.regles.map((r) => r.nom), palette: g.palette, elements: g.elements.length, retouches: Object.keys(g.retouches).length, objets: g.objets.length, liens: g.liens.length, items: vue.items.length, masques: vue.items.filter((i) => i.masque).length, termines: vue.items.filter((i) => i.avancement === 100).length, gris: vue.items.filter((i) => i.style.couleur === "#AEADBB").length, peutAnnuler, peutRetablir };
  return (
    <main style={{ display: "grid", gridTemplateColumns: `minmax(0, 1fr) ${LARGEUR}px`, height: "100vh", overflow: "hidden", background: "var(--fond)" }}>
      <section style={{ display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0 }}>
        <div style={{ display: "flex", gap: "var(--e-2)", alignItems: "center", padding: "var(--e-2) var(--e-3)", borderBottom: "1px solid var(--filet)" }}>
          <Bouton taille="petit" icone="annuler" data-essai="annuler" disabled={!peutAnnuler} onClick={actions.annuler}>Annuler</Bouton>
          <Bouton taille="petit" icone="retablir" data-essai="retablir" disabled={!peutRetablir} onClick={actions.retablir}>Rétablir</Bouton>
          <Bouton taille="petit" icone="actualiser" data-essai="reinitialiser" onClick={() => reinitialiserPreferences()}>Préférences</Bouton>
          <pre data-essai="bilan" style={{ flex: 1, margin: 0, overflow: "hidden", fontSize: 10, color: "var(--encre-3)", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{JSON.stringify(bilan)}</pre>
        </div>
        <div style={{ flex: 1, overflow: "auto", padding: "var(--e-3)" }}>
          {scene && <SceneSvg scene={scene} echelle={Math.min(1, (window.innerWidth - LARGEUR - 40) / scene.largeur)} />}
        </div>
      </section>
      <aside data-essai="panneau" style={{ display: "flex", flexDirection: "column", minHeight: 0, borderLeft: "1px solid var(--filet)", background: "var(--surface)" }}>
        <div style={{ padding: "var(--e-2) var(--e-3)", borderBottom: "1px solid var(--filet)" }}>
          <Segmente libelle="Panneau" taille="petit" valeur={panneau} onChange={setPanneau} options={[{ valeur: "proprietes", libelle: "Propriétés" }, { valeur: "regles", libelle: "Règles" }, { valeur: "gabarits", libelle: "Gabarits" }]} />
        </div>
        <div data-essai="defilement" style={{ flex: 1, overflow: "auto", minHeight: 0 }}>
          {panneau === "proprietes" ? <Proprietes /> : panneau === "regles" ? <Regles /> : <Gabarits />}
        </div>
      </aside>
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

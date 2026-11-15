// Banc d'essai de l'écran Gantt : le planning de démonstration fabriqué en code (chemin de 31 tâches, quatre phases, trois provisions, M-1 décalée), l'écran branché sur un état local qui tient lieu d'étude (provisions, Gantt gardés), et de quoi changer de cible ou retirer M-1.
import { useMemo, useState } from "react";
import { Bascule, Liste } from "../../../ui";
import { CIBLES_EXEMPLE, exempleGantt, PROVISIONS_EXEMPLE } from "../../calcul/essais/cheminGantt";
import type { GanttGarde } from "../../types";
import { EcranGantt } from "./index";

// Valeur de la liste qui veut dire « aucune cible ».
const AUCUNE = "∅";

export default function Banc() {
  const [ex] = useState(exempleGantt);
  const [cible, setCible] = useState(CIBLES_EXEMPLE[0].cle);
  const [provisions, setProvisions] = useState(PROVISIONS_EXEMPLE);
  const [gardes, setGardes] = useState<GanttGarde[]>([]);
  const [cibles, setCibles] = useState(CIBLES_EXEMPLE);
  const [avecM1, setAvecM1] = useState(true);
  const m = useMemo(() => ({ planning: ex.m, date: ex.dateM }), [ex]);
  const m1 = useMemo(() => (avecM1 ? { planning: ex.m1, date: ex.dateM1 } : null), [ex, avecM1]);
  const cheminDe = useMemo(() => (cle: string) => ex.cheminDe(cle).map((t) => (avecM1 ? t : { ...t, m1: null })), [ex, avecM1]);
  const taches = useMemo(() => (cible === AUCUNE ? [] : cheminDe(cible)), [cible, cheminDe]);
  // Ce que l'étude garderait : relu par le scénario Edge.
  const etat = { cible, provisions, avecM1, gardes: gardes.map((g) => ({ id: g.id, nom: g.nom, cibles: g.cibles, elements: g.doc.graphique.elements.length, lignes: new Set(Object.values(g.doc.graphique.retouches).map((r) => r.ligne)).size, glissements: g.doc.graphique.afficher.glissements, colores: g.doc.graphique.elements.filter((e) => /^ligne\d$/.test(e.nature ?? "")).length })) };
  return (
    <div style={{ display: "grid", gridTemplateRows: "auto minmax(0, 1fr)", gridTemplateColumns: "minmax(0, 1fr)", height: "100vh", background: "var(--fond)" }}>
      <header style={{ display: "flex", alignItems: "center", gap: "var(--e-4)", padding: "var(--e-2) var(--e-4)", borderBottom: "1px solid var(--filet)", background: "var(--surface-2)" }}>
        <b style={{ whiteSpace: "nowrap" }}>Banc · Gantt d'un chemin</b>
        <div style={{ width: 320 }} data-essai="banc-cible">
          <Liste libelle="Cible" libelleMasque valeur={cible} onChange={setCible} options={[...CIBLES_EXEMPLE.map((c) => ({ valeur: c.cle, libelle: `${c.cle} · ${c.nom}` })), { valeur: AUCUNE, libelle: "Aucune cible" }]} />
        </div>
        <div data-essai="banc-m1"><Bascule libelle="Planning M-1" active={avecM1} onChange={setAvecM1} /></div>
        <pre data-essai="banc-etat" style={{ flex: 1, minWidth: 0, margin: 0, overflow: "hidden", fontSize: 10, color: "var(--encre-3)", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{JSON.stringify(etat)}</pre>
      </header>
      <div style={{ minHeight: 0 }}>
        <EcranGantt
          cible={cible === AUCUNE ? null : CIBLES_EXEMPLE.find((c) => c.cle === cible)!}
          taches={taches}
          m={m}
          m1={m1}
          provisions={provisions}
          onProvisions={setProvisions}
          gardes={gardes}
          onGarder={(nouveaux) => setGardes((avant) => [...avant.filter((g) => !nouveaux.some((n) => n.id === g.id)), ...nouveaux])}
          onSupprimer={(ids) => setGardes((avant) => avant.filter((g) => !ids.includes(g.id)))}
          onRenommer={(id, nom) => setGardes((avant) => avant.map((g) => (g.id === id ? { ...g, nom } : g)))}
          cibles={cibles}
          onAjouterCibles={(cles) => setCibles((avant) => [...avant, ...cles.map((cle) => ({ cle, nom: ex.m.taches.find((t) => t.cle === cle)?.nom ?? cle }))])}
          onRetirerCible={(cle) => setCibles((avant) => avant.filter((c) => c.cle !== cle))}
          cheminDe={cheminDe}
        />
      </div>
    </div>
  );
}

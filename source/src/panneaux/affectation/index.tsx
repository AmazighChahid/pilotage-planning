// Panneau de rattachement des tâches (F10, F11) : un sous-projet à la fois, ses phases rattachées à leurs tâches par N° unique, le tableau des tâches, le bilan ; en volet ou plein écran ; export de la correspondance ; filtre « Non rattachées » demandé par la barre d'état.
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useActions, useSession } from "../../etat";
import { indexer, planningDe } from "../../modele";
import type { DocumentMP, Vue } from "../../types";
import { BoutonIcone, Onglets, Segmente, useDire, Vide } from "../../ui";
import "./affectation.css";
import { telecharger } from "./communs";
import { arbreTaches, correspondanceCsv, lignesTaches } from "./logique";
import { Phases } from "./Phases";
import { Taches } from "./Taches";

// Demandes de la barre d'état (« n tâches non rattachées ») : un numéro qui croît ; le panneau traite chacune une fois, même s'il s'ouvre pour elle.
let demandes = 0;
let traitees = 0;
const abonnes = new Set<() => void>();
const abonner = (rappel: () => void) => {
  abonnes.add(rappel);
  return () => { abonnes.delete(rappel); };
};

/** Demande au panneau de rattachement de montrer les seules tâches non rattachées. */
export function montrerNonRattachees() {
  demandes++;
  abonnes.forEach((rappel) => rappel());
}

export function Affectation() {
  const { doc, vue } = useSession();
  if (!doc || !vue || doc.sources.length === 0) return <Vide compact titre="Rattachement des tâches" texte="Ouvrez un document pour rattacher les tâches de ses plannings à ses phases." />;
  return <Panneau doc={doc} vue={vue} />;
}

function Panneau({ doc, vue }: { doc: DocumentMP; vue: Vue }) {
  const session = useSession();
  const actions = useActions();
  const dire = useDire();
  const [filtre, setFiltre] = useState("");
  const [orphelinesSeules, setOrphelinesSeules] = useState(false);
  const demande = useSyncExternalStore(abonner, () => demandes);
  useEffect(() => {
    if (demande <= traitees) return;
    traitees = demande;
    setFiltre("");
    setOrphelinesSeules(true);
  }, [demande]);
  const source = doc.sources.find((s) => s.id === session.sourceAffectation) ?? doc.sources[0];
  const plein = session.affectation === "plein";

  const planning = planningDe(doc, source.id);
  const index = useMemo(() => indexer(planning?.taches ?? []), [planning]);
  const elements = useMemo(() => doc.graphique.elements.filter((e) => e.source === source.id), [doc.graphique.elements, source.id]);
  const lignes = useMemo(() => lignesTaches(planning?.taches ?? [], elements), [planning, elements]);
  const arbre = useMemo(() => arbreTaches(planning?.taches ?? []), [planning]);
  const items = useMemo(() => new Map(vue.items.map((i) => [i.id, i])), [vue]);
  const bilan = vue.bilan[source.id] ?? { lues: 0, elements: 0, jalons: 0, nonRattachees: 0 };

  // Phase ou jalon choisi : un seul de la sélection de la page.
  const sel = session.selection;
  const unique = sel.genre === "element" && sel.ids.length === 1 ? doc.graphique.elements.find((e) => e.id === sel.ids[0]) ?? null : null;
  const choisi = unique?.source === source.id ? unique : null;
  const choisir = (id: string | null) => actions.choisir(id ? { genre: "element", ids: [id] } : { genre: null, ids: [] });
  // Une phase ou un jalon d'un autre sous-projet choisi sur la page : le panneau passe à son sous-projet.
  useEffect(() => {
    if (unique && unique.source !== source.id) actions.reglerAffectation(session.affectation, unique.source);
  }, [unique?.id]);

  const exporter = () => {
    telecharger(`${doc.titre} - correspondance.csv`, correspondanceCsv(doc), "text/csv;charset=utf-8");
    dire(`Correspondance exportée : ${doc.graphique.elements.length} phases et jalons de ${doc.sources.length} sous-projet${doc.sources.length > 1 ? "s" : ""}.`, { ton: "succes" });
  };

  return (
    <section className={`aff${plein ? " plein" : ""}`} aria-label="Rattachement des tâches" data-essai="affectation">
      <header className="aff-tete">
        {/* Titre court et bouton de taille à pictogramme quand le panneau est étroit (affectation.css). */}
        <h2 title="Rattachement des tâches"><span className="aff-titre-long">Rattachement des tâches</span><span className="aff-titre-court">Rattachement</span></h2>
        <span className="aff-taille-texte"><Segmente taille="petit" libelle="Taille du panneau" valeur={plein ? "plein" : "tiers"} onChange={(v) => actions.reglerAffectation(v)} options={[{ valeur: "tiers", libelle: "Volet" }, { valeur: "plein", libelle: "Plein écran" }]} /></span>
        <span className="aff-taille-icone"><BoutonIcone icone="pleinEcran" libelle="Plein écran" taille="petit" onClick={() => actions.reglerAffectation("plein")} /></span>
        <BoutonIcone icone="telecharger" libelle="Exporter la correspondance (CSV)" taille="petit" onClick={exporter} data-essai="exporter-correspondance" />
        <BoutonIcone icone="fermer" libelle="Masquer le panneau" taille="petit" onClick={() => actions.reglerAffectation("masque")} data-essai="masquer-affectation" />
      </header>
      <Onglets libelle="Sous-projets" forme="trait" valeur={source.id} onChange={(id) => actions.reglerAffectation(session.affectation, id)} onglets={doc.sources.map((s) => ({ id: s.id, libelle: s.nom, compte: vue.bilan[s.id]?.nonRattachees || undefined }))} />
      <div className="aff-bilan" aria-label="Bilan du sous-projet">
        <span><b className="chiffres">{bilan.lues}</b> tâches lues</span>
        <span><b className="chiffres">{bilan.elements}</b> phases</span>
        <span><b className="chiffres">{bilan.jalons}</b> jalons</span>
        <button type="button" className={`aff-bilan-orphelines${bilan.nonRattachees ? " alerte" : ""}`} aria-pressed={orphelinesSeules} onClick={() => setOrphelinesSeules(!orphelinesSeules)}>
          <b className="chiffres">{bilan.nonRattachees}</b> non rattachée{bilan.nonRattachees > 1 ? "s" : ""}
        </button>
        <span className="aff-bilan-fichier" title={source.fichier}>{source.fichier}</span>
      </div>
      <div className="aff-corps">
        <Phases doc={doc} source={source.id} index={index} items={items} choisi={choisi} choisir={choisir} />
        {/* Aucune tâche ne se rattache à une phase ou un jalon saisi (R-element-saisi) : pour le tableau, rien n'est choisi. */}
        <Taches key={source.id} doc={doc} source={source.id} index={index} items={items} lignes={lignes} arbre={arbre} orphelines={lignes.filter((l) => l.orpheline).length} filtre={filtre} setFiltre={setFiltre} orphelinesSeules={orphelinesSeules} setOrphelinesSeules={setOrphelinesSeules} choisi={choisi?.saisi ? null : choisi} choisir={choisir} plein={plein} />
      </div>
    </section>
  );
}

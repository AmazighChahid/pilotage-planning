// Fenêtre « Plannings du document » (F08, F09) : chaque sous-projet renommé, sa sélection des tâches changée (effet dit avant d'appliquer), retiré ; des plannings ajoutés à l'instantané affiché. Chaque geste est un pas d'annulation.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useActions, useSession } from "../../etat";
import { depuisFichier, EXTENSIONS_PLANNING, type Recu } from "../../fichiers";
import { ajouterSource, changerSelection, champsDisponibles, GABARITS, planningDe, renommerSource, retirerSource } from "../../modele";
import type { DocumentMP, Selection, Source } from "../../types";
import { apparition, Bouton, BoutonIcone, Champ, Fenetre, Icone, Pastille } from "../../ui";
import { nomDeSource } from "../assistant/lecture";
import { useLectures } from "../assistant/lectures";
import { CartePlanning } from "../assistant/Plannings";
import { ChoixSelection, nomMode, selectionPour } from "../assistant/selection";
import { datePlanning, FORMATS, pluriel } from "../communs";
import { useParcours } from "../parcours";
const memes = (a: Selection, b: Selection) => JSON.stringify(a) === JSON.stringify(b);
/** Ce que l'application d'une sélection ferait à la source, calculé sur une copie du document. */
function effet(doc: DocumentMP, source: Source, selection: Selection) {
  const apres = changerSelection(doc, source.id, selection);
  const avant = doc.graphique.elements.filter((e) => e.source === source.id);
  const ensuite = new Set(apres.graphique.elements.filter((e) => e.source === source.id).map((e) => e.id));
  const anciens = new Set(avant.map((e) => e.id));
  const retires = avant.filter((e) => !ensuite.has(e.id));
  return {
    ajoutes: [...ensuite].filter((id) => !anciens.has(id)).length,
    retires: retires.length,
    retouches: retires.filter((e) => doc.graphique.retouches[e.id]).length,
    objets: doc.graphique.objets.filter((o) => o.ancre.type === "element" && retires.some((e) => e.id === (o.ancre as { element: string }).element)).length,
    manuels: avant.filter((e) => !e.auto).length,
    oublies: source.selection.mode !== selection.mode ? source.retirees.length : 0,
    total: ensuite.size,
  };
}
/** Un sous-projet : nom, fichier et chiffres ; sélection des tâches à régler ; retrait. */
function LigneSource({ source, seule, onGeste }: { source: Source; seule: boolean; onGeste: (texte: string) => void }) {
  const { doc, vue } = useSession();
  const actions = useActions();
  const [nom, setNom] = useState(source.nom);
  const [ouverte, setOuverte] = useState(false);
  const [brouillon, setBrouillon] = useState<Selection>(source.selection);
  useEffect(() => setNom(source.nom), [source.nom]);
  useEffect(() => setBrouillon(source.selection), [source.selection]);
  const planning = doc ? planningDe(doc, source.id) : null;
  const inst = doc?.instantanes.find((i) => i.id === doc.courant);
  const calcul = useMemo(() => (doc && ouverte ? effet(doc, source, brouillon) : null), [doc, ouverte, brouillon, source]);
  if (!doc || !vue) return null;
  const elements = doc.graphique.elements.filter((e) => e.source === source.id).length;
  const gardees = planning ? selectionPour(planning, brouillon, source.nom, inst?.date ?? null, true).gardees : [];
  const renommer = () => {
    const propre = nom.trim();
    if (!propre) return setNom(source.nom);
    if (propre === source.nom) return;
    actions.modifier((d) => renommerSource(d, source.id, propre));
    onGeste(`«\u00a0${source.nom}\u00a0» renommé «\u00a0${propre}\u00a0».`);
  };
  const appliquer = () => {
    if (!calcul) return;
    actions.modifier((d) => changerSelection(d, source.id, brouillon));
    onGeste(`Sélection de «\u00a0${source.nom}\u00a0» : « ${nomMode(brouillon.mode)} », ${pluriel(calcul.ajoutes, "phase ou jalon créé", "phases et jalons créés")}, ${pluriel(calcul.retires, "retiré", "retirés")}.`);
    setOuverte(false);
  };
  const retirer = () => {
    actions.modifier((d) => retirerSource(d, source.id));
    onGeste(`«\u00a0${source.nom}\u00a0» retiré, avec ${pluriel(elements, "phase ou jalon", "phases et jalons")}, leurs retouches et les objets qui leur étaient rattachés.`);
  };
  return (
    <motion.li layout className={`pd-source${ouverte ? " ouverte" : ""}`} variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="source" data-source={source.id} data-elements={elements}>
      <div className="pd-source-tete">
        <span className="pd-source-icone"><Icone nom={source.format === "excel" || source.format === "csv" ? "classeur" : "fichier"} taille={18} /></span>
        <div className="pd-source-nom">
          <Champ libelle={`Nom du sous-projet ${source.nom}`} libelleMasque valeur={nom} onChange={setNom} onBlur={renommer} onKeyDown={(e) => { if (e.key === "Enter") renommer(); }} />
          <small>{source.fichier} · {FORMATS[source.format]} · {planning ? <>état au {datePlanning(planning.dateEtat)} · {pluriel(vue.bilan[source.id]?.lues ?? planning.taches.length, "tâche lue", "tâches lues")}</> : <span className="pd-absent" data-essai="absent">absent de la mise à jour affichée : rien à dessiner</span>} · <b>{pluriel(elements, "phase ou jalon", "phases et jalons")}</b></small>
        </div>
        <Pastille ton="accent">{nomMode(source.selection.mode)}</Pastille>
        <Bouton variante={ouverte ? "secondaire" : "discret"} taille="petit" icone="filtre" iconeFin={ouverte ? "chevronHaut" : "chevronBas"} aria-expanded={ouverte} onClick={() => setOuverte(!ouverte)} data-essai="selection-source">Sélection des tâches</Bouton>
        <BoutonIcone icone="supprimer" taille="petit" libelle={seule ? "Le document garde au moins un planning" : `Retirer « ${source.nom} »`} disabled={seule} onClick={retirer} data-essai="retirer-source" />
      </div>
      <AnimatePresence initial={false}>
        {ouverte && calcul && (
          <motion.div key="selection" className="pd-selection" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
            <div className="pd-selection-corps">
              <ChoixSelection selection={brouillon} onSelection={setBrouillon} champs={champsDisponibles(planning?.champs ?? [])} />
              <div className="pd-effet" data-essai="effet-selection">
                <p className="pd-effet-compte"><b className="chiffres">{gardees.length}</b> tâches retenues sur {planning?.taches.length ?? 0}, dont {gardees.filter((t) => t.jalon).length} jalons</p>
                {memes(brouillon, source.selection) ? <p className="as-note">C'est la sélection actuelle : {pluriel(elements, "phase ou jalon", "phases et jalons")}.</p> : (
                  <ul>
                    <li><Icone nom="plus" taille={13} />{pluriel(calcul.ajoutes, "phase ou jalon créé", "phases et jalons créés")}, {pluriel(calcul.retires, "phase ou jalon automatique retiré", "phases et jalons automatiques retirés")} : {pluriel(calcul.total, "phase ou jalon", "phases et jalons")} ensuite.</li>
                    {calcul.manuels > 0 && <li><Icone nom="cadenas" taille={13} />{pluriel(calcul.manuels, "phase créée ou rattachée à la main reste", "phases créées ou rattachées à la main restent")}, quelle que soit la sélection.</li>}
                    {calcul.retouches > 0 && <li><Icone nom="modifier" taille={13} />Les retouches de {pluriel(calcul.retouches, "phase ou jalon retiré", "phases et jalons retirés")} sont gardées : elles reviennent si la tâche revient dans la sélection.</li>}
                    {calcul.objets > 0 && <li><Icone nom="rectangle" taille={13} />{pluriel(calcul.objets, "objet rattaché", "objets rattachés")} aux phases et jalons retirés : gardé{calcul.objets > 1 ? "s" : ""}, mais non dessiné{calcul.objets > 1 ? "s" : ""} tant que leur phase ou leur jalon est absent.</li>}
                    {calcul.oublies > 0 && <li className="alerte"><Icone nom="avertissement" taille={13} />Changer de mode oublie {pluriel(calcul.oublies, "phase ou jalon supprimé à la main", "phases et jalons supprimés à la main")} : la nouvelle sélection peut les recréer.</li>}
                    {gardees.length === 0 && brouillon.mode !== "manuelle" && <li className="alerte"><Icone nom="avertissement" taille={13} />Aucune tâche retenue : le sous-projet n'aura plus de phase ni de jalon automatique.</li>}
                  </ul>
                )}
                <div className="pd-effet-actions">
                  <Bouton variante="discret" taille="petit" disabled={memes(brouillon, source.selection)} onClick={() => setBrouillon(source.selection)}>Revenir à la sélection actuelle</Bouton>
                  <Bouton variante="principal" taille="petit" icone="coche" disabled={memes(brouillon, source.selection)} onClick={appliquer} data-essai="appliquer-selection">Appliquer</Bouton>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}
/** Plannings à ajouter : lus comme dans l'assistant, sélection proposée (repli sur « toutes » s'il le faut), ajoutés d'un seul pas. */
function Ajout({ recus, onGeste }: { recus: Recu[] | null; onGeste: (texte: string) => void }) {
  const { doc } = useSession();
  const actions = useActions();
  const lectures = useLectures();
  const [refus, setRefus] = useState<Record<string, boolean>>({});
  const champ = useRef<HTMLInputElement>(null);
  const recue = useRef<Recu[] | null>(null);
  // Les plannings déposés sur l'éditeur pendant que la fenêtre est ouverte s'ajoutent ; une même remise ne se lit qu'une fois.
  useEffect(() => {
    if (recus === recue.current) return;
    recue.current = recus;
    if (recus?.length) lectures.ajouter(recus);
  }, [recus]);
  // Une carte reçue est amenée à l'écran : la liste des sous-projets la précède.
  const zone = useRef<HTMLElement>(null);
  const nombre = lectures.entrees.length;
  useEffect(() => { if (nombre) zone.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [nombre]);
  if (!doc) return null;
  const inst = doc.instantanes.find((i) => i.id === doc.courant);
  const demandee = doc.sources[0]?.selection ?? GABARITS.find((g) => g.nom === doc.graphique.gabarit)?.selection ?? GABARITS[0].selection;
  const nomDe = (e: (typeof lectures.lus)[number]) => e.source.trim() || nomDeSource(e.nom);
  const propose = (e: (typeof lectures.lus)[number]) => selectionPour({ dateEtat: e.planning!.dateEtat, taches: e.planning!.taches, champs: e.planning!.champs }, demandee, nomDe(e), inst?.date ?? null, !!refus[e.id]);
  const ajouter = () => {
    const lus = lectures.lus;
    actions.modifier((d) => lus.reduce((suite, e) => ajouterSource(suite, e.planning!, { nom: nomDe(e), selection: structuredClone(propose(e).selection), correspondance: e.correspondance, date: e.planning!.dateEtat ?? Date.now() }), d));
    onGeste(`${pluriel(lus.length, "planning ajouté", "plannings ajoutés")} : ${lus.map((e) => `«\u00a0${nomDe(e)}\u00a0»`).join(", ")}.`);
    lectures.vider();
    setRefus({});
  };
  return (
    <section ref={zone} className="pd-ajout" aria-labelledby="pd-ajout-titre" data-essai="ajout-plannings">
      <header className="pd-ajout-tete">
        <h3 id="pd-ajout-titre">Ajouter des plannings</h3>
        <span className="as-note" data-essai="note-instantanes">Chacun devient un sous-projet, ajouté à la mise à jour affichée{inst ? ` (${inst.libelle})` : ""}.{doc.instantanes.length > 1 && ` Le document a ${doc.instantanes.length} mises à jour : dans les autres, ce sous-projet n'a pas de planning et ne se dessine pas ; une mise à jour faite depuis celle affichée le reprend.`}</span>
        <Bouton variante="secondaire" taille="petit" icone="plus" onClick={() => champ.current?.click()} data-essai="choisir-ajout">Choisir des plannings…</Bouton>
      </header>
      {lectures.entrees.length === 0 && <p className="pd-ajout-vide"><Icone nom="televerser" taille={16} />Ou déposez-les sur l'éditeur pendant que cette fenêtre est ouverte.</p>}
      <ul className="as-cartes">
        <AnimatePresence initial={false}>
          {lectures.entrees.map((e) => {
            const r = e.planning ? propose(e) : null;
            return (
              <CartePlanning key={e.id} entree={e} onSource={(source) => lectures.modifier(e.id, { source })} onCorrespondance={(c) => lectures.corriger(e.id, c)} onRetirer={() => lectures.retirer(e.id)}>
                {r && (
                  <p className={`pd-propose${r.repli || r.vide ? " repli" : ""}`} data-essai="selection-proposee">
                    <Icone nom={r.repli ? "info" : "filtre"} taille={14} />
                    {r.repli ? <>Aucune tâche avec « {nomMode(demandee.mode)} » : <b>toutes les tâches</b> retenues pour ce planning ({r.gardees.length} sur {e.planning!.taches.length}).</> : <>Sélection « {nomMode(r.selection.mode)} », celle du document : <b>{r.gardees.length}</b> tâches retenues sur {e.planning!.taches.length}.</>}
                    {r.repli && <Bouton variante="discret" taille="petit" onClick={() => setRefus((a) => ({ ...a, [e.id]: true }))}>Garder « {nomMode(demandee.mode)} »</Bouton>}
                    {!r.repli && r.vide && <Bouton variante="discret" taille="petit" onClick={() => setRefus((a) => ({ ...a, [e.id]: false }))}>Retenir toutes les tâches</Bouton>}
                  </p>
                )}
              </CartePlanning>
            );
          })}
        </AnimatePresence>
      </ul>
      {lectures.entrees.length > 0 && (
        <div className="pd-ajout-pied">
          <span className="as-note">{lectures.enLecture ? "Lecture en cours…" : lectures.refuses ? `${pluriel(lectures.refuses, "fichier refusé", "fichiers refusés")}, laissé${lectures.refuses > 1 ? "s" : ""} de côté.` : "La sélection se change ensuite sur la ligne du sous-projet."}</span>
          <Bouton variante="principal" icone="plus" disabled={!lectures.lus.length || lectures.enLecture} onClick={ajouter} data-essai="ajouter-au-document">Ajouter {lectures.lus.length > 1 ? `les ${lectures.lus.length} plannings` : "au document"}</Bouton>
        </div>
      )}
      <input ref={champ} type="file" multiple accept={EXTENSIONS_PLANNING.join(",")} hidden data-essai="champ-plannings-document" onChange={(evenement) => {
        const fichiers = [...(evenement.target.files ?? [])];
        evenement.target.value = "";
        if (fichiers.length) lectures.ajouter(fichiers.map(depuisFichier));
      }} />
    </section>
  );
}
export function PlanningsDocument() {
  const parcours = useParcours();
  const { doc, peutAnnuler } = useSession();
  const actions = useActions();
  const ouverte = parcours.plannings !== null && doc !== null;
  // Dernier geste fait dans la fenêtre, dit dans son pied à côté de « Annuler » : un message flottant y cacherait « Fermer ».
  const [dernier, setDernier] = useState<string | null>(null);
  useEffect(() => { if (!ouverte) setDernier(null); }, [ouverte]);
  const pied = (
    <>
      <Bouton variante="discret" icone="annuler" disabled={!peutAnnuler} onClick={() => { actions.annuler(); setDernier(dernier ? `Annulé : ${dernier}` : null); }} data-essai="annuler-geste">Annuler le dernier geste</Bouton>
      <span className="pd-dernier" aria-live="polite" data-essai="dernier-geste">{dernier}</span>
      <Bouton variante="principal" onClick={parcours.fermerPlannings} data-essai="fermer-plannings">Fermer</Bouton>
    </>
  );
  return (
    <Fenetre ouverte={ouverte} onFermer={parcours.fermerPlannings} titre="Plannings du document" description="Chaque planning est un sous-projet : renommez-le, changez la sélection de ses tâches, retirez-le ou ajoutez-en. Chaque geste s'annule (Ctrl+Z)." largeur={920} pied={pied}>
      {doc && (
        <div className="pd" data-essai="plannings-document">
          <ul className="pd-sources">
            <AnimatePresence initial={false}>
              {doc.sources.map((s) => <LigneSource key={s.id} source={s} seule={doc.sources.length === 1} onGeste={setDernier} />)}
            </AnimatePresence>
          </ul>
          <Ajout recus={parcours.plannings} onGeste={setDernier} />
        </div>
      )}
    </Fenetre>
  );
}

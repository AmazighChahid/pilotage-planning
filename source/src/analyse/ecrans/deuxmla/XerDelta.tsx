// XER delta pour P6 (A75, R-xer-delta) : bouton de l'onglet Re-prévisions ; le XER source de la version revue, déposé ou choisi, donne le fichier à importer dans P6 et son bilan (activités écrites, mémos, refus, avertissements), avec la procédure d'import. Désactivé, avec sa raison, quand la version revue n'est pas un XER.
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState, type DragEvent } from "react";
import { pluriel } from "../../../ecrans/communs";
import { telecharger } from "../../../fichiers";
import { formater } from "../../../modele";
import { apparition, Bouton, Compteur, Erreur, Fenetre, Icone, Pastille, useDire, type EtatBouton } from "../../../ui";
import { useSession } from "../../etat";
import { nomDelta, xerDelta, type DeltaXer } from "../../exports/xerDelta";
import type { Seance2MLA } from "../../types";
import "./xerDelta.css";

const texteErreur = (e: unknown): string => (e instanceof Error ? e.message : String(e));
/** Date P6 « AAAA-MM-JJ HH:MM » montrée « JJ/MM/AAAA ». */
const dateCourte = (p6: string): string => `${p6.slice(8, 10)}/${p6.slice(5, 7)}/${p6.slice(0, 4)}`;

export function XerDelta({ seance }: { seance: Seance2MLA }) {
  const { etude } = useSession();
  const dire = useDire();
  const champ = useRef<HTMLInputElement>(null);
  const [ouverte, setOuverte] = useState(false);
  const [lecture, setLecture] = useState<EtatBouton>("repos");
  const [survol, setSurvol] = useState(false);
  const [resultat, setResultat] = useState<{ fichier: string; delta: DeltaXer } | null>(null);
  const [erreur, setErreur] = useState<{ fichier: string; message: string } | null>(null);
  const revue = etude?.versions.find((v) => v.id === seance.version);
  if (!revue) return null;
  const raison = revue.planning.format === "xer" ? null : `La version revue « ${revue.libelle} » n'est pas un XER de P6 : pas de delta à importer.`;

  const lire = async (fichier: File | undefined) => {
    if (!fichier) return;
    setLecture("chargement");
    setErreur(null);
    try {
      const delta = xerDelta(new Uint8Array(await fichier.arrayBuffer()), seance, revue.planning);
      setResultat({ fichier: fichier.name, delta });
      setLecture(delta.octets ? "succes" : "refus");
    } catch (e) {
      setResultat(null);
      setErreur({ fichier: fichier.name, message: texteErreur(e) });
      setLecture("refus");
    }
  };
  const enregistrer = () => {
    if (!resultat?.delta.octets) return;
    const nom = nomDelta(resultat.fichier, seance);
    telecharger(nom, resultat.delta.octets);
    dire(`« ${nom} » : ${pluriel(resultat.delta.ecrites.length, "activité")} à importer dans P6.`, { ton: "succes" });
  };
  // Le dépôt sur la fenêtre ne remonte pas au cadre, qui l'ajouterait comme planning.
  const arreter = (evenement: DragEvent) => {
    evenement.preventDefault();
    evenement.stopPropagation();
  };
  const d = resultat?.delta;
  return (
    <div className="dm-xer" data-essai="xer-delta">
      <Bouton variante="secondaire" icone="exporter" disabled={raison !== null} onClick={() => setOuverte(true)} data-essai="ouvrir-xer-delta">XER delta pour P6</Bouton>
      {raison && <span className="dm-xer-raison" data-essai="xer-delta-raison">{raison}</span>}
      <Fenetre ouverte={ouverte} onFermer={() => setOuverte(false)} titre="XER delta pour P6" largeur={760}
        description={`Re-prévisions et commentaires de la séance du ${formater(seance.date, "JJ/MM/AAAA")}, reportés dans le XER de la version revue « ${revue.libelle} » (${revue.planning.fichier}).`}
        pied={<><Bouton variante="discret" onClick={() => setOuverte(false)}>Fermer</Bouton><Bouton variante="principal" icone="telecharger" disabled={!d?.octets} onClick={enregistrer} data-essai="telecharger-xer-delta">Télécharger le delta</Bouton></>}>
        <div className="dm-xer-corps">
          <div className={`dm-xer-depot${survol ? " survol" : ""}`} data-essai="depot-xer-source"
            onDragEnter={(e) => { arreter(e); setSurvol(true); }} onDragOver={(e) => { arreter(e); e.dataTransfer.dropEffect = "copy"; }} onDragLeave={() => setSurvol(false)}
            onDrop={(e) => { arreter(e); setSurvol(false); void lire(e.dataTransfer.files[0]); }}>
            <Icone nom="televerser" taille={20} />
            <span>{resultat ? <>XER source : <b>{resultat.fichier}</b></> : "Déposez ici le XER exporté de P6 pour la version revue : l'étude n'en garde pas le texte."}</span>
            <Bouton variante="secondaire" taille="petit" icone="dossierOuvert" etat={lecture} onClick={() => champ.current?.click()} data-essai="choisir-xer-source">{resultat ? "Changer" : "Choisir le XER"}</Bouton>
            <input ref={champ} type="file" accept=".xer" hidden data-essai="champ-xer-source" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void lire(f); }} />
          </div>
          {erreur && <Erreur titre={`« ${erreur.fichier} » n'a pas pu être lu`} message={erreur.message} onFermer={() => setErreur(null)} />}
          <AnimatePresence mode="wait">
            {d && (
              <motion.div key={`${resultat!.fichier}-${d.texte.length}`} className="dm-relecture" variants={apparition} initial="cache" animate="visible" exit="sortie"
                data-essai="bilan-xer-delta" data-ecrites={d.ecrites.length} data-memos={d.memos.length} data-refusees={d.refusees.length} data-fabrique={d.octets !== null}>
                <p className="an-chiffres">
                  <span><b className="chiffres"><Compteur valeur={d.ecrites.length} /></b> {d.ecrites.length > 1 ? "activités écrites" : "activité écrite"}</span>
                  <span><b className="chiffres"><Compteur valeur={d.ecrites.filter((e) => e.debut !== null || e.fin !== null).length} /></b> re-prévues</span>
                  <span><b className="chiffres"><Compteur valeur={d.memos.length} /></b> {d.memos.length > 1 ? "mémos" : "mémo"}</span>
                  <span><b className="chiffres"><Compteur valeur={d.refusees.length} /></b> refus</span>
                </p>
                {d.motif && <p className="as-alerte" data-essai="motif-xer-delta"><Icone nom="avertissement" taille={14} />{d.motif}</p>}
                {d.avertissements.map((a) => <p key={a} className="as-alerte"><Icone nom="info" taille={14} />{a}</p>)}
                {d.ecrites.length > 0 && (
                  <section><h4>Activités écrites dans TASK</h4>
                    <ul className="dm-relecture-liste">{d.ecrites.map((e) => (
                      <li key={e.cle} data-cle={e.cle}><span className="chiffres">{e.cle}</span><span>{e.nom}</span>
                        <span className="dm-relecture-champs">
                          {e.debut && <Pastille ton="info">début ≥ {dateCourte(e.debut)}</Pastille>}
                          {e.fin && <Pastille ton="info">fin {dateCourte(e.fin)}</Pastille>}
                          {e.memo && <Pastille ton="accent">mémo 2MLA</Pastille>}
                        </span>
                      </li>
                    ))}</ul>
                  </section>
                )}
                {d.refusees.length > 0 && (
                  <section><h4>Non reporté</h4>
                    <ul className="dm-relecture-liste">{d.refusees.map((r, i) => <li key={i} data-cle={r.cle}><span className="chiffres">{r.cle}</span><span className="dm-erreur">{r.raison}</span><span /></li>)}</ul>
                  </section>
                )}
                {d.octets && <p className="an-chiffres">Blocs : {d.blocs.map((b) => `${b.nom} (${b.lignes})`).join(", ")}</p>}
              </motion.div>
            )}
          </AnimatePresence>
          <p className="dm-xer-procedure"><Icone nom="info" taille={14} />Import dans P6 : Fichier ▸ Importer ▸ XER, « Mettre à jour le projet existant », case Delete décochée dans « Modifier la configuration d'import » ; puis planifier (F9) avec « Utiliser les dates de fin prévues ».</p>
        </div>
      </Fenetre>
    </div>
  );
}

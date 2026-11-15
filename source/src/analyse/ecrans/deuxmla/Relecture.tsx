// Fichier de préparation 2MLA (A57, A71 à A74) : l'écrire pour le titulaire, en un classeur ou un classeur par valeur d'une colonne réunis dans une archive .zip ; relire un ou plusieurs classeurs remplis, choisis ou déposés ; en montrer le bilan par fichier et global (lignes à reprendre fusionnées, désaccords entre fichiers refusés, ID inconnus, valeurs refusées, antérieures non achevées) et n'appliquer qu'à la demande, en un pas d'annulation.
import { useMemo, useRef, useState, type DragEvent } from "react";
import { pluriel, texteErreur } from "../../../ecrans/communs";
import { telecharger } from "../../../fichiers";
import { formater } from "../../../modele";
import { Bouton, Fenetre, Icone, ListeRecherche, Pastille, Segmente, useDire, type EtatBouton } from "../../../ui";
import { anterieuresNonAchevees, COLONNES_DEFAUT_2MLA, colonnesDisponibles, faitesDe } from "../../calcul";
import { useActions, useSession } from "../../etat";
import { fichierPreparation, fusionnerRelectures, lireClasseurRempli, segmenter, type Relecture, type RelectureFichier, type Segmentation } from "../../exports/deuxmla";
import { appliquerSaisies } from "../../modele";
import type { Seance2MLA } from "../../types";
import { ListeAnterieures } from "./Anterieures";
import "./preparation.css";

type Par = "aucune" | "periode" | "wbs" | "colonne";
/** Un fichier relu, ou refusé avec sa cause. */
type Relu = { fichier: string; bilan: Relecture; erreur?: undefined } | { fichier: string; bilan?: undefined; erreur: string };

const memeJour = (a: number, b: number): boolean => Math.floor(a / 86_400_000) === Math.floor(b / 86_400_000);

/** Gestionnaires d'une zone de dépôt de classeurs ; le dépôt ne remonte pas au cadre, qui l'ajouterait comme planning. */
function useDepot(recevoir: (fichiers: File[]) => void) {
  const [survol, setSurvol] = useState(false);
  const arreter = (evenement: DragEvent) => {
    evenement.preventDefault();
    evenement.stopPropagation();
  };
  return {
    survol,
    gestionnaires: {
      onDragEnter: (e: DragEvent) => { arreter(e); setSurvol(true); },
      onDragOver: (e: DragEvent) => { arreter(e); e.dataTransfer.dropEffect = "copy"; },
      onDragLeave: (e: DragEvent) => { arreter(e); if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSurvol(false); },
      onDrop: (e: DragEvent) => { arreter(e); setSurvol(false); recevoir([...e.dataTransfer.files]); },
    },
  };
}

export function BoutonsPreparation({ seance }: { seance: Seance2MLA }) {
  const { etude } = useSession();
  const actions = useActions();
  const dire = useDire();
  const champ = useRef<HTMLInputElement>(null);
  // Le choix de fichiers ajoute à la relecture ouverte, ou en commence une.
  const ajout = useRef(false);
  const [choix, setChoix] = useState(false);
  const [par, setPar] = useState<Par>("aucune");
  const [colonne, setColonne] = useState<string | null>(null);
  const [ecriture, setEcriture] = useState<EtatBouton>("repos");
  const [lecture, setLecture] = useState<EtatBouton>("repos");
  const [relus, setRelus] = useState<Relu[] | null>(null);
  const planning = etude?.versions.find((v) => v.id === seance.version)?.planning;
  const segmentation: Segmentation | undefined = par === "aucune" ? null : par === "colonne" ? (colonne === null ? undefined : { colonne }) : par;
  const segments = useMemo(() => (planning && segmentation ? segmenter(seance, planning, segmentation) : null), [planning, seance, par, colonne]);
  const valides = useMemo(() => (relus ?? []).filter((r): r is RelectureFichier => r.bilan !== undefined), [relus]);
  const fusion = useMemo(() => fusionnerRelectures(valides), [valides]);
  const anterieures = useMemo(() => (planning ? anterieuresNonAchevees(planning, faitesDe(seance.lignes, fusion.changees)) : []), [planning, seance, fusion]);
  const lire = async (fichiers: File[], ajouter: boolean) => {
    if (!etude || !fichiers.length) return;
    setLecture("chargement");
    const lus = await Promise.all(fichiers.map(async (f): Promise<Relu> => {
      try {
        return { fichier: f.name, bilan: await lireClasseurRempli(await f.arrayBuffer(), seance, etude.causes) };
      } catch (e) {
        return { fichier: f.name, erreur: texteErreur(e) };
      }
    }));
    // Un fichier relu à nouveau remplace sa relecture précédente.
    setRelus((avant) => [...(ajouter ? (avant ?? []).filter((x) => !lus.some((y) => y.fichier === x.fichier)) : []), ...lus]);
    setLecture(lus.some((x) => x.erreur !== undefined) ? "refus" : "repos");
  };
  const depotBouton = useDepot((fichiers) => void lire(fichiers, false));
  const depotFenetre = useDepot((fichiers) => void lire(fichiers, true));
  if (!etude || !planning) return null;
  const titre = seance.fiche.perimetre || etude.projet.nom || etude.titre;
  const version = etude.versions.find((v) => v.id === seance.version)?.libelle ?? seance.version;
  const offertes = colonnesDisponibles(planning);

  const ecrire = async () => {
    if (segmentation === undefined) return;
    setEcriture("chargement");
    try {
      const fichier = await fichierPreparation({ seance, causes: etude.causes, titre, version, planning, colonnes: etude.colonnes2mla ?? COLONNES_DEFAUT_2MLA }, segmentation);
      telecharger(fichier.nom, fichier.contenu);
      setEcriture("succes");
      setChoix(false);
      dire(segmentation === null ? `Fichier de préparation « ${fichier.nom} » : ${pluriel(seance.lignes.length, "activité")} à faire remplir par le titulaire.` : `Archive « ${fichier.nom} » : ${pluriel(fichier.classeurs.length, "fichier")} de préparation, ${pluriel(seance.lignes.length, "activité")} en tout.`, { ton: "succes" });
    } catch (e) {
      setEcriture("refus");
      dire(`Fichier de préparation impossible : ${texteErreur(e)}`, { ton: "erreur", duree: null });
    }
  };
  const appliquer = () => {
    const noms = valides.map((r) => `« ${r.fichier} »`).join(", ");
    actions.modifier((e) => appliquerSaisies(e, seance.id, fusion.changees.map((l) => ({ cle: l.cle, saisie: l.saisie }))));
    dire(`${pluriel(fusion.changees.length, "ligne reprise", "lignes reprises")} de ${noms}.`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
    setRelus(null);
  };
  const somme = (champ: "lues" | "inconnues" | "refusees"): number => valides.reduce((n, r) => n + (champ === "lues" ? r.bilan.lues : r.bilan[champ].length), 0);
  const choisir = (ajouter: boolean) => {
    ajout.current = ajouter;
    champ.current?.click();
  };
  const apercu = segments ?? (segmentation === null ? [{ valeur: "Un seul fichier", lignes: seance.lignes }] : []);
  const plusieurs = valides.length > 1;

  return (
    <>
      <Bouton variante="secondaire" icone="classeur" onClick={() => { setEcriture("repos"); setChoix(true); }} data-essai="exporter-preparation">Fichier de préparation</Bouton>
      <span className={`pr-depot${depotBouton.survol ? " survol" : ""}`} {...depotBouton.gestionnaires} data-essai="depot-relecture">
        <Bouton variante="secondaire" icone="televerser" etat={lecture} onClick={() => choisir(false)} title="Choisir un ou plusieurs fichiers remplis, ou les déposer ici" data-essai="relire-preparation">Relire les fichiers remplis</Bouton>
      </span>
      <input ref={champ} type="file" accept=".xlsx" multiple hidden data-essai="champ-relecture" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; void lire(f, ajout.current); }} />

      <Fenetre ouverte={choix} onFermer={() => setChoix(false)} titre="Fichier de préparation" description="Un classeur à envoyer au titulaire, ou un classeur par valeur d'une colonne, réunis dans une archive .zip. Chacun garde la même forme, avec « Fait », les colonnes ajoutées et le planning global." largeur={600}
        pied={<><Bouton variante="discret" onClick={() => setChoix(false)}>Annuler</Bouton><Bouton variante="principal" icone="telecharger" etat={ecriture} disabled={segmentation === undefined} onClick={() => void ecrire()} data-essai="generer-preparation">{segments ? `Générer ${pluriel(segments.length, "fichier")} (.zip)` : "Générer le fichier"}</Bouton></>}>
        <div className="pr-segmentation" data-essai="segmentation">
          <Segmente libelle="Un fichier par valeur de" valeur={par} onChange={setPar} options={[{ valeur: "aucune", libelle: "Un seul fichier" }, { valeur: "periode", libelle: "Période" }, { valeur: "wbs", libelle: "Nom WBS" }, { valeur: "colonne", libelle: "Colonne du planning" }]} />
          {par === "colonne" && <ListeRecherche libelle="Colonne de segmentation" valeur={colonne} onChange={setColonne} placeholder="Avancement, Terminée, un champ du planning…" options={offertes.map((c) => ({ valeur: c.id, libelle: c.libelle }))} />}
          {apercu.length > 0 && (
            <>
              <p className="pr-apercu-tete">{segments ? `${pluriel(segments.length, "fichier")}, activités sans valeur dans « (sans valeur) »` : "Toute la revue dans un classeur"}</p>
              <ul className="pr-apercu" data-essai="apercu-segments" data-nombre={segments?.length ?? 1}>{apercu.map((sg) => <li key={sg.valeur}><span>{sg.valeur}</span><span className="chiffres">{pluriel(sg.lignes.length, "activité")}</span></li>)}</ul>
            </>
          )}
        </div>
      </Fenetre>

      <Fenetre ouverte={relus !== null} onFermer={() => setRelus(null)} titre={plusieurs ? "Relecture des fichiers remplis" : "Relecture du fichier rempli"} description={`Rapprochés de la revue du ${formater(seance.date, "JJ/MM/AAAA")} par l'ID activité ; une valeur lue dans plusieurs fichiers s'applique une fois, deux valeurs différentes sont refusées. Rien n'est appliqué avant votre accord.`} largeur={760}
        pied={<><Bouton variante="discret" icone="plus" onClick={() => choisir(true)} data-essai="ajouter-relecture">Ajouter des fichiers</Bouton><Bouton variante="discret" onClick={() => setRelus(null)}>Fermer</Bouton><Bouton variante="principal" icone="coche" disabled={!fusion.changees.length} onClick={appliquer} data-essai="appliquer-relecture">{fusion.changees.length ? `Appliquer ${pluriel(fusion.changees.length, "ligne")}` : "Rien à appliquer"}</Bouton></>}>
        {relus && (
          <div className={`dm-relecture pr-relecture-depot${depotFenetre.survol ? " survol" : ""}`} {...depotFenetre.gestionnaires} data-essai="bilan-relecture" data-fichiers={relus.length} data-lues={somme("lues")} data-changees={fusion.changees.length} data-inconnues={somme("inconnues")} data-refusees={somme("refusees")} data-conflits={fusion.conflits.length} data-illisibles={relus.length - valides.length} data-anterieures={anterieures.length}>
            <p className="an-chiffres">
              <span><b className="chiffres">{relus.length}</b> {relus.length > 1 ? "fichiers" : "fichier"}</span>
              <span><b className="chiffres">{somme("lues")}</b> lignes lues</span>
              <span><b className="chiffres">{fusion.changees.length}</b> à reprendre</span>
              <span><b className="chiffres">{fusion.conflits.length}</b> {fusion.conflits.length > 1 ? "désaccords" : "désaccord"}</span>
              <span><b className="chiffres">{somme("inconnues")}</b> ID inconnus</span>
              <span><b className="chiffres">{somme("refusees")}</b> valeurs refusées</span>
            </p>
            <section><h4>Par fichier</h4>
              <ul className="dm-relecture-liste" data-essai="relecture-fichiers">{relus.map((r) => (
                <li key={r.fichier} className="pr-fichier" data-fichier={r.fichier}>
                  <span className="pr-fichier-nom"><Icone nom={r.bilan ? "classeur" : "erreur"} taille={14} />{r.fichier}</span>
                  {r.bilan ? <span className="pr-fichier-chiffres chiffres"><span>{r.bilan.lues} lues</span><span>{r.bilan.changees.length} changées</span><span>{r.bilan.inconnues.length} inconnues</span><span>{r.bilan.refusees.length} refusées</span></span> : <span className="dm-erreur">{r.erreur}</span>}
                  {r.bilan && r.bilan.dateFichier !== null && !memeJour(r.bilan.dateFichier, seance.date) && <span className="as-alerte"><Icone nom="avertissement" taille={14} />Réunion du {formater(r.bilan.dateFichier, "JJ/MM/AAAA")} : vérifiez qu'il s'agit bien de cette séance.</span>}
                </li>
              ))}</ul>
            </section>
            {fusion.conflits.length > 0 && (
              <section><h4>Désaccords entre fichiers (refusés)</h4>
                <ul className="dm-relecture-liste" data-essai="conflits-relecture">{fusion.conflits.map((c) => <li key={`${c.cle}:${c.champ}`}><span className="chiffres">{c.cle}</span><span>{c.nom} · {c.champ}</span><span className="pr-conflit-valeurs">{c.valeurs.map((v) => <span key={`${v.fichier}:${v.ligne}`}>« {v.valeur} » ({v.fichier}, ligne {v.ligne})</span>)}</span></li>)}</ul>
              </section>
            )}
            {fusion.changees.length > 0 && (
              <section><h4>Lignes à reprendre</h4>
                <ul className="dm-relecture-liste">{fusion.changees.map((l) => <li key={l.cle}><span className="chiffres">{l.cle}</span><span>{l.nom}{plusieurs && <small> · {l.fichiers.join(", ")}</small>}</span><span className="dm-relecture-champs">{l.champs.map((c) => <Pastille key={c} ton="info">{c}</Pastille>)}</span></li>)}</ul>
              </section>
            )}
            {anterieures.length > 0 && (
              <section><h4>Faites, antérieures non achevées</h4>
                <ListeAnterieures liste={anterieures} />
              </section>
            )}
            {somme("inconnues") > 0 && (
              <section><h4>ID absents de la revue (ignorés)</h4>
                <ul className="dm-relecture-liste">{valides.flatMap((r) => r.bilan.inconnues.map((l) => <li key={`${r.fichier}:${l.ligne}`}><span className="chiffres">ligne {l.ligne}</span><span>{l.id}</span><span>{plusieurs ? `${l.nom} · ${r.fichier}` : l.nom}</span></li>))}</ul>
              </section>
            )}
            {somme("refusees") > 0 && (
              <section><h4>Valeurs refusées (non reprises)</h4>
                <ul className="dm-relecture-liste">{valides.flatMap((r) => r.bilan.refusees.map((v, i) => <li key={`${r.fichier}:${i}`}><span className="chiffres">ligne {v.ligne} · {v.id}</span><span>{v.colonne} : « {v.valeur} »{plusieurs && <small> · {r.fichier}</small>}</span><span className="dm-erreur">{v.raison}</span></li>))}</ul>
              </section>
            )}
          </div>
        )}
      </Fenetre>
    </>
  );
}

// Fiche d'une tâche, dans un tiroir à droite : ses champs en M-1 et en M côte à côte (les écarts marqués), ses notes quand le planning en porte (SA-24), ses prédécesseurs et ses successeurs, chacun ouvrant sa propre fiche. Le cadre la monte une fois pour tous les écrans : un écran ouvre une fiche par `useActions().ouvrirTache(cle)`.
//
//   <FicheTache cle={session.tache} m={session.m} m1={session.m1} onFermer={() => actions.ouvrirTache(null)} onTache={actions.ouvrirTache} pied={<Bouton icone="drapeau">Prendre pour cible</Bouton>} />
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { datePlanning } from "../../../ecrans/communs";
import type { TypeLien } from "../../../types";
import { BoutonIcone, formaterNombre, Pastille, Separateur, Tendance, transitionSortie, transitionSouple, usePreference, useRaccourci, Vide } from "../../../ui";
import { analyser, ecartOuvres, type TacheAnalyse } from "../../calcul";
import type { VersionPlanning } from "../../types";

export interface ProprietesFicheTache {
  /** Clé de la tâche montrée ; null : tiroir fermé. */
  cle: string | null;
  m: VersionPlanning | null;
  m1: VersionPlanning | null;
  onFermer: () => void;
  /** Ouvre la fiche d'une tâche liée. */
  onTache: (cle: string) => void;
  /** Boutons du pied (prendre pour cible, aller au chemin…) ; ils reçoivent la tâche montrée. */
  pied?: (tache: TacheAnalyse) => ReactNode;
}

type Valeur = string | number | boolean | null;
type Genre = "date" | "jours" | "pourcent" | "texte" | "indicateur";
interface Champ { libelle: string; genre: Genre; lire: (t: TacheAnalyse) => Valeur }

const CHAMPS: Champ[] = [
  { libelle: "Début", genre: "date", lire: (t) => t.debut },
  { libelle: "Fin", genre: "date", lire: (t) => t.fin },
  { libelle: "Durée", genre: "jours", lire: (t) => t.duree },
  { libelle: "Avancement", genre: "pourcent", lire: (t) => t.avancement },
  { libelle: "Début réel", genre: "date", lire: (t) => t.debutReel },
  { libelle: "Fin réelle", genre: "date", lire: (t) => t.finReel },
  { libelle: "Début de référence", genre: "date", lire: (t) => t.debutRef },
  { libelle: "Fin de référence", genre: "date", lire: (t) => t.finRef },
  { libelle: "Marge totale", genre: "jours", lire: (t) => t.margeTotale },
  { libelle: "Marge libre", genre: "jours", lire: (t) => t.margeLibre },
  { libelle: "Critique", genre: "indicateur", lire: (t) => t.critique },
  { libelle: "Contrainte", genre: "texte", lire: (t) => t.contrainte },
  { libelle: "Date de contrainte", genre: "date", lire: (t) => t.dateContrainte },
  { libelle: "Ressources", genre: "texte", lire: (t) => t.ressources },
  { libelle: "WBS", genre: "texte", lire: (t) => t.wbs },
];

const jours = (n: number, signe = false): string => formaterNombre(n, { decimales: Number.isInteger(n) ? 0 : 1, signe, unite: "j" });

function ecrire(genre: Genre, valeur: Valeur): string {
  if (valeur === null) return "—";
  if (genre === "date" && typeof valeur === "number") return datePlanning(valeur);
  if (genre === "jours" && typeof valeur === "number") return jours(valeur);
  if (genre === "pourcent" && typeof valeur === "number") return formaterNombre(valeur, { unite: "%" });
  if (typeof valeur === "boolean") return valeur ? "Oui" : "Non";
  return String(valeur);
}

/** Écart de M-1 à M d'un champ chiffré : jours ouvrés entre deux dates (plus tard = défavorable), différence pour une durée, une marge ou un avancement. */
function Ecart({ genre, avant, apres }: { genre: Genre; avant: Valeur; apres: Valeur }) {
  if (typeof avant !== "number" || typeof apres !== "number") return null;
  if (genre === "date") {
    const n = ecartOuvres(avant, apres);
    return n === 0 ? null : <Tendance sens={n > 0 ? "plusTard" : "plusTot"} lecture={n > 0 ? "defavorable" : "favorable"} valeur={jours(n, true)} forme="pastille" />;
  }
  const n = apres - avant;
  return <Tendance sens={n > 0 ? "hausse" : "baisse"} lecture="neutre" valeur={genre === "pourcent" ? formaterNombre(n, { signe: true, unite: "pts" }) : jours(n, true)} forme="pastille" />;
}

/** Notes de la tâche lues dans le planning ; vide : aucune. */
const notesDe = (t: TacheAnalyse | null): string => {
  const notes = t?.source.champs.notes;
  return typeof notes === "string" ? notes.trim() : "";
};

/** Notes de la tâche : celles de M ; celles de M-1 à côté quand elles diffèrent. */
function Notes({ enM, enM1, m, m1 }: { enM: TacheAnalyse | null; enM1: TacheAnalyse | null; m: VersionPlanning | null; m1: VersionPlanning | null }) {
  const notesM = notesDe(enM);
  const notesM1 = notesDe(enM1);
  if (!notesM && !notesM1) return null;
  const versions = notesM === notesM1 || !notesM1 ? [{ libelle: null, texte: notesM }] : !notesM ? [{ libelle: `M-1 · ${m1?.libelle ?? ""}`, texte: notesM1 }] : [{ libelle: `M-1 · ${m1?.libelle ?? ""}`, texte: notesM1 }, { libelle: `M · ${m?.libelle ?? ""}`, texte: notesM }];
  return (
    <section className="ft-section" data-essai="fiche-notes">
      <h3>Notes</h3>
      {versions.map((v) => (
        <div key={v.libelle ?? "notes"} className="ft-notes">
          {v.libelle && <small>{v.libelle}</small>}
          <p>{v.texte}</p>
        </div>
      ))}
    </section>
  );
}

interface Lien { cle: string; type: TypeLien; decalage: number }
const signature = (l: Lien): string => `${l.cle}|${l.type}|${l.decalage}`;
const ecrireLien = (l: Lien): string => (l.decalage ? `${l.type} ${jours(l.decalage, true)}` : l.type);

/** Liens d'un côté de la tâche : ceux de M, marqués « nouveau » s'ils manquent à M-1, puis ceux que M-1 seul portait, marqués « retiré ». */
function Liens({ titre, vide, liens, anciens, taches, onTache }: { titre: string; vide: string; liens: Lien[]; anciens: Lien[] | null; taches: Map<string, TacheAnalyse>; onTache: (cle: string) => void }) {
  const connus = new Set(anciens?.map(signature));
  const presents = new Set(liens.map(signature));
  const retires = (anciens ?? []).filter((l) => !presents.has(signature(l)));
  const lignes = [...liens.map((l) => ({ lien: l, etat: anciens && !connus.has(signature(l)) ? "nouveau" : null })), ...retires.map((l) => ({ lien: l, etat: "retire" }))];
  return (
    <section className="ft-section">
      <h3>{titre}<em className="chiffres">{liens.length}</em></h3>
      {lignes.length === 0 && <p className="ft-rien">{vide}</p>}
      <ul className="ft-liens">
        {lignes.map(({ lien, etat }) => {
          const tache = taches.get(lien.cle);
          const contenu = (
            <>
              <span className="ft-type chiffres">{ecrireLien(lien)}</span>
              <span className="ft-lien-cle chiffres">{lien.cle}</span>
              <span className="ft-lien-nom">{tache ? tache.nom : "Hors du planning"}</span>
              {etat === "nouveau" && <Pastille ton="info">Nouveau</Pastille>}
              {etat === "retire" && <Pastille ton="neutre">Retiré</Pastille>}
              {tache && etat !== "retire" && <span className="ft-lien-date chiffres">{datePlanning(tache.fin)}</span>}
            </>
          );
          return (
            <li key={`${etat}-${signature(lien)}`} className={etat === "retire" ? "retire" : undefined}>
              {tache ? <button type="button" className="ft-lien" onClick={() => onTache(lien.cle)} data-essai="fiche-lien">{contenu}</button> : <div className="ft-lien">{contenu}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Contenu({ cle, m, m1, onFermer, onTache, pied }: ProprietesFicheTache & { cle: string }) {
  const planM = m ? analyser(m.planning) : null;
  const planM1 = m1 ? analyser(m1.planning) : null;
  const enM = planM?.index.get(cle) ?? null;
  const enM1 = planM1?.index.get(cle) ?? null;
  const tache = enM ?? enM1;
  const fermer = <BoutonIcone icone="fermer" libelle="Fermer la fiche" raccourci="Échap" onClick={onFermer} data-essai="fiche-fermer" />;
  if (!tache) {
    return (
      <>
        <header className="ft-tete"><div className="ft-titre"><span className="ft-cle chiffres">{cle}</span><h2>Activité introuvable</h2></div>{fermer}</header>
        <Vide compact illustration="recherche" titre="Activité absente des deux versions" texte={`Aucune activité de clé « ${cle} » dans M ni dans M-1.`} />
      </>
    );
  }
  const predecesseurs = (t: TacheAnalyse): Lien[] => t.liens.map((l) => ({ cle: l.de, type: l.type, decalage: l.decalage }));
  const successeurs = (t: TacheAnalyse): Lien[] => t.successeurs.map((s) => ({ cle: s.vers, type: s.type, decalage: s.decalage }));
  // Les liens se lisent dans M ; pour une tâche supprimée, dans M-1.
  const plan = enM ? planM : planM1;
  return (
    <>
      <header className="ft-tete">
        <div className="ft-titre">
          <span className="ft-cle chiffres">{tache.cle}</span>
          <h2 data-essai="fiche-nom">{tache.nom}</h2>
        </div>
        {fermer}
      </header>
      <div className="ft-corps">
        <div className="ft-marques">
          {tache.jalon && <Pastille ton="accent" icone="drapeau">Jalon</Pastille>}
          {tache.recap && <Pastille ton="neutre" icone="lignes">Récapitulative</Pastille>}
          {enM?.critique && <Pastille ton="defavorable">Critique</Pastille>}
          {enM && m1 && !enM1 && <Pastille ton="info" icone="ligneAjoutee">Nouvelle dans M</Pastille>}
          {!enM && <Pastille ton="avertissement" icone="ligneSupprimee">Supprimée dans M</Pastille>}
          {enM?.inactive && <Pastille ton="neutre">Inactive</Pastille>}
        </div>
        <table className="ft-champs" data-essai="fiche-champs">
          <colgroup><col className="ft-col-champ" /><col /><col /><col className="ft-col-ecart" /></colgroup>
          <thead>
            <tr>
              <th scope="col"><span className="lecteur">Champ</span></th>
              <th scope="col"><small>M-1</small>{m1?.libelle ?? "Aucune"}</th>
              <th scope="col"><small>M</small>{m?.libelle ?? "Aucune"}</th>
              <th scope="col"><span className="lecteur">Écart</span></th>
            </tr>
          </thead>
          <tbody>
            {CHAMPS.map((c) => {
              const avant = enM1 ? c.lire(enM1) : null;
              const apres = enM ? c.lire(enM) : null;
              const change = enM !== null && enM1 !== null && avant !== apres;
              return (
                <tr key={c.libelle} className={change ? "change" : undefined}>
                  <th scope="row">{c.libelle}</th>
                  <td className="chiffres">{enM1 ? ecrire(c.genre, avant) : ""}</td>
                  <td className="chiffres">{enM ? ecrire(c.genre, apres) : ""}</td>
                  <td>{change && <Ecart genre={c.genre} avant={avant} apres={apres} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <Notes enM={enM} enM1={enM1} m={m} m1={m1} />
        {plan && <Liens titre="Prédécesseurs" vide="Aucun prédécesseur." liens={predecesseurs(tache)} anciens={enM && enM1 ? predecesseurs(enM1) : null} taches={plan.index} onTache={onTache} />}
        {plan && <Liens titre="Successeurs" vide="Aucun successeur." liens={successeurs(tache)} anciens={enM && enM1 ? successeurs(enM1) : null} taches={plan.index} onTache={onTache} />}
      </div>
      {pied && <footer className="ft-pied">{pied(tache)}</footer>}
    </>
  );
}

const MIN = 360, MAX = 720;

export function FicheTache(proprietes: ProprietesFicheTache) {
  const { cle, onFermer } = proprietes;
  const [largeur, setLargeur] = usePreference("analyse.fiche.largeur", 440);
  // Échap ferme la fiche quand rien d'autre n'est ouvert par-dessus (menu, fenêtre, palette).
  useRaccourci("Échap", () => { if (!document.querySelector(".couche, .voile, .cm-voile")) onFermer(); }, { actif: cle !== null });
  return (
    <AnimatePresence>
      {cle !== null && (
        <motion.aside key="fiche" className="ft" aria-label="Fiche de l'activité" style={{ width: Math.min(MAX, Math.max(MIN, largeur)) }} initial={{ x: 48, opacity: 0 }} animate={{ x: 0, opacity: 1, transition: transitionSouple }} exit={{ x: 48, opacity: 0, transition: transitionSortie }} data-essai="fiche-tache" data-cle={cle}>
          <Separateur valeur={largeur} onChange={setLargeur} min={MIN} max={MAX} cote="droite" libelle="Largeur de la fiche" />
          <div className="ft-cadre"><Contenu {...proprietes} cle={cle} /></div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

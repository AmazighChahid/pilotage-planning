// Tâches faites dont une antérieure n'est pas achevée (A72, R-fait) : liste montrée dans le bilan de relecture et dans l'onglet Re-prévisions de l'écran 2MLA ; un clic ouvre la fiche de la tâche.
import { useMemo } from "react";
import { pluriel } from "../../../ecrans/communs";
import { Icone } from "../../../ui";
import { anterieuresNonAchevees, faitesDe, type AnterieureNonAchevee } from "../../calcul";
import { useActions, useSession } from "../../etat";
import type { Seance2MLA } from "../../types";
import "./preparation.css";

/** Liste des tâches faites signalées, chacune avec ses antérieures non achevées. */
export function ListeAnterieures({ liste }: { liste: AnterieureNonAchevee[] }) {
  const actions = useActions();
  return (
    <ul className="pr-anterieures" data-essai="anterieures" data-nombre={liste.length}>
      {liste.map((a) => (
        <li key={a.cle} data-cle={a.cle}>
          <button type="button" className="an-lien chiffres" onClick={() => actions.ouvrirTache(a.cle)}>{a.cle}</button>
          <span>{a.nom}</span>
          <span className="pr-anterieures-avant">attend {a.predecesseurs.map((p, i) => <span key={p.cle}>{i > 0 && ", "}<button type="button" className="an-lien" onClick={() => actions.ouvrirTache(p.cle)}>{p.cle}</button> {p.nom}</span>)}</span>
        </li>
      ))}
    </ul>
  );
}

/** A72 : bloc de l'onglet Re-prévisions : tâches déclarées faites dans la séance dont une antérieure n'est ni achevée dans la version revue ni déclarée faite ; rien sans tâche faite. */
export function Anterieures({ seance }: { seance: Seance2MLA }) {
  const planning = useSession().etude?.versions.find((v) => v.id === seance.version)?.planning;
  const faites = useMemo(() => faitesDe(seance.lignes), [seance]);
  const liste = useMemo(() => (planning ? anterieuresNonAchevees(planning, faites) : []), [planning, faites]);
  if (!faites.length) return null;
  return (
    <section className="an-bloc pr-bloc-anterieures" data-essai="bloc-anterieures">
      <header className="an-bloc-tete"><h2>Antérieures non achevées</h2><span>{pluriel(faites.length, "activité déclarée faite", "activités déclarées faites")} ; prédécesseurs par les liens de la version revue</span></header>
      {liste.length ? <ListeAnterieures liste={liste} /> : <p className="pr-rien"><Icone nom="succes" taille={14} />Chaque activité faite a ses antérieures achevées ou déclarées faites.</p>}
    </section>
  );
}

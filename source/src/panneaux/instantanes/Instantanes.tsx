// Panneau des instantanés (F14, F15) : liste du plus récent au plus ancien, instantané affiché (précédent, suivant ; Alt+← et Alt+→ sont écoutés par la palette de commandes, pour toute l'application), renommer, changer la date, supprimer ; comparaison et tableau des glissements (R-glissement).
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { useActions, useSession } from "../../etat";
import { afficherInstantane, changerDateInstantane, formater, modifierGraphique, renommerInstantane, supprimerInstantane } from "../../modele";
import type { DocumentMP, Instantane, Vue } from "../../types";
import { Bascule, Bouton, BoutonIcone, Champ, Icone, Liste, Menu, Pastille, transitionFerme, useDire, Vide, type ElementMenu } from "../../ui";
import { Teinte } from "../affectation/communs";
import { ChampDate, dateCourte, Ecart } from "./communs";
import { glissementsDe, instantaneDeComparaison } from "./logique";

const PRECEDENT = "\u0000precedent";

export function Instantanes() {
  const { doc, vue } = useSession();
  if (!doc || !vue || doc.instantanes.length === 0) return <Vide compact titre="Aucune mise à jour" texte="Ouvrez un document : chaque mise à jour validée y est gardée." />;
  return <Panneau doc={doc} vue={vue} />;
}

function Panneau({ doc, vue }: { doc: DocumentMP; vue: Vue }) {
  const actions = useActions();
  const { selection } = useSession();
  const dire = useDire();
  // Instantané dont le libellé et la date sont en cours de saisie.
  const [edition, setEdition] = useState<string | null>(null);
  const rang = doc.instantanes.findIndex((i) => i.id === doc.courant);
  const courant = doc.instantanes[rang];
  const comparaison = instantaneDeComparaison(doc);
  const precedent = doc.instantanes[rang - 1] ?? null;
  const g = doc.graphique;
  const glisses = useMemo(() => glissementsDe(vue), [vue]);

  const afficher = (id: string) => actions.modifier((d) => afficherInstantane(d, id));
  const aller = (pas: number) => {
    const cible = doc.instantanes[rang + pas];
    if (cible) afficher(cible.id);
  };
  const supprimer = (i: Instantane) => {
    actions.modifier((d) => supprimerInstantane(d, i.id));
    dire(`Mise à jour « ${i.libelle} » supprimée.`, { action: { libelle: "Annuler", executer: actions.annuler } });
  };
  const menu = (i: Instantane): ElementMenu[] => [
    ...(i.id !== doc.courant ? [{ libelle: "Comparer à celui-ci", icone: "comparer" as const, action: () => actions.modifier((d) => modifierGraphique(d, { comparerA: i.id })) }, { type: "separateur" as const }] : []),
    { libelle: "Supprimer", icone: "supprimer", danger: true, desactive: doc.instantanes.length === 1, action: () => supprimer(i) },
  ];

  return (
    <div className="ins" data-essai="instantanes">
      <div className="ins-nav">
        <BoutonIcone icone="chevronGauche" libelle="Mise à jour précédente" raccourci="Alt+←" taille="petit" disabled={rang <= 0} onClick={() => aller(-1)} data-essai="precedent" />
        <div className="ins-nav-texte">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.b key={courant.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={transitionFerme}>{courant.libelle}</motion.b>
          </AnimatePresence>
          <span className="chiffres">{formater(courant.date, "JJ/MM/AAAA")} · {rang + 1} sur {doc.instantanes.length}</span>
        </div>
        <BoutonIcone icone="chevronDroite" libelle="Mise à jour suivante" raccourci="Alt+→" taille="petit" disabled={rang >= doc.instantanes.length - 1} onClick={() => aller(1)} data-essai="suivant" />
      </div>

      <section className="ins-section">
        <h3>Mises à jour <em className="chiffres">{doc.instantanes.length}</em></h3>
        <ol className="ins-liste">
          {[...doc.instantanes].reverse().map((i) => {
            const affiche = i.id === doc.courant;
            const reference = i.id === comparaison?.id;
            const enEdition = edition === i.id;
            const sources = Object.keys(i.plannings).length;
            return (
              <li key={i.id} className={`ins-item${affiche ? " affiche" : ""}${reference ? " reference" : ""}`} data-essai="instantane" data-id={i.id}>
                <span className="ins-point" aria-hidden="true" />
                {enEdition ? (
                  <Edition instantane={i} fermer={() => setEdition(null)} />
                ) : (
                  <button type="button" className="ins-item-corps" aria-current={affiche || undefined} onClick={() => afficher(i.id)} onDoubleClick={() => setEdition(i.id)}>
                    <span className="ins-item-nom">{i.libelle}</span>
                    <span className="ins-item-detail chiffres">{formater(i.date, "JJ/MM/AAAA")} · {sources} sous-projet{sources > 1 ? "s" : ""}</span>
                  </button>
                )}
                {!enEdition && (affiche ? <Pastille ton="accent">Affiché</Pastille> : reference ? <Pastille ton="discret">Comparé</Pastille> : null)}
                {!enEdition && (
                  <span className="ins-outils">
                    <button type="button" className="ins-plus" aria-label={`Renommer « ${i.libelle} » ou changer sa date`} title="Libellé et date" onClick={() => setEdition(i.id)} data-essai="modifier-instantane"><Icone nom="modifier" taille={15} /></button>
                    <Menu elements={menu(i)} placement="bottom-end">
                      <button type="button" className="ins-plus" aria-label={`Actions de « ${i.libelle} »`} data-essai="menu-instantane"><Icone nom="points" taille={16} /></button>
                    </Menu>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="ins-section">
        <h3>Comparaison</h3>
        <Bascule libelle="Afficher les glissements" aide="Position précédente en pointillé et écart en jours, sur la page." active={g.afficher.glissements} onChange={(v) => actions.modifier((d) => modifierGraphique(d, { afficher: { ...d.graphique.afficher, glissements: v } }))} />
        <Liste libelle="Comparer à" valeur={g.comparerA ?? PRECEDENT} onChange={(v) => actions.modifier((d) => modifierGraphique(d, { comparerA: v === PRECEDENT ? null : v }))} options={[{ valeur: PRECEDENT, libelle: "La mise à jour précédente", detail: precedent ? `${precedent.libelle} · ${formater(precedent.date, "JJ/MM/AAAA")}` : "aucune : première mise à jour" }, ...[...doc.instantanes].reverse().filter((i) => i.id !== doc.courant).map((i) => ({ valeur: i.id, libelle: i.libelle, detail: formater(i.date, "JJ/MM/AAAA") }))]} />
      </section>

      <section className="ins-section ins-glissements">
        <h3>Glissements <em className="chiffres">{glisses.length}</em></h3>
        <p className="ins-aide">{comparaison ? <>« {courant.libelle} » par rapport à « {comparaison.libelle} » : fin avant, fin après, écart.</> : "Première mise à jour : rien à comparer."}</p>
        {comparaison && glisses.length === 0 && <p className="ins-aide ins-calme"><Icone nom="succes" taille={14} />Aucune phase ni aucun jalon n'a glissé.</p>}
        {glisses.length > 0 && (
          <div className="ins-table" role="table" aria-label="Glissements">
            <div className="ins-ligne ins-entete" role="row">
              <span role="columnheader">Phase ou jalon</span>
              <span role="columnheader" className="n">Avant</span>
              <span role="columnheader" className="n">Après</span>
              <span role="columnheader" className="n">Écart</span>
            </div>
            {glisses.map((i) => (
              <button key={i.id} type="button" role="row" className={`ins-ligne${selection.ids.includes(i.id) ? " choisie" : ""}`} onClick={() => actions.choisir({ genre: "element", ids: [i.id] })} data-essai="ligne-glissement" data-id={i.id}>
                <span className="ins-element" title={`${i.nom} · ${doc.sources.find((s) => s.id === i.source)?.nom ?? ""}`}><Teinte couleur={i.style.couleur} jalon={i.genre === "jalon"} /><span>{i.nom}</span></span>
                <span className="n chiffres ins-avant">{dateCourte(i.precedent!.fin)}</span>
                <span className="n chiffres">{dateCourte(i.fin)}</span>
                <span className="n"><Ecart jours={i.precedent!.glissement} /></span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** Saisie du libellé et de la date d'un instantané : Entrée ou « Enregistrer » valide en un seul pas d'annulation, Échap renonce ; un libellé vide n'est pas pris. */
function Edition({ instantane: i, fermer }: { instantane: Instantane; fermer: () => void }) {
  const actions = useActions();
  const [libelle, setLibelle] = useState(i.libelle);
  const [date, setDate] = useState(i.date);
  const enregistrer = () => {
    const texte = libelle.trim() || i.libelle;
    if (texte !== i.libelle || date !== i.date) actions.modifier((d) => changerDateInstantane(renommerInstantane(d, i.id, texte), i.id, date));
    fermer();
  };
  return (
    <div className="ins-edition" data-essai="edition-instantane" onKeyDown={(ev) => { if (ev.key === "Enter") enregistrer(); if (ev.key === "Escape") fermer(); }}>
      <div className="ins-edition-champs">
        <Champ libelle="Libellé" autoFocus valeur={libelle} onChange={setLibelle} />
        <ChampDate libelle="Date" valeur={date} onChange={setDate} />
      </div>
      <div className="ins-edition-pied">
        <Bouton taille="petit" variante="discret" onClick={fermer}>Annuler</Bouton>
        <Bouton taille="petit" variante="principal" onClick={enregistrer} data-essai="enregistrer-instantane">Enregistrer</Bouton>
      </div>
    </div>
  );
}

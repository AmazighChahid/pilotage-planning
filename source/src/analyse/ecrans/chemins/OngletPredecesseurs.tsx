// Onglet « Prédécesseurs » (A35) : prédécesseurs complets (tous les liens, directs et indirects) de la cible et des cibles de l'étude, chacun avec son rang ; matrice des liens entre cibles. La liste des cibles se tient ici (ajouter, retirer, avec annulation).
import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { datePlanning } from "../../../ecrans/communs";
import { BoutonIcone, cascade, Icone, Pastille, useDire, Vide } from "../../../ui";
import { predecesseursComplets, type PredecesseurAmont } from "../../calcul";
import { useActions, useResultat, useSession } from "../../etat";
import { ajouterCibles, retirerCible } from "../../modele";
import { Grille, PoigneeColonne, type ColonneGrille } from "../communs";
import { ChoixTache } from "./ChoixTache";

const COLONNES: ColonneGrille<PredecesseurAmont>[] = [
  { id: "rang", titre: "Rang", largeur: 70, alignement: "droite", valeur: (p) => p.rang, aide: "Nombre de liens jusqu'à la cible, par le plus court" },
  { id: "cle", titre: "N°", largeur: 70, valeur: (p) => p.cle },
  { id: "nom", titre: "Prédécesseur", largeur: 260, souple: true, valeur: (p) => p.nom },
  { id: "debut", titre: "Début", largeur: 98, valeur: (p) => p.debut, texte: (p) => datePlanning(p.debut) },
  { id: "fin", titre: "Fin", largeur: 98, valeur: (p) => p.fin, texte: (p) => datePlanning(p.fin) },
];

export function OngletPredecesseurs() {
  const { etude, m, tache } = useSession();
  const actions = useActions();
  const dire = useDire();
  const presentes = useMemo(() => new Set(m?.planning.taches.map((t) => t.cle)), [m]);
  const cibles = useMemo(() => [...new Set([...(etude?.cible ? [etude.cible] : []), ...(etude?.cibles ?? [])])].filter((c) => presentes.has(c)), [etude?.cible, etude?.cibles, presentes]);
  const resultat = useResultat("chemins:predecesseurs", ({ m }) => (m && cibles.length ? predecesseursComplets(m.planning, cibles) : null), [cibles.join("\n")]);
  const [choisie, setChoisie] = useState<string | null>(null);
  if (!etude || !m) return null;
  const montree = resultat?.cibles.find((c) => c.cle === choisie) ?? resultat?.cibles[0] ?? null;
  const ajouter = (cle: string) => {
    actions.modifier((e) => ajouterCibles(e, [cle]));
    setChoisie(cle);
    dire(`« ${m.planning.taches.find((t) => t.cle === cle)?.nom ?? cle} » ajoutée aux cibles de l'étude.`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  const retirer = (cle: string) => {
    actions.modifier((e) => retirerCible(e, cle));
    dire(`Cible ${cle} retirée de la liste.`, { ton: "info", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  return (
    <div className="ch-onglet-preds">
      <section className="ch-cibles" aria-label="Cibles de l'étude" data-essai="cibles">
        <header className="ch-preds-tete">
          <h3>Cibles</h3>
          <span>La cible de l'étude, puis la liste des cibles (aussi celle de la série de Gantt).</span>
          <div className="ch-cibles-choix"><ChoixTache planning={m.planning} libelle="Ajouter une cible" placeholder="Ajouter une cible : n° ou nom…" exclues={cibles} onChoix={ajouter} essai="ajouter-cible" /></div>
        </header>
        <ul className="ch-puces">
          {cibles.map((cle, i) => {
            const c = resultat?.cibles.find((x) => x.cle === cle);
            return (
              <motion.li key={cle} variants={cascade} custom={i} initial="cache" animate="visible" className={montree?.cle === cle ? "choisie" : undefined}>
                <button type="button" onClick={() => setChoisie(cle)} data-essai="cible-liste" data-cle={cle}>
                  {cle === etude.cible && <Icone nom="drapeau" taille={12} />}
                  <span className="chiffres">{cle}</span> {c?.nom}
                  <em className="chiffres">{c ? `${c.predecesseurs.length} préd. · fin ${datePlanning(c.fin)}` : ""}</em>
                </button>
                {cle !== etude.cible && <BoutonIcone icone="fermer" taille="petit" libelle={`Retirer ${cle} des cibles`} onClick={() => retirer(cle)} />}
              </motion.li>
            );
          })}
        </ul>
      </section>
      {!resultat || !montree ? <Vide compact illustration="recherche" titre="Aucune cible" texte="Ajoutez une activité pour lire tous ses prédécesseurs." /> : (
        <div className="ch-preds-corps">
          <div className="ch-grille">
            <Grille key={montree.cle} libelle={`Prédécesseurs complets de ${montree.nom}`} lignes={montree.predecesseurs} colonnes={COLONNES} cle={(p) => p.cle} onLigne={(p) => actions.ouvrirTache(p.cle)} choisie={tache} triInitial={{ colonne: "rang", sens: "asc" }} exportCsv={`Prédécesseurs complets - ${montree.cle}`} essai="predecesseurs-complets"
              vide={<p className="ch-rien">Aucun prédécesseur : l'activité est une origine.</p>} />
          </div>
          {resultat.cibles.length > 1 && (
            <section className="ch-matrice" aria-label="Matrice des liens entre cibles" data-essai="matrice">
              <h3>Liens entre cibles</h3>
              <p>Une marque : la cible de la colonne est un prédécesseur, direct ou non, de celle de la ligne.</p>
              <table>
                <thead><tr><th><PoigneeColonne /></th>{resultat.cibles.map((c) => <th key={c.cle} scope="col" title={c.nom} className="chiffres">{c.cle}<PoigneeColonne /></th>)}</tr></thead>
                <tbody>
                  {resultat.cibles.map((c, i) => (
                    <tr key={c.cle}>
                      <th scope="row" title={c.nom}><span className="chiffres">{c.cle}</span> {c.nom}</th>
                      {resultat.matrice[i].map((lie, j) => <td key={j} className={i === j ? "diag" : lie ? "lie" : undefined}>{lie ? <Pastille ton="accent">←</Pastille> : ""}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

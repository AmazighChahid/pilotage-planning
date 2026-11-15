// Contrôles des liens de M (A20) : récapitulatives avec prédécesseurs, tâches unitaires sans prédécesseur, sans successeur, récapitulatives avec successeur ; une carte par contrôle avec son nombre, la grille de ses tâches, chacune ouvrant sa fiche.
import { motion } from "motion/react";
import { useState } from "react";
import { cascade, MarqueTon, Vide } from "../../../ui";
import { nombre, type CleControleLiens, type ControleLiens, type TacheControle } from "../../calcul";
import { useActions, useSession } from "../../etat";
import { Grille, type ColonneGrille } from "../communs";

/** Liens en clair : « 12 FD +2 j ; 14 DD ». */
const texteLiens = (t: TacheControle): string => t.liens.map((l) => `${l.de} ${l.type}${l.decalage ? ` ${l.decalage > 0 ? "+" : ""}${nombre(l.decalage, Number.isInteger(l.decalage) ? 0 : 1)} j` : ""}`).join(" ; ");

const COLONNES: ColonneGrille<TacheControle>[] = [
  { id: "cle", titre: "N°", largeur: 80, valeur: (t) => t.cle },
  { id: "nom", titre: "Activité", largeur: 300, souple: true, valeur: (t) => t.nom, rendu: (t) => <span className="ql-indente" style={{ paddingLeft: Math.max(0, t.niveau - 1) * 12 }}>{t.nom}</span> },
  { id: "niveau", titre: "Niveau", largeur: 80, alignement: "droite", valeur: (t) => t.niveau },
  { id: "liens", titre: "Prédécesseurs", largeur: 260, valeur: (t) => texteLiens(t) },
  { id: "successeurs", titre: "Successeurs", largeur: 110, alignement: "droite", valeur: (t) => t.successeurs.length },
];

/** Sens de chaque contrôle, pour la carte. */
const SENS: Record<CleControleLiens, string> = {
  recapAvecPredecesseur: "Un lien sur une récapitulative s'applique à toutes ses activités : il se pose plutôt sur l'activité concernée.",
  sansPredecesseur: "Hors début du réseau, une activité sans prédécesseur ne dépend de rien.",
  sansSuccesseur: "Hors fin du réseau, une activité sans successeur ne pilote rien : son retard ne se propage pas.",
  recapAvecSuccesseur: "Le successeur d'une récapitulative attend la fin de toutes ses activités.",
};

export function ControlesLiensDeM({ controles }: { controles: ControleLiens[] }) {
  const session = useSession();
  const actions = useActions();
  const [choisi, setChoisi] = useState<CleControleLiens>(controles.find((c) => c.taches.length > 0)?.cle ?? controles[0].cle);
  const controle = controles.find((c) => c.cle === choisi)!;
  return (
    <div className="ql-controles" data-essai="controles-liens">
      <div className="ql-cartes" role="tablist" aria-label="Contrôles des liens">
        {controles.map((c, i) => (
          <motion.button key={c.cle} type="button" role="tab" aria-selected={c.cle === choisi} className={`ql-carte${c.cle === choisi ? " choisie" : ""}`} onClick={() => setChoisi(c.cle)} variants={cascade} custom={i} initial="cache" animate="visible" data-essai="controle" data-cle={c.cle} data-compte={c.taches.length}>
            <span className="ql-carte-tete"><MarqueTon ton={c.taches.length ? "avertissement" : "favorable"} />{c.libelle}</span>
            <b className="chiffres">{nombre(c.taches.length)}</b>
            <small>{SENS[c.cle]}</small>
          </motion.button>
        ))}
      </div>
      <div className="ql-controle-grille">
        {controle.taches.length ? (
          <Grille key={controle.cle} libelle={controle.libelle} lignes={controle.taches} colonnes={COLONNES} cle={(t) => t.cle} onLigne={(t) => actions.ouvrirTache(t.cle)} choisie={session.tache} exportCsv={`${controle.libelle} - ${session.m?.libelle ?? "M"}`} essai="taches-controle" />
        ) : (
          <Vide illustration="tableau" titre={`${controle.libelle} : aucune`} texte="Le contrôle ne relève aucune activité dans M." />
        )}
      </div>
    </div>
  );
}

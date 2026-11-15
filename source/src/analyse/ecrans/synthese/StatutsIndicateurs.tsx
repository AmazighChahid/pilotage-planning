// Statuts des indicateurs (A13) : valeur de M, seuil tiré des paramètres, statut, tendance contre le couple de versions précédent ; une ligne ouvre l'indicateur dans l'écran Qualité.
import { motion } from "motion/react";
import { cascade, Icone } from "../../../ui";
import type { Indicateurs, Tendance } from "../../calcul";
import { useActions } from "../../etat";
import { Statut } from "../communs";
import { FlecheTendance } from "./CarteScore";

export function StatutsIndicateurs({ indicateurs, tendances }: { indicateurs: Indicateurs; tendances: Record<string, Tendance> }) {
  const actions = useActions();
  return (
    <div className="sy-statuts" role="table" aria-label="Statuts des indicateurs" data-essai="statuts">
      <div className="sy-statuts-entete" role="row">
        <span role="columnheader">Indicateur</span>
        <span role="columnheader">Valeur M</span>
        <span role="columnheader">Seuil</span>
        <span role="columnheader">Statut</span>
        <span role="columnheader">Tendance</span>
      </div>
      {indicateurs.map((i, rang) => (
        <motion.button key={i.cle} type="button" role="row" className={`sy-statut ${i.statut}`} onClick={() => actions.aller("qualite", i.cle)} variants={cascade} custom={rang} initial="cache" animate="visible" data-essai="statut-indicateur" data-cle={i.cle} data-statut={i.statut} data-valeur={i.m?.valeur ?? ""} data-precedent={tendances[i.cle]?.precedent ?? ""}>
          <span className="sy-statut-libelle" role="cell"><b>{i.libelle}</b><small>{i.reference}</small></span>
          <span className="chiffres" role="cell">{i.m?.texte ?? <span className="sy-absent">non mesuré</span>}</span>
          <span className="chiffres sy-seuil" role="cell">{i.seuil}</span>
          <span role="cell"><Statut etat={i.statut} libelle={i.cle === "cpli" || i.cle === "spi" ? "Non calculé" : undefined} /></span>
          <span role="cell" className="sy-statut-fin"><FlecheTendance tendance={tendances[i.cle]} /><Icone nom="chevronDroite" taille={14} /></span>
        </motion.button>
      ))}
    </div>
  );
}

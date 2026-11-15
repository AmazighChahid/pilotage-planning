// Indicateurs de qualité par famille (A16 à A19) : libellé, référence normative, commentaire, valeur M-1, valeur M avec numérateur et dénominateur, seuil tiré des paramètres, statut ; une ligne choisit l'indicateur montré dans le détail.
import { motion } from "motion/react";
import { cascade } from "../../../ui";
import { LIBELLES_FAMILLE, nombre, type CleIndicateur, type FamilleIndicateur, type Indicateur, type Indicateurs, type Mesure } from "../../calcul";
import { Statut } from "../communs";

const FAMILLES: FamilleIndicateur[] = ["logique", "contraintes", "marges", "durees", "dates", "ressources", "execution", "evolution"];

/** Valeur et sa fraction : « 12,5 % » et « 5 / 40 ». */
export function Valeur({ mesure, absente }: { mesure: Mesure | null; absente: string }) {
  if (!mesure) return <span className="ql-absente">{absente}</span>;
  return (
    <span className="ql-valeur">
      <b className="chiffres">{mesure.texte}</b>
      {mesure.numerateur !== null && mesure.denominateur !== null && <small className="chiffres">{`${nombre(mesure.numerateur)} / ${nombre(mesure.denominateur)}`}</small>}
    </span>
  );
}

export function ListeIndicateurs({ indicateurs, choisi, onChoisir }: { indicateurs: Indicateurs; choisi: CleIndicateur; onChoisir: (cle: CleIndicateur) => void }) {
  let rang = 0;
  return (
    <div className="ql-liste" role="table" aria-label="Indicateurs de qualité" data-essai="indicateurs">
      <div className="ql-entete" role="row">
        <span role="columnheader">Indicateur</span>
        <span role="columnheader">M-1</span>
        <span role="columnheader">M</span>
        <span role="columnheader">Seuil</span>
        <span role="columnheader">Statut</span>
      </div>
      {FAMILLES.map((famille) => {
        const liste = indicateurs.filter((i) => i.famille === famille);
        if (!liste.length) return null;
        return (
          <div key={famille} className="ql-famille" role="rowgroup" aria-label={LIBELLES_FAMILLE[famille]}>
            <h3>{LIBELLES_FAMILLE[famille]}</h3>
            {liste.map((i: Indicateur) => (
              <motion.button key={i.cle} type="button" role="row" className={`ql-ligne${i.cle === choisi ? " choisie" : ""}`} aria-current={i.cle === choisi} onClick={() => onChoisir(i.cle)} variants={cascade} custom={rang++} initial="cache" animate="visible" data-essai="indicateur" data-cle={i.cle} data-statut={i.statut}>
                <span className="ql-libelle" role="cell">
                  <b>{i.libelle}</b>
                  <small><em>{i.reference}</em>{i.commentaire}</small>
                </span>
                <span role="cell"><Valeur mesure={i.m1} absente="—" /></span>
                <span role="cell"><Valeur mesure={i.m} absente="non mesuré" /></span>
                <span className="ql-seuil chiffres" role="cell" data-essai="seuil">{i.seuil}</span>
                <span role="cell"><Statut etat={i.statut} libelle={i.cle === "cpli" || i.cle === "spi" ? "Non calculé" : undefined} /></span>
              </motion.button>
            ))}
          </div>
        );
      })}
    </div>
  );
}

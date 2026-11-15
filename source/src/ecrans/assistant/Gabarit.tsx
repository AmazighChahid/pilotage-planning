// Étape « Gabarit » de l'assistant : la galerie des gabarits, chacun montré par un aperçu réel, la page du premier planning dans ce gabarit.
import { motion } from "motion/react";
import { GABARITS } from "../../modele";
import type { DocumentMP, Gabarit } from "../../types";
import { cascade, Icone } from "../../ui";
import { Apercu } from "./Apercu";

export function EtapeGabarit({ choisi, onChoisir, fabriquer, cle }: { choisi: number; onChoisir: (rang: number) => void; fabriquer: (gabarit: Gabarit) => DocumentMP; cle: string }) {
  return (
    <div className="as-gabarits">
      <header className="as-etape-tete">
        <h2>Gabarit de la page</h2>
        <p>Chaque aperçu montre votre premier planning dans le gabarit. Tout se règle ensuite dans l'éditeur.</p>
      </header>
      <div className="as-galerie" role="radiogroup" aria-label="Gabarits">
        {GABARITS.map((g, i) => (
          <motion.button key={g.nom} type="button" role="radio" aria-checked={choisi === i} className={`as-gabarit${choisi === i ? " choisi" : ""}`} onClick={() => onChoisir(i)} variants={cascade} custom={i} initial="cache" animate="visible" data-essai="gabarit">
            <span className="as-gabarit-page">
              <Apercu fabriquer={() => fabriquer(g)} cle={`${cle}:${i}`} />
            </span>
            <span className="as-gabarit-texte">
              <b>{g.nom}{i === 0 && <em>Par défaut</em>}</b>
              <small>{g.description}</small>
            </span>
            {choisi === i && <motion.span layoutId="as-gabarit-coche" className="as-gabarit-coche"><Icone nom="coche" taille={14} /></motion.span>}
          </motion.button>
        ))}
      </div>
    </div>
  );
}

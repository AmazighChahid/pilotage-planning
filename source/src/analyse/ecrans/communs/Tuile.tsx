// Tuile : un chiffre clé qui défile vers sa valeur, son libellé, un détail, un ton ; cliquable quand elle mène quelque part. Plusieurs tuiles se rangent dans <Tuiles>.
//
//   <Tuiles>
//     <Tuile libelle="Tâches glissées" valeur={42} detail="dont 5 jalons" ton="defavorable" icone="plusTard" onClick={() => actions.aller("ecarts", "glissee")} />
//     <Tuile libelle="Score de qualité" valeur={78.4} decimales={1} unite="/ 100" ton="avertissement" />
//     <Tuile libelle="Adhérence" valeur={null} detail="Aucune séance" />     valeur null : « — », non mesuré
//   </Tuiles>
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cascade, Compteur, Icone, MarqueTon, soulevementSurvol, transitionFerme, type NomIcone, type Ton } from "../../../ui";

export interface ProprietesTuile {
  libelle: string;
  /** null : non mesuré, la tuile montre « — ». */
  valeur: number | null;
  detail?: ReactNode;
  ton?: Ton;
  unite?: string;
  decimales?: number;
  /** Signe toujours écrit : la valeur est un écart. */
  signe?: boolean;
  icone?: NomIcone;
  onClick?: () => void;
  /** Rang dans la rangée : les tuiles entrent en cascade. */
  rang?: number;
  essai?: string;
}

export function Tuile({ libelle, valeur, detail, ton = "discret", unite, decimales, signe, icone, onClick, rang = 0, essai }: ProprietesTuile) {
  const contenu = (
    <>
      <span className="tu-tete">
        {icone ? <Icone nom={icone} taille={14} /> : <MarqueTon ton={ton} />}
        <span className="tu-libelle">{libelle}</span>
      </span>
      <span className="tu-valeur">
        {valeur === null ? <span className="tu-absente" aria-label="Non mesuré">—</span> : <Compteur valeur={valeur} decimales={decimales} signe={signe} />}
        {valeur !== null && unite && <small>{unite}</small>}
      </span>
      {detail && <span className="tu-detail">{detail}</span>}
    </>
  );
  const commun = { className: `tu ${ton}`, variants: cascade, custom: rang, initial: "cache", animate: "visible", "data-essai": essai, "data-valeur": valeur ?? "" };
  return onClick ? <motion.button type="button" {...commun} onClick={onClick} whileHover={{ y: soulevementSurvol * 2 }} transition={transitionFerme}>{contenu}</motion.button> : <motion.div {...commun}>{contenu}</motion.div>;
}

/** Rangée de tuiles : elles se partagent la largeur, et passent à la ligne quand la place manque. */
export function Tuiles({ children }: { children: ReactNode }) {
  return <div className="tu-rangee">{children}</div>;
}

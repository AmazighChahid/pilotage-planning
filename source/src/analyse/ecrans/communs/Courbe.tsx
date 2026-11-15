// Graphique en courbes (SVG) : une ligne par série, points marqués, repère vertical et infobulle au survol, ligne de seuil, légende dès deux séries, aire légère pour une série seule ; sombre et clair.
//
//   <Courbe libelle="Taux d'adhérence par séance" categories={seances.map((s) => s.libelle)} series={[{ nom: "Adhérence", valeurs: adherences }, { nom: "Robustesse", valeurs: robustesses }]} unite="%" min={0} max={100} seuil={{ valeur: 80, libelle: "Objectif 80 %" }} />
import { motion } from "motion/react";
import { formaterNombre, transitionTrace, useMouvementReduit } from "../../../ui";
import { CadreGraphique, couleurSerie, type ProprietesGraphique } from "./graphique";

export interface ProprietesCourbe extends ProprietesGraphique {
  /** Aire légère sous la courbe ; par défaut pour une série seule. */
  aire?: boolean;
}

/** Au-delà, les points ne sont marqués qu'au survol. */
const MAXIMUM_POINTS = 24;

/** Tronçons continus d'une série : une valeur absente coupe la ligne. */
function troncons(valeurs: (number | null)[]): { rang: number; valeur: number }[][] {
  const liste: { rang: number; valeur: number }[][] = [];
  let courant: { rang: number; valeur: number }[] = [];
  valeurs.forEach((valeur, rang) => {
    if (valeur !== null) courant.push({ rang, valeur });
    else if (courant.length) {
      liste.push(courant);
      courant = [];
    }
  });
  return courant.length ? [...liste, courant] : liste;
}

export function Courbe(proprietes: ProprietesCourbe) {
  const { categories, series, unite, aire = series.length === 1 } = proprietes;
  const reduit = useMouvementReduit();
  return (
    <CadreGraphique {...proprietes} legende="trait" marques={({ centre, y, zero, survol, haut, bas }, decimales) => (
      <>
        {survol !== null && <line className="gq-repere" x1={centre(survol)} x2={centre(survol)} y1={haut} y2={bas} />}
        {series.map((s, j) => {
          const couleur = couleurSerie(s, j);
          const dernier = s.valeurs.findLastIndex((v) => v !== null);
          return (
            <g key={s.nom}>
              {troncons(s.valeurs).map((points) => {
                const ligne = points.map((p, k) => `${k ? "L" : "M"}${centre(p.rang)} ${y(p.valeur)}`).join(" ");
                return (
                  <g key={points[0].rang}>
                    {aire && points.length > 1 && <path className="gq-aire" d={`${ligne} L${centre(points[points.length - 1].rang)} ${zero} L${centre(points[0].rang)} ${zero} Z`} fill={couleur} />}
                    <motion.path className="gq-ligne" d={ligne} stroke={couleur} initial={reduit ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={transitionTrace} />
                  </g>
                );
              })}
              {s.valeurs.map((valeur, i) => (valeur !== null && (categories.length <= MAXIMUM_POINTS || survol === i || i === dernier) ? <circle key={i} className="gq-point" cx={centre(i)} cy={y(valeur)} r={survol === i ? 5 : 4} fill={couleur} /> : null))}
              {series.length === 1 && dernier >= 0 && <text className="gq-etiquette" x={centre(dernier)} y={y(s.valeurs[dernier] ?? 0) - 10} textAnchor={dernier === categories.length - 1 && categories.length > 1 ? "end" : "middle"}>{formaterNombre(s.valeurs[dernier] ?? 0, { decimales, unite: unite === "%" ? "%" : undefined })}</text>}
            </g>
          );
        })}
      </>
    )} />
  );
}

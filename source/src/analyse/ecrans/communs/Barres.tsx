// Graphique en barres (SVG) : colonnes groupées par catégorie, ou barres couchées quand les libellés sont longs ; axe à graduations rondes, ligne de seuil, légende dès deux séries, infobulle au survol, sombre et clair.
//
//   <Barres libelle="Tâches en défaut par famille" categories={["Logique", "Contraintes", "Marges"]} series={[{ nom: "M-1", valeurs: [12, 4, 7] }, { nom: "M", valeurs: [9, 6, 7] }]} unite="tâches" seuil={{ valeur: 10, libelle: "Seuil 10" }} onCategorie={(rang) => ouvrir(familles[rang])} />
//   <Barres couchees libelle="« Non » par cause" categories={causes.map((c) => c.description)} series={[{ nom: "Adhérence", valeurs: parCause }]} />
import { motion } from "motion/react";
import { formaterNombre, transitionSouple, useMouvementReduit } from "../../../ui";
import { axeDesValeurs, CadreGraphique, couleurSerie, InfobulleGraphique, Legende, raccourcir, TableDonnees, useLargeur, useSurvol, type ProprietesGraphique } from "./graphique";

export interface ProprietesBarres extends ProprietesGraphique {
  /** Barres couchées, une catégorie par ligne : pour des libellés longs ou nombreux ; la hauteur suit alors le nombre de catégories. */
  couchees?: boolean;
  /** Valeur écrite au bout de chaque barre ; par défaut pour une série seule de douze catégories au plus. */
  etiquettes?: boolean;
}

const EPAISSEUR = 24;
const ECART = 2;
const RAYON = 4;

/** Barre au bout arrondi, carrée sur sa base : de `base` vers `bout` le long de l'axe des valeurs. */
function trace(couchee: boolean, travers: number, epaisseur: number, base: number, bout: number): string {
  const longueur = Math.abs(bout - base);
  const r = Math.min(RAYON, epaisseur / 2, longueur);
  const s = bout >= base ? 1 : -1;
  // Tracé écrit pour une barre couchée (valeurs en x) ; debout, x et y s'échangent.
  const p = (v: number, t: number) => (couchee ? `${v} ${t}` : `${t} ${v}`);
  return `M${p(base, travers)} L${p(bout - s * r, travers)} Q${p(bout, travers)} ${p(bout, travers + r)} L${p(bout, travers + epaisseur - r)} Q${p(bout, travers + epaisseur)} ${p(bout - s * r, travers + epaisseur)} L${p(base, travers + epaisseur)} Z`;
}

export function Barres(proprietes: ProprietesBarres) {
  const { categories, series, couchees = false, etiquettes = series.length === 1 && categories.length <= 12, unite } = proprietes;
  const reduit = useMouvementReduit();
  if (couchees) return <BarresCouchees {...proprietes} etiquettes={etiquettes} />;
  return (
    <CadreGraphique {...proprietes} legende="pave" marques={({ bande, centre, y, zero, survol }, decimales) => {
      const epaisseur = Math.max(2, Math.min(EPAISSEUR, (bande * 0.72 - ECART * (series.length - 1)) / series.length));
      const groupe = epaisseur * series.length + ECART * (series.length - 1);
      return categories.map((_, i) => series.map((s, j) => {
        const valeur = s.valeurs[i] ?? null;
        if (valeur === null) return null;
        const x = centre(i) - groupe / 2 + j * (epaisseur + ECART);
        return (
          <g key={`${i}-${j}`} className={survol !== null && survol !== i ? "gq-estompe" : undefined}>
            <motion.path d={trace(false, x, epaisseur, zero, y(valeur))} fill={couleurSerie(s, j)} style={{ originY: valeur >= 0 ? 1 : 0 }} initial={reduit ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ ...transitionSouple, delay: Math.min(i, 12) * 0.02 }} />
            {etiquettes && <text className="gq-etiquette" x={x + epaisseur / 2} y={y(valeur) + (valeur >= 0 ? -6 : 14)} textAnchor="middle">{formaterNombre(valeur, { decimales, unite: unite === "%" ? "%" : undefined })}</text>}
          </g>
        );
      }));
    }} />
  );
}

const LIGNE = 30;

/** Barres couchées : libellés à gauche, valeurs en abscisse, une ligne par catégorie. */
function BarresCouchees({ categories, series, libelle, unite, decimales, seuil, min, max, onCategorie, essai, etiquettes }: ProprietesBarres) {
  const reduit = useMouvementReduit();
  const [zone, largeur] = useLargeur<HTMLDivElement>();
  const axe = axeDesValeurs({ series, seuil, min, max, decimales });
  const haut = seuil ? 20 : 6;
  const hauteur = haut + categories.length * LIGNE + 26;
  const bas = hauteur - 26;
  const gauche = Math.min(220, Math.max(60, largeur * 0.32));
  const droite = largeur - 48;
  const x = (valeur: number) => gauche + ((valeur - axe.bas) / (axe.haut - axe.bas)) * Math.max(0, droite - gauche);
  const zero = x(Math.min(axe.haut, Math.max(axe.bas, 0)));
  const epaisseur = Math.max(2, Math.min(EPAISSEUR, (LIGNE - 8 - ECART * (series.length - 1)) / series.length));
  const groupe = epaisseur * series.length + ECART * (series.length - 1);
  const { survol, ecoute } = useSurvol(categories.length, (evenement) => {
    const y = evenement.clientY - evenement.currentTarget.getBoundingClientRect().top;
    return y >= haut && y < bas ? Math.floor((y - haut) / LIGNE) : null;
  }, onCategorie);
  return (
    <figure className="gq" data-essai={essai}>
      <Legende series={series} forme="pave" />
      <div ref={zone} className="gq-zone" style={{ height: hauteur }}>
        {largeur > 0 && (
          <svg className={`gq-svg${onCategorie ? " cliquable" : ""}`} width={largeur} height={hauteur} role="img" aria-label={libelle} {...ecoute}>
            {axe.marques.map((v) => (
              <g key={v}>
                <line className={v === 0 ? "gq-base" : "gq-grille"} x1={x(v)} x2={x(v)} y1={haut} y2={bas} />
                <text className="gq-graduation" x={x(v)} y={bas + 16} textAnchor="middle">{formaterNombre(v, { decimales: axe.decimales })}</text>
              </g>
            ))}
            {unite && <text className="gq-unite" x={droite + 44} y={bas + 16} textAnchor="end">{unite}</text>}
            {survol !== null && <rect className="gq-survol" x={0} y={haut + survol * LIGNE} width={largeur} height={LIGNE} />}
            {categories.map((c, i) => {
              const y0 = haut + i * LIGNE + (LIGNE - groupe) / 2;
              return (
                <g key={i} className={survol !== null && survol !== i ? "gq-estompe" : undefined}>
                  <text className={`gq-categorie${survol === i ? " survolee" : ""}`} x={gauche - 10} y={haut + i * LIGNE + LIGNE / 2} dy="0.32em" textAnchor="end">{raccourcir(c, gauche - 14)}</text>
                  {series.map((s, j) => {
                    const valeur = s.valeurs[i] ?? null;
                    if (valeur === null) return null;
                    return (
                      <g key={j}>
                        <motion.path d={trace(true, y0 + j * (epaisseur + ECART), epaisseur, zero, x(valeur))} fill={couleurSerie(s, j)} style={{ originX: valeur >= 0 ? 0 : 1 }} initial={reduit ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ ...transitionSouple, delay: Math.min(i, 12) * 0.02 }} />
                        {etiquettes && <text className="gq-etiquette" x={x(valeur) + (valeur >= 0 ? 6 : -6)} y={y0 + j * (epaisseur + ECART) + epaisseur / 2} dy="0.32em" textAnchor={valeur >= 0 ? "start" : "end"}>{formaterNombre(valeur, { decimales: axe.decimales })}</text>}
                      </g>
                    );
                  })}
                </g>
              );
            })}
            {seuil && (
              <g className="gq-seuil">
                <line x1={x(seuil.valeur)} x2={x(seuil.valeur)} y1={haut} y2={bas} />
                <text x={x(seuil.valeur)} y={haut - 8} textAnchor="middle">{seuil.libelle}</text>
              </g>
            )}
          </svg>
        )}
        {survol !== null && <InfobulleGraphique categorie={categories[survol]} series={series} rang={survol} decimales={axe.decimales} unite={unite} x={(gauche + droite) / 2} y={haut + (survol + 1) * LIGNE} aGauche={false} />}
      </div>
      <TableDonnees categories={categories} series={series} libelle={libelle} decimales={axe.decimales} unite={unite} />
    </figure>
  );
}

// Graphiques de provisions (A42) : « Provision par phase » et « Évolution des provisions » M / M-1, en barres horizontales SVG aux couleurs des séries de theme.css ; chaque graphique a sa vue en tableau.
import { motion } from "motion/react";
import { useId, useState } from "react";
import { formaterNombre, Segmente, transitionSouple, Vide } from "../../../ui";
import { evolutionProvisions, provisionParPhase } from "../../calcul/phases";
import { PoigneeColonne } from "../communs";
import type { Gantt } from "./session";

/** Une série : son nom et la variable de couleur qui la porte. */
interface Serie { nom: string; couleur: string }
/** Une ligne du graphique : son libellé, une valeur par série (null : absente), le total en dernier. */
interface Ligne { cle: string; libelle: string; valeurs: (number | null)[]; total?: boolean }

// Géométrie, en px du dessin : largeur, place des valeurs à droite, épaisseur d'une barre, espace entre deux barres voisines, hauteur du libellé.
const L = 340, VALEURS = 64, BARRE = 11, ESPACE = 2, LIBELLE = 17, ENTRE = 9, RAYON = 4;
const jours = (n: number): string => `${formaterNombre(n, { decimales: Number.isInteger(n) ? 0 : 1 })} j`;
const court = (texte: string, max = 52): string => (texte.length > max ? `${texte.slice(0, max - 1).trimEnd()}…` : texte);

/** Barres horizontales groupées : une ligne par entrée, une barre par série ; bout arrondi côté valeur, pied droit sur l'origine ; valeur écrite au bout, à l'encre du texte. */
function Barres({ titre, series, lignes, absente }: { titre: string; series: Serie[]; lignes: Ligne[]; absente: string }) {
  const clip = useId();
  const maximum = Math.max(1, ...lignes.flatMap((l) => l.valeurs.map((v) => v ?? 0)));
  const bloc = LIBELLE + series.length * BARRE + (series.length - 1) * ESPACE + ENTRE;
  const hauteur = lignes.length * bloc;
  const largeur = (valeur: number) => ((L - VALEURS) * valeur) / maximum;
  return (
    <svg className="gt-graphique" viewBox={`0 0 ${L} ${hauteur}`} role="img" aria-label={`${titre} : ${lignes.map((l) => `${l.libelle}, ${l.valeurs.map((v, k) => `${series[k].nom} ${v === null ? absente : jours(v)}`).join(", ")}`).join(" ; ")}`}>
      <defs><clipPath id={clip}><rect x="0" y="0" width={L} height={hauteur} /></clipPath></defs>
      <line className="gt-g-origine" x1="0.5" y1="0" x2="0.5" y2={hauteur - ENTRE} />
      {lignes.map((l, i) => {
        const y = i * bloc;
        return (
          <g key={l.cle} className={l.total ? "gt-g-total" : undefined}>
            <title>{`${l.libelle} — ${l.valeurs.map((v, k) => `${series[k].nom} : ${v === null ? absente : jours(v)}`).join(" · ")}`}</title>
            {/* Cible de survol : toute la ligne, plus large que ses barres. */}
            <rect x="0" y={y} width={L} height={bloc - 2} fill="transparent" />
            <text className="gt-g-libelle" x="5" y={y + 12}>{court(l.libelle)}</text>
            {l.valeurs.map((v, k) => {
              const yb = y + LIBELLE + k * (BARRE + ESPACE);
              if (v === null) return <text key={k} className="gt-g-valeur absente" x="5" y={yb + BARRE - 2}>{absente}</text>;
              return (
                <g key={k}>
                  {/* La barre déborde de son rayon à gauche de l'origine, où le dessin la coupe : pied droit, bout arrondi. */}
                  <g clipPath={`url(#${clip})`}>
                    <g transform={`translate(${-RAYON} ${yb})`}>
                      <motion.rect height={BARRE} rx={RAYON} fill={`var(${series[k].couleur})`} initial={{ width: RAYON }} animate={{ width: largeur(v) + RAYON }} transition={transitionSouple} />
                    </g>
                  </g>
                  <motion.g initial={{ x: 0 }} animate={{ x: largeur(v) }} transition={transitionSouple}>
                    <text className="gt-g-valeur" x="6" y={yb + BARRE - 2}>{jours(v)}</text>
                  </motion.g>
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

/** Les mêmes valeurs en tableau : aucune n'est réservée au survol. */
function Tableau({ entete, series, lignes, absente }: { entete: string; series: Serie[]; lignes: Ligne[]; absente: string }) {
  return (
    <table className="gt-tableau">
      <thead><tr><th scope="col">{entete}<PoigneeColonne /></th>{series.map((s) => <th key={s.nom} scope="col" className="chiffres">{s.nom}<PoigneeColonne /></th>)}</tr></thead>
      <tbody>
        {lignes.map((l) => (
          <tr key={l.cle} className={l.total ? "total" : undefined}>
            <th scope="row">{l.libelle}</th>
            {l.valeurs.map((v, k) => <td key={k} className="chiffres">{v === null ? absente : jours(v)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Graphique({ titre, sousTitre, entete, series, lignes, absente, essai }: { titre: string; sousTitre: string; entete: string; series: Serie[]; lignes: Ligne[]; absente: string; essai: string }) {
  const [vue, setVue] = useState<"barres" | "tableau">("barres");
  return (
    <section className="gt-carte" data-essai={essai}>
      <header>
        <div>
          <h3>{titre}</h3>
          <p>{sousTitre}</p>
        </div>
        <Segmente taille="petit" libelle={`Vue de « ${titre} »`} valeur={vue} onChange={setVue} options={[{ valeur: "barres", libelle: "Barres" }, { valeur: "tableau", libelle: "Tableau" }]} />
      </header>
      {/* Deux séries : la légende nomme chaque couleur ; une seule, le titre suffit. */}
      {series.length > 1 && vue === "barres" && <ul className="gt-g-legende">{series.map((s) => <li key={s.nom}><i style={{ background: `var(${s.couleur})` }} />{s.nom}</li>)}</ul>}
      {vue === "barres" ? <Barres titre={titre} series={series} lignes={lignes} absente={absente} /> : <Tableau entete={entete} series={series} lignes={lignes} absente={absente} />}
    </section>
  );
}

/** Volet des graphiques : provisions du chemin de la cible, au niveau de regroupement choisi. */
export function Graphiques({ g }: { g: Gantt }) {
  const parPhase = provisionParPhase(g.phasesChemin), evolution = evolutionProvisions(g.phasesChemin);
  if (!evolution.provisions.length) return <Vide compact illustration="widgets" titre="Aucune provision sur ce chemin" texte="Marquer les activités de provision dans le volet « Provisions » : leurs durées se chiffrent ici, par phase, et de M-1 à M." />;
  const avecProvision = parPhase.phases.filter((p) => p.jours > 0), sans = parPhase.phases.length - avecProvision.length;
  const m1 = g.p.m1 !== null;
  const series: Serie[] = m1 ? [{ nom: "Provision M", couleur: "--g-serie-1" }, { nom: "Provision M-1", couleur: "--g-serie-2" }] : [{ nom: "Provision M", couleur: "--g-serie-1" }];
  return (
    <div className="gt-volet" data-essai="volet-graphiques">
      <Graphique essai="graphique-phases" titre="Provision par phase" sousTitre={`Jours ouvrés de provision${sans ? ` · ${sans} phase${sans > 1 ? "s" : ""} sans provision` : ""}`} entete="Phase" series={[{ nom: "Provision", couleur: "--g-serie-1" }]} absente="—" lignes={[...avecProvision.map((p) => ({ cle: p.cle, libelle: p.nom, valeurs: [p.jours] })), { cle: "total", libelle: "Total du chemin", valeurs: [parPhase.total], total: true }]} />
      <Graphique essai="graphique-evolution" titre="Évolution des provisions" sousTitre={m1 ? "Jours ouvrés de chaque provision, dans M et dans M-1" : "Jours ouvrés de chaque provision dans M ; sans planning M-1, rien à comparer"} entete="Provision" series={series} absente="absente de M-1" lignes={[...evolution.provisions.map((p) => ({ cle: p.cle, libelle: `${p.phase} — ${p.nom}`, valeurs: m1 ? [p.m, p.m1] : [p.m] })), { cle: "total", libelle: "Total", valeurs: m1 ? [evolution.total.m, evolution.total.m1] : [evolution.total.m], total: true }]} />
    </div>
  );
}

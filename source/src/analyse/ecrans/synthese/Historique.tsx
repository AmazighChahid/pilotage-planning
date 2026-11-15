// Historique de l'étude (A14, R-historique) : une ligne par couple de versions consécutives, calculée ; courbe des indicateurs choisis, une unité à la fois (score et parts en points sur 100, ratios, jours, nombres) ; tableau de toutes les valeurs de chaque ligne : score, indicateurs, compteurs ; le couple analysé est marqué.
import { useState } from "react";
import { formaterNombre, MarqueTon, Segmente, Vide } from "../../../ui";
import { CLE_SCORE, cleCompteur, nombre, type Compteurs, type FormatIndicateur, type Indicateurs } from "../../calcul";
import type { LigneHistorique, VersionPlanning } from "../../types";
import { Courbe, PoigneeColonne } from "../communs";

/** Unité de la courbe : une seule à la fois, l'axe est le sien. */
type Unite = "part" | "ratio" | "jours" | "nombre";
const UNITES: { valeur: Unite; libelle: string; axe?: string }[] = [
  { valeur: "part", libelle: "Score et %", axe: "% / points" },
  { valeur: "ratio", libelle: "Ratios" },
  { valeur: "jours", libelle: "Jours", axe: "j" },
  { valeur: "nombre", libelle: "Nombres" },
];
/** Au plus six séries sur la courbe. */
const MAXIMUM_SERIES = 6;
const CHOIX_DEFAUT = [CLE_SCORE, "robustesse", "adherence", "bei", "retardJalons", "variationTaches"];
const COMPTEURS: { nom: keyof Compteurs; titre: string }[] = [
  { nom: "tachesM1", titre: "Activités M-1" },
  { nom: "tachesM", titre: "Activités M" },
  { nom: "nouvelles", titre: "Nouvelles" },
  { nom: "supprimees", titre: "Supprimées" },
  { nom: "glissees", titre: "Glissées" },
  { nom: "avancees", titre: "Avancées" },
  { nom: "jalons", titre: "Jalons" },
  { nom: "jalonsGlisses", titre: "Jalons glissés" },
];

/** Valeur d'une ligne en clair, dans le format de l'indicateur. */
function ecrire(valeur: number | null | undefined, format: FormatIndicateur | "points"): string {
  if (valeur === null || valeur === undefined) return "n/m";
  if (format === "part") return formaterNombre(valeur * 100, { decimales: 1, unite: "%" });
  if (format === "ratio") return nombre(valeur, 2);
  if (format === "jours") return formaterNombre(valeur, { decimales: 1, unite: "j" });
  return nombre(valeur, format === "points" ? 1 : 0);
}

/** Série traçable : le score, ou un indicateur ; sa valeur sur l'axe de son unité (une part en points sur 100). */
interface Tracable { cle: string; libelle: string; unite: Unite; lire: (l: LigneHistorique) => number | null }

export interface ProprietesHistorique {
  lignes: LigneHistorique[];
  courante: LigneHistorique;
  indicateurs: Indicateurs;
  versions: VersionPlanning[];
}

export function Historique({ lignes, courante, indicateurs, versions }: ProprietesHistorique) {
  const tracables: Tracable[] = [
    { cle: CLE_SCORE, libelle: "Score", unite: "part", lire: (l) => l.valeurs[CLE_SCORE] ?? null },
    ...indicateurs.filter((i) => lignes.some((l) => (l.valeurs[i.cle] ?? null) !== null)).map((i): Tracable => ({ cle: i.cle, libelle: i.libelle, unite: i.format, lire: (l) => { const v = l.valeurs[i.cle] ?? null; return v === null ? null : i.format === "part" ? v * 100 : v; } })),
  ];
  const [unite, setUnite] = useState<Unite>("part");
  const [choisis, setChoisis] = useState<string[]>(CHOIX_DEFAUT);
  const libelleVersion = (id: string | null) => versions.find((v) => v.id === id)?.libelle ?? "—";
  if (!lignes.length) {
    return <Vide compact illustration="widgets" titre="L'historique commence avec deux versions datées" texte="Chaque couple de versions consécutives de l'étude y ajoute une ligne, recalculée à chaque changement : ajoutez la version du mois suivant." />;
  }
  const offerts = tracables.filter((t) => t.unite === unite);
  const traces = offerts.filter((t) => choisis.includes(t.cle)).slice(0, MAXIMUM_SERIES);
  const basculer = (cle: string) => setChoisis(choisis.includes(cle) ? choisis.filter((c) => c !== cle) : [...choisis, cle]);
  const plein = traces.length >= MAXIMUM_SERIES;
  const axe = UNITES.find((u) => u.valeur === unite)!;
  return (
    <div className="sy-historique" data-essai="historique" data-lignes={lignes.length}>
      <div className="sy-historique-reglages">
        <Segmente libelle="Unité de la courbe" taille="petit" valeur={unite} onChange={setUnite} options={UNITES.filter((u) => tracables.some((t) => t.unite === u.valeur)).map((u) => ({ valeur: u.valeur, libelle: u.libelle }))} />
        <div className="gr-pastilles sy-choix" role="group" aria-label="Séries tracées">
          {offerts.map((t) => (
            <button key={t.cle} type="button" className={`gr-pastille${choisis.includes(t.cle) ? " enfoncee" : ""}`} aria-pressed={choisis.includes(t.cle)} disabled={!choisis.includes(t.cle) && plein} onClick={() => basculer(t.cle)} data-essai="choix-historique" data-cle={t.cle}>
              <MarqueTon ton={choisis.includes(t.cle) ? "accent" : "discret"} />{t.libelle}
            </button>
          ))}
        </div>
      </div>
      {lignes.length > 1 ? (
        traces.length ? <Courbe libelle={`Historique, en ${axe.libelle.toLowerCase()}`} categories={lignes.map((l) => l.periode || libelleVersion(l.m))} series={traces.map((t, rang) => ({ nom: t.libelle, valeurs: lignes.map(t.lire), couleur: (rang + 1) as 1 | 2 | 3 | 4 | 5 | 6 }))} unite={axe.axe} decimales={unite === "ratio" ? 2 : unite === "nombre" ? 0 : 1} min={unite === "part" ? 0 : undefined} max={unite === "part" ? 100 : undefined} hauteur={240} essai="courbe-historique" />
          : <p className="sy-note">Choisissez une série à tracer.</p>
      ) : <p className="sy-note">Une seule ligne : la courbe se trace dès le couple suivant.</p>}
      <div className="sy-table-defile">
        <table className="sy-table" data-essai="table-historique">
          <thead>
            <tr>
              <th>Période<PoigneeColonne /></th><th>Versions<PoigneeColonne /></th><th>Score<PoigneeColonne /></th>
              {indicateurs.map((i) => <th key={i.cle} title={i.reference}>{i.libelle}<PoigneeColonne /></th>)}
              {COMPTEURS.map((c) => <th key={c.nom}>{c.titre}<PoigneeColonne /></th>)}
            </tr>
          </thead>
          <tbody>
            {[...lignes].reverse().map((l) => (
              <tr key={`${l.m}:${l.m1}`} className={l.m === courante.m && l.m1 === courante.m1 ? "courante" : ""} data-essai="ligne-historique">
                <td>{l.periode || "—"}</td>
                <td>{`${libelleVersion(l.m1)} → ${libelleVersion(l.m)}`}</td>
                <td className="chiffres">{ecrire(l.valeurs[CLE_SCORE], "points")}</td>
                {indicateurs.map((i) => <td key={i.cle} className="chiffres">{ecrire(l.valeurs[i.cle], i.format)}</td>)}
                {COMPTEURS.map((c) => <td key={c.nom} className="chiffres">{ecrire(l.valeurs[cleCompteur(c.nom)], "nombre")}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

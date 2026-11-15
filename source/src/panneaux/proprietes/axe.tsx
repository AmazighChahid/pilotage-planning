// Onglet Axe du temps (F22, F23) : bornes automatiques ou saisies ; trois niveaux (affiché, unité, format avec son exemple) ; axe répété en bas ; exercice ; quadrillage ; week-ends.
import { useSession } from "../../etat";
import { formater } from "../../modele";
import type { Graphique, NiveauAxe, UniteAxe } from "../../types";
import { Bascule, Liste, Segmente } from "../../ui";
import { ChampDate, Rang, Section, useGraphique } from "./controles";
import { FORMATS_AXE, UNITES } from "./palettes";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const QUADRILLAGES: { valeur: Graphique["axe"]["quadrillage"]; libelle: string }[] = [{ valeur: "aucun", libelle: "Aucun" }, { valeur: "niveau2", libelle: "Niveau 2" }, { valeur: "niveau3", libelle: "Niveau 3" }];

export function OngletAxe() {
  const { doc, regler } = useGraphique();
  const { scene, vue } = useSession();
  const g = doc!.graphique;
  const a = g.axe;
  const axe = (correctif: Partial<Graphique["axe"]>) => regler((x) => ({ axe: { ...x.axe, ...correctif } }));
  const niveau = (k: number, correctif: Partial<NiveauAxe>) => regler((x) => ({ axe: { ...x.axe, niveaux: x.axe.niveaux.map((n, i) => (i === k ? { ...n, ...correctif } : n)) as Graphique["axe"]["niveaux"] } }));
  // Date des exemples de format : la date d'état, à défaut le début de l'axe.
  const exemple = vue?.dateEtat ?? scene?.geo.t0 ?? Date.UTC(2026, 0, 5);
  // Bornes saisies : elles partent des bornes calculées.
  const saisir = (auto: boolean) => axe(auto ? { auto } : { auto, debut: a.debut ?? scene?.geo.t0 ?? null, fin: a.fin ?? scene?.geo.t1 ?? null });
  return (
    <>
      <Section titre="Bornes">
        <Rang libelle="Étendue" essai="axe-bornes">
          <Segmente libelle="Bornes de l'axe" taille="petit" valeur={a.auto ? "auto" : "saisies"} onChange={(v) => saisir(v === "auto")} options={[{ valeur: "auto", libelle: "Automatique" }, { valeur: "saisies", libelle: "Saisie" }]} />
        </Rang>
        {!a.auto && (
          <Rang libelle="Du … au" essai="axe-dates">
            <div className="pp-duo">
              <ChampDate libelle="Début de l'axe" valeur={a.debut} onChange={(debut) => axe({ debut })} />
              <ChampDate libelle="Fin de l'axe" valeur={a.fin} onChange={(fin) => axe({ fin })} />
            </div>
          </Rang>
        )}
      </Section>
      <Section titre="Niveaux">
        {a.niveaux.map((n, k) => {
          const modeles = FORMATS_AXE[n.unite].includes(n.format) ? FORMATS_AXE[n.unite] : [n.format, ...FORMATS_AXE[n.unite]];
          return (
            <div key={k} className={`pp-niveau${n.afficher ? "" : " eteint"}`} data-essai={`axe-niveau-${k + 1}`}>
              <Bascule libelle={`Niveau ${k + 1}`} active={n.afficher} onChange={(afficher) => niveau(k, { afficher })} />
              <Liste libelle={`Unité du niveau ${k + 1}`} libelleMasque valeur={n.unite} options={UNITES.map(([valeur, libelle]) => ({ valeur, libelle }))} onChange={(unite: UniteAxe) => niveau(k, { unite, format: FORMATS_AXE[unite][0] })} />
              <div data-essai="format">
                <Liste libelle={`Format du niveau ${k + 1}`} libelleMasque valeur={n.format} options={modeles.map((m) => ({ valeur: m, libelle: formater(exemple, m, a.exercice), detail: m }))} onChange={(format) => niveau(k, { format })} />
              </div>
            </div>
          );
        })}
      </Section>
      <Section titre="Options">
        <Rang libelle="Exercice" essai="axe-exercice">
          <Liste libelle="Premier mois de l'exercice" libelleMasque valeur={String(a.exercice)} options={MOIS.map((m, i) => ({ valeur: String(i + 1), libelle: `Commence en ${m}` }))} onChange={(v) => axe({ exercice: Number(v) })} />
        </Rang>
        <Rang libelle="Quadrillage" essai="axe-quadrillage">
          <Segmente libelle="Quadrillage" taille="petit" valeur={a.quadrillage} options={QUADRILLAGES} onChange={(quadrillage) => axe({ quadrillage })} />
        </Rang>
        <div className="pp-bascules">
          <div data-essai="axe-bas"><Bascule libelle="Axe répété en bas" active={a.bas} onChange={(bas) => axe({ bas })} /></div>
          <div data-essai="axe-weekends"><Bascule libelle="Week-ends ombrés" aide="Visibles à partir d'une échelle de quelques mois" active={a.weekends} onChange={(weekends) => axe({ weekends })} /></div>
        </div>
      </Section>
    </>
  );
}

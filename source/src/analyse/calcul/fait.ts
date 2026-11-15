// Champ « Fait » de la revue 2MLA (A72, R-fait) : tâches déclarées faites par le titulaire, et celles dont un prédécesseur (liens de la version revue) n'est ni achevé dans le planning ni déclaré fait.
import type { PlanningLu } from "../../types";
import type { LigneRevue } from "../types";
import { etatAvancement, type SaisieRevue } from "./deuxmla";
import { analyser } from "./taches";

/** Tâche faite dont une antérieure n'est pas achevée, avec ces antérieures dans l'ordre de ses liens. */
export interface AnterieureNonAchevee { cle: string; nom: string; predecesseurs: { cle: string; nom: string }[] }

/** R-fait : clés déclarées faites, d'après les lignes de la séance puis les saisies qui posent ou retirent « fait » (relecture d'un fichier). */
export function faitesDe(lignes: LigneRevue[], saisies: { cle: string; saisie: SaisieRevue }[] = []): string[] {
  const faites = new Set(lignes.filter((l) => l.fait === true).map((l) => l.cle));
  for (const { cle, saisie } of saisies) {
    if (!("fait" in saisie)) continue;
    if (saisie.fait === true) faites.add(cle);
    else faites.delete(cle);
  }
  return [...faites];
}

/** R-fait : tâches faites, dans l'ordre du planning, dont un prédécesseur n'est ni achevé dans `planning` (fin réelle ou 100 %) ni lui-même déclaré fait ; un prédécesseur absent du planning n'est pas jugé. */
export function anterieuresNonAchevees(planning: PlanningLu, faites: string[]): AnterieureNonAchevee[] {
  const pa = analyser(planning);
  const declarees = new Set(faites);
  return pa.taches.filter((t) => declarees.has(t.cle)).flatMap((t) => {
    const cles = [...new Set(t.liens.map((l) => l.de))];
    const manquantes = cles.flatMap((cle) => {
      const p = pa.index.get(cle);
      return p && !declarees.has(p.cle) && etatAvancement(p) !== "terminee" ? [{ cle: p.cle, nom: p.nom }] : [];
    });
    return manquantes.length ? [{ cle: t.cle, nom: t.nom, predecesseurs: manquantes }] : [];
  });
}

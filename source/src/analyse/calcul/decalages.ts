// KPI de décalage entre deux versions (A27) : classes de décalage, profondeur des décalages, décalages par branche du WBS ; hors jalons et récapitulatives, sur les tâches de M non terminées.
import type { Instant } from "../../types";
import type { Comparaison, LigneComparaison } from "./comparaison";

/** Tâches de la population par classe : la fin n'a pas bougé, elle avance, elle recule, la tâche est nouvelle. */
export interface ClassesDecalage { sansDecalage: number; avancees: number; decalees: number; nouvelles: number; total: number }

/** Tâches décalées par profondeur du recul de leur fin, en mois de calendrier : moins d'un mois, de 1 à moins de 3, de 3 à 6, plus de 6. */
export interface ProfondeurDecalage { moinsUnMois: number; unATroisMois: number; troisASixMois: number; plusSixMois: number; total: number }

/** Branche du WBS : récapitulative de premier niveau ; `cle` null pour les tâches de premier niveau, sans branche. */
export interface BrancheDecalage { cle: string | null; nom: string; taches: number; decalees: number }

export interface Decalages {
  classes: ClassesDecalage;
  profondeur: ProfondeurDecalage;
  /** Dans l'ordre du planning M. */
  branches: BrancheDecalage[];
  /** Clés des tâches décalées, pour les montrer. */
  decalees: string[];
}

/** Même quantième `mois` mois plus tard ; un quantième absent du mois d'arrivée se reporte sur son dernier jour. */
function ajouterMois(instant: Instant, mois: number): Instant {
  const d = new Date(instant);
  const dernier = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + mois + 1, 0)).getUTCDate();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + mois, Math.min(d.getUTCDate(), dernier), d.getUTCHours(), d.getUTCMinutes());
}

const estDecalee = (l: LigneComparaison): boolean => l.retard !== null && l.retard > 0;

/** Les trois tableaux du KPI de décalage, tirés du registre de comparaison. */
export function decalages(comparaison: Comparaison): Decalages {
  const population = comparaison.lignes.filter((l) => !l.recap && !l.jalon && !l.terminee && l.statut !== "supprimee");
  const decalees = population.filter(estDecalee);
  const nouvelles = population.filter((l) => l.statut === "nouvelle").length;
  const avancees = population.filter((l) => l.retard !== null && l.retard < 0).length;
  const profondeur: ProfondeurDecalage = { moinsUnMois: 0, unATroisMois: 0, troisASixMois: 0, plusSixMois: 0, total: decalees.length };
  for (const l of decalees) {
    const fin = l.finM!;
    const avant = l.finM1!;
    if (fin < ajouterMois(avant, 1)) profondeur.moinsUnMois++;
    else if (fin < ajouterMois(avant, 3)) profondeur.unATroisMois++;
    else if (fin <= ajouterMois(avant, 6)) profondeur.troisASixMois++;
    else profondeur.plusSixMois++;
  }
  const branches = new Map<string | null, BrancheDecalage>();
  for (const l of population) {
    const cle = l.branche?.cle ?? null;
    const branche = branches.get(cle) ?? { cle, nom: l.branche?.nom ?? "Sans branche", taches: 0, decalees: 0 };
    branche.taches++;
    if (estDecalee(l)) branche.decalees++;
    branches.set(cle, branche);
  }
  return {
    classes: { sansDecalage: population.length - decalees.length - avancees - nouvelles, avancees, decalees: decalees.length, nouvelles, total: population.length },
    profondeur,
    branches: [...branches.values()],
    decalees: decalees.map((l) => l.cle),
  };
}

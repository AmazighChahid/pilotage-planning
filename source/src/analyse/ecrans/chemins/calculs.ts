// Calculs de l'écran Chemins, partagés par ses onglets par le cache de la session : chemin de la cible en M et en M-1, évolution ; une clé par calcul, la cible en dépendance.
import { chemin, evolutionChemin, type Chemin, type EvolutionChemin } from "../../calcul";
import { useResultat } from "../../etat";

export interface CheminsCible {
  m: Chemin | null;
  /** null sans version M-1. */
  m1: Chemin | null;
  evolution: EvolutionChemin | null;
}

/** Chemins de la cible en M et en M-1 et leur évolution ; tout est null sans cible ou sans M. */
export function useChemins(cible: string | null): CheminsCible {
  const m = useResultat("chemins:m", ({ m, parametres }) => (m && cible ? chemin(m.planning, cible, parametres) : null), [cible]);
  const m1 = useResultat("chemins:m1", ({ m1, parametres }) => (m1 && cible ? chemin(m1.planning, cible, parametres) : null), [cible]);
  const evolution = useResultat("chemins:evolution", () => (m ? evolutionChemin(m, m1) : null), [m, m1]);
  return { m, m1, evolution };
}

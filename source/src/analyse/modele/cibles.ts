// Liste des cibles de l'étude (A35, A48) : les tâches dont on lit ensemble les prédécesseurs et la matrice des liens, et dont le Gantt fait une série ; opérations pures.
import type { Etude } from "../types";

/** Ajoute des cibles à la fin de la liste, sans doublon. */
export function ajouterCibles(etude: Etude, cles: string[]): Etude {
  const nouvelles = [...new Set(cles)].filter((cle) => !etude.cibles.includes(cle));
  return nouvelles.length ? { ...etude, cibles: [...etude.cibles, ...nouvelles] } : etude;
}

/** Retire une cible de la liste. */
export const retirerCible = (etude: Etude, cle: string): Etude => (etude.cibles.includes(cle) ? { ...etude, cibles: etude.cibles.filter((c) => c !== cle) } : etude);

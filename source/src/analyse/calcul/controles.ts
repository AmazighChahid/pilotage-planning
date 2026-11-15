// Contrôles des liens d'un planning (A20) : récapitulative avec prédécesseur, tâche sans prédécesseur, tâche sans successeur, récapitulative avec successeur, chacun avec ses tâches.
import type { LienLu, PlanningLu } from "../../types";
import { analyser, type Successeur, type TacheAnalyse } from "./taches";

export type CleControleLiens = "recapAvecPredecesseur" | "sansPredecesseur" | "sansSuccesseur" | "recapAvecSuccesseur";

export interface TacheControle {
  cle: string;
  nom: string;
  niveau: number;
  liens: LienLu[];
  successeurs: Successeur[];
}

export interface ControleLiens {
  cle: CleControleLiens;
  libelle: string;
  /** Dans l'ordre du planning. */
  taches: TacheControle[];
}

// Récapitulative : la tâche du planning qui en regroupe d'autres ; unitaire : ni récapitulative ni niveau d'effort (R-population).
const CONTROLES: { cle: CleControleLiens; libelle: string; enDefaut: (t: TacheAnalyse) => boolean }[] = [
  { cle: "recapAvecPredecesseur", libelle: "Activités récapitulatives avec prédécesseurs", enDefaut: (t) => t.source.recap && t.liens.length > 0 },
  // Un prédécesseur connu hors du planning (autre projet) relie la tâche.
  { cle: "sansPredecesseur", libelle: "Activités unitaires sans prédécesseur", enDefaut: (t) => !t.recap && t.liens.length === 0 && !t.liensExternes.length },
  { cle: "sansSuccesseur", libelle: "Activités unitaires sans successeur", enDefaut: (t) => !t.recap && t.successeurs.length === 0 },
  { cle: "recapAvecSuccesseur", libelle: "Activités récapitulatives avec successeur", enDefaut: (t) => t.source.recap && t.successeurs.length > 0 },
];

/** Les quatre contrôles des liens, sur toutes les tâches actives du planning, la dernière comprise. */
export function controlesLiens(planning: PlanningLu): ControleLiens[] {
  const actives = analyser(planning).taches.filter((t) => !t.inactive);
  return CONTROLES.map((c) => ({ cle: c.cle, libelle: c.libelle, taches: actives.filter(c.enDefaut).map((t) => ({ cle: t.cle, nom: t.nom, niveau: t.niveau, liens: t.liens, successeurs: t.successeurs })) }));
}

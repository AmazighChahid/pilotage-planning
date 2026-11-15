// Gantt de l'étude (A42, A47) : provisions marquées ; Gantt gardés, remplacés, renommés, supprimés ; opérations pures.
import type { Etude, GanttGarde } from "../types";

/** Liste des provisions de l'étude remplacée par celle donnée ; la même liste, dans n'importe quel ordre, rend la même étude. */
export function marquerProvisions(etude: Etude, cles: string[]): Etude {
  const memes = cles.length === etude.provisions.length && cles.every((c) => etude.provisions.includes(c));
  return memes ? etude : { ...etude, provisions: [...new Set(cles)] };
}

/** Garde des Gantt : un Gantt de même identifiant est remplacé à sa place, les autres s'ajoutent à la fin. */
export function garderGantts(etude: Etude, gantts: GanttGarde[]): Etude {
  if (!gantts.length) return etude;
  const nouveaux = new Map(gantts.map((g) => [g.id, g]));
  const remplaces = etude.gantts.map((g) => nouveaux.get(g.id) ?? g);
  return { ...etude, gantts: [...remplaces, ...gantts.filter((g) => !etude.gantts.some((x) => x.id === g.id))] };
}

/** Retire des Gantt gardés par leur identifiant. */
export function supprimerGantts(etude: Etude, ids: string[]): Etude {
  const restent = etude.gantts.filter((g) => !ids.includes(g.id));
  return restent.length === etude.gantts.length ? etude : { ...etude, gantts: restent };
}

/** Renomme un Gantt gardé ; un nom vide est refusé, avec le Gantt visé. */
export function renommerGantt(etude: Etude, id: string, nom: string): Etude {
  const propre = nom.trim();
  const gantt = etude.gantts.find((g) => g.id === id);
  if (!gantt) throw new Error(`Renommer un Gantt gardé : aucun Gantt d'identifiant « ${id} » dans l'étude.`);
  if (!propre) throw new Error(`Renommer le Gantt « ${gantt.nom} » : le nom est vide.`);
  return propre === gantt.nom ? etude : { ...etude, gantts: etude.gantts.map((g) => (g.id === id ? { ...g, nom: propre } : g)) };
}

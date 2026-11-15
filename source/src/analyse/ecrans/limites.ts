/** Limites de l'outil, par construction. */
export const LIMITES: string[] = [
  "L'outil lit, contrôle et compare : il ne planifie rien et n'écrit jamais dans un planning.",
  "Aucun serveur, aucune installation : les plannings sont lus dans le navigateur et ne quittent pas le poste.",
  "Deux versions se rapprochent par la clé d'activité (N° unique de MS Project, code d'activité de P6) : une clé en double refuse la lecture.",
  "Un indicateur sans donnée est « non mesuré » : il ne reçoit ni statut ni pénalité.",
];

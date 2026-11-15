import type { DefinitionParametre } from "../types";

export const PARAMETRES_CHEMINS: DefinitionParametre[] = [
  { cle: "chemins.pilotage", groupe: "chemins", libelle: "Dates de pilotage : décalage maximal du lien pilotant", unite: "j", defaut: 5, min: 0, note: "Chemin : le début d'une activité est une date de pilotage si le décalage de son lien pilotant reste sous ce seuil ; sa fin l'est si celui de l'activité qu'elle pilote reste sous ce seuil." },
  { cle: "chemins.calendrier", groupe: "chemins", libelle: "Évolution du chemin : tolérance de calendrier", unite: "j", defaut: 4, min: 0, note: "Évolution M / M-1 : un écart de calendrier plus petit que cette tolérance vaut 0, il ne fait pas un « Evo calendrier »." },
  { cle: "2mla.tolerance", groupe: "2mla", libelle: "Tolérance d'adhérence et de robustesse", unite: "j", defaut: 2, min: 0, note: "2MLA : une date est tenue, ou maintenue, jusqu'à ce nombre de jours ouvrés de retard sur la version précédente." },
  { cle: "2mla.periodePrecedente", groupe: "2mla", libelle: "Période précédente sans séance antérieure", unite: "j", defaut: 15, min: 1, note: "2MLA : début de la période 1 d'une première séance, en jours avant la réunion ; ensuite la période part de la séance précédente." },
  { cle: "2mla.horizon", groupe: "2mla", libelle: "Horizon de la revue", unite: "mois", defaut: 2, min: 1, note: "2MLA : fin de la période 2, en mois après la réunion, au même quantième." },
  { cle: "2mla.jauge", groupe: "2mla", libelle: "Jauge du Pareto des causes", unite: "occurrences", defaut: 20, min: 1, note: "2MLA : jauge d'une nouvelle étude ; une cause qui la dépasse sur les séances du Pareto appelle une analyse des signaux faibles." },
  { cle: "2mla.seances", groupe: "2mla", libelle: "Séances du Pareto", unite: "séances", defaut: 10, min: 1, note: "2MLA : nombre de séances, les plus récentes, cumulées dans le Pareto des causes." },
];

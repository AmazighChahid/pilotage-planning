// Navigation de l'analyse (A66) : les entrées du rail, dans l'ordre du processus, avec l'aide de chaque écran (ce qu'il montre, ce qu'on y fait) ; la table des raccourcis.
import type { NomIcone } from "../../ui";
import type { Ecran } from "../etat";

export interface EntreeRail {
  ecran: Exclude<Ecran, "accueil">;
  libelle: string;
  icone: NomIcone;
  contenu: string;
  gestes: string;
}

export const RAIL: EntreeRail[] = [
  { ecran: "plannings", libelle: "Plannings", icone: "versions", contenu: "Les versions de l'étude : fichier, format, date d'état, activités, avertissements de lecture ; la fiche du projet.", gestes: "Ajouter une version, choisir M et M-1, corriger une date d'état, retirer une version." },
  { ecran: "synthese", libelle: "Synthèse", icone: "tableauDeBord", contenu: "Le score et sa classe, six compteurs, les statuts des indicateurs avec leur tendance, l'historique, les points non mesurés.", gestes: "Un statut ouvre son indicateur." },
  { ecran: "qualite", libelle: "Qualité", icone: "indicateur", contenu: "Les indicateurs par famille (logique, contraintes, marges, durées, dates, ressources, exécution, évolution) : M-1, M, seuil, statut, référence, commentaire.", gestes: "Un indicateur ouvre la liste de ses activités ; contrôles des liens." },
  { ecran: "ecarts", libelle: "Écarts", icone: "comparer", contenu: "Le registre de comparaison ; les activités nouvelles, de durée modifiée, de contrainte modifiée ; les décalages par classe, profondeur et WBS.", gestes: "Filtrer par statut, chercher, trier, exporter." },
  { ecran: "chemins", libelle: "Chemins", icone: "lien", contenu: "La cible ; le chemin de M et celui de M-1 côte à côte ; l'évolution, les sous-critiques, les dates contraintes, les prédécesseurs complets, le logigramme, les jalons.", gestes: "Choisir la cible, ouvrir une activité, basculer M / M-1." },
  { ecran: "gantt", libelle: "Gantt", icone: "classement", contenu: "Le Gantt du chemin sur le canevas de Master plan ; ses réglages, les Gantt gardés, la série, la fusion, les graphiques de provisions.", gestes: "Régler, colorer, garder, exporter, ouvrir dans Master plan." },
  { ecran: "2mla", libelle: "2MLA", icone: "calendrier", contenu: "Les séances ; la revue de la séance, par période ; la fiche synthèse ; les causes et leur Pareto ; le suivi des taux.", gestes: "Créer une séance, saisir, exporter le fichier de préparation, relire le fichier rempli." },
  { ecran: "rapport", libelle: "Rapport", icone: "fichier", contenu: "La page A4 : identification, six tuiles, dix-huit indicateurs, zones de saisie.", gestes: "Saisir, imprimer, exporter en PDF." },
  { ecran: "parametres", libelle: "Paramètres", icone: "reglages", contenu: "Les seuils par famille avec leur note d'usage, les limites de l'outil, le journal des lectures et des analyses.", gestes: "Modifier un seuil, le rendre à sa valeur par défaut." },
];

export const entreeDe = (ecran: Ecran): EntreeRail | undefined => RAIL.find((e) => e.ecran === ecran);

/** Raccourcis de l'analyse, tels que le cadre les écoute. */
export const RACCOURCIS: { touches: string; action: string }[] = [
  { touches: "Ctrl+K", action: "Ouvrir la palette de commandes" },
  { touches: "Ctrl+S", action: "Enregistrer l'étude" },
  { touches: "Ctrl+Maj+S", action: "Enregistrer l'étude sous un autre nom" },
  { touches: "Ctrl+O", action: "Ouvrir une étude" },
  { touches: "Ctrl+Z", action: "Annuler la dernière modification (cent pas)" },
  { touches: "Ctrl+Y", action: "Rétablir la modification annulée" },
  { touches: "Alt+↑", action: "Passer à l'écran précédent du rail" },
  { touches: "Alt+↓", action: "Passer à l'écran suivant du rail" },
  { touches: "Échap", action: "Fermer la fiche, le menu ou la fenêtre du dessus" },
];

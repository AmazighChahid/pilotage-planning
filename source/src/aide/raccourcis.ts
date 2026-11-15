// Table unique des raccourcis de Master plan, relevés dans le code des lots (parcours, canevas, saisie sur place, affectation, palette, aide) : la feuille l'affiche ; la recette (essais/scenario.mjs) en joue les principaux.

export type EcranRaccourci = "partout" | "document" | "page" | "saisie" | "affectation";

/** `touches` à la française ; « / » sépare deux touches qui font la même chose. */
export interface Raccourci { touches: string; action: string; ecran: EcranRaccourci }

export const TITRES_ECRANS: Record<EcranRaccourci, string> = { partout: "Partout", document: "Document ouvert", page: "Page (après un clic dessus)", saisie: "Écriture sur la page", affectation: "Panneau de rattachement" };

/** Table unique des raccourcis : la feuille l'affiche. */
export const RACCOURCIS: Raccourci[] = [
  { touches: "Ctrl+K", action: "Ouvrir la palette de commandes : toutes les actions, et les phases et jalons de la page par leur nom", ecran: "partout" },
  { touches: "?", action: "Afficher les raccourcis clavier", ecran: "partout" },
  { touches: "F1", action: "Ouvrir l'aide", ecran: "partout" },
  { touches: "Ctrl+,", action: "Ouvrir les préférences", ecran: "partout" },
  { touches: "Ctrl+O", action: "Ouvrir un document .masterplan", ecran: "partout" },
  { touches: "Échap", action: "Fermer la fenêtre, le menu ou la palette du dessus", ecran: "partout" },
  { touches: "Maj+F10", action: "Ouvrir le menu de l'objet qui a le focus (comme le clic droit)", ecran: "partout" },
  { touches: "Tab / Maj+Tab", action: "Passer au contrôle suivant ou précédent", ecran: "partout" },
  { touches: "Ctrl+S", action: "Enregistrer le document", ecran: "document" },
  { touches: "Ctrl+Maj+S", action: "Enregistrer le document sous un autre nom", ecran: "document" },
  { touches: "Ctrl+Z", action: "Annuler la dernière modification (cent pas)", ecran: "document" },
  { touches: "Ctrl+Y / Ctrl+Maj+Z", action: "Rétablir la modification annulée", ecran: "document" },
  { touches: "Alt+← / Alt+→", action: "Afficher la mise à jour précédente ou suivante", ecran: "document" },
  { touches: "Échap", action: "Abandonner le geste en cours, relâcher l'outil de pose, puis ne rien choisir", ecran: "page" },
  { touches: "Ctrl+A", action: "Choisir toutes les phases et tous les jalons de la page", ecran: "page" },
  { touches: "Ctrl+clic", action: "Ajouter une phase, un jalon ou un objet à la sélection, ou l'en retirer", ecran: "page" },
  { touches: "Suppr / Retour", action: "Supprimer les phases, jalons ou objets choisis (un message propose d'annuler)", ecran: "page" },
  { touches: "Ctrl+D", action: "Dupliquer les objets choisis", ecran: "page" },
  { touches: "F2", action: "Écrire sur place : libellé de la phase ou du jalon, texte de l'objet, nom du couloir, entrée de légende", ecran: "page" },
  { touches: "Entrée", action: "Ouvrir le panneau de format de la phase, du jalon ou de l'objet choisi ; sur un couloir ou une entrée de légende : écrire sur place", ecran: "page" },
  { touches: "← / → / ↑ / ↓", action: "Déplacer les objets choisis d'un pixel (Maj : dix pixels)", ecran: "page" },
  { touches: "Ctrl+molette", action: "Zoomer autour du pointeur", ecran: "page" },
  { touches: "Maj", action: "Tenue en glissant une phase : elle prend une ligne à elle seule ; en traçant : carré, cercle ou trait à 45°", ecran: "page" },
  { touches: "Entrée", action: "Valider le texte (dans un texte sur plusieurs lignes : Ctrl+Entrée, Entrée va à la ligne)", ecran: "saisie" },
  { touches: "Échap", action: "Abandonner la saisie", ecran: "saisie" },
  { touches: "Entrée", action: "Créer la phase ou le jalon dont le nom vient d'être saisi (Échap abandonne)", ecran: "affectation" },
  { touches: "Maj+clic", action: "Dans la liste des tâches : choisir une plage de lignes, puis « Rattacher la sélection »", ecran: "affectation" },
  { touches: "Ctrl+clic", action: "Dans la liste des tâches : ajouter une ligne à la sélection ou l'en retirer", ecran: "affectation" },
];

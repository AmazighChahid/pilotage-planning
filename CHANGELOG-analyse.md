# Journal des versions

Versions de l'outil Analyse planning, de la plus récente à la plus ancienne.

## 2.1.0 — 22/11/2026

- À l’issue d’une revue 2MLA, un export XER delta permet de reporter dans Primavera P6 les prévisions révisées et les commentaires de séance.
- Planisware (avant-projet). Premiers essais d’intégration de plannings Planisware dans l’analyse.

## 2.0.0 — 15/11/2026

- Le format .analyse réunit une étude et ses versions successives dans un même fichier. Depuis l’accueil, l’utilisateur peut reprendre un brouillon conservé dans le navigateur ou rouvrir une étude récente.
- Huit écrans guident l’analyse, de l’import des plannings à la production du rapport. L’outil fonctionne dans le navigateur, sans installation ni serveur.

## 1.8.1 — 25/10/2026

- Le fichier de préparation Excel comprend un onglet « Planning global ». Pour une revue par segment, l’outil génère un fichier par segment, les regroupe dans une archive .zip et relit l’ensemble des fichiers remplis en une seule fois.
- Le champ « Fait » peut être renseigné dans Excel ou directement en séance. La revue signale les activités déclarées faites alors qu’un prédécesseur reste inachevé.

## 1.8.0 — 18/10/2026

- Chaque séance 2MLA dispose d’une fiche de synthèse. Un diagramme de Pareto classe les causes par fréquence et le suivi des taux permet de comparer l’adhérence et la robustesse d’une séance à l’autre.
- Les utilisateurs choisissent les champs du planning à afficher dans la revue et dans le fichier de préparation.

## 1.7.1 — 11/10/2026

- La revue signale les activités apparues depuis la version précédente et les exclut du calcul des taux d’adhérence et de robustesse.
- Le survol d’une date de début ou de fin affiche la date de la version précédente. Dans le fichier Excel, cette information figure en note de cellule.
- Amélioration des performances sur les plannings de plus de 10 000 activités.

## 1.7.0 — 27/09/2026

- Introduction de la revue 2MLA pour examiner l’adhérence et la robustesse de chaque activité.
- Le titulaire peut préparer la séance dans un fichier Excel. Une fois le fichier rempli, l’outil reprend ses réponses dans la revue.

## 1.6.1 — 06/09/2026

- Une palette de commandes et des raccourcis clavier donnent accès aux fonctions d’analyse. Chaque écran dispose d’une aide contextuelle.
- L’interface propose un thème clair et un thème sombre.

## 1.6.0 — 23/08/2026

- L’import s’étend aux plannings Excel et CSV, avec détection automatique des colonnes.
- La synthèse rassemble le score, les compteurs et le statut des indicateurs. L’historique permet de suivre leur évolution d’une version du planning à l’autre.

## 1.5.2 — 26/07/2026

- Les réglages du Gantt peuvent être enregistrés. Plusieurs Gantt peuvent être produits en série, fusionnés ou ouverts dans Master plan.
- Des graphiques permettent de suivre l’évolution des provisions entre les versions du planning.

## 1.5.1 — 12/07/2026

- Correction des écarts de dates que l’outil calculait en jours calendaires au lieu de jours ouvrés.

## 1.5.0 — 21/06/2026

- Le chemin qui pilote une activité cible peut être représenté en Gantt, avec une ligne par phase et les provisions associées.
- Le Gantt peut être exporté en image PNG ou en présentation PowerPoint.

## 1.4.1 — 31/05/2026

- L’écran « Chemins » indique le point où les chemins d’une même cible divergent entre deux versions du planning.
- Le logigramme des prédécesseurs et l’affichage des dates contraintes complètent l’analyse des chemins sous-critiques.

## 1.4.0 — 17/05/2026

- Un rapport A4 réunit les informations du projet, les résultats de synthèse et le détail des indicateurs. Il peut être imprimé ou exporté en PDF.

## 1.3.0 — 26/04/2026

- L’outil calcule le chemin qui pilote une activité cible et le compare à celui de la version précédente.
- Les chemins sous-critiques sont classés selon leur marge.

## 1.2.1 — 29/03/2026

- Correction de la lecture des contraintes et des liens avec décalage dans les fichiers Primavera P6.

## 1.2.0 — 15/03/2026

- L’analyse prend en charge les plannings Primavera P6 au format .xer. Un planning P6 peut également être comparé à une version issue de MS Project.

## 1.1.0 — 15/02/2026

- Des indicateurs évaluent la logique des liens, les contraintes, les marges et les durées de chaque version du planning. Les seuils sont paramétrables et un score résume les résultats.

## 1.0.1 — 25/01/2026

- Correction du décompte des nouvelles activités, qui incluait à tort les tâches récapitulatives.

## 1.0.0 — 11/01/2026

- Première version d’Analyse planning. La comparaison de deux versions d’un planning MS Project (.mpp ou XML) identifie les activités ajoutées ou supprimées ainsi que les dates avancées ou repoussées.
- Le registre des écarts peut être exporté au format CSV.

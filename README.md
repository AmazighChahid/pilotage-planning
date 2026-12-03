# Pilotage planning

**[Télécharger l’application pour Windows](https://github.com/AmazighChahid/pilotage-planning/releases/latest/download/pilotage-planning-windows.zip)**

Extraire le ZIP puis ouvrir le lanceur. Aucune compilation nécessaire.

Outils de pilotage du planning de projet : Master plan et Analyse planning, deux pages autonomes sur un moteur commun.

## Master plan

Une page de planning consolidée à partir des plannings de plusieurs projets : un couloir par sous-projet, ses phases et ses jalons, sur une seule page, tenue à jour d'une échéance à l'autre.

- **Entrées** : MS Project (`.mpp` de Project 2010 à 365, XML), Primavera P6 (`.xer`), Excel et CSV.
- **Rattachement** : chaque phase ou jalon est lié à une ou plusieurs tâches par leur N° unique ; les tâches non rattachées sont comptées.
- **Mises à jour** : chaque mise à jour est gardée ; les glissements se lisent par rapport à la précédente, retouches et objets conservés.
- **Sorties** : PNG, JPG, PDF, PowerPoint à formes modifiables, Excel sur trame de Gantt, SVG, CSV, impression.

## Analyse planning

Elle lit un planning à plusieurs dates d'état, contrôle sa qualité (indicateurs DCMA et AACE, score), compare deux versions activité par activité, remonte le chemin qui pilote une activité cible, en dessine le Gantt et tient la revue 2MLA (Two Months Look-Ahead). Les études s'enregistrent en `.analyse`.

## Utilisation

Chaque outil est une page autonome, sans installation ni serveur. Sous Windows, `Lancer Master plan.vbs` ouvre Master plan dans une fenêtre d'application Edge. Les documents de Master plan s'enregistrent en `.masterplan`.

## Construction

Prérequis : Windows, PowerShell 5.1, Node.js 22 ou plus récent, Edge pour les essais.

| Commande | Effet |
|---|---|
| `.\construire.ps1` | Contrôle des types puis construction, dans un atelier sous `%LOCALAPPDATA%\Temp` |
| `.\construire.ps1 -Essais .` | Essais unitaires |
| `.\construire.ps1 -Outil analyse` | Même chose pour Analyse planning (`-Livrer` compris) |
| `.\construire.ps1 -Livrer` | Contrôle, essais, construction, puis dépôt de la page, de son lanceur, de son icône et de `installer-raccourci.ps1` dans le dossier de livraison |
| `.\construire.ps1 -Paquet` | Archive de diffusion : lanceur, page, licences et sources du lecteur `.mpp` |
| `.\essais\tout.ps1` | Tous les essais de Master plan, dont les scénarios pilotés dans Edge |
| `.\essais\analyse\tout.ps1` | Tous les essais d'Analyse planning |

Les dossiers de livraison se règlent dans `construire.local.ps1`, à créer à côté de `construire.ps1` (hors dépôt) : `$livraisons = @{ master = "C:\…"; analyse = "C:\…" }`. Les deux outils peuvent partager le même dossier. Le raccourci du Bureau se pose ensuite, outil ouvert, par `.\installer-raccourci.ps1 -Outil master` ou `-Outil analyse`.

## Historique

Dépôt transféré depuis GitLab : commits, dates et étiquettes de version d'origine repris.

## Licence

Apache 2.0 — © 2025-2026 ABII (Artificial and Business Intelligence Industry). Voir [LICENSE](LICENSE) et [NOTICE](NOTICE).

Le lecteur `.mpp` (`source/src/lecture/mpp/`), dérivé de MPXJ, garde sa licence LGPL 2.1 ou ultérieure.

Les journaux des versions sont dans [CHANGELOG.md](CHANGELOG.md) (Master plan) et [CHANGELOG-analyse.md](CHANGELOG-analyse.md) (Analyse planning).

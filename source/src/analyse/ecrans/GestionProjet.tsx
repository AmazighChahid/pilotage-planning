// Rubrique « Gestion de projet » de « À propos d'Analyse planning » : ce que l'outil apporte, les horizons de planification, le 2MLA, l'animation de sa revue, les indicateurs et ce que l'outil en calcule.

/** Ce que l'outil apporte. */
const APPORTS: string[] = [
  "Un planning contrôlé avant d'être diffusé : indicateurs DCMA et AACE, seuils réglables, score, activités en défaut.",
  "Les glissements et les écarts entre deux versions, repérés activité par activité.",
  "Le chemin qui pilote une activité cible, ses sous-critiques et son évolution d'une version à l'autre.",
  "Une revue 2MLA préparée sans ressaisie : extraction du planning, fichier de préparation rempli par les responsables puis relu par l'outil, fiche de synthèse de la séance.",
  "Tout dans le navigateur, sans serveur ni installation : le planning ne quitte pas le poste.",
];

/** Horizons de planification, du plus large au plus court. */
const HORIZONS: [string, string][] = [
  ["Planning directeur", "Le projet de bout en bout : jalons, grandes phases, enchaînements. Il fixe le cadre et change peu."],
  ["2MLA, Two Months Look-Ahead", "Les huit semaines à venir : préparer les ressources et lever les prérequis avant que le travail ne commence."],
  ["6WLA, 3WLA", "Six puis trois semaines : affiner la séquence des activités et vérifier qu'elles sont faisables."],
  ["Planning hebdomadaire", "La semaine suivante : les engagements fermes, pris par ceux qui feront le travail, sur des tâches prêtes."],
];

/** Ce que fait le 2MLA. */
const DEUXMLA: string[] = [
  "Il extrait du planning directeur les activités des huit semaines à venir.",
  "Il les décompose en tâches assez fines pour être attribuées à un responsable.",
  "Il fait lever les contraintes avant le démarrage : une tâche n'entre au planning hebdomadaire que si elle est prête.",
  "Il coordonne les responsables de lots sur une même séquence de travail.",
  "Sa fenêtre glisse : mise à jour chaque semaine ou chaque quinzaine, elle avance avec le projet.",
];

/** Déroulé d'une revue 2MLA. */
const REVUE: [string, string][] = [
  ["Préparer", "L'extraction du 2MLA part 24 à 48 heures avant la revue ; chaque responsable y porte avancement, dates et contraintes. Sont présents les responsables de lots, le planificateur et l'animateur."],
  ["Faire le bilan de la période écoulée", "Ce qui était prévu est-il fait ? Chaque engagement non tenu reçoit une cause."],
  ["Revoir les huit semaines à venir", "En trois zones, de la plus proche à la plus lointaine."],
  ["Lever les contraintes", "Pour chaque tâche, ce qui l'empêche de démarrer : études, approvisionnement, ressources, matériel, prérequis terrain, sécurité et qualité. Chaque contrainte reçoit un responsable et une échéance de levée."],
  ["Clore", "Relire le plan d'actions, « qui, quoi, quand », et fixer la prochaine revue."],
];

/** Les trois zones de la fenêtre de huit semaines. */
const ZONES: [string, string][] = [
  ["S+1 à S+3, zone ferme", "La séquence est arrêtée, les contraintes sont levées ou en passe de l'être : on confirme les engagements."],
  ["S+4 à S+6, zone de préparation", "On identifie les contraintes et on fixe qui les lève, et pour quand."],
  ["S+7 et S+8, zone d'entrée", "Les activités qui entrent dans la fenêtre : on les découpe et on repère les premiers besoins."],
];

/** Conseils d'animation. */
const CONSEILS: string[] = [
  "Tenir le temps et l'ordre du déroulé ; un sujet technique qui s'étend se traite hors séance.",
  "S'appuyer sur des faits : dates, avancement, contraintes.",
  "Commencer par ce qui démarre le plus tôt.",
  "Ne laisser aucune contrainte sans responsable ni échéance.",
  "Chercher la cause d'un écart, pas un coupable : la cause nourrit le Pareto.",
];

/** Indicateurs de la planification de production : ce qu'il évalue, son horizon, sa fréquence, et ce qu'en calcule l'outil (écran 2MLA). */
const INDICATEURS: { nom: string; evalue: string; horizon: string; frequence: string; outil: string }[] = [
  { nom: "PPC, taux d'adhérence aux engagements", evalue: "La fiabilité des engagements : tâches terminées rapportées aux tâches prévues. Le jugement est binaire : une tâche est faite ou ne l'est pas, sans avancement partiel.", horizon: "la semaine écoulée", frequence: "chaque semaine", outil: "Proche : le « Taux d'adhérence » de la revue 2MLA, calculé sur les dates du planning plutôt que sur des engagements. C'est la part des activités de la période écoulée dont les dates sont tenues, tolérance comprise, par rapport à la version précédente : les « oui » rapportés aux réponses hors « N/A »." },
  { nom: "TMR, taux de préparation", evalue: "La capacité à rendre les tâches prêtes : tâches dont toutes les contraintes sont levées dans les deux semaines qui précèdent leur exécution, rapportées aux tâches anticipées.", horizon: "deux semaines avant l'exécution", frequence: "chaque semaine", outil: "Non calculé : l'outil ne tient pas de registre des contraintes." },
  { nom: "TA, taux d'anticipation", evalue: "La capacité à prévoir le travail : part des tâches du planning hebdomadaire qui figuraient déjà au planning d'anticipation deux semaines plus tôt.", horizon: "deux semaines avant l'exécution", frequence: "chaque semaine", outil: "Non calculé. Le « Taux de robustesse » de la revue 2MLA mesure autre chose : la part des activités des deux mois à venir dont les dates n'ont pas reculé au-delà de la tolérance." },
  { nom: "Taux de levée des contraintes à l'échéance", evalue: "La tenue des engagements de préparation : part des contraintes levées à l'échéance fixée en revue.", horizon: "la fenêtre du 2MLA", frequence: "à chaque revue", outil: "Non calculé : l'outil ne tient pas de registre des contraintes." },
  { nom: "Pareto des causes de non-réalisation", evalue: "Les causes des engagements non tenus, de la plus fréquente à la moins fréquente, pour traiter d'abord celles qui pèsent le plus.", horizon: "les revues successives", frequence: "à chaque revue, en cumul", outil: "Calculé : « Pareto des causes », onglet « Pareto et suivi » de l'écran 2MLA, sur les « non » d'adhérence et de robustesse ; la liste des causes se règle dans l'onglet « Causes »." },
];

/** Onglet « Gestion de projet ». */
export function GestionProjet() {
  return (
    <div className="an-apropos-corps" data-essai="apropos-gestion">
      <h3>Pourquoi cet outil</h3>
      <ul>{APPORTS.map((a) => <li key={a}>{a}</li>)}</ul>
      <h3>Horizons de planification</h3>
      <dl>{HORIZONS.map(([nom, texte]) => <div key={nom}><dt>{nom}</dt><dd>{texte}</dd></div>)}</dl>
      <p>Plus l'échéance approche, plus le découpage est fin et plus l'engagement est ferme.</p>
      <h3>Le 2MLA</h3>
      <ul>{DEUXMLA.map((d) => <li key={d}>{d}</li>)}</ul>
      <h3>Animer une revue 2MLA</h3>
      <p>Une revue dure de 45 à 60 minutes et suit toujours le même déroulé.</p>
      <ol className="an-apropos-etapes">{REVUE.map(([titre, texte], i) => <li key={titre}><span className="chiffres">{i + 1}</span><p><b>{titre}.</b> {texte}</p></li>)}</ol>
      <p>Les trois zones de la fenêtre :</p>
      <dl>{ZONES.map(([nom, texte]) => <div key={nom}><dt>{nom}</dt><dd>{texte}</dd></div>)}</dl>
      <p>Les contraintes se suivent dans un tableau, une ligne par contrainte : tâche, activité, début, contrainte, responsable, échéance de levée, statut. Il se relit à chaque revue.</p>
      <p>Pour l'animer :</p>
      <ul>{CONSEILS.map((c) => <li key={c}>{c}</li>)}</ul>
      <h3>Indicateurs</h3>
      <p>Ils mesurent la fiabilité de la planification, non la performance des personnes : ils servent à apprendre d'une période à l'autre.</p>
      <dl>{INDICATEURS.map((d) => <div key={d.nom}><dt>{d.nom}</dt><dd><p>{d.evalue}</p><p>Horizon : {d.horizon} ; fréquence : {d.frequence}.</p><p><b>Dans l'outil.</b> {d.outil}</p></dd></div>)}</dl>
    </div>
  );
}

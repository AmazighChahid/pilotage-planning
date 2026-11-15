import { useState } from "react";
import journal from "../../../CHANGELOG-analyse.md?raw";
import { Mentions } from "../../aide/APropos";
import { Bouton, Fenetre, Onglets } from "../../ui";
import { GestionProjet } from "./GestionProjet";
import { LIMITES } from "./limites";

const COUVERT: string[] = [
  "Lecture d'un planning MS Project (.mpp, XML), Primavera P6 (.xer) ou d'un tableau Excel ou CSV, à une ou plusieurs dates d'état.",
  "Qualité du planning : indicateurs, seuils réglables, score et sa classe, activités en défaut.",
  "Comparaison de deux versions : registre des écarts, décalages par classe, profondeur et WBS.",
  "Chemin d'une activité cible, sous-critiques, dates contraintes, jalons, et son Gantt sur le moteur de Master plan.",
  "Revue 2MLA, rapport A4, exports Excel, CSV, PDF, PowerPoint ; étude enregistrée dans un fichier .analyse.",
];

const ETAPES: [string, string][] = [
  ["Charger", "Déposez le planning M, puis le planning M-1 s'il existe ; vérifiez les dates d'état dans Plannings."],
  ["Lire la synthèse", "Score, compteurs, statuts des indicateurs et leur tendance."],
  ["Contrôler la qualité", "Chaque indicateur, sa valeur en M-1 et en M, les activités en défaut."],
  ["Lire les écarts", "Registre de comparaison, décalages par classe."],
  ["Remonter un chemin", "Choisissez une cible : chemin, sous-critiques, dates contraintes, évolution depuis M-1."],
  ["Dessiner le Gantt", "Phases, provisions, vision M-1, couleurs, légende ; gardez-le, générez une série, fusionnez."],
  ["Tenir le 2MLA", "Ouvrez une séance, envoyez le fichier de préparation, saisissez la revue, sortez la fiche synthèse."],
  ["Sortir", "Rapport A4, Gantt, registres ; enregistrez l'étude. Le mois suivant, la nouvelle version s'ajoute : M devient M-1."],
];

const CONVENTIONS: [string, string][] = [
  ["Clé d'activité", "Deux versions se rapprochent par la clé : N° unique de MS Project, code d'activité de P6. Une clé en double refuse la lecture ; deux formats différents n'ont en général aucune clé commune."],
  ["Jours ouvrés", "Un écart de dates se compte en jours ouvrés, du lundi au vendredi, sans jours fériés ; un décalage de lien s'ajoute en jours ouvrés."],
  ["Population", "Les ratios portent sur les activités non récapitulatives ; une activité de niveau d'effort compte comme une récapitulative."],
  ["Statuts", "Conforme, vigilance, alerte ou non mesuré ; un indicateur sans donnée n'a ni statut ni pénalité. Tout seuil affiché vient des paramètres."],
  ["Score", "100 moins les pénalités des indicateurs de M hors seuil, jamais sous 0 ; bon à partir de 80, acceptable à partir de 65."],
  ["Statut d'écart", "Une activité porte un statut principal, par priorité : nouvelle, supprimée, glissée, avancée, avancement, durée, dates, début, inchangée ; liens, contrainte et criticité s'y ajoutent."],
  ["Chemin", "Le prédécesseur pilotant est celui qui impose la date la plus tardive ; le chemin remonte les pilotants jusqu'à une activité sans prédécesseur."],
  ["2MLA", "Période 1 de la réunion précédente à la réunion, période 2 jusqu'à deux mois après ; une saisie l'emporte toujours sur la proposition de l'outil."],
];

/** Fenêtre « À propos de l'outil » : version et date de construction ; cadrage, mode d'emploi, conventions, gestion de projet, limites ; mentions, licence et journal des versions (CHANGELOG-analyse.md de app\, embarqué tel quel). */
export function APropos({ ouverte, onFermer }: { ouverte: boolean; onFermer: () => void }) {
  const [onglet, setOnglet] = useState("cadrage");
  return (
    <Fenetre ouverte={ouverte} onFermer={onFermer} titre="À propos d'Analyse planning" description={`Version ${__VERSION__} · construite le ${__CONSTRUCTION__}`} largeur={860} pied={<Bouton variante="principal" onClick={onFermer}>Fermer</Bouton>}>
      <div className="an-apropos" data-essai="apropos">
        <Onglets libelle="À propos" forme="trait" valeur={onglet} onChange={setOnglet} onglets={[{ id: "cadrage", libelle: "Cadrage", icone: "info" }, { id: "emploi", libelle: "Mode d'emploi", icone: "versions" }, { id: "conventions", libelle: "Conventions", icone: "reglages" }, { id: "gestion", libelle: "Gestion de projet", icone: "calendrier" }, { id: "limites", libelle: "Limites", icone: "avertissement" }, { id: "licence", libelle: "Licence et versions", icone: "historique" }]} />
        {onglet === "cadrage" && (
          <div className="an-apropos-corps" data-essai="apropos-cadrage">
            <p>Analyse planning lit un planning à une ou plusieurs dates d'état, contrôle sa qualité, compare deux versions activité par activité, remonte le chemin qui commande une activité, en dessine le Gantt et tient la revue 2MLA. C'est une page autonome : aucun serveur, aucune installation, un planning ne quitte pas le poste.</p>
            <h3>Ce que l'outil couvre</h3>
            <ul>{COUVERT.map((c) => <li key={c}>{c}</li>)}</ul>
            <h3>Ce qu'il ne couvre pas</h3>
            <ul><li>Il ne planifie rien et n'écrit jamais dans un planning.</li><li>Il ne tient compte ni des calendriers réels ni des jours fériés.</li><li>Il ne rapproche pas deux plannings sans clé commune.</li></ul>
          </div>
        )}
        {onglet === "emploi" && <ol className="an-apropos-etapes" data-essai="apropos-emploi">{ETAPES.map(([titre, texte], i) => <li key={titre}><span className="chiffres">{i + 1}</span><p><b>{titre}.</b> {texte}</p></li>)}</ol>}
        {onglet === "conventions" && <dl className="an-apropos-corps" data-essai="apropos-conventions">{CONVENTIONS.map(([nom, texte]) => <div key={nom}><dt>{nom}</dt><dd>{texte}</dd></div>)}</dl>}
        {onglet === "gestion" && <GestionProjet />}
        {onglet === "limites" && <ul className="an-apropos-corps" data-essai="apropos-limites">{LIMITES.map((l) => <li key={l}>{l}</li>)}</ul>}
        {onglet === "licence" && <div className="an-apropos-defile"><Mentions outil="Analyse planning" journal={journal} essai="apropos-licence" /></div>}
      </div>
    </Fenetre>
  );
}

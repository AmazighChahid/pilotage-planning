// Décalages de M-1 à M (A27) : classes (sans décalage, avancées, décalées, nouvelles), profondeur du recul des fins, tâches décalées par branche du WBS, et leur évolution d'un couple de versions au suivant ; hors jalons et récapitulatives, tâches non terminées ; la liste des tâches décalées ouvre chacune sa fiche.
import { useMemo } from "react";
import { datePlanning } from "../../../ecrans/communs";
import { Tendance, Vide } from "../../../ui";
import { pourcent, signe, type Comparaison, type Decalages as ResultatDecalages, type LigneComparaison } from "../../calcul";
import { useActions, useSession } from "../../etat";
import { Barres, Grille, Tuile, Tuiles, type ColonneGrille } from "../communs";
import { useEvolutionDecalages } from "../resultats";
import { EvolutionDecalages } from "./Evolution";

const COLONNES: ColonneGrille<LigneComparaison>[] = [
  { id: "cle", titre: "N°", largeur: 78, valeur: (l) => l.cle },
  { id: "nom", titre: "Activité", largeur: 260, souple: true, valeur: (l) => l.nom },
  { id: "branche", titre: "Branche du WBS", largeur: 190, valeur: (l) => l.branche?.nom ?? "Sans branche" },
  { id: "finM1", titre: "Fin M-1", largeur: 100, valeur: (l) => l.finM1, texte: (l) => datePlanning(l.finM1) },
  { id: "finM", titre: "Fin M", largeur: 100, valeur: (l) => l.finM, texte: (l) => datePlanning(l.finM) },
  { id: "retard", titre: "Recul (j ouvrés)", largeur: 130, alignement: "droite", valeur: (l) => l.retard, texte: (l) => signe(l.retard ?? 0), rendu: (l) => <Tendance sens="plusTard" lecture="defavorable" valeur={signe(l.retard ?? 0)} /> },
];

const part = (n: number, total: number): string => (total ? pourcent(n / total, 0) : "—");

export function Decalages({ comparaison, resultat }: { comparaison: Comparaison; resultat: ResultatDecalages }) {
  const session = useSession();
  const actions = useActions();
  const { classes, profondeur, branches } = resultat;
  const decalees = useMemo(() => {
    const cles = new Set(resultat.decalees);
    return comparaison.lignes.filter((l) => cles.has(l.cle));
  }, [comparaison, resultat]);
  const evolution = useEvolutionDecalages();
  const blocEvolution = (
    <section className="an-bloc">
      <header className="an-bloc-tete"><h2>Évolution d'un couple au suivant</h2><span>{`${evolution.length} couple${evolution.length > 1 ? "s" : ""} de versions consécutives`}</span></header>
      <EvolutionDecalages couples={evolution} />
    </section>
  );
  if (classes.total === 0) return <div className="ea-decalages"><div className="ea-vide"><Vide illustration="comparaison" titre="Aucune activité à suivre" texte="Les décalages portent sur les activités non terminées de M, hors jalons et récapitulatives : M n'en a aucune." /></div>{blocEvolution}</div>;
  // Branches où une tâche au moins a glissé, les plus touchées d'abord.
  const touchees = branches.filter((b) => b.decalees > 0).sort((a, b) => b.decalees - a.decalees);
  return (
    <div className="ea-decalages" data-essai="decalages">
      <section className="an-bloc">
        <header className="an-bloc-tete"><h2>Décalage des fins</h2><span>{`${classes.total} activités non terminées de M, hors jalons et récapitulatives`}</span></header>
        <Tuiles>
          <Tuile libelle="Sans décalage" valeur={classes.sansDecalage} detail={`${part(classes.sansDecalage, classes.total)} des activités`} ton="favorable" rang={0} essai="classe-sans" />
          <Tuile libelle="Fin optimisée (avancée)" valeur={classes.avancees} detail={`${part(classes.avancees, classes.total)} des activités`} ton="info" rang={1} essai="classe-avancees" />
          <Tuile libelle="Décalées" valeur={classes.decalees} detail={`${part(classes.decalees, classes.total)} des activités`} ton={classes.decalees ? "defavorable" : "discret"} rang={2} essai="classe-decalees" />
          <Tuile libelle="Nouvelles" valeur={classes.nouvelles} detail={`${part(classes.nouvelles, classes.total)} des activités`} ton="neutre" rang={3} essai="classe-nouvelles" />
          <Tuile libelle="Total suivi" valeur={classes.total} detail="activités non terminées" rang={4} />
        </Tuiles>
      </section>
      <div className="ea-graphiques">
        <section className="an-bloc">
          <header className="an-bloc-tete"><h2>Profondeur des décalages</h2><span>recul de la fin, en mois de calendrier</span></header>
          <Barres libelle="Activités décalées par profondeur" categories={["< 1 mois", "1 à 3 mois", "3 à 6 mois", "> 6 mois"]} series={[{ nom: "Activités décalées", valeurs: [profondeur.moinsUnMois, profondeur.unATroisMois, profondeur.troisASixMois, profondeur.plusSixMois], couleur: 2 }]} unite="activités" hauteur={240} essai="profondeur" />
        </section>
        <section className="an-bloc">
          <header className="an-bloc-tete"><h2>Par branche du WBS</h2><span>{touchees.length ? `${touchees.length} branche${touchees.length > 1 ? "s" : ""} touchée${touchees.length > 1 ? "s" : ""} sur ${branches.length}` : "aucune branche touchée"}</span></header>
          <Barres couchees libelle="Activités décalées par branche du WBS" categories={branches.map((b) => b.nom)} series={[{ nom: "Activités suivies", valeurs: branches.map((b) => b.taches), couleur: 1 }, { nom: "Décalées", valeurs: branches.map((b) => b.decalees), couleur: 2 }]} unite="activités" essai="branches" />
        </section>
      </div>
      {blocEvolution}
      <section className="an-bloc ea-decalees">
        <header className="an-bloc-tete"><h2>Activités décalées</h2><span>{decalees.length ? "une ligne ouvre la fiche de l'activité" : "aucune fin n'a reculé"}</span></header>
        {decalees.length > 0 && <Grille libelle="Activités décalées" lignes={decalees} colonnes={COLONNES} cle={(l) => l.cle} onLigne={(l) => actions.ouvrirTache(l.cle)} choisie={session.tache} triInitial={{ colonne: "retard", sens: "desc" }} hauteur={Math.min(420, 84 + decalees.length * 34)} exportCsv="Activités décalées" />}
      </section>
    </div>
  );
}

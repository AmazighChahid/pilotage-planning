// Évolution des décalages d'un couple de versions au suivant (ML-22 à ML-24, courbes du classeur KPI) : classes en courbes, profondeur en barres groupées par couple, tâches décalées des branches les plus touchées en courbes ; calculée sur les couples consécutifs de l'étude, comme l'historique.
import { Vide } from "../../../ui";
import { Barres, Courbe } from "../communs";
import type { DecalagesCouple } from "../resultats";

/** Six séries au plus par graphique : les six derniers couples, les six branches les plus touchées. */
const SERIES = 6;
const PROFONDEURS: { cle: "moinsUnMois" | "unATroisMois" | "troisASixMois" | "plusSixMois"; libelle: string }[] = [
  { cle: "moinsUnMois", libelle: "< 1 mois" },
  { cle: "unATroisMois", libelle: "1 à 3 mois" },
  { cle: "troisASixMois", libelle: "3 à 6 mois" },
  { cle: "plusSixMois", libelle: "> 6 mois" },
];

export function EvolutionDecalages({ couples }: { couples: DecalagesCouple[] }) {
  if (couples.length < 2) {
    return <Vide compact illustration="widgets" titre="L'évolution se trace dès deux couples de versions" texte="Chaque couple de versions consécutives de l'étude y ajoute un point : ajoutez la version du mois suivant." />;
  }
  const periodes = couples.map((c) => c.periode);
  const derniers = couples.slice(-SERIES);
  // Branches par nombre total de tâches décalées sur tous les couples ; une branche absente d'un couple y compte zéro.
  const totaux = new Map<string, number>();
  for (const c of couples) for (const b of c.decalages.branches) totaux.set(b.nom, (totaux.get(b.nom) ?? 0) + b.decalees);
  const touchees = [...totaux].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, SERIES).map(([nom]) => nom);
  return (
    <div className="ea-evolution" data-essai="evolution-decalages" data-couples={couples.length}>
      <section className="an-bloc">
        <header className="an-bloc-tete"><h2>Classes</h2><span>activités non terminées, par couple de versions</span></header>
        <Courbe libelle="Évolution des classes de décalage" categories={periodes} unite="activités" hauteur={220} essai="evolution-classes" series={[
          { nom: "Sans décalage", valeurs: couples.map((c) => c.decalages.classes.sansDecalage), couleur: 3 },
          { nom: "Avancées", valeurs: couples.map((c) => c.decalages.classes.avancees), couleur: 6 },
          { nom: "Décalées", valeurs: couples.map((c) => c.decalages.classes.decalees), couleur: 2 },
          { nom: "Nouvelles", valeurs: couples.map((c) => c.decalages.classes.nouvelles), couleur: 5 },
        ]} />
      </section>
      <section className="an-bloc">
        <header className="an-bloc-tete"><h2>Profondeur</h2><span>{`activités décalées, ${derniers.length} derniers couples`}</span></header>
        <Barres libelle="Évolution de la profondeur des décalages" categories={PROFONDEURS.map((p) => p.libelle)} unite="activités" hauteur={220} essai="evolution-profondeur" series={derniers.map((c) => ({ nom: c.periode, valeurs: PROFONDEURS.map((p) => c.decalages.profondeur[p.cle]) }))} />
      </section>
      <section className="an-bloc">
        <header className="an-bloc-tete"><h2>Branches du WBS</h2><span>{touchees.length ? "activités décalées des branches les plus touchées" : "aucune branche touchée"}</span></header>
        {touchees.length > 0 && <Courbe libelle="Évolution des activités décalées par branche du WBS" categories={periodes} unite="activités" hauteur={220} essai="evolution-branches" series={touchees.map((nom) => ({ nom, valeurs: couples.map((c) => c.decalages.branches.find((b) => b.nom === nom)?.decalees ?? 0) }))} />}
      </section>
    </div>
  );
}

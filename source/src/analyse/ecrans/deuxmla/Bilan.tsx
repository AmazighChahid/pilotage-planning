// Bilan d'une séance 2MLA (A58, A62, A68) : taux d'adhérence et de robustesse avec leur fraction, « non » sans cause et réponses à renseigner signalés, tâches nouvelles écartées comptées, « non » par cause et par criticité ; re-prévisions à reporter dans le planning.
import { useMemo } from "react";
import { datePlanning, pluriel } from "../../../ecrans/communs";
import { Icone, Tendance } from "../../../ui";
import { bilanSeance, reprevisions, type Reprevision } from "../../calcul";
import type { Seance2MLA } from "../../types";
import { useActions, useSession } from "../../etat";
import { Barres, Grille, Tuile, Tuiles, type ColonneGrille } from "../communs";
import { nonSansCause, type FiltreRevue } from "./Revue";
import { CRITICITES, libelleCause, texteTaux } from "./textes";
import { XerDelta } from "./XerDelta";
import { Anterieures } from "./Anterieures";

const pct = (taux: number | null): number | null => (taux === null ? null : Math.round(taux * 1000) / 10);

export function Bilan({ seance, onFiltrer }: { seance: Seance2MLA; onFiltrer: (filtre: FiltreRevue) => void }) {
  const causes = useSession().etude?.causes ?? [];
  const b = useMemo(() => bilanSeance(seance), [seance]);
  const aRenseigner = b.adherence.aRenseigner + b.robustesse.aRenseigner;
  // Une tâche des deux périodes peut porter deux « non » : la tuile compte les « non », le filtre de la revue montre les lignes.
  const lignesSansCause = seance.lignes.filter(nonSansCause).length;
  return (
    <div className="dm-bilan" data-essai="bilan">
      <Tuiles>
        <Tuile rang={0} libelle="Taux d'adhérence" valeur={pct(b.adherence.taux)} decimales={1} unite="%" ton="accent" detail={`${texteTaux(b.adherence)} · ${b.adherence.na} N/A sur ${b.adherence.taches}`} essai="taux-adherence" />
        <Tuile rang={1} libelle="Taux de robustesse" valeur={pct(b.robustesse.taux)} decimales={1} unite="%" ton="accent" detail={`${texteTaux(b.robustesse)} · ${b.robustesse.na} N/A sur ${b.robustesse.taches}`} essai="taux-robustesse" />
        <Tuile rang={2} libelle="« Non » sans cause" valeur={b.sansCause} ton={b.sansCause ? "defavorable" : "favorable"} detail={b.sansCause ? `sur ${lignesSansCause} ligne${lignesSansCause > 1 ? "s" : ""} ; ils comptent, la cause reste à donner` : "chaque « non » a sa cause"} onClick={b.sansCause ? () => onFiltrer("sansCause") : undefined} essai="sans-cause" />
        <Tuile rang={3} libelle="Réponses à renseigner" valeur={aRenseigner} ton={aRenseigner ? "avertissement" : "favorable"} detail={`${b.adherence.aRenseigner} en adhérence, ${b.robustesse.aRenseigner} en robustesse`} onClick={aRenseigner ? () => onFiltrer("aRenseigner") : undefined} essai="a-renseigner" />
      </Tuiles>
      <p className="dm-definitions"><Icone nom="info" taille={14} />Taux = « oui » / (activités de la période − « N/A ») ; une réponse à renseigner reste au dénominateur, tout « non » compte, avec ou sans cause (R-taux-2mla).</p>
      <p className="dm-definitions" data-essai="nouvelles-ecartees" data-valeur={b.nouvelles}><Icone nom="ligneAjoutee" taille={14} />{b.nouvelles ? `${pluriel(b.nouvelles, "activité nouvelle", "activités nouvelles")}, absente${b.nouvelles > 1 ? "s" : ""} de la version précédente, écartée${b.nouvelles > 1 ? "s" : ""} des taux, des causes et des criticités, même avec une réponse saisie (R-nouvelle-2mla).` : "Aucune activité nouvelle : toutes les activités de la revue comptent (R-nouvelle-2mla)."}</p>
      <div className="dm-graphiques">
        <section className="an-bloc">
          <header className="an-bloc-tete"><h2>« Non » par cause</h2><span>{b.causes.length ? pluriel(b.causes.reduce((n, c) => n + c.occurrence, 0), "occurrence") : "aucune cause donnée"}</span></header>
          {b.causes.length ? <Barres couchees libelle="« Non » par cause" categories={b.causes.map((c) => libelleCause(c.cause, causes))} series={[{ nom: "Adhérence", valeurs: b.causes.map((c) => c.adherence), couleur: 1 }, { nom: "Robustesse", valeurs: b.causes.map((c) => c.robustesse), couleur: 2 }]} unite="« non »" essai="non-par-cause" /> : <p className="ch-rien">Les « non » qui portent une cause s'additionnent ici, par cause.</p>}
        </section>
        <section className="an-bloc">
          <header className="an-bloc-tete"><h2>« Non » par criticité</h2></header>
          <Barres libelle="« Non » par criticité" categories={b.criticites.map((c) => (c.criticite ? CRITICITES[c.criticite].libelle : "Sans criticité"))} series={[{ nom: "Adhérence", valeurs: b.criticites.map((c) => c.adherence), couleur: 1 }, { nom: "Robustesse", valeurs: b.criticites.map((c) => c.robustesse), couleur: 2 }]} hauteur={220} essai="non-par-criticite" />
        </section>
      </div>
    </div>
  );
}

function Ecart({ n }: { n: number | null }) {
  if (n === null || n === 0) return null;
  return <Tendance sens={n > 0 ? "plusTard" : "plusTot"} lecture={n > 0 ? "defavorable" : "favorable"} valeur={`${n > 0 ? "+" : ""}${n} j`} />;
}

const COLONNES_REPREVISIONS: ColonneGrille<Reprevision>[] = [
  { id: "cle", titre: "ID activité", largeur: 88, valeur: (r) => r.cle },
  { id: "wbs", titre: "Nom WBS", largeur: 160, valeur: (r) => r.wbs },
  { id: "nom", titre: "Nom de l'activité", largeur: 240, souple: true, valeur: (r) => r.nom },
  { id: "debut", titre: "Début planning", largeur: 110, valeur: (r) => r.debut, texte: (r) => datePlanning(r.debut) },
  { id: "reprevisionDebut", titre: "Début re-prévu", largeur: 116, valeur: (r) => r.reprevisionDebut, texte: (r) => (r.reprevisionDebut === null ? "" : datePlanning(r.reprevisionDebut)) },
  { id: "ecartDebut", titre: "Écart début", largeur: 96, alignement: "droite", valeur: (r) => r.ecartDebut, rendu: (r) => <Ecart n={r.ecartDebut} /> },
  { id: "fin", titre: "Fin planning", largeur: 110, valeur: (r) => r.fin, texte: (r) => datePlanning(r.fin) },
  { id: "reprevisionFin", titre: "Fin re-prévue", largeur: 116, valeur: (r) => r.reprevisionFin, texte: (r) => (r.reprevisionFin === null ? "" : datePlanning(r.reprevisionFin)) },
  { id: "ecartFin", titre: "Écart fin", largeur: 96, alignement: "droite", valeur: (r) => r.ecartFin, rendu: (r) => <Ecart n={r.ecartFin} /> },
];

/** A62 : re-prévisions qui diffèrent du planning, à y reporter. */
export function Reprevisions({ seance }: { seance: Seance2MLA }) {
  const actions = useActions();
  const { tache } = useSession();
  const liste = useMemo(() => reprevisions(seance), [seance]);
  return (
    <div className="dm-plein" data-essai="reprevisions">
      <XerDelta seance={seance} />
      <Anterieures seance={seance} />
      <Grille libelle="Re-prévisions à reporter dans le planning" lignes={liste} colonnes={COLONNES_REPREVISIONS} cle={(r) => r.cle} onLigne={(r) => actions.ouvrirTache(r.cle)} choisie={tache} exportCsv="Re-prévisions 2MLA" essai="grille-reprevisions"
        vide={<p className="ch-rien">Aucune re-prévision ne diffère du planning revu. Elles se saisissent dans la revue (colonnes Re-prév. début et fin).</p>} />
    </div>
  );
}

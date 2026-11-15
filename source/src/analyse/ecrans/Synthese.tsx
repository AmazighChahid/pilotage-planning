// Écran Synthèse (A11 à A15) : score de qualité et sa classe, six compteurs et les jalons glissés (chacun ouvre les Écarts filtrés), statuts des indicateurs avec tendance (chacun ouvre son indicateur dans Qualité), historique de l'étude, points non mesurés ; états d'une version seule, d'une étude sans version, de dates d'état manquantes.
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { pluriel } from "../../ecrans/communs";
import { apparition, Bouton, Icone, type NomIcone } from "../../ui";
import { analyser, cleCompteur, jours, nonMesures, type Compteurs, type Tendance } from "../calcul";
import { useActions, useCommandesEcran, useSession } from "../etat";
import { EcranVide, Page, Statut, Tuile, Tuiles } from "./communs";
import { useComparaison, useQualite, useSuivi } from "./resultats";
import { CarteScore } from "./synthese/CarteScore";
import { Historique } from "./synthese/Historique";
import { StatutsIndicateurs } from "./synthese/StatutsIndicateurs";
import "./synthese/synthese.css";

/** Bandeau d'un état de l'étude : ce qui manque, ce qu'il retire à la synthèse, et où le corriger. */
function Bandeau({ ton, icone, children, action }: { ton: "info" | "avertissement"; icone: NomIcone; children: ReactNode; action?: ReactNode }) {
  return (
    <motion.div className={`sy-bandeau ${ton}`} variants={apparition} initial="cache" animate="visible" data-essai="bandeau">
      <Icone nom={icone} taille={16} />
      <p>{children}</p>
      {action}
    </motion.div>
  );
}

/** Écart d'un compteur au couple précédent, en clair. */
const depuis = (tendance: Tendance | undefined): string | undefined => (tendance && tendance.sens !== null ? `${tendance.sens === "stable" ? "stable" : tendance.texte} depuis le couple précédent` : undefined);

export function Synthese() {
  const { etude, m, m1 } = useSession();
  const actions = useActions();
  const qualite = useQualite();
  const comparaison = useComparaison();
  const suivi = useSuivi();
  useCommandesEcran(qualite ? [
    { id: "qualite", libelle: "Ouvrir le premier indicateur hors seuil", cles: "qualité alerte vigilance", icone: "indicateur", executer: () => actions.aller("qualite", qualite.indicateurs.find((i) => i.horsSeuil)?.cle) },
    ...(comparaison ? [{ id: "glissees", libelle: "Voir les activités glissées", detail: pluriel(comparaison.compteurs.glissees, "activité"), cles: "écarts retard", icone: "plusTard" as const, executer: () => actions.aller("ecarts", "glissee") }] : []),
    { id: "rapport", libelle: "Préparer le rapport A4", cles: "pdf imprimer", icone: "fichier", executer: () => actions.aller("rapport") },
  ] : []);

  if (!etude || !m || !qualite || !suivi) return <Page titre="Synthèse" essai="synthese"><EcranVide besoin="m" illustration="widgets" titre="Aucune synthèse" texte="La synthèse se calcule dès qu'une version M est choisie." /></Page>;
  const { score, indicateurs } = qualite;
  const t = suivi.tendances;
  const c: Compteurs | null = comparaison?.compteurs ?? null;
  const aller = (demande: string) => actions.aller("ecarts", demande);
  const jalons = indicateurs.find((i) => i.cle === "retardJalons");
  const absents = nonMesures(indicateurs);
  const sansDate = [m.dateEtat === null ? `M (« ${m.libelle} »)` : null, m1 && m1.dateEtat === null ? `M-1 (« ${m1.libelle} »)` : null].filter(Boolean);
  // Planning M (GA-49) : toutes ses tâches, ses jalons, ses indicateurs hors seuil.
  const tachesM = analyser(m.planning).taches;
  const horsSeuil = indicateurs.filter((i) => i.horsSeuil);
  const enAlerte = horsSeuil.filter((i) => i.statut === "alerte").length;
  const planning = [
    <Tuile key="taches" libelle="Activités du planning" valeur={tachesM.length} detail={`${tachesM.filter((tache) => tache.recap).length} récapitulatives comprises`} icone="tableau" rang={0} essai="planning-taches" />,
    <Tuile key="jalons" libelle="Jalons" valeur={tachesM.filter((tache) => tache.jalon && !tache.recap).length} detail={`dans ${m.libelle}`} icone="drapeau" rang={1} essai="planning-jalons" />,
    <Tuile key="alertes" libelle="Alertes" valeur={horsSeuil.length} detail={horsSeuil.length ? `indicateurs hors seuil, dont ${enAlerte} en alerte` : "tous les indicateurs mesurés dans leur seuil"} ton={enAlerte ? "defavorable" : horsSeuil.length ? "avertissement" : "favorable"} icone="avertissement" onClick={() => actions.aller("qualite", horsSeuil[0]?.cle)} rang={2} essai="planning-alertes" />,
  ];
  const consecutif = suivi.lignes.some((l) => l.m === suivi.courante.m && l.m1 === suivi.courante.m1);
  return (
    <Page titre="Synthèse" sousTitre={m1 ? `${m.libelle} comparé à ${m1.libelle}${suivi.courante.periode ? ` · ${suivi.courante.periode}` : ""}` : `${m.libelle}, sans version de comparaison`} essai="synthese">
      <div className="sy-page">
        {!m1 && <Bandeau ton="info" icone="comparer" action={<Bouton variante="secondaire" taille="petit" icone="versions" onClick={() => actions.aller("plannings")}>Ajouter la version précédente</Bouton>}>Une seule version : la structure de M est mesurée, la comparaison est absente. Compteurs, exécution, évolution et tendance attendent une version M-1.</Bandeau>}
        {sansDate.length > 0 && <Bandeau ton="avertissement" icone="calendrier" action={<Bouton variante="secondaire" taille="petit" icone="calendrier" onClick={() => actions.aller("plannings")}>Corriger la date d'état</Bouton>}>{`Date d'état manquante pour ${sansDate.join(" et ")} : dates invalides, démarrages manquants et indicateurs d'exécution ne sont pas mesurés, et la version n'entre pas dans l'historique.`}</Bandeau>}

        <div className="sy-tete">
          <CarteScore score={score} indicateurs={indicateurs} tendance={t["score"]} />
          <div className="sy-compteurs" data-essai="compteurs">
            {c ? (
              <Tuiles>
                {planning}
                <Tuile libelle="Activités M-1" valeur={c.tachesM1} detail={depuis(t[cleCompteur("tachesM1")]) ?? m1?.libelle} icone="versions" onClick={() => aller("tout")} rang={3} essai="compteur-tachesM1" />
                <Tuile libelle="Activités M" valeur={c.tachesM} detail={depuis(t[cleCompteur("tachesM")]) ?? m.libelle} icone="versions" onClick={() => aller("tout")} rang={4} essai="compteur-tachesM" />
                <Tuile libelle="Nouvelles" valeur={c.nouvelles} detail={depuis(t[cleCompteur("nouvelles")]) ?? "absentes de M-1"} ton={c.nouvelles ? "favorable" : "discret"} onClick={() => aller("nouvelle")} rang={5} essai="compteur-nouvelles" />
                <Tuile libelle="Supprimées" valeur={c.supprimees} detail={depuis(t[cleCompteur("supprimees")]) ?? "absentes de M"} ton={c.supprimees ? "defavorable" : "discret"} onClick={() => aller("supprimee")} rang={6} essai="compteur-supprimees" />
                <Tuile libelle="Glissées" valeur={c.glissees} detail={depuis(t[cleCompteur("glissees")]) ?? "fin reculée au-delà du seuil"} ton={c.glissees ? "avertissement" : "discret"} onClick={() => aller("glissee")} rang={7} essai="compteur-glissees" />
                <Tuile libelle="Avancées" valeur={c.avancees} detail={depuis(t[cleCompteur("avancees")]) ?? "fin avancée au-delà du seuil"} ton={c.avancees ? "info" : "discret"} onClick={() => aller("avancee")} rang={8} essai="compteur-avancees" />
                <Tuile libelle="Jalons glissés" valeur={c.jalonsGlisses} unite={`/ ${c.jalons}`} detail={c.jalonsGlisses && jalons?.m ? `retard moyen ${jours(jalons.m.valeur, 1)} ouvrés` : "aucun jalon n'a reculé"} ton={jalons && jalons.statut !== "nonMesure" ? (jalons.statut === "conforme" ? "favorable" : jalons.statut === "vigilance" ? "avertissement" : "defavorable") : "discret"} onClick={() => aller("jalons")} rang={9} essai="compteur-jalons" />
              </Tuiles>
            ) : (
              <Tuiles>
                {planning}
                <Tuile libelle="Activités M" valeur={tachesM.filter((tache) => !tache.recap).length} detail={`${m.libelle}, activités non récapitulatives`} icone="versions" rang={3} essai="compteur-tachesM" />
                {["Activités M-1", "Nouvelles", "Supprimées", "Glissées", "Avancées", "Jalons glissés"].map((libelle, i) => <Tuile key={libelle} libelle={libelle} valeur={null} detail="comparaison absente" rang={i + 4} />)}
              </Tuiles>
            )}
          </div>
        </div>

        <div className="sy-colonnes">
          <section className="an-bloc">
            <header className="an-bloc-tete"><h2>Statuts des indicateurs</h2><span>valeur de M, seuil des paramètres, tendance contre le couple précédent ; une ligne ouvre l'indicateur</span></header>
            <StatutsIndicateurs indicateurs={indicateurs} tendances={t} />
          </section>
          <div className="sy-cote">
            <section className="an-bloc">
              <header className="an-bloc-tete"><h2>Points non mesurés</h2><span>sans statut ni pénalité</span></header>
              {absents.length ? (
                <ul className="sy-non-mesures" data-essai="non-mesures">
                  {absents.map((i) => (
                    <li key={i.cle} data-cle={i.cle}>
                      <Statut etat="nonMesure" compact />
                      <button type="button" className="an-lien" onClick={() => actions.aller("qualite", i.cle)}>{i.libelle}</button>
                      <span>{i.motif}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="sy-note">Tous les indicateurs sont mesurés.</p>}
            </section>
            <section className="an-bloc">
              <header className="an-bloc-tete"><h2>Historique</h2><span>{`${pluriel(suivi.lignes.length, "couple")} de versions consécutives${consecutif || !m1 ? "" : " ; le couple analysé n'est pas consécutif, sa ligne n'y figure pas"}`}</span></header>
              <Historique lignes={suivi.lignes} courante={suivi.courante} indicateurs={indicateurs} versions={etude.versions} />
            </section>
          </div>
        </div>
      </div>
    </Page>
  );
}

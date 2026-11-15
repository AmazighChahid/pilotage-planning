// Écran 2MLA (A52 à A63, A68 à A70, A72) : séances de l'étude (créer, ouvrir, supprimer avec annulation) ; pour la séance ouverte, versions comparées, revue éditable sur place avec l'évolution des tâches depuis la version précédente, les dates précédentes au survol, les colonnes ajoutées choisies pour l'étude, bilan, fiche synthèse, re-prévisions à reporter, fichier de préparation et sa relecture ; pour l'étude, Pareto des causes et suivi des taux, liste des causes. Toute modification passe par la session (annulable) ; une séance dont le planning ou la séance précédente a changé se recalcule sans perdre ses saisies.
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useMemo, useState } from "react";
import { datePlanning, pluriel } from "../../ecrans/communs";
import { apparition, Bouton, BoutonIcone, cascade, Fenetre, Icone, Onglets, useDire, Vide } from "../../ui";
import { bilanSeance, colonnesDisponibles, valeursColonnes, type ColonneRevue, type SaisieRevue } from "../calcul";
import { useActions, useSession } from "../etat";
import { choisirColonnes2mla, colonnes2mla, creerSeance, evolutionDe, prochainIdSeance, recalculerSeance, saisirLigne, seanceAJour, supprimerSeance, versionDe, versionsManquantes, type DefinitionSeance } from "../modele";
import type { Seance2MLA } from "../types";
import { EcranVide, Page } from "./communs";
import { Bilan, Reprevisions } from "./deuxmla/Bilan";
import "./deuxmla/deuxmla.css";
import { Fiche } from "./deuxmla/Fiche";
import { NouvelleSeance } from "./deuxmla/NouvelleSeance";
import { BoutonsPreparation } from "./deuxmla/Relecture";
import { Revue, type ColonnesAjoutees, type FiltreRevue } from "./deuxmla/Revue";
import { Causes, ParetoEtSuivi } from "./deuxmla/Suivi";
import { texteTaux, type VersionsSeance } from "./deuxmla/textes";

type Onglet = "revue" | "bilan" | "fiche" | "reprevisions" | "pareto" | "causes";
const ONGLETS_SEANCE: Onglet[] = ["revue", "bilan", "fiche", "reprevisions"];
const texteErreur = (e: unknown): string => (e instanceof Error ? e.message : String(e));

// Versions d'une séance en clair : la version revue et celle qui fonde les réponses proposées.
const texteVersions = (v: VersionsSeance): string => `planning revu : ${v.revue} · ${v.precedente === null ? "sans version précédente : aucune réponse proposée" : `comparé à : ${v.precedente}`}`;

/** Une séance dans la liste : date, fenêtre, versions comparées, taux. */
function CarteSeance({ seance, versions, ouverte, rang, onOuvrir, onSupprimer }: { seance: Seance2MLA; versions: VersionsSeance; ouverte: boolean; rang: number; onOuvrir: () => void; onSupprimer: () => void }) {
  const b = bilanSeance(seance);
  return (
    <motion.li layout variants={cascade} custom={rang} initial="cache" animate="visible" exit="sortie" className={`dm-seance${ouverte ? " ouverte" : ""}`} data-essai="seance" data-id={seance.id}>
      <button type="button" className="dm-seance-corps" onClick={onOuvrir} aria-current={ouverte || undefined}>
        <b className="chiffres">{datePlanning(seance.date)}</b>
        <small title={texteVersions(versions)} data-essai="seance-versions">{versions.precedente === null ? "Sans version précédente" : `Comparé à ${versions.precedente}`}</small>
        <small>{pluriel(seance.lignes.length, "activité")}{seance.perimetre ? ` · ${seance.fiche.perimetre}` : ""}</small>
        <span className="dm-seance-taux chiffres"><span title="Adhérence">A {texteTaux(b.adherence)}</span><span title="Robustesse">R {texteTaux(b.robustesse)}</span></span>
      </button>
      <BoutonIcone icone="supprimer" taille="petit" libelle={`Supprimer la séance du ${datePlanning(seance.date)}`} onClick={onSupprimer} data-essai="supprimer-seance" />
    </motion.li>
  );
}

export function DeuxMla() {
  const { etude, m, demande } = useSession();
  const actions = useActions();
  const dire = useDire();
  const [choisie, setChoisie] = useState<string | null>(demande);
  const [onglet, setOnglet] = useState<Onglet>("revue");
  const [filtre, setFiltre] = useState<FiltreRevue | undefined>(undefined);
  const [creation, setCreation] = useState(false);
  const seance = etude?.seances.find((s) => s.id === choisie) ?? etude?.seances.at(-1) ?? null;
  const id = seance?.id ?? null;
  const saisir = useCallback((cle: string, saisie: SaisieRevue) => {
    if (id) actions.modifier((e) => saisirLigne(e, id, cle, saisie));
  }, [actions, id]);
  const manquantes = etude && seance ? versionsManquantes(etude, seance) : [];
  // La séance suit-elle encore son planning, sa séance précédente et les paramètres ? Le calcul est refait à chaque changement de l'étude qui la touche.
  const aJour = useMemo(() => (etude && seance && !manquantes.length ? seanceAJour(etude, seance) : true), [etude?.versions, etude?.seances, etude?.parametres, seance]);
  // Évolution des tâches depuis la version précédente : la comparaison de l'écran Écarts, gardée tant que les deux versions et les paramètres restent les mêmes.
  const evolution = useMemo(() => (etude && seance && !manquantes.length ? evolutionDe(etude, seance) : null), [etude?.versions, etude?.parametres, seance]);
  // A70 : colonnes ajoutées de l'étude ; le choix passe par la session, annulable.
  const choisirColonnes = useCallback((colonnes: string[]) => {
    actions.modifier((e) => choisirColonnes2mla(e, colonnes));
    dire(colonnes.length ? `Colonnes ajoutées à la revue : ${colonnes.length}.` : "Plus aucune colonne ajoutée à la revue.", { ton: "info", action: { libelle: "Annuler", executer: actions.annuler } });
  }, [actions, dire]);
  const planningRevu = etude && seance && !manquantes.length ? versionDe(etude, seance.version).planning : null;
  const ajoutees = useMemo<ColonnesAjoutees>(() => {
    const ids = etude ? colonnes2mla(etude) : [];
    const disponibles = planningRevu ? colonnesDisponibles(planningRevu) : [];
    // Une colonne choisie que la version revue n'offre pas garde son identifiant pour titre ; ses cellules restent vides.
    const colonnes = ids.map((id): ColonneRevue => disponibles.find((c) => c.id === id) ?? { id, libelle: id, type: "texte" });
    return { colonnes, valeurs: planningRevu ? valeursColonnes(planningRevu, ids) : new Map(), disponibles, onChoisir: choisirColonnes };
  }, [planningRevu, etude?.colonnes2mla, choisirColonnes]);

  if (!etude || !m) return <Page titre="2MLA" essai="2mla"><EcranVide besoin="m" titre="" texte="" /></Page>;

  const creer = (d: DefinitionSeance) => {
    const nouvel = prochainIdSeance(etude);
    try {
      actions.modifier((e) => creerSeance(e, d, nouvel));
    } catch (e) {
      dire(`Séance impossible à créer : ${texteErreur(e)}`, { ton: "erreur", duree: null });
      return;
    }
    setCreation(false);
    setChoisie(nouvel);
    setOnglet("revue");
    dire(`Séance du ${datePlanning(d.date)} créée.`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  const supprimer = (s: Seance2MLA) => {
    actions.modifier((e) => supprimerSeance(e, s.id));
    dire(`Séance du ${datePlanning(s.date)} supprimée, avec ses ${pluriel(s.lignes.length, "ligne")}.`, { ton: "info", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  const recalculer = () => {
    if (!seance) return;
    actions.modifier((e) => recalculerSeance(e, seance.id));
    dire("Séance recalculée ; les saisies sont gardées.", { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  const filtrer = (f: FiltreRevue) => {
    setFiltre(f);
    setOnglet("revue");
  };
  // Libellé d'une version de la séance ; une version qui a quitté l'étude garde son identifiant.
  const libelle = (version: string): string => etude.versions.find((v) => v.id === version)?.libelle ?? version;
  const versionsDe = (s: Seance2MLA): VersionsSeance => ({ revue: libelle(s.version), precedente: s.versionPrecedente === null ? null : libelle(s.versionPrecedente) });
  const ongletMontre = !seance && ONGLETS_SEANCE.includes(onglet) ? "pareto" : onglet;
  // Les versions comparées viennent tôt dans le sous-titre : il est coupé quand la fenêtre est étroite.
  const sousTitre = seance ? `Séance du ${datePlanning(seance.date)} · ${texteVersions(versionsDe(seance))} · période précédente du ${datePlanning(seance.precedente)} au ${datePlanning(seance.date)} · 2 mois à venir jusqu'au ${datePlanning(seance.horizon)}` : "Aucune séance : créez la première";
  const contenu = () => {
    if (ongletMontre === "pareto") return <ParetoEtSuivi />;
    if (ongletMontre === "causes") return <Causes />;
    if (!seance) return null;
    if (ongletMontre === "revue") return <Revue key={`${seance.id}:${filtre ?? ""}`} lignes={seance.lignes} causes={etude.causes} onSaisir={saisir} filtreInitial={filtre} versions={versionsDe(seance)} evolution={evolution} ajoutees={ajoutees} />;
    if (ongletMontre === "bilan") return <Bilan seance={seance} onFiltrer={filtrer} />;
    if (ongletMontre === "fiche") return <Fiche key={seance.id} seance={seance} />;
    return <Reprevisions seance={seance} />;
  };

  return (
    <Page titre="2MLA" sousTitre={sousTitre} essai="2mla" pleine actions={<>{seance && <BoutonsPreparation seance={seance} />}<Bouton variante="principal" icone="plus" onClick={() => setCreation(true)} data-essai="nouvelle-seance-ouvrir">Nouvelle séance</Bouton></>}>
      <div className="dm-ecran">
        <aside className="dm-seances" aria-label="Séances">
          <h2>Séances <em className="chiffres">{etude.seances.length}</em></h2>
          <ul>
            <AnimatePresence initial={false}>
              {[...etude.seances].reverse().map((s, i) => <CarteSeance key={s.id} seance={s} versions={versionsDe(s)} rang={i} ouverte={s.id === id} onOuvrir={() => setChoisie(s.id)} onSupprimer={() => supprimer(s)} />)}
            </AnimatePresence>
          </ul>
          {etude.seances.length === 0 && <p className="dm-seances-vide">La première séance part de la réunion − 15 jours ; les suivantes, de la séance d'avant.</p>}
        </aside>
        <div className="dm-principal">
          {seance && (!aJour || manquantes.length > 0) && (
            <motion.div className="dm-alerte" variants={apparition} initial="cache" animate="visible" data-essai="seance-en-retard">
              <Icone nom="avertissement" taille={16} />
              {manquantes.length ? <span>La version {manquantes.join(", ")} de cette séance a quitté l'étude : la séance ne peut plus se recalculer ; ses saisies restent lisibles.</span> : <span>Le planning revu, la séance précédente ou les paramètres ont changé depuis le calcul de cette séance.</span>}
              {!manquantes.length && <Bouton variante="secondaire" taille="petit" icone="actualiser" onClick={recalculer} data-essai="recalculer-seance">Recalculer, saisies gardées</Bouton>}
            </motion.div>
          )}
          <div className="an-onglets">
            <Onglets libelle="Vues 2MLA" valeur={ongletMontre} onChange={(o) => { setFiltre(undefined); setOnglet(o as Onglet); }} onglets={[
              ...(seance ? [
                { id: "revue", libelle: "Revue", icone: "tableau" as const, compte: seance.lignes.length },
                { id: "bilan", libelle: "Bilan", icone: "graphiqueBarres" as const },
                { id: "fiche", libelle: "Fiche synthèse", icone: "fichier" as const },
                { id: "reprevisions", libelle: "Re-prévisions", icone: "calendrier" as const },
              ] : []),
              { id: "pareto", libelle: "Pareto et suivi", icone: "courbe" },
              { id: "causes", libelle: "Causes", icone: "lignes", compte: etude.causes.length },
            ]} />
          </div>
          {!seance && ongletMontre !== "causes" && etude.seances.length === 0 ? (
            <div className="pg-vide"><Vide illustration="commentaire" titre="Aucune séance 2MLA" texte="Une séance revoit les activités de la période précédente et des deux mois à venir : adhérence, robustesse, causes, re-prévisions." action={<Bouton variante="principal" icone="plus" onClick={() => setCreation(true)} data-essai="premiere-seance">Créer la première séance</Bouton>} /></div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={`${ongletMontre}:${id}`} className="dm-contenu" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai={`onglet-${ongletMontre}`}>{contenu()}</motion.div>
            </AnimatePresence>
          )}
        </div>
      </div>
      <Fenetre ouverte={creation} onFermer={() => setCreation(false)} titre="Nouvelle séance 2MLA" description="La fenêtre de revue et les versions comparées ; tout se change ensuite sans perdre les saisies." largeur={720}>
        {creation && <NouvelleSeance etude={etude} onCreer={creer} onAnnuler={() => setCreation(false)} />}
      </Fenetre>
      {seance && <span hidden data-essai="seance-ouverte" data-id={seance.id} />}
    </Page>
  );
}

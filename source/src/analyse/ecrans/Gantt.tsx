// Écran Gantt (A38 à A51) branché sur l'étude : cible de l'étude (choisie ici par recherche, ou à l'écran Chemins), son chemin dans M et ses dates dans M-1, provisions, Gantt gardés et cibles de la série gardés dans l'étude ; toute modification passe par la session de l'étude, donc s'annule.
import { useMemo } from "react";
import { useDire, Vide } from "../../ui";
import { analyser, chemin, depuisChemin, type TacheDuChemin } from "../calcul";
import { useActions, useCommandesEcran, useResultat, useSession } from "../etat";
import { ajouterCibles, choisirCible, garderGantts, marquerProvisions, renommerGantt, retirerCible, supprimerGantts } from "../modele";
import type { Etude, GanttGarde, Parametres, VersionPlanning } from "../types";
import { ChoixTache } from "./chemins/ChoixTache";
import { EcranVide, Page } from "./communs";
// Le dossier se nomme comme ce fichier à la casse près : son index est désigné en entier.
import { EcranGantt, type CibleGantt } from "./gantt/index";

export function Gantt() {
  const { m } = useSession();
  if (!m) return <Page titre="Gantt" essai="gantt"><EcranVide besoin="m" titre="" texte="" /></Page>;
  return <GanttEtude m={m} />;
}

/** Chemin d'une cible prêt pour le Gantt ; `trouvee` faux : la cible n'est pas dans M ; `erreur` : le chemin ne se dessine pas, avec sa cause. */
interface CheminDuGantt { trouvee: boolean; taches: TacheDuChemin[]; erreur: string | null }

function cheminDuGantt(m: VersionPlanning, m1: VersionPlanning | null, cible: string, parametres: Parametres): CheminDuGantt {
  const c = chemin(m.planning, cible, parametres);
  if (!c.trouvee) return { trouvee: false, taches: [], erreur: null };
  try {
    return { trouvee: true, taches: depuisChemin(c, m1?.planning ?? null), erreur: null };
  } catch (e) {
    return { trouvee: true, taches: [], erreur: e instanceof Error ? e.message : String(e) };
  }
}

// Date de référence d'une version : sa date d'état, à défaut le jour de son ajout à l'étude.
const versionGantt = (v: VersionPlanning) => ({ planning: v.planning, date: v.dateEtat ?? v.ajoutee });

function GanttEtude({ m }: { m: VersionPlanning }) {
  const session = useSession();
  const actions = useActions();
  const dire = useDire();
  const etude = session.etude as Etude;
  const { m1 } = session;
  const index = analyser(m.planning).index;
  const nomDe = (cle: string): string => index.get(cle)?.nom ?? `${cle} (absente de M)`;

  const principal = useResultat("gantt:chemin-cible", (c) => (c.m && etude.cible ? cheminDuGantt(c.m, c.m1, etude.cible, c.parametres) : null), [etude.cible]);
  // Chemins des autres cibles (série, fusion), calculés à la demande et gardés tant que M, M-1 et les paramètres ne changent pas.
  const cheminDe = useMemo(() => {
    const connus = new Map<string, TacheDuChemin[]>();
    return (cle: string): TacheDuChemin[] => {
      const connu = connus.get(cle);
      if (connu) return connu;
      const c = cheminDuGantt(m, m1, cle, etude.parametres);
      if (c.erreur) throw new Error(c.erreur);
      connus.set(cle, c.taches);
      return c.taches;
    };
  }, [m, m1, etude.parametres]);

  const versionM = useMemo(() => versionGantt(m), [m]);
  const versionM1 = useMemo(() => (m1 ? versionGantt(m1) : null), [m1]);
  const cible = useMemo<CibleGantt | null>(() => (etude.cible ? { cle: etude.cible, nom: nomDe(etude.cible) } : null), [etude.cible, index]);
  const cibles = useMemo<CibleGantt[]>(() => etude.cibles.map((cle) => ({ cle, nom: nomDe(cle) })), [etude.cibles, index]);
  // Cibles proposées : les tâches non récapitulatives de M, cherchées par n° ou par nom, trente propositions au plus (une liste de 15 000 options gelait chaque frappe).
  const cherchables = useMemo(() => ({ ...m.planning, taches: analyser(m.planning).taches.filter((t) => !t.recap).map((t) => t.source) }), [m]);

  /** Garde des Gantt dans l'étude ; un message « Garder » cliqué après avoir changé d'étude ne touche pas à la nouvelle. */
  const garder = (gantts: GanttGarde[]) => {
    const ouverte = actions.etudeCourante();
    if (ouverte?.id !== etude.id) {
      dire(`Gantt non gardé : l'étude « ${etude.titre} » n'est plus ouverte.`, { ton: "erreur" });
      return;
    }
    actions.modifier((e) => garderGantts(e, gantts));
  };

  const prendre = (cle: string) => {
    if (cle === etude.cible) return;
    actions.modifier((e) => choisirCible(e, cle));
    dire(`Cible de l'étude : « ${nomDe(cle)} ».`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
  };

  const recherche = (
    <div className="an-gt-cible" data-essai="gantt-cible">
      <ChoixTache planning={cherchables} libelle="Cible du Gantt" placeholder={cible ? `Cible : ${cible.cle} · ${cible.nom}` : "Chercher une activité par son n° ou son nom"} onChoix={prendre} essai="gantt-choix-cible" />
    </div>
  );
  const sousTitre = `${m.libelle}${m1 ? ` · vision M-1 : ${m1.libelle}` : " · sans version M-1"}`;
  // États vides : pas de cible, cible absente de M ; les Gantt gardés restent ouvrables depuis « Gardés ».
  const vide = !etude.cible
    ? { titre: "Aucune cible choisie", texte: "Chercher l'activité cible ci-dessus, ou la choisir dans l'écran Chemins : le Gantt de son chemin se dessine ici, une ligne par phase. Les Gantt gardés restent ouvrables depuis « Gardés »." }
    : principal && !principal.trouvee
      ? { titre: "La cible n'est pas dans la version M", texte: `L'activité n° ${etude.cible} est absente de « ${m.libelle} » : choisir une autre cible ci-dessus, ou une autre version M dans la barre du haut. Les Gantt gardés restent ouvrables depuis « Gardés ».` }
      : undefined;

  return (
    <Page titre="Gantt" sousTitre={sousTitre} actions={recherche} pleine essai="gantt">
      {principal?.erreur ? (
        <div className="pg-vide" data-essai="gantt-erreur"><Vide illustration="recherche" titre="Le chemin de la cible ne se dessine pas" texte={principal.erreur} /></div>
      ) : (
        <EcranGantt
          cible={cible}
          taches={principal?.taches ?? []}
          m={versionM}
          m1={versionM1}
          provisions={etude.provisions}
          onProvisions={(cles) => actions.modifier((e) => marquerProvisions(e, cles))}
          gardes={etude.gantts}
          onGarder={garder}
          onSupprimer={(ids) => actions.modifier((e) => supprimerGantts(e, ids))}
          onRenommer={(id, nom) => actions.modifier((e) => renommerGantt(e, id, nom))}
          cibles={cibles}
          onAjouterCibles={(cles) => actions.modifier((e) => ajouterCibles(e, cles))}
          onRetirerCible={(cle) => actions.modifier((e) => retirerCible(e, cle))}
          cheminDe={cheminDe}
          vide={vide}
          useCommandes={useCommandesEcran}
        />
      )}
    </Page>
  );
}

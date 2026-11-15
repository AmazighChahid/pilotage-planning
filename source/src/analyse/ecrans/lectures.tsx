// Lectures des plannings reçus (A03, A05, A09) : chaque fichier s'ouvre, se lit puis se contrôle, étape par étape ; lu sans réserve, il entre dans l'étude (avec de quoi annuler) ; un tableau attend la vérification de ses colonnes, un XER à plusieurs projets le choix du projet, un fichier identique une confirmation, un fichier du nom d'une version le choix de la remplacer ou de s'ajouter (SA-47) ; la durée de chaque lecture et le nombre de tâches lues se disent (SA-39) ; un fichier refusé garde sa cause.
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { lireEntree, type ApercuTableau } from "../../ecrans/assistant/lecture";
import { texteErreur } from "../../ecrans/communs";
import { lirePlanning, projetsDuXer, type ProjetXer } from "../../lecture";
import type { CorrespondanceTableau, PlanningLu } from "../../types";
import { formaterNombre, useDire } from "../../ui";
import { useActions } from "../etat";
import { octetsDe, type Recu } from "../fichiers";
import { ajouterVersion, controlerLecture, journaliser, modifierProjet, remplacerVersion, renommerEtude, TITRE_NOUVELLE_ETUDE, type Controles } from "../modele";

export interface Lecture {
  id: string;
  nom: string;
  /** « attente » : lu, mais il attend une décision (colonnes d'un tableau à vérifier, projet d'un XER à choisir, fichier identique à confirmer, version de même nom à remplacer ou non). */
  etape: "ouverture" | "lecture" | "controles" | "attente" | "refuse";
  octets: Uint8Array | null;
  planning: PlanningLu | null;
  /** Cause du refus, en clair. */
  erreur: string | null;
  /** Feuilles d'un tableau Excel ou CSV, avec leurs premières lignes ; null pour les autres formats. */
  tableau: ApercuTableau | null;
  correspondance: CorrespondanceTableau | null;
  /** Projets d'un XER qui en exporte plusieurs ; null sinon. */
  projets: ProjetXer[] | null;
  /** Identifiant du projet lu dans ce XER. */
  projetXer: string | null;
  controles: Controles | null;
  /** Durée de la dernière lecture, en millisecondes ; null avant qu'elle finisse. */
  millisecondes: number | null;
  /** Date de dernière modification du fichier reçu (File.lastModified) ; null si le navigateur ne la donne pas. */
  fichierModifie: number | null;
}

/** Ce qu'une relecture change : la correspondance des colonnes d'un tableau, ou le projet d'un XER. */
export interface Reglage { correspondance?: CorrespondanceTableau; projetXer?: string }

export interface Lectures {
  liste: Lecture[];
  /** Lit les fichiers l'un après l'autre : chaque version entrée sert au contrôle de la suivante. */
  lire(recus: Recu[]): void;
  /** Colonnes corrigées, ou autre projet choisi : le fichier se relit aussitôt. */
  relire(id: string, reglage: Reglage): void;
  /** Fait entrer dans l'étude un planning en attente, comme nouvelle version. */
  ajouter(id: string): void;
  /** SA-47 : le planning en attente remplace la version de même nom (`controles.homonyme`). */
  remplacer(id: string): void;
  retirer(id: string): void;
  vider(): void;
}

const ContexteLectures = createContext<Lectures | null>(null);

export function useLectures(): Lectures {
  const lectures = useContext(ContexteLectures);
  if (!lectures) throw new Error("useLectures est appelé hors de <FournisseurLectures>.");
  return lectures;
}

/** Part faite d'une lecture, pour sa barre d'avancement, et le nom de l'étape. */
export const ETAPES: Record<"ouverture" | "lecture" | "controles", { part: number; libelle: string }> = {
  ouverture: { part: 0.1, libelle: "Ouverture du fichier" },
  lecture: { part: 0.45, libelle: "Lecture des activités et des liens" },
  controles: { part: 0.9, libelle: "Contrôles de lecture" },
};

/** Durée d'une lecture ou d'un calcul, en clair. */
export const ecrireDuree = (ms: number): string => (ms < 1000 ? formaterNombre(ms, { unite: "ms" }) : formaterNombre(ms / 1000, { decimales: 1, unite: "s" }));

// Laisse l'affichage montrer l'étape avant une lecture qui occupe le fil.
const peindre = () => new Promise<void>((suite) => requestAnimationFrame(() => setTimeout(suite, 0)));

type Lu = Pick<Lecture, "planning" | "erreur" | "tableau" | "correspondance" | "projets" | "projetXer">;

/** Lit un fichier : un XER par le projet choisi (le premier à défaut), tout autre format comme l'assistant de Master plan ; un refus garde son message. */
async function lireFichier(nom: string, octets: Uint8Array, reglage: Reglage): Promise<Lu> {
  if (!/\.xer$/i.test(nom)) {
    const lu = await lireEntree(nom, octets, reglage.correspondance ?? null);
    return { planning: lu.planning, erreur: lu.erreur, tableau: lu.tableau, correspondance: lu.correspondance, projets: null, projetXer: null };
  }
  const fichier = { nom, octets };
  try {
    const projets = projetsDuXer(fichier);
    const projetXer = reglage.projetXer ?? projets[0]?.id ?? null;
    const planning = await lirePlanning(fichier, undefined, projets.length > 1 && projetXer !== null ? { projetXer } : undefined);
    return { planning, erreur: null, tableau: null, correspondance: null, projets: projets.length > 1 ? projets : null, projetXer };
  } catch (e) {
    return { planning: null, erreur: texteErreur(e), tableau: null, correspondance: null, projets: null, projetXer: null };
  }
}

export function FournisseurLectures({ children }: { children: ReactNode }) {
  const actions = useActions();
  const dire = useDire();
  const [liste, setListe] = useState<Lecture[]>([]);
  const courante = useRef(liste);
  const suivant = useRef(0);
  // Les lectures se suivent : la file garde la dernière lancée.
  const file = useRef<Promise<void>>(Promise.resolve());

  const lectures = useMemo<Omit<Lectures, "liste">>(() => {
    const poser = (maj: (liste: Lecture[]) => Lecture[]) => {
      courante.current = maj(courante.current);
      setListe(courante.current);
    };
    const modifier = (id: string, maj: Partial<Lecture>) => poser((l) => l.map((x) => (x.id === id ? { ...x, ...maj } : x)));
    const retirer = (id: string) => poser((l) => l.filter((x) => x.id !== id));

    /** Fait entrer le planning dans l'étude ; le premier lui donne son titre et le nom du projet. */
    const integrer = (id: string, planning: PlanningLu, millisecondes: number | null, fichierModifie: number | null) => {
      actions.modifier((e) => {
        const premiere = e.versions.length === 0 && planning.titre !== "";
        const nommee = premiere && e.titre === TITRE_NOUVELLE_ETUDE ? renommerEtude(e, planning.titre) : e;
        return ajouterVersion(premiere && !e.projet.nom ? modifierProjet(nommee, { nom: planning.titre }) : nommee, planning, Date.now(), fichierModifie);
      });
      const version = actions.etudeCourante()?.versions.at(-1);
      dire(`Version « ${version?.libelle ?? planning.fichier} » ajoutée : ${formaterNombre(planning.taches.length)} activités lues dans « ${planning.fichier} »${millisecondes === null ? "" : ` en ${ecrireDuree(millisecondes)}`}.`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
      retirer(id);
    };

    /** Le planning remplace la version de même nom : identifiant, libellé et rôle gardés. */
    const remplacer = (id: string, planning: PlanningLu, cible: string, fichierModifie: number | null) => {
      const libelle = actions.etudeCourante()?.versions.find((v) => v.id === cible)?.libelle ?? planning.fichier;
      actions.modifier((e) => remplacerVersion(e, cible, planning, fichierModifie));
      dire(`Version « ${libelle} » remplacée par la relecture de « ${planning.fichier} » : ${formaterNombre(planning.taches.length)} activités.`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
      retirer(id);
    };

    /** Lit puis contrôle : le fichier est refusé, mis en attente (tableau à vérifier, projet à choisir, fichier identique) ou entre dans l'étude ; la durée de la lecture va au journal. */
    const lireEtControler = async (id: string, nom: string, octets: Uint8Array, reglage: Reglage, fichierModifie: number | null) => {
      modifier(id, { etape: "lecture", erreur: null });
      await peindre();
      const depart = performance.now();
      const lu = await lireFichier(nom, octets, reglage);
      const millisecondes = Math.round(performance.now() - depart);
      // Lecture retirée entre-temps (étude fermée, fichier écarté) : son planning n'entre nulle part.
      if (!courante.current.some((x) => x.id === id)) return;
      if (!lu.planning) return modifier(id, { ...lu, etape: "refuse", controles: null, millisecondes });
      const planning = lu.planning;
      modifier(id, { ...lu, etape: "controles", millisecondes });
      await peindre();
      actions.consigner((e) => journaliser(e, { quand: Date.now(), phase: `Lecture de « ${nom} »`, millisecondes, lignes: planning.taches.length }));
      const controles = controlerLecture(planning, actions.etudeCourante());
      if (controles.refus) return modifier(id, { etape: "refuse", erreur: controles.refus, controles });
      if (lu.tableau || lu.projets || controles.confirmation || controles.homonyme) return modifier(id, { etape: "attente", controles });
      integrer(id, planning, millisecondes, fichierModifie);
    };

    const refuser = (id: string) => (e: unknown) => modifier(id, { etape: "refuse", erreur: texteErreur(e) });

    return {
      lire: (recus) => {
        const neuves = recus.map((recu): [Recu, Lecture] => [recu, { id: `l${++suivant.current}`, nom: recu.nom, etape: "ouverture", octets: null, planning: null, erreur: null, tableau: null, correspondance: null, projets: null, projetXer: null, controles: null, millisecondes: null, fichierModifie: recu.fichier.lastModified || null }]);
        poser((l) => [...l, ...neuves.map(([, lecture]) => lecture)]);
        for (const [recu, lecture] of neuves) {
          file.current = file.current.then(async () => {
            const octets = await octetsDe(recu);
            modifier(lecture.id, { octets });
            await lireEtControler(lecture.id, recu.nom, octets, {}, lecture.fichierModifie);
          }).catch(refuser(lecture.id));
        }
      },
      relire: (id, reglage) => {
        const lecture = courante.current.find((x) => x.id === id);
        if (!lecture?.octets) return;
        const octets = lecture.octets;
        const complet: Reglage = { correspondance: lecture.correspondance ?? undefined, projetXer: lecture.projetXer ?? undefined, ...reglage };
        file.current = file.current.then(() => lireEtControler(id, lecture.nom, octets, complet, lecture.fichierModifie)).catch(refuser(id));
      },
      ajouter: (id) => {
        const lecture = courante.current.find((x) => x.id === id);
        if (lecture?.planning) integrer(id, lecture.planning, lecture.millisecondes, lecture.fichierModifie);
      },
      remplacer: (id) => {
        const lecture = courante.current.find((x) => x.id === id);
        if (lecture?.planning && lecture.controles?.homonyme) remplacer(id, lecture.planning, lecture.controles.homonyme, lecture.fichierModifie);
      },
      retirer,
      vider: () => poser(() => []),
    };
  }, []);

  const valeur = useMemo<Lectures>(() => ({ ...lectures, liste }), [lectures, liste]);
  return <ContexteLectures.Provider value={valeur}>{children}</ContexteLectures.Provider>;
}

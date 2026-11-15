// Fournisseur de la session de l'étude : état unique, pile d'annulation bornée à 100, versions M et M-1 résolues, cache des résultats dérivés partagé entre écrans, commandes des écrans pour la palette.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { transitionDeVue } from "../../ui";
import { journaliser } from "../modele";
import type { Etude } from "../types";
import type { Actions, CommandeEcran, ContexteCalcul, Ecran, Session } from "./contrat";
import { annuler, consigner, modifier, PILE_VIDE, retablir, type Pile } from "./pile";
import { resultat, type CacheResultats } from "./resultats";

/** Écrans dans l'ordre du rail : le sens d'une transition de vue s'en déduit. */
export const ORDRE_ECRANS: Ecran[] = ["accueil", "plannings", "synthese", "qualite", "ecarts", "chemins", "gantt", "2mla", "rapport", "parametres"];

/** État gardé par le fournisseur : la session sans ses dérivés, plus l'historique. */
type Interne = Pile & Pick<Session, "ecran" | "demande" | "fichier" | "enregistrement" | "tache" | "palette">;

const DEPART: Interne = { ...PILE_VIDE, ecran: "accueil", demande: null, fichier: null, enregistrement: "propre", tache: null, palette: false };

const ContexteSession = createContext<Session | null>(null);
const ContexteActions = createContext<Actions | null>(null);
const ContexteResultats = createContext<CacheResultats | null>(null);
/** Commandes déclarées par les écrans affichés, une entrée par composant déclarant ; la palette les lit à son ouverture. */
const ContexteCommandes = createContext<Map<symbol, CommandeEcran[]> | null>(null);

const exiger = <T,>(valeur: T | null, crochet: string): T => {
  if (valeur === null) throw new Error(`${crochet} est appelé hors de <FournisseurEtude>.`);
  return valeur;
};

/** `etude` : étude ouverte dès le montage (bancs d'essai), sur l'écran `ecran`. */
export function FournisseurEtude({ children, etude, ecran = "plannings" }: { children: ReactNode; etude?: Etude; ecran?: Ecran }) {
  const [etat, setEtat] = useState<Interne>(() => (etude ? { ...DEPART, etude, ecran, enregistrement: "modifie" } : DEPART));
  // Les traitements asynchrones lisent l'état le plus récent : la référence est mise à jour avant React.
  const courant = useRef(etat);
  const cache = useRef<CacheResultats>(new Map());
  const commandes = useRef(new Map<symbol, CommandeEcran[]>());

  const actions = useMemo<Actions>(() => {
    const poser = (maj: (e: Interne) => Interne) => {
      courant.current = maj(courant.current);
      setEtat(courant.current);
    };
    // Changement d'écran : l'état est à jour aussitôt pour le code qui suit, l'affichage le rejoint dans la transition de vue.
    const glisser = (maj: (e: Interne) => Interne) => {
      const avant = courant.current.ecran;
      courant.current = maj(courant.current);
      const sens = ORDRE_ECRANS.indexOf(courant.current.ecran) >= ORDRE_ECRANS.indexOf(avant) ? "avant" : "arriere";
      void transitionDeVue(() => setEtat(courant.current), sens);
    };
    const modifie = (e: Interne, apres: Interne): Interne => (apres === e ? e : { ...apres, enregistrement: e.enregistrement === "enCours" ? "enCours" : "modifie" });
    return {
      modifier: (maj, geste) => poser((e) => modifie(e, modifier(e, maj, geste))),
      consigner: (maj) => poser((e) => consigner(e, maj)),
      annuler: () => poser((e) => modifie(e, annuler(e))),
      retablir: () => poser((e) => modifie(e, retablir(e))),
      aller: (ecran, demande) => {
        const e = courant.current;
        if (e.ecran === ecran && e.demande === (demande ?? null)) return;
        if (e.ecran === ecran) poser((x) => ({ ...x, demande: demande ?? null }));
        else glisser((x) => ({ ...x, ecran, demande: demande ?? null }));
      },
      ouvrirEtude: (ouverte, fichier, ecran = "plannings") => {
        cache.current.clear();
        glisser(() => ({ ...DEPART, etude: ouverte, fichier, ecran, enregistrement: fichier ? "propre" : "modifie" }));
      },
      fermerEtude: () => {
        cache.current.clear();
        glisser(() => DEPART);
      },
      marquerEnregistre: (fichier) => poser((e) => ({ ...e, fichier, enregistrement: "propre" })),
      marquerEnCours: (enCours) => poser((e) => ({ ...e, enregistrement: enCours ? "enCours" : e.enregistrement === "enCours" ? "modifie" : e.enregistrement })),
      ouvrirTache: (tache) => poser((e) => (e.tache === tache ? e : { ...e, tache })),
      ouvrirPalette: (palette) => poser((e) => ({ ...e, palette })),
      etudeCourante: () => courant.current.etude,
    };
  }, []);

  const { etude: ouverte } = etat;
  const m = useMemo(() => ouverte?.versions.find((v) => v.id === ouverte.m) ?? null, [ouverte?.versions, ouverte?.m]);
  const m1 = useMemo(() => ouverte?.versions.find((v) => v.id === ouverte.m1) ?? null, [ouverte?.versions, ouverte?.m1]);
  const session = useMemo<Session>(() => ({ ecran: etat.ecran, demande: etat.demande, etude: etat.etude, m, m1, fichier: etat.fichier, enregistrement: etat.enregistrement, peutAnnuler: etat.passe.length > 0, peutRetablir: etat.futur.length > 0, tache: etat.tache, palette: etat.palette }), [etat, m, m1]);

  return (
    <ContexteActions.Provider value={actions}>
      <ContexteResultats.Provider value={cache.current}>
        <ContexteCommandes.Provider value={commandes.current}>
          <ContexteSession.Provider value={session}>{children}</ContexteSession.Provider>
        </ContexteCommandes.Provider>
      </ContexteResultats.Provider>
    </ContexteActions.Provider>
  );
}

export const useSession = (): Session => exiger(useContext(ContexteSession), "useSession");
export const useActions = (): Actions => exiger(useContext(ContexteActions), "useActions");

/**
 * Résultat dérivé de l'étude, partagé entre écrans : `calcul` n'est refait que si M, M-1, les paramètres ou `dependances` changent ; tous les écrans qui demandent la même clé lisent le même résultat.
 * Une clé désigne un calcul : ce qu'il lit d'autre dans l'étude (cible, provisions…) se passe dans `dependances`. La durée de chaque calcul va au journal de l'étude.
 *
 *   const comparaison = useResultat("comparaison", ({ m, m1, parametres }) => (m && m1 ? comparer(m.planning, m1.planning, parametres) : null));
 *   const trace = useResultat("chemin", ({ m, parametres }) => (m && cible ? chemin(m.planning, cible, parametres) : null), [cible]);
 */
export function useResultat<T>(cle: string, calcul: (contexte: ContexteCalcul) => T, dependances: readonly unknown[] = []): T {
  const { etude, m, m1 } = useSession();
  const actions = useActions();
  const cache = exiger(useContext(ContexteResultats), "useResultat");
  if (!etude) throw new Error(`useResultat(« ${cle} ») est appelé sans étude ouverte.`);
  const valeur = resultat(cache, cle, { etude, m, m1, parametres: etude.parametres }, calcul, dependances);
  // Durée du calcul portée au journal après l'affichage, une fois par calcul, quel que soit le nombre d'écrans qui le lisent.
  useEffect(() => {
    const entree = cache.get(cle);
    if (!entree || entree.duree === null) return;
    const millisecondes = Math.round(entree.duree);
    entree.duree = null;
    actions.consigner((e) => journaliser(e, { quand: Date.now(), phase: `Analyse : ${cle}`, millisecondes, lignes: entree.m?.planning.taches.length ?? null }));
  });
  return valeur;
}

/**
 * Commandes de l'écran dans la palette (Ctrl+K), sous « Sur cet écran », tant que le composant est monté ; la liste est relue à chaque affichage.
 *
 *   useCommandesEcran([{ id: "exporter", libelle: "Exporter le registre en CSV", icone: "telecharger", executer: exporter }]);
 */
export function useCommandesEcran(commandes: CommandeEcran[]): void {
  const registre = exiger(useContext(ContexteCommandes), "useCommandesEcran");
  const [jeton] = useState(() => Symbol("commandes"));
  useEffect(() => {
    registre.set(jeton, commandes);
  });
  useEffect(() => () => {
    registre.delete(jeton);
  }, [registre, jeton]);
}

/** Commandes déclarées par les écrans affichés : lues par la palette. */
export const useCommandesDeclarees = (): CommandeEcran[] => [...exiger(useContext(ContexteCommandes), "useCommandesDeclarees").values()].flat();

// Fournisseur de la session : état unique, pile d'annulation bornée à 100, vue et scène dérivées du document.
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { mettreEnPage } from "../miseEnPage";
import { calculerVue } from "../moteur";
import type { DocumentMP, Scene, Vue } from "../types";
import { SELECTION_VIDE, type Actions, type Session } from "./contrat";
import { mesureCanevas } from "./mesure";

const PILE = 100;

/** État gardé par le fournisseur : la session sans ses dérivés, plus l'historique. */
type Interne = Omit<Session, "vue" | "scene" | "peutAnnuler" | "peutRetablir"> & { passe: DocumentMP[]; futur: DocumentMP[]; geste: string | null };

const DEPART: Interne = { ecran: "accueil", doc: null, selection: SELECTION_VIDE, affectation: "tiers", sourceAffectation: null, panneau: null, onglet: null, pose: null, zoom: "ajuste", fichier: null, enregistrement: "propre", palette: false, attente: null, passe: [], futur: [], geste: null };

const ContexteSession = createContext<Session | null>(null);
const ContexteActions = createContext<Actions | null>(null);

const exiger = <T,>(valeur: T | null, crochet: string): T => {
  if (valeur === null) throw new Error(`${crochet} est appelé hors de <FournisseurSession>.`);
  return valeur;
};

export function FournisseurSession({ children, depart }: { children: ReactNode; depart?: Partial<Session> }) {
  const [etat, setEtat] = useState<Interne>(() => ({ ...DEPART, ...depart }));
  // Les traitements asynchrones lisent l'état le plus récent : la référence est mise à jour avant React.
  const courant = useRef(etat);

  const actions = useMemo<Actions>(() => {
    const poser = (maj: (e: Interne) => Interne) => {
      courant.current = maj(courant.current);
      setEtat(courant.current);
    };
    return {
      modifier: (maj, geste) => poser((e) => {
        if (!e.doc) return e;
        const apres = maj(e.doc);
        if (apres === e.doc) return e;
        // Un geste continu ne fait qu'un pas : la version d'avant le geste reste seule dans la pile.
        const memeGeste = geste !== undefined && geste === e.geste;
        return { ...e, doc: { ...apres, modifie: Date.now() }, passe: memeGeste ? e.passe : [...e.passe, e.doc].slice(-PILE), futur: [], geste: geste ?? null, enregistrement: e.enregistrement === "enCours" ? "enCours" : "modifie" };
      }),
      annuler: () => poser((e) => (e.doc && e.passe.length ? { ...e, doc: e.passe[e.passe.length - 1], passe: e.passe.slice(0, -1), futur: [e.doc, ...e.futur], geste: null, enregistrement: "modifie" } : e)),
      retablir: () => poser((e) => (e.doc && e.futur.length ? { ...e, doc: e.futur[0], futur: e.futur.slice(1), passe: [...e.passe, e.doc], geste: null, enregistrement: "modifie" } : e)),
      choisir: (selection) => poser((e) => ({ ...e, selection, geste: null })),
      aller: (ecran) => poser((e) => ({ ...e, ecran })),
      ouvrirDocument: (doc, fichier) => poser((e) => ({ ...e, doc, fichier, ecran: "editeur", passe: [], futur: [], geste: null, selection: SELECTION_VIDE, panneau: null, pose: null, attente: null, enregistrement: fichier ? "propre" : "modifie" })),
      fermerDocument: () => poser((e) => ({ ...e, doc: null, fichier: null, ecran: "accueil", passe: [], futur: [], geste: null, selection: SELECTION_VIDE, panneau: null, pose: null, attente: null, enregistrement: "propre" })),
      marquerEnregistre: (fichier) => poser((e) => ({ ...e, fichier, enregistrement: "propre" })),
      marquerEnCours: (enCours) => poser((e) => ({ ...e, enregistrement: enCours ? "enCours" : e.enregistrement === "enCours" ? "modifie" : e.enregistrement })),
      reglerAffectation: (affectation, source) => poser((e) => ({ ...e, affectation, sourceAffectation: source === undefined ? e.sourceAffectation : source })),
      ouvrirPanneau: (panneau, onglet) => poser((e) => ({ ...e, panneau, onglet: onglet ?? null })),
      poser: (pose) => poser((e) => ({ ...e, pose })),
      zoomer: (zoom) => poser((e) => ({ ...e, zoom })),
      ouvrirPalette: (palette) => poser((e) => ({ ...e, palette })),
      attendre: (attente) => poser((e) => ({ ...e, attente })),
    };
  }, []);

  const vue = useMemo<Vue | null>(() => (etat.doc ? calculerVue(etat.doc) : null), [etat.doc]);
  const scene = useMemo<Scene | null>(() => (etat.doc && vue ? mettreEnPage(etat.doc, vue, mesureCanevas) : null), [etat.doc, vue]);
  const session = useMemo<Session>(() => ({ ecran: etat.ecran, doc: etat.doc, vue, scene, selection: etat.selection, affectation: etat.affectation, sourceAffectation: etat.sourceAffectation, panneau: etat.panneau, onglet: etat.onglet, pose: etat.pose, zoom: etat.zoom, fichier: etat.fichier, enregistrement: etat.enregistrement, peutAnnuler: etat.passe.length > 0, peutRetablir: etat.futur.length > 0, palette: etat.palette, attente: etat.attente }), [etat, vue, scene]);

  return (
    <ContexteActions.Provider value={actions}>
      <ContexteSession.Provider value={session}>{children}</ContexteSession.Provider>
    </ContexteActions.Provider>
  );
}

export const useSession = (): Session => exiger(useContext(ContexteSession), "useSession");
export const useActions = (): Actions => exiger(useContext(ContexteActions), "useActions");

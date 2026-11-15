// Parcours des fichiers autour de la session : ouvrir, enregistrer (fenêtre du système ou téléchargement), brouillon gardé 800 ms après chaque modification, récents, reprise, exemple, mise à jour demandée.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useActions, useSession } from "../etat";
import { documentExemple } from "../exemple";
import { anonymiser } from "../exports";
import { choisirDocument, choisirEmplacement, depuisFichier, ecrireDocument, ecrirePoignee, ecrireRecents, effacerBrouillon, estAbandon, estDocument, fenetreSysteme, garderBrouillon, lireBrouillon, lireBrouillons, lireDocument, lirePoignee, lireRecents, nomDeFichier, noterRecent, octetsDe, retirerRecent, telecharger, type Brouillon, type Recent, type Recu } from "../fichiers";
import type { DocumentMP } from "../types";
import { transitionDeVue, useDire, useRaccourci } from "../ui";
import { texteErreur } from "./communs";

/** Fichier du document ouvert : son nom et sa poignée, gardés même quand la session ne le marque pas enregistré (reprise d'un brouillon). */
interface Lien { id: string; nom: string | null; poignee: FileSystemFileHandle | null }

export interface Parcours {
  /** Documents récents ; null pendant la lecture de la mémoire. */
  recents: Recent[] | null;
  /** Dernier document modifié et non enregistré, autre que celui ouvert. */
  reprise: Brouillon | null;
  /** Plannings reçus pour l'assistant de création. */
  depart: Recu[];
  /** Nom du fichier du document ouvert, s'il en a un. */
  nomFichier: string | null;
  /** Plannings de la mise à jour demandée ; null : fenêtre fermée. */
  miseAJour: Recu[] | null;
  /** Plannings à ajouter dans la fenêtre « Plannings du document » ; null : fenêtre fermée. */
  plannings: Recu[] | null;
  /** Un document s'ouvre dans l'éditeur ; des plannings ouvrent l'assistant, ou la mise à jour quand un document est ouvert. */
  recevoir(recus: Recu[]): void;
  nouveau(recus?: Recu[]): void;
  ouvrir(): void;
  essayerExemple(): void;
  reprendre(): Promise<void>;
  /** Rouvre un document récent ; rend vrai s'il est ouvert. */
  rouvrir(id: string): Promise<boolean>;
  retirer(id: string): void;
  /** Ouvre le document créé par l'assistant. */
  creer(doc: DocumentMP): void;
  enregistrer(sous?: boolean): Promise<void>;
  copieAnonymisee(): Promise<void>;
  telechargerDocument(): void;
  fermer(): void;
  demanderMiseAJour(recus?: Recu[]): void;
  fermerMiseAJour(): void;
  demanderPlannings(recus?: Recu[]): void;
  fermerPlannings(): void;
}

const ContexteParcours = createContext<Parcours | null>(null);

export function useParcours(): Parcours {
  const parcours = useContext(ContexteParcours);
  if (!parcours) throw new Error("useParcours est appelé hors de <FournisseurParcours>.");
  return parcours;
}

const entreeRecente = (doc: DocumentMP, lien: Lien | null): Recent => ({ id: doc.id, titre: doc.titre, fichier: lien?.id === doc.id ? lien.nom : null, date: Date.now(), sources: doc.sources.length, poignee: lien?.id === doc.id ? lien.poignee : null });

export function FournisseurParcours({ children }: { children: ReactNode }) {
  const session = useSession();
  const actions = useActions();
  const dire = useDire();
  const [recents, setRecents] = useState<Recent[] | null>(null);
  const [reprise, setReprise] = useState<Brouillon | null>(null);
  const [depart, setDepart] = useState<Recu[]>([]);
  const [lien, setLien] = useState<Lien | null>(null);
  const [miseAJour, setMiseAJour] = useState<Recu[] | null>(null);
  const [plannings, setPlannings] = useState<Recu[] | null>(null);
  // Les traitements asynchrones lisent l'état le plus récent.
  const courant = useRef({ session, lien, recents, plannings });
  courant.current = { session, lien, recents, plannings };
  // Document tel qu'ouvert : le brouillon ne se garde qu'après une modification.
  const ouvert = useRef<DocumentMP | null>(null);
  // Fichier et état d'enregistrement du document affiché, gardés après sa fermeture pour son dernier brouillon.
  const etatDoc = useRef<{ id: string; fichier: string | null; propre: boolean } | null>(null);
  if (session.doc) etatDoc.current = { id: session.doc.id, fichier: session.fichier ?? (lien?.id === session.doc.id ? lien.nom : null), propre: session.enregistrement === "propre" };
  // Dernière garde de brouillon lancée : la reprise de l'accueil l'attend.
  const gardes = useRef<Promise<void>>(Promise.resolve());
  const champOuvrir = useRef<HTMLInputElement>(null);

  const signaler = (quoi: string, e: unknown) => dire(`${quoi} : ${texteErreur(e)}`, { ton: "erreur" });

  // Récents lus au lancement ; la reprise relue à chaque retour à l'accueil.
  useEffect(() => {
    lireRecents().then(setRecents, (e: unknown) => { setRecents([]); signaler("Documents récents illisibles", e); });
  }, []);
  useEffect(() => {
    // Hors de l'accueil, la reprise s'oublie : au retour, elle ne montre jamais un brouillon dépassé.
    if (session.ecran !== "accueil") return setReprise(null);
    gardes.current.then(lireBrouillons).then((liste) => setReprise(liste.find((b) => !b.propre && b.doc.id !== session.doc?.id) ?? null), (e: unknown) => signaler("Brouillons illisibles", e));
  }, [session.ecran]);

  const majRecents = (maj: (liste: Recent[]) => { liste: Recent[]; sortis: string[] }) => {
    const { liste, sortis } = maj(courant.current.recents ?? []);
    setRecents(liste);
    ecrireRecents(liste).catch((e: unknown) => signaler("Documents récents non retenus", e));
    for (const id of sortis) effacerBrouillon(id).catch((e: unknown) => signaler("Brouillon non effacé", e));
  };
  const noter = (doc: DocumentMP, l: Lien | null) => majRecents((liste) => noterRecent(liste, entreeRecente(doc, l)));

  // Brouillon gardé 800 ms après chaque modification ; le nom du fichier et l'état d'enregistrement sont ceux du dernier affichage du document.
  useEffect(() => {
    const doc = session.doc;
    if (!doc || doc === ouvert.current) return;
    // Après la première modification, revenir au document d'origine (annuler) se garde aussi.
    ouvert.current = null;
    let fait = false;
    const garder = () => {
      fait = true;
      const e = etatDoc.current?.id === doc.id ? etatDoc.current : null;
      const l = courant.current.lien;
      gardes.current = garderBrouillon({ doc, fichier: e?.fichier ?? null, propre: e?.propre ?? false, garde: Date.now() }).then(() => noter(doc, l?.id === doc.id ? l : null), (err: unknown) => { signaler("Brouillon non gardé", err); });
    };
    const minuterie = setTimeout(garder, 800);
    return () => {
      clearTimeout(minuterie);
      // Le document quitté (fermé, ou remplacé par un autre) garde sa dernière modification sans attendre.
      if (!fait && courant.current.session.doc?.id !== doc.id) garder();
    };
  }, [session.doc]);

  // Avertissement à la fermeture de la page tant que le document n'est pas enregistré.
  useEffect(() => {
    if (!session.doc || session.enregistrement === "propre") return;
    const avertir = (evenement: BeforeUnloadEvent) => { evenement.preventDefault(); evenement.returnValue = ""; };
    window.addEventListener("beforeunload", avertir);
    return () => window.removeEventListener("beforeunload", avertir);
  }, [session.doc !== null, session.enregistrement]);

  /** Ouvre un document dans l'éditeur. `propre` : identique à son fichier ; `noterRecent` : il entre aussitôt dans les récents. */
  const ouvrirDoc = async (doc: DocumentMP, l: Lien | null, propre: boolean, noterRecent: boolean) => {
    const ancien = await lireBrouillon(doc.id).catch(() => null);
    ouvert.current = doc;
    setLien(l);
    setMiseAJour(null);
    setPlannings(null);
    await transitionDeVue(() => actions.ouvrirDocument(doc, propre ? l?.nom ?? null : null));
    if (noterRecent) noter(doc, l);
    // Un brouillon plus récent, non enregistré, n'est jamais écrasé : il est proposé.
    if (ancien && !ancien.propre && ancien.doc.modifie > doc.modifie) {
      dire(`«\u00a0${doc.titre}\u00a0» a des modifications plus récentes, non enregistrées, gardées dans le navigateur.`, { ton: "avertissement", duree: null, action: { libelle: "Les reprendre", executer: () => void ouvrirDoc(ancien.doc, l, false, false) } });
      return;
    }
    if (noterRecent) garderBrouillon({ doc, fichier: l?.nom ?? null, propre, garde: Date.now() }).catch((e: unknown) => signaler("Brouillon non gardé", e));
  };

  const ouvrirFichierDocument = async (recu: Recu) => {
    try {
      const doc = lireDocument(await octetsDe(recu));
      await ouvrirDoc(doc, { id: doc.id, nom: recu.nom, poignee: recu.poignee }, true, true);
    } catch (e) {
      signaler(`«\u00a0${recu.nom}\u00a0» non ouvert`, e);
    }
  };

  const nouveau = (recus: Recu[] = []) => {
    setDepart(recus);
    void transitionDeVue(() => actions.aller("assistant"));
  };

  const recevoir = (recus: Recu[]) => {
    const documents = recus.filter((r) => estDocument(r.nom));
    const plannings = recus.filter((r) => !estDocument(r.nom));
    if (documents.length) {
      if (documents.length > 1 || plannings.length) dire(`Un seul document s'ouvre à la fois : «\u00a0${documents[0].nom}\u00a0» est ouvert, le reste est laissé de côté.`, { ton: "info" });
      void ouvrirFichierDocument(documents[0]);
      return;
    }
    const { session: s } = courant.current;
    // Dans l'éditeur : la fenêtre des plannings du document les reçoit quand elle est ouverte, sinon la mise à jour.
    if (s.ecran === "editeur" && s.doc && courant.current.plannings !== null) setPlannings(plannings);
    else if (s.ecran === "editeur" && s.doc) setMiseAJour(plannings);
    else nouveau(plannings);
  };

  const ouvrir = () => {
    if (typeof window.showOpenFilePicker !== "function") {
      champOuvrir.current?.click();
      return;
    }
    choisirDocument().then(async (poignee) => ouvrirFichierDocument({ nom: poignee.name, fichier: await poignee.getFile(), poignee }), (e: unknown) => { if (!estAbandon(e)) signaler("Ouverture impossible", e); });
  };

  const rouvrir = async (id: string): Promise<boolean> => {
    const recent = courant.current.recents?.find((r) => r.id === id);
    if (!recent) return false;
    const brouillon = await lireBrouillon(id).catch(() => null);
    const l: Lien = { id, nom: recent.fichier, poignee: recent.poignee };
    if (recent.poignee) {
      try {
        const doc = lireDocument(await lirePoignee(recent.poignee));
        // Le brouillon l'emporte s'il porte des modifications plus récentes que le fichier.
        if (brouillon && !brouillon.propre && brouillon.doc.modifie > doc.modifie) {
          await ouvrirDoc(brouillon.doc, l, false, true);
          dire(`«\u00a0${recent.titre}\u00a0» rouvert avec ses modifications non enregistrées.`, { ton: "info" });
        } else await ouvrirDoc(doc, l, true, true);
        return true;
      } catch (e) {
        if (estAbandon(e) || !brouillon) {
          signaler(`«\u00a0${recent.fichier ?? recent.titre}\u00a0» non relu`, e);
          return false;
        }
        dire(`Fichier non relu (${texteErreur(e)}) : le dernier état gardé dans le navigateur est ouvert.`, { ton: "avertissement" });
      }
    }
    if (!brouillon) {
      signaler(`«\u00a0${recent.titre}\u00a0» non rouvert`, new Error("ni fichier ni brouillon dans la mémoire du navigateur"));
      return false;
    }
    await ouvrirDoc(brouillon.doc, l, brouillon.propre, true);
    return true;
  };

  const retirer = (id: string) => {
    const avant = courant.current.recents ?? [];
    const retire = avant.find((r) => r.id === id);
    majRecents((liste) => ({ liste: retirerRecent(liste, id), sortis: [] }));
    if (retire) dire(`«\u00a0${retire.titre}\u00a0» retiré des récents.`, { ton: "info", action: { libelle: "Annuler", executer: () => majRecents((liste) => noterRecent(liste, retire)) } });
  };

  const reprendre = async () => {
    if (!reprise) return;
    const recent = courant.current.recents?.find((r) => r.id === reprise.doc.id);
    await ouvrirDoc(reprise.doc, { id: reprise.doc.id, nom: reprise.fichier, poignee: recent?.poignee ?? null }, false, true);
  };

  const enregistrer = async (sous = false) => {
    const { session: s, lien: l } = courant.current;
    const doc = s.doc;
    if (!doc) return;
    const connu = l?.id === doc.id ? l : null;
    let nom = s.fichier ?? connu?.nom ?? nomDeFichier(doc.titre);
    let poignee = sous ? null : connu?.poignee ?? null;
    actions.marquerEnCours(true);
    try {
      const octets = ecrireDocument(doc);
      if (fenetreSysteme()) {
        poignee ??= await choisirEmplacement(sous ? nomDeFichier(doc.titre) : nom);
        await ecrirePoignee(poignee, octets);
        nom = poignee.name;
      } else telecharger(nom, octets);
      const nouveauLien = { id: doc.id, nom, poignee };
      setLien(nouveauLien);
      actions.marquerEnregistre(nom);
      noter(doc, nouveauLien);
      garderBrouillon({ doc, fichier: nom, propre: true, garde: Date.now() }).catch((e: unknown) => signaler("Brouillon non gardé", e));
      dire(poignee ? `«\u00a0${nom}\u00a0» enregistré.` : `«\u00a0${nom}\u00a0» enregistré dans les téléchargements.`, { ton: "succes" });
    } catch (e) {
      actions.marquerEnCours(false);
      if (!estAbandon(e)) signaler("Enregistrement refusé", e);
    }
  };

  const copieAnonymisee = async () => {
    const doc = courant.current.session.doc;
    if (!doc) return;
    const copie = { ...anonymiser(doc), id: crypto.randomUUID() };
    const nom = nomDeFichier(doc.titre, " (anonymisé)");
    try {
      const octets = ecrireDocument(copie);
      if (fenetreSysteme()) {
        const poignee = await choisirEmplacement(nom);
        await ecrirePoignee(poignee, octets);
        dire(`Copie anonymisée enregistrée : «\u00a0${poignee.name}\u00a0». Le document ouvert n'a pas changé.`, { ton: "succes" });
      } else {
        telecharger(nom, octets);
        dire(`Copie anonymisée enregistrée dans les téléchargements : «\u00a0${nom}\u00a0». Le document ouvert n'a pas changé.`, { ton: "succes" });
      }
    } catch (e) {
      if (!estAbandon(e)) signaler("Copie anonymisée non enregistrée", e);
    }
  };

  const parcours: Parcours = {
    recents,
    reprise,
    depart,
    nomFichier: session.fichier ?? (lien && lien.id === session.doc?.id ? lien.nom : null),
    miseAJour,
    plannings,
    recevoir,
    nouveau,
    ouvrir,
    essayerExemple: () => void ouvrirDoc(documentExemple(), null, false, false),
    reprendre,
    rouvrir,
    retirer,
    creer: (doc) => void ouvrirDoc(doc, null, false, true),
    enregistrer,
    copieAnonymisee,
    telechargerDocument: () => { const doc = courant.current.session.doc; if (doc) telecharger(nomDeFichier(doc.titre), ecrireDocument(doc)); },
    fermer: () => {
      setLien(null);
      setMiseAJour(null);
    setPlannings(null);
      void transitionDeVue(() => actions.fermerDocument(), "arriere");
    },
    demanderMiseAJour: (recus = []) => setMiseAJour(recus),
    fermerMiseAJour: () => setMiseAJour(null),
    demanderPlannings: (recus = []) => setPlannings(recus),
    fermerPlannings: () => setPlannings(null),
  };

  // Raccourcis du document : ouvrir partout, enregistrer quand un document est ouvert.
  useRaccourci("Ctrl+O", ouvrir, { dansLesChamps: true });
  useRaccourci("Ctrl+S", () => void enregistrer(), { dansLesChamps: true, actif: session.doc !== null });
  useRaccourci("Ctrl+Maj+S", () => void enregistrer(true), { dansLesChamps: true, actif: session.doc !== null });

  return (
    <ContexteParcours.Provider value={parcours}>
      {children}
      <input ref={champOuvrir} type="file" accept=".masterplan" hidden data-essai="champ-ouvrir" onChange={(evenement) => {
        const fichier = evenement.target.files?.[0];
        evenement.target.value = "";
        if (fichier) void ouvrirFichierDocument(depuisFichier(fichier));
      }} />
    </ContexteParcours.Provider>
  );
}

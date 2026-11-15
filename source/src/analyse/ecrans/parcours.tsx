// Parcours des fichiers autour de la session (A01, A02) : nouvelle étude par des plannings reçus, ouvrir, enregistrer (fenêtre du système ou téléchargement), brouillon gardé 800 ms après chaque modification, études récentes, reprise, exemple.
import { createContext, useContext, useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { texteErreur } from "../../ecrans/communs";
import { useDire, useRaccourci } from "../../ui";
import { useActions, useSession, type Ecran } from "../etat";
import { etudeExemple, etudeQuatreMois } from "../exemple";
import { choisirEmplacement, choisirEtude, depuisFichier, ecrireEtude, ecrirePoignee, ecrireRecents, effacerBrouillon, estAbandon, estEtude, EXTENSIONS_PLANNING, fenetreSysteme, garderBrouillon, lireApercu, lireBrouillon, lireBrouillons, lireEtude, lirePoignee, lireRecents, nomDeFichier, noterRecent, octetsDe, retirerRecent, telecharger, type ApercuBrouillon, type Recent, type Recu } from "../fichiers";
import { creerEtude } from "../modele";
import type { Etude } from "../types";
import { useLectures } from "./lectures";

/** Fichier de l'étude ouverte : son nom et sa poignée, gardés même quand la session ne la marque pas enregistrée (reprise d'un brouillon). */
interface Lien { id: string; nom: string | null; poignee: FileSystemFileHandle | null }

export interface Parcours {
  /** Études récentes ; null pendant la lecture de la mémoire. */
  recents: Recent[] | null;
  /** Dernière étude modifiée et non enregistrée, autre que celle ouverte : son aperçu, le brouillon entier se lit à la reprise. */
  reprise: ApercuBrouillon | null;
  /** Nom du fichier de l'étude ouverte, s'il y en a un. */
  nomFichier: string | null;
  /** Une étude .analyse s'ouvre ; des plannings ouvrent une nouvelle étude, ou s'ajoutent en versions à l'étude ouverte. */
  recevoir(recus: Recu[]): void;
  /** Ouvre la fenêtre de choix de plannings. */
  choisirPlannings(): void;
  ouvrir(): void;
  essayerExemple(): void;
  /** Ouvre l'exemple sur quatre mois, août à novembre, et ses trois séances 2MLA. */
  essayerQuatreMois(): void;
  reprendre(): Promise<void>;
  /** Rouvre une étude récente ; rend vrai si elle est ouverte. */
  rouvrir(id: string): Promise<boolean>;
  retirer(id: string): void;
  enregistrer(sous?: boolean): Promise<void>;
  telechargerEtude(): void;
  /** Retour à l'accueil ; le brouillon de l'étude reste dans les récentes. */
  fermer(): void;
}

const ContexteParcours = createContext<Parcours | null>(null);

export function useParcours(): Parcours {
  const parcours = useContext(ContexteParcours);
  if (!parcours) throw new Error("useParcours est appelé hors de <FournisseurParcours>.");
  return parcours;
}

const entreeRecente = (etude: Etude, lien: Lien | null): Recent => ({ id: etude.id, titre: etude.titre, fichier: lien?.id === etude.id ? lien.nom : null, date: Date.now(), sources: etude.versions.length, poignee: lien?.id === etude.id ? lien.poignee : null });
/** Écran d'arrivée d'une étude : la synthèse dès qu'une version est à analyser, sinon les plannings. */
const arrivee = (etude: Etude): Ecran => (etude.m ? "synthese" : "plannings");

export function FournisseurParcours({ children }: { children: ReactNode }) {
  const session = useSession();
  const actions = useActions();
  const lectures = useLectures();
  const dire = useDire();
  const [recents, setRecents] = useState<Recent[] | null>(null);
  const [reprise, setReprise] = useState<ApercuBrouillon | null>(null);
  const [lien, setLien] = useState<Lien | null>(null);
  // Les traitements asynchrones lisent l'état le plus récent.
  const courant = useRef({ session, lien, recents });
  courant.current = { session, lien, recents };
  // Étude telle qu'ouverte : le brouillon ne se garde qu'après une modification.
  const ouverte = useRef<Etude | null>(null);
  // Fichier et état d'enregistrement de l'étude affichée, gardés après sa fermeture pour son dernier brouillon.
  const etatEtude = useRef<{ id: string; fichier: string | null; propre: boolean } | null>(null);
  if (session.etude) etatEtude.current = { id: session.etude.id, fichier: session.fichier ?? (lien?.id === session.etude.id ? lien.nom : null), propre: session.enregistrement === "propre" };
  // Dernière garde de brouillon lancée : la reprise de l'accueil l'attend.
  const gardes = useRef<Promise<void>>(Promise.resolve());
  const champOuvrir = useRef<HTMLInputElement>(null);
  const champPlannings = useRef<HTMLInputElement>(null);

  const signaler = (quoi: string, e: unknown) => dire(`${quoi} : ${texteErreur(e)}`, { ton: "erreur" });

  // Récentes lues au lancement ; la reprise relue à chaque retour à l'accueil.
  useEffect(() => {
    lireRecents().then(setRecents, (e: unknown) => { setRecents([]); signaler("Études récentes illisibles", e); });
  }, []);
  useEffect(() => {
    // Hors de l'accueil, la reprise s'oublie : au retour, elle ne montre jamais un brouillon dépassé.
    if (session.ecran !== "accueil") return setReprise(null);
    gardes.current.then(lireBrouillons).then((liste) => setReprise(liste.find((b) => !b.propre && b.etude.id !== session.etude?.id) ?? null), (e: unknown) => signaler("Brouillons illisibles", e));
  }, [session.ecran]);

  const majRecents = (maj: (liste: Recent[]) => { liste: Recent[]; sortis: string[] }) => {
    const { liste, sortis } = maj(courant.current.recents ?? []);
    setRecents(liste);
    ecrireRecents(liste).catch((e: unknown) => signaler("Études récentes non retenues", e));
    for (const id of sortis) effacerBrouillon(id).catch((e: unknown) => signaler("Brouillon non effacé", e));
  };
  const noter = (etude: Etude, l: Lien | null) => majRecents((liste) => noterRecent(liste, entreeRecente(etude, l)));

  // Brouillon gardé 800 ms après chaque modification ; le nom du fichier et l'état d'enregistrement sont ceux du dernier affichage de l'étude.
  useEffect(() => {
    const etude = session.etude;
    if (!etude || etude === ouverte.current) return;
    // Après la première modification, revenir à l'étude d'origine (annuler) se garde aussi.
    ouverte.current = null;
    let fait = false;
    const garder = () => {
      fait = true;
      const e = etatEtude.current?.id === etude.id ? etatEtude.current : null;
      const l = courant.current.lien;
      gardes.current = garderBrouillon({ etude, fichier: e?.fichier ?? null, propre: e?.propre ?? false, garde: Date.now() }).then(() => noter(etude, l?.id === etude.id ? l : null), (err: unknown) => { signaler("Brouillon non gardé", err); });
    };
    const minuterie = setTimeout(garder, 800);
    return () => {
      clearTimeout(minuterie);
      // L'étude quittée (fermée, ou remplacée par une autre) garde sa dernière modification sans attendre.
      if (!fait && actions.etudeCourante()?.id !== etude.id) garder();
    };
  }, [session.etude]);

  // Avertissement à la fermeture de la page tant que l'étude n'est pas enregistrée.
  useEffect(() => {
    if (!session.etude || session.enregistrement === "propre") return;
    const avertir = (evenement: BeforeUnloadEvent) => { evenement.preventDefault(); evenement.returnValue = ""; };
    window.addEventListener("beforeunload", avertir);
    return () => window.removeEventListener("beforeunload", avertir);
  }, [session.etude !== null, session.enregistrement]);

  /** Ouvre le brouillon d'une étude, plannings relus dans la mémoire du navigateur ; un brouillon manquant ou incomplet est dit. */
  const reprendreBrouillon = async (id: string, titre: string, l: Lien | null, aNoter: boolean) => {
    try {
      const brouillon = await lireBrouillon(id);
      if (!brouillon) throw new Error("le brouillon a quitté la mémoire du navigateur");
      await ouvrirEtude(brouillon.etude, l, false, aNoter);
    } catch (e) {
      signaler(`« ${titre} » non reprise`, e);
    }
  };

  /** Ouvre une étude. `propre` : identique à son fichier ; `aNoter` : elle entre aussitôt dans les récentes. */
  const ouvrirEtude = async (etude: Etude, l: Lien | null, propre: boolean, aNoter: boolean, ecran: Ecran = arrivee(etude)) => {
    const ancien = await lireApercu(etude.id).catch(() => null);
    ouverte.current = etude;
    setLien(l);
    lectures.vider();
    actions.ouvrirEtude(etude, propre ? l?.nom ?? null : null, ecran);
    if (aNoter) noter(etude, l);
    // Un brouillon plus récent, non enregistré, n'est jamais écrasé : il est proposé.
    if (ancien && !ancien.propre && ancien.etude.modifie > etude.modifie) {
      dire(`« ${etude.titre} » a des modifications plus récentes, non enregistrées, gardées dans le navigateur.`, { ton: "avertissement", duree: null, action: { libelle: "Les reprendre", executer: () => void reprendreBrouillon(etude.id, etude.titre, l, false) } });
      return;
    }
    if (aNoter) garderBrouillon({ etude, fichier: l?.nom ?? null, propre, garde: Date.now() }).catch((e: unknown) => signaler("Brouillon non gardé", e));
  };

  const ouvrirFichierEtude = async (recu: Recu) => {
    try {
      const etude = lireEtude(await octetsDe(recu));
      await ouvrirEtude(etude, { id: etude.id, nom: recu.nom, poignee: recu.poignee }, true, true);
    } catch (e) {
      signaler(`« ${recu.nom} » non ouvert`, e);
    }
  };

  const recevoir = (recus: Recu[]) => {
    const etudes = recus.filter((r) => estEtude(r.nom));
    if (etudes.length) {
      if (recus.length > 1) dire(`Une seule étude s'ouvre à la fois : « ${etudes[0].nom} » est ouverte, le reste est laissé de côté.`, { ton: "info" });
      void ouvrirFichierEtude(etudes[0]);
      return;
    }
    const documents = recus.filter((r) => r.nom.toLowerCase().endsWith(".masterplan"));
    if (documents.length) dire(`« ${documents[0].nom} » est un document Master plan : il s'ouvre dans Master plan, pas ici.`, { ton: "info" });
    const plannings = recus.filter((r) => !documents.includes(r));
    if (!plannings.length) return;
    // Sans étude ouverte, les plannings en ouvrent une nouvelle ; sinon ils s'ajoutent en versions.
    if (actions.etudeCourante()) actions.aller("plannings");
    else {
      const etude = creerEtude();
      ouverte.current = etude;
      setLien(null);
      lectures.vider();
      actions.ouvrirEtude(etude, null, "plannings");
    }
    lectures.lire(plannings);
  };

  const ouvrir = () => {
    if (typeof window.showOpenFilePicker !== "function") {
      champOuvrir.current?.click();
      return;
    }
    choisirEtude().then(async (poignee) => ouvrirFichierEtude({ nom: poignee.name, fichier: await poignee.getFile(), poignee }), (e: unknown) => { if (!estAbandon(e)) signaler("Ouverture impossible", e); });
  };

  const rouvrir = async (id: string): Promise<boolean> => {
    const recent = courant.current.recents?.find((r) => r.id === id);
    if (!recent) return false;
    const brouillon = await lireBrouillon(id).catch(() => null);
    const l: Lien = { id, nom: recent.fichier, poignee: recent.poignee };
    if (recent.poignee) {
      try {
        const etude = lireEtude(await lirePoignee(recent.poignee));
        // Le brouillon l'emporte s'il porte des modifications plus récentes que le fichier.
        if (brouillon && !brouillon.propre && brouillon.etude.modifie > etude.modifie) {
          await ouvrirEtude(brouillon.etude, l, false, true);
          dire(`« ${recent.titre} » rouverte avec ses modifications non enregistrées.`, { ton: "info" });
        } else await ouvrirEtude(etude, l, true, true);
        return true;
      } catch (e) {
        if (estAbandon(e) || !brouillon) {
          signaler(`« ${recent.fichier ?? recent.titre} » non relu`, e);
          return false;
        }
        dire(`Fichier non relu (${texteErreur(e)}) : le dernier état gardé dans le navigateur est ouvert.`, { ton: "avertissement" });
      }
    }
    if (!brouillon) {
      signaler(`« ${recent.titre} » non rouverte`, new Error("ni fichier ni brouillon dans la mémoire du navigateur"));
      return false;
    }
    await ouvrirEtude(brouillon.etude, l, brouillon.propre, true);
    return true;
  };

  const retirer = (id: string) => {
    const retire = (courant.current.recents ?? []).find((r) => r.id === id);
    majRecents((liste) => ({ liste: retirerRecent(liste, id), sortis: [] }));
    if (retire) dire(`« ${retire.titre} » retirée des récentes.`, { ton: "info", action: { libelle: "Annuler", executer: () => majRecents((liste) => noterRecent(liste, retire)) } });
  };

  const reprendre = async () => {
    if (!reprise) return;
    const recent = courant.current.recents?.find((r) => r.id === reprise.etude.id);
    await reprendreBrouillon(reprise.etude.id, reprise.etude.titre, { id: reprise.etude.id, nom: reprise.fichier, poignee: recent?.poignee ?? null }, true);
  };

  const enregistrer = async (sous = false) => {
    const etude = actions.etudeCourante();
    if (!etude) return;
    const { session: s, lien: l } = courant.current;
    const connu = l?.id === etude.id ? l : null;
    let nom = s.fichier ?? connu?.nom ?? nomDeFichier(etude.titre);
    let poignee = sous ? null : connu?.poignee ?? null;
    actions.marquerEnCours(true);
    try {
      // « Enregistrement… » est peint avant l'écriture, qui occupe le fil (environ 250 ms par version de 15 000 tâches).
      await new Promise<void>((suite) => requestAnimationFrame(() => setTimeout(suite, 0)));
      const octets = ecrireEtude(etude);
      if (fenetreSysteme()) {
        poignee ??= await choisirEmplacement(sous ? nomDeFichier(etude.titre) : nom);
        await ecrirePoignee(poignee, octets);
        nom = poignee.name;
      } else telecharger(nom, octets);
      const nouveauLien = { id: etude.id, nom, poignee };
      setLien(nouveauLien);
      actions.marquerEnregistre(nom);
      noter(etude, nouveauLien);
      garderBrouillon({ etude, fichier: nom, propre: true, garde: Date.now() }).catch((e: unknown) => signaler("Brouillon non gardé", e));
      dire(poignee ? `« ${nom} » enregistrée.` : `« ${nom} » enregistrée dans les téléchargements.`, { ton: "succes" });
    } catch (e) {
      actions.marquerEnCours(false);
      if (!estAbandon(e)) signaler("Enregistrement refusé", e);
    }
  };

  const parcours: Parcours = {
    recents,
    reprise,
    nomFichier: session.fichier ?? (lien && lien.id === session.etude?.id ? lien.nom : null),
    recevoir,
    choisirPlannings: () => champPlannings.current?.click(),
    ouvrir,
    essayerExemple: () => void ouvrirEtude(etudeExemple(), null, false, false),
    essayerQuatreMois: () => void ouvrirEtude(etudeQuatreMois(), null, false, false),
    reprendre,
    rouvrir,
    retirer,
    enregistrer,
    telechargerEtude: () => { const etude = actions.etudeCourante(); if (etude) telecharger(nomDeFichier(etude.titre), ecrireEtude(etude)); },
    fermer: () => {
      setLien(null);
      lectures.vider();
      actions.fermerEtude();
    },
  };

  // Raccourcis de l'étude : ouvrir partout, enregistrer quand une étude est ouverte.
  useRaccourci("Ctrl+O", ouvrir, { dansLesChamps: true });
  useRaccourci("Ctrl+S", () => void enregistrer(), { dansLesChamps: true, actif: session.etude !== null });
  useRaccourci("Ctrl+Maj+S", () => void enregistrer(true), { dansLesChamps: true, actif: session.etude !== null });

  const lus = (evenement: ChangeEvent<HTMLInputElement>, suite: (fichiers: File[]) => void) => {
    const fichiers = [...(evenement.target.files ?? [])];
    evenement.target.value = "";
    if (fichiers.length) suite(fichiers);
  };
  return (
    <ContexteParcours.Provider value={parcours}>
      {children}
      <input ref={champOuvrir} type="file" accept=".analyse" hidden data-essai="champ-ouvrir" onChange={(evenement) => lus(evenement, ([fichier]) => void ouvrirFichierEtude(depuisFichier(fichier)))} />
      <input ref={champPlannings} type="file" multiple accept={[...EXTENSIONS_PLANNING, ".analyse"].join(",")} hidden data-essai="champ-plannings" onChange={(evenement) => lus(evenement, (fichiers) => recevoir(fichiers.map(depuisFichier)))} />
    </ContexteParcours.Provider>
  );
}

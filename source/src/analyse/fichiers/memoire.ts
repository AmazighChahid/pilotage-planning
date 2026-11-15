// Mémoire du navigateur (IndexedDB « analyse-planning », distincte de celle de Master plan) : brouillon de chaque étude, gardé à chaque modification, et liste des études récentes.
// Les plannings des versions s'écrivent à part, une fois par version : un brouillon ne recopie que l'étude sans eux (copier 30 000 tâches à chaque modification gelait la page).
import type { Recent } from "../../fichiers";
import type { Etude, VersionPlanning } from "../types";

const BASE = "analyse-planning";
type Magasin = "brouillons" | "recents" | "plannings";
const MAGASINS: Magasin[] = ["brouillons", "recents", "plannings"];

/** Dernier état connu d'une étude : il rouvre une étude téléchargée, et rend celle qui n'a pas été enregistrée. */
export interface Brouillon {
  etude: Etude;
  /** Nom du fichier de l'étude, si elle a été enregistrée. */
  fichier: string | null;
  /** Le brouillon est identique au fichier enregistré. */
  propre: boolean;
  /** Heure de la garde, en millisecondes. */
  garde: number;
}

/** Ce que l'accueil montre d'un brouillon sans lire ses plannings ; `lireBrouillon` rend le brouillon entier. */
export interface ApercuBrouillon extends Omit<Brouillon, "etude"> { etude: Pick<Etude, "id" | "titre" | "modifie"> }

/** Brouillon tel qu'écrit : chaque version porte la clé de son planning dans le magasin « plannings » ; un brouillon d'avant la séparation porte encore ses plannings. */
interface BrouillonEcrit extends Omit<Brouillon, "etude"> { etude: Omit<Etude, "versions"> & { versions: (Omit<VersionPlanning, "planning"> & { planning: string | VersionPlanning["planning"] })[] } }

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const requete = indexedDB.open(BASE, 2);
    requete.onupgradeneeded = () => {
      for (const m of MAGASINS) if (!requete.result.objectStoreNames.contains(m)) requete.result.createObjectStore(m);
    };
    requete.onsuccess = () => resolve(requete.result);
    requete.onerror = () => reject(new Error(`Mémoire du navigateur inaccessible (IndexedDB « ${BASE} ») : ${requete.error?.message}`));
  });
}

/** Une transaction sur les magasins donnés ; le résultat de `action` est rendu une fois la transaction achevée, donc écrite. */
async function operer<T>(magasins: Magasin[], quoi: string, action: (magasins: (nom: Magasin) => IDBObjectStore) => Promise<T> | T): Promise<T> {
  const base = await ouvrir();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = base.transaction(magasins, "readwrite");
      let resultat: T;
      Promise.resolve(action((nom) => transaction.objectStore(nom))).then((r) => { resultat = r; }, (e: unknown) => { transaction.abort(); reject(e); });
      transaction.oncomplete = () => resolve(resultat);
      transaction.onerror = () => reject(new Error(`${quoi} : ${transaction.error?.message}`));
      transaction.onabort = () => reject(new Error(`${quoi} : transaction abandonnée (${transaction.error?.message})`));
    });
  } finally {
    base.close();
  }
}

/** Résultat d'une requête, dans la transaction en cours. */
const resultat = <T>(requete: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  requete.onsuccess = () => resolve(requete.result);
  requete.onerror = () => reject(requete.error);
});

/** Clé du planning d'une version : l'étude, la version et son heure d'ajout (un identifiant de version retiré peut revenir pour un autre planning). */
const clePlanning = (etude: string, v: Pick<VersionPlanning, "id" | "ajoutee">): string => `${etude}:${v.id}:${v.ajoutee}`;
const plageEtude = (etude: string): IDBKeyRange => IDBKeyRange.bound(`${etude}:`, `${etude}:￿`);
/** Garde le brouillon : le planning d'une version absente de la mémoire s'écrit (une fois : il ne change plus), ceux des versions retirées s'effacent, puis l'étude s'écrit sans ses plannings. */
export async function garderBrouillon(brouillon: Brouillon): Promise<void> {
  const { etude } = brouillon;
  const cles = etude.versions.map((v) => clePlanning(etude.id, v));
  await operer(["brouillons", "plannings"], `Brouillon de « ${etude.titre} » non gardé`, async (magasin) => {
    const plannings = magasin("plannings");
    const presentes = new Set((await resultat(plannings.getAllKeys(plageEtude(etude.id)))).map(String));
    for (const cle of presentes) if (!cles.includes(cle)) plannings.delete(cle);
    etude.versions.forEach((v, i) => { if (!presentes.has(cles[i])) plannings.put(v.planning, cles[i]); });
    const ecrit: BrouillonEcrit = { ...brouillon, etude: { ...etude, versions: etude.versions.map((v, i) => ({ ...v, planning: cles[i] })) } };
    magasin("brouillons").put(ecrit, etude.id);
  });
}

/** Brouillon d'une étude, plannings compris ; un planning manquant est une erreur qui le dit. */
export async function lireBrouillon(id: string): Promise<Brouillon | null> {
  return operer(["brouillons", "plannings"], "Brouillon illisible", async (magasin) => {
    const ecrit = await resultat<BrouillonEcrit | undefined>(magasin("brouillons").get(id));
    if (!ecrit) return null;
    const versions = await Promise.all(ecrit.etude.versions.map(async (v): Promise<VersionPlanning> => {
      if (typeof v.planning !== "string") return { ...v, planning: v.planning };
      const planning = await resultat<VersionPlanning["planning"] | undefined>(magasin("plannings").get(v.planning));
      if (!planning) throw new Error(`Brouillon de « ${ecrit.etude.titre} » incomplet : le planning de la version « ${v.libelle} » (${v.planning}) manque à la mémoire du navigateur.`);
      return { ...v, planning };
    }));
    return { ...ecrit, etude: { ...ecrit.etude, versions } };
  });
}

const apercu = (b: BrouillonEcrit): ApercuBrouillon => ({ fichier: b.fichier, propre: b.propre, garde: b.garde, etude: { id: b.etude.id, titre: b.etude.titre, modifie: b.etude.modifie } });

/** Aperçu du brouillon d'une étude, sans ses plannings ; null s'il n'y en a pas. */
export async function lireApercu(id: string): Promise<ApercuBrouillon | null> {
  const ecrit = await operer(["brouillons"], "Brouillon illisible", (magasin) => resultat<BrouillonEcrit | undefined>(magasin("brouillons").get(id)));
  return ecrit ? apercu(ecrit) : null;
}

/** Aperçu de tous les brouillons, le plus récent d'abord, sans leurs plannings. */
export async function lireBrouillons(): Promise<ApercuBrouillon[]> {
  const liste = await operer(["brouillons"], "Brouillons illisibles", (magasin) => resultat<BrouillonEcrit[]>(magasin("brouillons").getAll()));
  return liste.map(apercu).sort((a, b) => b.garde - a.garde);
}

/** Efface le brouillon d'une étude et les plannings de ses versions. */
export async function effacerBrouillon(id: string): Promise<void> {
  await operer(["brouillons", "plannings"], "Brouillon non effacé", (magasin) => {
    magasin("brouillons").delete(id);
    magasin("plannings").delete(plageEtude(id));
  });
}

/** Études récentes : même forme que les documents récents de Master plan (`sources` compte ici les versions de l'étude). */
export async function lireRecents(): Promise<Recent[]> {
  return (await operer(["recents"], "Études récentes illisibles", (magasin) => resultat<Recent[] | undefined>(magasin("recents").get("recents")))) ?? [];
}

export async function ecrireRecents(liste: Recent[]): Promise<void> {
  await operer(["recents"], "Études récentes non retenues", (magasin) => { magasin("recents").put(liste, "recents"); });
}

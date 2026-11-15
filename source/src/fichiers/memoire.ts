// Mémoire du navigateur (IndexedDB) : brouillon de chaque document, gardé à chaque modification, et liste des documents récents.
import type { DocumentMP } from "../types";
import type { Recent } from "./recents";

const BASE = "master-plan";
type Magasin = "brouillons" | "recents";
const MAGASINS: Magasin[] = ["brouillons", "recents"];

/** Dernier état connu d'un document : il rouvre un document téléchargé, et rend celui qui n'a pas été enregistré. */
export interface Brouillon {
  doc: DocumentMP;
  /** Nom du fichier du document, s'il a été enregistré. */
  fichier: string | null;
  /** Le brouillon est identique au fichier enregistré. */
  propre: boolean;
  /** Heure de la garde, en millisecondes. */
  garde: number;
}

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const requete = indexedDB.open(BASE, 1);
    requete.onupgradeneeded = () => {
      for (const m of MAGASINS) if (!requete.result.objectStoreNames.contains(m)) requete.result.createObjectStore(m);
    };
    requete.onsuccess = () => resolve(requete.result);
    requete.onerror = () => reject(new Error(`Mémoire du navigateur inaccessible (IndexedDB «\u00a0${BASE}\u00a0») : ${requete.error?.message}`));
  });
}

/** Une requête dans une transaction ; son résultat est rendu une fois la transaction achevée, donc écrite. */
async function operer<T>(magasin: Magasin, quoi: string, action: (magasin: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const base = await ouvrir();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = base.transaction(magasin, "readwrite");
      const requete = action(transaction.objectStore(magasin));
      transaction.oncomplete = () => resolve(requete.result);
      transaction.onerror = () => reject(new Error(`${quoi} : ${transaction.error?.message}`));
      transaction.onabort = () => reject(new Error(`${quoi} : transaction abandonnée (${transaction.error?.message})`));
    });
  } finally {
    base.close();
  }
}

export async function garderBrouillon(brouillon: Brouillon): Promise<void> {
  await operer("brouillons", `Brouillon de «\u00a0${brouillon.doc.titre}\u00a0» non gardé`, (m) => m.put(brouillon, brouillon.doc.id));
}

export async function lireBrouillon(id: string): Promise<Brouillon | null> {
  return (await operer<Brouillon | undefined>("brouillons", "Brouillon illisible", (m) => m.get(id))) ?? null;
}

/** Tous les brouillons, le plus récent d'abord. */
export async function lireBrouillons(): Promise<Brouillon[]> {
  const liste = await operer<Brouillon[]>("brouillons", "Brouillons illisibles", (m) => m.getAll());
  return liste.sort((a, b) => b.garde - a.garde);
}

export async function effacerBrouillon(id: string): Promise<void> {
  await operer("brouillons", "Brouillon non effacé", (m) => m.delete(id));
}

export async function lireRecents(): Promise<Recent[]> {
  return (await operer<Recent[] | undefined>("recents", "Documents récents illisibles", (m) => m.get("recents"))) ?? [];
}

export async function ecrireRecents(liste: Recent[]): Promise<void> {
  await operer("recents", "Documents récents non retenus", (m) => m.put(liste, "recents"));
}

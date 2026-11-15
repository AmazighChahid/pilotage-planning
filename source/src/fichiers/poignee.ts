// Document choisi ou enregistré par la fenêtre du système (File System Access) : la poignée garde l'emplacement, l'autorisation se redemande d'une session à l'autre.
import { EXTENSION } from "./document";

const TYPES: TypeFichierChoisi[] = [{ description: "Document Master plan", accept: { "application/octet-stream": [EXTENSION] } }];

const brut = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Vrai si le navigateur offre la fenêtre d'enregistrement (Edge, Chrome) ; sinon l'enregistrement passe par le téléchargement. */
export const fenetreSysteme = (): boolean => typeof window.showSaveFilePicker === "function";

/** Choix abandonné dans la fenêtre du système : rien à dire. */
export const estAbandon = (e: unknown): boolean => e instanceof DOMException && e.name === "AbortError";

/** Autorisation acquise au choix ; à la session suivante elle se redemande, ce qui exige un clic. */
async function autoriser(poignee: FileSystemFileHandle, mode: "read" | "readwrite"): Promise<void> {
  if ((await poignee.queryPermission({ mode })) === "granted") return;
  const reponse = await poignee.requestPermission({ mode });
  if (reponse !== "granted") throw new Error(`Accès à «\u00a0${poignee.name}\u00a0» refusé (${reponse}).`);
}

/** Emplacement choisi dans la fenêtre d'enregistrement du système. */
export const choisirEmplacement = (nom: string): Promise<FileSystemFileHandle> => window.showSaveFilePicker({ suggestedName: nom, types: TYPES });

/** Document choisi dans la fenêtre d'ouverture du système. */
export async function choisirDocument(): Promise<FileSystemFileHandle> {
  const [poignee] = await window.showOpenFilePicker({ types: TYPES, multiple: false });
  return poignee;
}

/** Écrit le document par sa poignée : rien n'atteint le fichier avant la fermeture du flux, qui le remplace d'un coup. */
export async function ecrirePoignee(poignee: FileSystemFileHandle, octets: Uint8Array): Promise<void> {
  await autoriser(poignee, "readwrite");
  try {
    const flux = await poignee.createWritable();
    await flux.write(new Uint8Array(octets));
    await flux.close();
  } catch (e) {
    throw new Error(`Écriture de «\u00a0${poignee.name}\u00a0» refusée : ${brut(e)}`);
  }
}

/** Lit le fichier d'une poignée gardée ; l'accès est redemandé s'il le faut. */
export async function lirePoignee(poignee: FileSystemFileHandle): Promise<Uint8Array> {
  await autoriser(poignee, "read");
  try {
    return new Uint8Array(await (await poignee.getFile()).arrayBuffer());
  } catch (e) {
    throw new Error(`Lecture de «\u00a0${poignee.name}\u00a0» impossible : ${brut(e)}`);
  }
}

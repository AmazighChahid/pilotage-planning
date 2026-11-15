// Étude choisie ou enregistrée par la fenêtre du système : les fenêtres proposent le type « .analyse » ; l'écriture et la lecture par la poignée sont celles de Master plan (fichiers/poignee.ts).
import { EXTENSION } from "./etude";

const TYPES = [{ description: "Étude Analyse planning", accept: { "application/octet-stream": [EXTENSION] } }];

/** Emplacement choisi dans la fenêtre d'enregistrement du système. */
export const choisirEmplacement = (nom: string): Promise<FileSystemFileHandle> => window.showSaveFilePicker({ suggestedName: nom, types: TYPES });

/** Étude choisie dans la fenêtre d'ouverture du système. */
export async function choisirEtude(): Promise<FileSystemFileHandle> {
  const [poignee] = await window.showOpenFilePicker({ types: TYPES, multiple: false });
  return poignee;
}

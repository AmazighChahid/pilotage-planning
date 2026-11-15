// Fichiers reçus d'un dépôt sur la page ou d'un champ de choix : le fichier, ses octets à la demande, et la poignée quand le navigateur la donne (document à réenregistrer au même endroit).

export interface Recu {
  nom: string;
  fichier: File;
  poignee: FileSystemFileHandle | null;
}

export const EXTENSIONS_PLANNING = [".mpp", ".mpt", ".xml", ".xer", ".xlsx", ".xlsm", ".csv", ".txt"];

export const depuisFichier = (fichier: File): Recu => ({ nom: fichier.name, fichier, poignee: null });

/** Fichiers d'un dépôt ; la poignée de chacun est demandée pendant l'événement (le navigateur ne la rend qu'à ce moment), le fichier seul sinon. */
export function recusDuDepot(transfert: DataTransfer): Promise<Recu[]> {
  const elements = [...transfert.items].filter((item) => item.kind === "file");
  return Promise.all(elements.map(async (item) => {
    const fichier = item.getAsFile();
    const poignee = item.getAsFileSystemHandle ? await item.getAsFileSystemHandle().catch(() => null) : null;
    if (!fichier) throw new Error("Un objet déposé n'est pas un fichier lisible (dossier ou lien ?).");
    return { nom: fichier.name, fichier, poignee: poignee?.kind === "file" ? (poignee as FileSystemFileHandle) : null };
  }));
}

export const octetsDe = async (recu: Recu): Promise<Uint8Array> => new Uint8Array(await recu.fichier.arrayBuffer());

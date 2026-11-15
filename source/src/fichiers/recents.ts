// Documents récents de l'accueil : le plus récent en tête, douze au plus ; chacun se rouvre par sa poignée (fichier enregistré) ou par son brouillon.

export const PLAFOND_RECENTS = 12;

export interface Recent {
  /** Identifiant du document. */
  id: string;
  titre: string;
  /** Nom du fichier enregistré ; null tant qu'il ne l'a pas été. */
  fichier: string | null;
  /** Dernière ouverture ou dernier enregistrement, en millisecondes. */
  date: number;
  sources: number;
  /** Emplacement du fichier quand la fenêtre du système l'a donné ; le brouillon sert sinon. */
  poignee: FileSystemFileHandle | null;
}

/** Note un document en tête : une poignée déjà connue est gardée si la nouvelle entrée n'en a pas ; rend la liste et les identifiants sortis au-delà du plafond. */
export function noterRecent(liste: Recent[], entree: Recent): { liste: Recent[]; sortis: string[] } {
  const ancienne = liste.find((r) => r.id === entree.id);
  const neuve: Recent = { ...entree, fichier: entree.fichier ?? ancienne?.fichier ?? null, poignee: entree.poignee ?? ancienne?.poignee ?? null };
  const suite = [neuve, ...liste.filter((r) => r.id !== entree.id)].sort((a, b) => b.date - a.date);
  return { liste: suite.slice(0, PLAFOND_RECENTS), sortis: suite.slice(PLAFOND_RECENTS).map((r) => r.id) };
}

/** Retire une entrée de la liste ; rien n'est touché sur le disque. */
export const retirerRecent = (liste: Recent[], id: string): Recent[] => liste.filter((r) => r.id !== id);

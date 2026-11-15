// Historique de l'étude : pas d'annulation bornés à 100, geste continu en un seul pas, écritures de l'outil hors historique ; fonctions pures, éprouvées sous Node.
import type { Etude } from "../types";

/** Pas d'annulation gardés. */
export const PILE = 100;

export interface Pile {
  etude: Etude | null;
  passe: Etude[];
  futur: Etude[];
  /** Clé du geste continu en cours ; null hors geste. */
  geste: string | null;
}

export const PILE_VIDE: Pile = { etude: null, passe: [], futur: [], geste: null };

/** Applique une modification : un pas d'annulation, sauf si elle prolonge le geste en cours ; une modification sans effet ne laisse aucune trace. */
export function modifier<P extends Pile>(pile: P, maj: (etude: Etude) => Etude, geste?: string, maintenant: number = Date.now()): P {
  if (!pile.etude) return pile;
  const apres = maj(pile.etude);
  if (apres === pile.etude) return pile;
  // Un geste continu ne fait qu'un pas : l'étude d'avant le geste reste seule dans la pile.
  const memeGeste = geste !== undefined && geste === pile.geste;
  return { ...pile, etude: { ...apres, modifie: maintenant }, passe: memeGeste ? pile.passe : [...pile.passe, pile.etude].slice(-PILE), futur: [], geste: geste ?? null };
}

/** Écrit ce que l'outil tient lui-même (le journal) : l'étude change sans pas d'annulation. */
export function consigner<P extends Pile>(pile: P, maj: (etude: Etude) => Etude): P {
  if (!pile.etude) return pile;
  const apres = maj(pile.etude);
  return apres === pile.etude ? pile : { ...pile, etude: apres };
}

// Ce que l'outil a consigné ne se défait pas : le journal de l'étude quittée passe à celle qui revient.
const reprendre = (revenue: Etude, quittee: Etude): Etude => (revenue.journal === quittee.journal ? revenue : { ...revenue, journal: quittee.journal });

export function annuler<P extends Pile>(pile: P): P {
  if (!pile.etude || !pile.passe.length) return pile;
  return { ...pile, etude: reprendre(pile.passe[pile.passe.length - 1], pile.etude), passe: pile.passe.slice(0, -1), futur: [pile.etude, ...pile.futur], geste: null };
}

export function retablir<P extends Pile>(pile: P): P {
  if (!pile.etude || !pile.futur.length) return pile;
  return { ...pile, etude: reprendre(pile.futur[0], pile.etude), futur: pile.futur.slice(1), passe: [...pile.passe, pile.etude], geste: null };
}

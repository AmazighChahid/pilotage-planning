// État propre à l'éditeur, partagé par la barre d'outils et le canevas hors du document : zooms calculés d'après la place du canevas.
import { useSyncExternalStore } from "react";

export interface EtatLocal {
  /** Zoom qui ajuste la page à la largeur du canevas. */
  zoomAjuste: number;
  /** Zoom qui fait tenir la page entière dans le canevas. */
  zoomPage: number;
}

let etat: EtatLocal = { zoomAjuste: 1, zoomPage: 1 };
const abonnes = new Set<() => void>();

/** Change l'état local ; sans effet si rien ne change. */
export function changerLocal(correctif: Partial<EtatLocal>) {
  if (Object.entries(correctif).every(([cle, valeur]) => etat[cle as keyof EtatLocal] === valeur)) return;
  etat = { ...etat, ...correctif };
  abonnes.forEach((rappel) => rappel());
}

const suivre = (rappel: () => void) => {
  abonnes.add(rappel);
  return () => abonnes.delete(rappel);
};
export const lireLocal = () => etat;
export const useLocal = () => useSyncExternalStore(suivre, lireLocal);

/** Bornes du zoom. */
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 4;
export const bornerZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
/** Paliers des boutons plus et moins. */
export const PALIERS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 2, 3, 4];
/** Palier suivant (sens 1) ou précédent (sens -1). */
export const palier = (z: number, sens: 1 | -1) => (sens > 0 ? PALIERS.find((p) => p > z + 0.005) ?? ZOOM_MAX : [...PALIERS].reverse().find((p) => p < z - 0.005) ?? ZOOM_MIN);

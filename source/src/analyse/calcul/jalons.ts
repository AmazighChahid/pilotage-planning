import type { Instant, PlanningLu } from "../../types";
import type { Chemin } from "./chemins";
import { ecart } from "./liens";
import { analyser } from "./taches";

export interface EcartJalon {
  cle: string;
  /** Nom en M, sinon en M-1 ; vide si la clé n'est dans aucune version. */
  nom: string;
  presentM: boolean;
  presentM1: boolean;
  debutM: Instant | null;
  finM: Instant | null;
  debutM1: Instant | null;
  finM1: Instant | null;
  /** Jours ouvrés de M-1 à M, positifs pour un recul ; null si une date manque. */
  ecartDebut: number | null;
  ecartFin: number | null;
}

/** Jalon du chemin de la cible, en M ou en M-1. */
export interface JalonChemin extends EcartJalon { surCheminM: boolean; surCheminM1: boolean }

/** Dates en M et en M-1 des tâches d'une liste, dans l'ordre de la liste, et leurs écarts. */
export function ecartsJalons(m: PlanningLu, m1: PlanningLu | null, cles: string[]): EcartJalon[] {
  const paM = analyser(m);
  const paM1 = m1 ? analyser(m1) : null;
  return cles.map((cle) => {
    const t = paM.index.get(cle);
    const t1 = paM1?.index.get(cle);
    return { cle, nom: t?.nom ?? t1?.nom ?? "", presentM: t !== undefined, presentM1: t1 !== undefined, debutM: t?.debut ?? null, finM: t?.fin ?? null, debutM1: t1?.debut ?? null, finM1: t1?.fin ?? null, ecartDebut: ecart(t1?.debut ?? null, t?.debut ?? null), ecartFin: ecart(t1?.fin ?? null, t?.fin ?? null) };
  });
}

/** A37 : jalons du chemin de M, de la cible vers l'origine, puis ceux du chemin de M-1 qui n'y sont pas. */
export function jalonsChemin(m: Chemin, m1: Chemin | null): JalonChemin[] {
  const deM = m.taches.filter((t) => t.jalon).map((t) => t.cle);
  const deM1 = (m1?.taches ?? []).filter((t) => t.jalon).map((t) => t.cle);
  const cles = [...deM, ...deM1.filter((cle) => !deM.includes(cle))];
  return ecartsJalons(m.planning, m1?.planning ?? null, cles).map((j) => ({ ...j, surCheminM: deM.includes(j.cle), surCheminM1: deM1.includes(j.cle) }));
}

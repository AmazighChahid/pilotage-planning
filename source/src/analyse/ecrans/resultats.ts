// Résultats de la qualité et des écarts, partagés par les écrans Synthèse, Qualité, Écarts et Rapport : une clé par calcul, recalculé seulement quand M, M-1, les paramètres ou les versions changent.
import { comparer, controlesLiens, decalages, historique, ligneHistorique, mesurer, noter, periodeVersions, tendances, type Comparaison, type ControleLiens, type Decalages, type Indicateurs, type Score, type Tendance } from "../calcul";
import { useResultat, useSession } from "../etat";
import type { LigneHistorique } from "../types";

export interface Qualite {
  indicateurs: Indicateurs;
  score: Score;
}

/** Registre de comparaison de M à M-1 ; null sans M ou sans M-1. */
export const useComparaison = (): Comparaison | null => useResultat("comparaison", ({ m, m1, parametres }) => (m && m1 ? comparer(m.planning, m1.planning, parametres) : null));

/** Indicateurs de M (avec M-1 quand elle est choisie) et score ; null sans M. */
export const useQualite = (): Qualite | null =>
  useResultat("qualite", ({ m, m1, parametres }) => {
    if (!m) return null;
    const indicateurs = mesurer(m.planning, m1?.planning ?? null, { m: m.dateEtat, m1: m1?.dateEtat ?? null }, parametres);
    return { indicateurs, score: noter(indicateurs, parametres) };
  });

/** Décalages de M-1 à M ; null sans comparaison. */
export function useDecalages(): Decalages | null {
  const comparaison = useComparaison();
  return useResultat("decalages", () => (comparaison ? decalages(comparaison) : null), [comparaison]);
}

/** Contrôles des liens de M ; null sans M. */
export const useControlesLiens = (): ControleLiens[] | null => useResultat("controles-liens", ({ m }) => (m ? controlesLiens(m.planning) : null));

export interface Suivi {
  /** Une ligne par couple de versions consécutives, de la plus ancienne à la plus récente (R-historique). */
  lignes: LigneHistorique[];
  /** Ligne du couple choisi (M, M-1), qu'il soit consécutif ou non. */
  courante: LigneHistorique;
  /** Tendance de chaque valeur du couple choisi contre le couple qui finit à M-1. */
  tendances: Record<string, Tendance>;
}

/** Historique de l'étude et tendance du couple choisi ; null sans M. Les lignes se calculent, rien ne s'y saisit (le champ `Etude.historique` n'est pas lu). */
export function useSuivi(): Suivi | null {
  const { etude } = useSession();
  const qualite = useQualite();
  const comparaison = useComparaison();
  const lignes = useResultat("historique", (contexte) => historique(contexte.etude.versions, contexte.parametres, Date.now()), [etude?.versions]);
  return useResultat("suivi", ({ m, m1 }) => {
    if (!m || !qualite) return null;
    const courante = ligneHistorique(m, m1, qualite.indicateurs, qualite.score, comparaison, Date.now());
    return { lignes, courante, tendances: tendances(lignes, courante, qualite.indicateurs) };
  }, [qualite, comparaison, lignes]);
}


/** Décalages d'un couple de versions consécutives. */
export interface DecalagesCouple { periode: string; m: string; m1: string; decalages: Decalages }

/** Décalages de chaque couple de versions consécutives, de la plus ancienne à la plus récente par date d'état (à égalité, dans l'ordre d'ajout), comme l'historique (ML-22 à ML-24). */
export function useEvolutionDecalages(): DecalagesCouple[] {
  const { etude } = useSession();
  return useResultat("evolution-decalages", (contexte) => {
    const datees = contexte.etude.versions.filter((v) => v.dateEtat !== null).sort((a, b) => a.dateEtat! - b.dateEtat! || a.ajoutee - b.ajoutee);
    return datees.slice(1).map((m, i) => ({ periode: periodeVersions(datees[i].dateEtat, m.dateEtat), m: m.id, m1: datees[i].id, decalages: decalages(comparer(m.planning, datees[i].planning, contexte.parametres)) }));
  }, [etude?.versions]);
}

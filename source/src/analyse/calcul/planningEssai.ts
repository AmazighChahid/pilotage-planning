// Plannings d'essai faits à la main pour les essais des chemins et du 2MLA : quelques tâches et leurs liens, dates écrites « AAAA-MM-JJ ».
import { lireIso } from "../../modele/dates";
import type { Instant, LienLu, PlanningLu, TacheLue, TypeLien, Valeur } from "../../types";

export interface TacheEssai {
  cle: string;
  /** La clé par défaut. */
  nom?: string;
  debut?: string;
  /** Le début par défaut : un jalon. */
  fin?: string;
  /** 1 par défaut ; parent et récapitulative s'en déduisent. */
  niveau?: number;
  jalon?: boolean;
  /** Clé d'un prédécesseur (lien FD sans décalage) ou lien complet. */
  liens?: (string | LienLu)[];
  /** Champs lus par l'analyse : dateContrainte, debutReel, inactive… */
  champs?: Record<string, Valeur>;
}

export const jour = (texte: string): Instant => lireIso(texte)!;
export const lien = (de: string, type: TypeLien = "FD", decalage = 0): LienLu => ({ de, type, decalage });

/** Planning lu à partir de tâches décrites à la main, dans leur ordre. */
export function planning(taches: TacheEssai[], fichier = "essai.mpp"): PlanningLu {
  const lues: TacheLue[] = taches.map((t, i) => ({ cle: t.cle, numero: null, rang: i + 1, nom: t.nom ?? t.cle, niveau: t.niveau ?? 1, parent: null, recap: false, jalon: t.jalon ?? false, debut: t.debut ? jour(t.debut) : null, fin: t.fin ?? t.debut ? jour((t.fin ?? t.debut)!) : null, avancement: null, champs: t.champs ?? {}, liens: (t.liens ?? []).map((l) => (typeof l === "string" ? lien(l) : l)) }));
  const pile: TacheLue[] = [];
  for (const t of lues) {
    while (pile.length && pile[pile.length - 1].niveau >= t.niveau) pile.pop();
    const parent = pile[pile.length - 1];
    if (parent) {
      t.parent = parent.cle;
      parent.recap = true;
    }
    pile.push(t);
  }
  const champs = [...new Set(lues.flatMap((t) => Object.keys(t.champs)))];
  return { format: "mpp", fichier, titre: fichier, dateEtat: null, debut: null, fin: null, taches: lues, champs: champs.map((id) => ({ id, titre: id, type: "texte" })), avertissements: [] };
}

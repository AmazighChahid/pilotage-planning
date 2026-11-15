// Outils des essais de la comparaison, de la qualité et de leurs suites : plannings décrits à la main, versions M et M-1 du jeu d'essai fabriqué (essais/jeu-essai/analyse/fabriquer.mjs).
import { instant } from "../../lecture/commun";
import { fichier } from "../../lecture/essais";
import { lirePlanning } from "../../lecture";
import type { Instant, LienLu, PlanningLu, TacheLue, TypeLien, Valeur } from "../../types";

export interface TacheDecrite {
  cle: string;
  /** La clé par défaut. */
  nom?: string;
  /** 1 par défaut ; parent et récapitulative s'en déduisent. */
  niveau?: number;
  jalon?: boolean;
  /** « AAAA-MM-JJ » ou « AAAA-MM-JJ HH:MM ». */
  debut?: string;
  fin?: string;
  avancement?: number;
  /** Clé d'un prédécesseur (lien fin-début sans décalage) ou lien complet. */
  liens?: (string | LienLu)[];
  /** Champs lus par l'analyse : dureePrevue, margeTotale, critique, ressources, contrainte, dateContrainte, debutReel, finReel, finRef, inactive, typeActivite. */
  champs?: Record<string, Valeur>;
}

/** Instant d'une date écrite « AAAA-MM-JJ » ou « AAAA-MM-JJ HH:MM ». */
export const jour = (texte: string): Instant => instant(texte)!;
export const lien = (de: string, type: TypeLien = "FD", decalage = 0): LienLu => ({ de, type, decalage });

/** Planning lu à partir de tâches décrites à la main, dans leur ordre. */
export function planning(taches: TacheDecrite[], dateEtat: string | null = null): PlanningLu {
  const lues: TacheLue[] = taches.map((t, i) => ({
    cle: t.cle, numero: null, rang: i + 1, nom: t.nom ?? t.cle, niveau: t.niveau ?? 1, parent: null, recap: false, jalon: t.jalon ?? false,
    debut: t.debut ? jour(t.debut) : null, fin: t.fin ? jour(t.fin) : null, avancement: t.avancement ?? 0, champs: t.champs ?? {},
    liens: (t.liens ?? []).map((l) => (typeof l === "string" ? lien(l) : l)),
  }));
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
  return { format: "mspdi", fichier: "essai.xml", titre: "Essai", dateEtat: dateEtat ? jour(dateEtat) : null, debut: null, fin: null, taches: lues, champs: [], avertissements: [] };
}

/** Versions M-1 et M du jeu d'essai, dans un format : « xer » ou « xml ». */
export async function versionsEssai(format: "xer" | "xml"): Promise<{ m: PlanningLu; m1: PlanningLu }> {
  return { m: await lirePlanning(fichier(`analyse/M.${format}`)), m1: await lirePlanning(fichier(`analyse/M-1.${format}`)) };
}

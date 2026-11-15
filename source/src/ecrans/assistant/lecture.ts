// Plannings reçus par l'assistant : lecture, aperçu et correspondance des colonnes d'un tableau, nom de la source ; une lecture refusée garde son message.
import { apercuTableau, devinerCorrespondance, lirePlanning } from "../../lecture";
import type { CorrespondanceTableau, PlanningLu } from "../../types";

export type ApercuTableau = Awaited<ReturnType<typeof apercuTableau>>;

export interface EntreePlanning {
  id: string;
  nom: string;
  octets: Uint8Array | null;
  etat: "lecture" | "lu" | "refuse";
  planning: PlanningLu | null;
  erreur: string | null;
  /** Nom de la source dans le document : le nom du fichier sans extension, modifiable. */
  source: string;
  /** Feuilles d'un tableau Excel ou CSV, avec leurs premières lignes ; null pour les autres formats. */
  tableau: ApercuTableau | null;
  correspondance: CorrespondanceTableau | null;
}

/** Rôles d'une colonne de tableau, dans l'ordre d'affichage ; `requis` : sans lui, pas de tâche lisible. */
export const ROLES: { cle: Exclude<keyof CorrespondanceTableau, "feuille" | "avancementSur1">; libelle: string; requis?: boolean }[] = [
  { cle: "nom", libelle: "Nom de la tâche", requis: true },
  { cle: "debut", libelle: "Début", requis: true },
  { cle: "fin", libelle: "Fin", requis: true },
  { cle: "cle", libelle: "Identifiant" },
  { cle: "avancement", libelle: "Avancement" },
  { cle: "niveau", libelle: "Niveau" },
  { cle: "jalon", libelle: "Jalon" },
  { cle: "debutRef", libelle: "Début de référence" },
  { cle: "finRef", libelle: "Fin de référence" },
  { cle: "echeance", libelle: "Échéance" },
];

export const estTableau = (nom: string): boolean => /\.(xlsx|xlsm|csv|txt)$/i.test(nom);
export const nomDeSource = (nom: string): string => nom.replace(/\.[^.\\/]+$/, "");

const texte = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Lecture d'un fichier ; pour un tableau, la correspondance donnée ou devinée sur la première feuille titrée. */
export async function lireEntree(nom: string, octets: Uint8Array, correspondance: CorrespondanceTableau | null): Promise<Pick<EntreePlanning, "etat" | "planning" | "erreur" | "tableau" | "correspondance">> {
  const fichier = { nom, octets };
  let tableau: ApercuTableau | null = null;
  let corr = correspondance;
  try {
    if (estTableau(nom)) {
      tableau = await apercuTableau(fichier);
      const feuille = (corr && tableau.feuilles.find((f) => f.nom === corr?.feuille)) ?? tableau.feuilles.find((f) => f.entetes.length) ?? null;
      if (!feuille) throw new Error("Ce tableau ne contient aucune ligne d'en-têtes (au moins deux colonnes titrées).");
      corr ??= devinerCorrespondance(feuille.entetes, feuille.nom);
    }
    const planning = await lirePlanning(fichier, corr ?? undefined);
    return { etat: "lu", planning, erreur: null, tableau, correspondance: corr };
  } catch (e) {
    return { etat: "refuse", planning: null, erreur: texte(e), tableau, correspondance: corr };
  }
}

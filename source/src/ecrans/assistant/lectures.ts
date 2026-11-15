// Plannings reçus et leur lecture, partagés par l'assistant et la fenêtre des plannings du document : ajout, correspondance corrigée puis relue, retrait.
import { useState } from "react";
import { estDocument, octetsDe, type Recu } from "../../fichiers";
import type { CorrespondanceTableau } from "../../types";
import { useDire } from "../../ui";
import { lireEntree, nomDeSource, type EntreePlanning } from "./lecture";

// Numéro des plannings reçus, pour leur identifiant.
let suivant = 0;

const texte = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function useLectures() {
  const dire = useDire();
  const [entrees, setEntrees] = useState<EntreePlanning[]>([]);
  const modifier = (id: string, maj: Partial<EntreePlanning>) => setEntrees((liste) => liste.map((e) => (e.id === id ? { ...e, ...maj } : e)));

  /** Lit les fichiers reçus ; un document .masterplan est laissé de côté, et dit ; rend le nombre de plannings pris. */
  const ajouter = (recus: Recu[]): number => {
    const documents = recus.filter((r) => estDocument(r.nom));
    if (documents.length) dire("Un document .masterplan ne s'ajoute pas comme planning : ouvrez-le depuis l'accueil.", { ton: "info" });
    const neuves = recus.filter((r) => !documents.includes(r)).map((recu): [Recu, EntreePlanning] => [recu, { id: `p${++suivant}`, nom: recu.nom, octets: null, etat: "lecture", planning: null, erreur: null, source: nomDeSource(recu.nom), tableau: null, correspondance: null }]);
    setEntrees((liste) => [...liste, ...neuves.map(([, e]) => e)]);
    for (const [recu, e] of neuves) {
      octetsDe(recu)
        .then(async (octets) => modifier(e.id, { octets, ...(await lireEntree(e.nom, octets, null)) }))
        .catch((erreur: unknown) => modifier(e.id, { etat: "refuse", erreur: texte(erreur) }));
    }
    return neuves.length;
  };

  /** Correspondance des colonnes corrigée : le tableau se relit aussitôt. */
  const corriger = (id: string, correspondance: CorrespondanceTableau) => {
    const entree = entrees.find((e) => e.id === id);
    if (!entree?.octets) return;
    const octets = entree.octets;
    modifier(id, { correspondance, etat: "lecture" });
    void lireEntree(entree.nom, octets, correspondance).then((lu) => modifier(id, lu));
  };

  const retirer = (id: string) => setEntrees((liste) => liste.filter((e) => e.id !== id));
  const vider = () => setEntrees([]);
  const lus = entrees.filter((e) => e.etat === "lu" && e.planning);
  return { entrees, lus, enLecture: entrees.some((e) => e.etat === "lecture"), refuses: entrees.filter((e) => e.etat === "refuse").length, ajouter, modifier, corriger, retirer, vider };
}

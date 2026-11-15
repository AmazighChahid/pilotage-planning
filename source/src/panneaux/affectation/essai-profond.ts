// Planning d'essai à cinq niveaux pour l'arbre des tâches (banc et essais du lot 7) : 4 phases, 12 lots, 36 études, 72 sous-études, 24 contrôles ; 148 tâches, 52 jusqu'au niveau 3.
import { ajouterJours, lireIso } from "../../modele";
import type { PlanningLu, TacheLue } from "../../types";

const PHASES = [["Avant-projet détaillé", "APD"], ["Projet", "PRO"], ["Consultation des entreprises", "DCE"], ["Travaux", "EXE"]];
const LOTS = ["Études", "Notes de calcul", "Revue"];
const ETUDES = ["Analyse séisme", "Descente de charges", "Plans de principe"];
const SOUS_ETUDES = ["Hypothèses", "Note de calcul"];
const CONTROLES = ["Vérification interne", "Visa du contrôleur"];

/** Planning profond : chaque tâche porte un N° unique à partir de 2001, dans l'ordre du planning ; « Visa du contrôleur » est un jalon. */
export function planningProfond(): PlanningLu {
  const depart = lireIso("2026-01-05")!;
  const taches: TacheLue[] = [];
  const poser = (nom: string, niveau: number, parent: string | null, recap: boolean, jalon = false): string => {
    const numero = 2001 + taches.length;
    const debut = ajouterJours(depart, taches.length * 3);
    taches.push({ cle: String(numero), numero, rang: taches.length + 1, nom, niveau, parent, recap, jalon, debut, fin: jalon ? debut : ajouterJours(debut, recap ? 40 : 6), avancement: taches.length % 3 === 0 ? 100 : 40, champs: {}, liens: [] });
    return String(numero);
  };
  for (const [nom, court] of PHASES) {
    const p = poser(`${nom} (${court})`, 1, null, true);
    for (const lot of LOTS) {
      const l = poser(`${lot} ${court}`, 2, p, true);
      ETUDES.forEach((etude, i) => {
        const e = poser(etude, 3, l, true);
        SOUS_ETUDES.forEach((sous, j) => {
          const avecControles = i === 0 && j === 0;
          const s = poser(sous, 4, e, avecControles);
          if (avecControles) CONTROLES.forEach((c, k) => poser(c, 5, s, false, k === 1));
        });
      });
    }
  }
  return { format: "mpp", fichier: "Projet profond.mpp", titre: "Projet profond", dateEtat: lireIso("2026-11-19"), debut: depart, fin: ajouterJours(depart, taches.length * 3 + 40), taches, champs: [], avertissements: [] };
}

// Chemin d'une cible : chaîne des prédécesseurs pilotants jusqu'à l'origine (R-origine), colonnes de l'onglet Synthèse, chemins sous-critiques (R-sous-critique), dates contraintes.
import type { Instant, PlanningLu, TypeLien } from "../../types";
import type { Parametres } from "../types";
import { chainePilotante, ecart, estJalon, liensDe, maillon, type LienAnalyse, type Maillon } from "./liens";
import { valeur } from "./parametres";
import { analyser, type PlanningAnalyse, type TacheAnalyse } from "./taches";

// Récapitulatives montrées pour une tâche du chemin : du parent direct à l'ancêtre de rang 4.
const NIVEAUX_RECAP = 4;

/** Tâche du chemin : une ligne de l'onglet Synthèse. */
export interface TacheChemin extends Maillon {
  niveau: number;
  /** Jalon du planning, ou tâche de durée nulle (règle du classeur). */
  jalon: boolean;
  /** Jours ouvrés. */
  duree: number | null;
  /** Tous ses liens, dans l'ordre du planning, avec date d'entraînement et marge libre. */
  liens: LienAnalyse[];
  /** Lien que suit le chemin ; null à l'origine. */
  pilotant: LienAnalyse | null;
  /** Jours ouvrés de la fin du pilotant au début de la tâche ; null à l'origine. */
  ecartPilotant: number | null;
  /** Récapitulatives, du parent direct vers le haut, quatre au plus. */
  recaps: { cle: string; nom: string }[];
  /** Dates de pilotage : le début si le décalage de son lien pilotant est sous le seuil, la fin si celui de la tâche qu'elle pilote l'est (toujours pour la cible). */
  debutPilotage: Instant | null;
  finPilotage: Instant | null;
  /** Critique et marge totale donnés par le planning, à lire à côté du chemin recalculé (H4). */
  critique: boolean | null;
  margeTotale: number | null;
}

/** Chemin sous-critique : un prédécesseur non pilotant d'une tâche du chemin, et sa propre chaîne pilotante. */
export interface SousCritique {
  tete: Maillon;
  /** Tâche du chemin que la tête précède. */
  successeur: { cle: string; nom: string };
  type: TypeLien;
  decalage: number;
  /** Jours ouvrés. */
  margeLibre: number;
  /** Chaîne pilotante amont, la tête comprise, jusqu'à son origine. */
  chaine: Maillon[];
}

/** Tâche qui commence à sa date de contrainte, sur le chemin ou sur un chemin sous-critique. */
export interface DateContrainte extends Maillon { origine: "chemin" | "sous-critique" }

export interface Chemin {
  planning: PlanningLu;
  parametres: Parametres;
  cible: string;
  /** Faux : la cible n'est pas dans ce planning, tout le reste est vide. */
  trouvee: boolean;
  /** De la cible à l'origine, une tâche sans prédécesseur (R-origine). */
  taches: TacheChemin[];
  /** Par marge libre croissante. */
  sousCritiques: SousCritique[];
  /** Sans doublon : celles du chemin, puis celles des chemins sous-critiques. */
  datesContraintes: DateContrainte[];
}

export interface OptionsChemin {
  /** Écarte les têtes de chemin sous-critique finies avant cet instant (le classeur écartait d'office celles des années passées) ; absent : aucune n'est écartée. */
  sousCritiquesDepuis?: Instant;
}

function recaps(pa: PlanningAnalyse, t: TacheAnalyse): { cle: string; nom: string }[] {
  const liste: { cle: string; nom: string }[] = [];
  for (let p = t.parent === null ? undefined : pa.index.get(t.parent); p && liste.length < NIVEAUX_RECAP; p = p.parent === null ? undefined : pa.index.get(p.parent)) liste.push({ cle: p.cle, nom: p.nom });
  return liste;
}

/** Chemin de la cible dans un planning (A29, A31 à A33) ; une cible absente rend un chemin vide qui le dit. */
export function chemin(planning: PlanningLu, cible: string, parametres: Parametres, options: OptionsChemin = {}): Chemin {
  const pa = analyser(planning);
  const depart = pa.index.get(cible);
  if (!depart) return { planning, parametres, cible, trouvee: false, taches: [], sousCritiques: [], datesContraintes: [] };
  const seuil = valeur(parametres, "chemins.pilotage");
  const chaine = chainePilotante(pa, depart);

  const taches: TacheChemin[] = chaine.map((t, i) => {
    const amont = chaine[i + 1];
    const liens = liensDe(pa, t);
    const pilotant = amont ? liens.find((l) => l.pilotant)! : null;
    return { ...maillon(t), niveau: t.niveau, jalon: estJalon(t), duree: t.duree, liens, pilotant, ecartPilotant: amont ? ecart(amont.fin, t.debut) : null, recaps: recaps(pa, t), debutPilotage: null, finPilotage: null, critique: t.critique, margeTotale: t.margeTotale };
  });
  taches.forEach((t, i) => {
    if (Math.abs(t.pilotant?.decalage ?? 0) < seuil) t.debutPilotage = t.debut;
    if (i === 0 || Math.abs(taches[i - 1].pilotant!.decalage) < seuil) t.finPilotage = t.fin;
  });

  // Les chaînes amont se rejoignent : un seul maillon par tâche, partagé par toutes les chaînes qui y passent.
  const maillons = new Map<string, Maillon>();
  const partage = (t: TacheAnalyse): Maillon => {
    const connu = maillons.get(t.cle) ?? maillon(t);
    maillons.set(t.cle, connu);
    return connu;
  };
  // R-sous-critique : chaque prédécesseur daté et non pilotant d'une tâche du chemin est la tête d'un chemin sous-critique.
  const sousCritiques: SousCritique[] = [];
  chaine.forEach((t, i) => {
    for (const l of taches[i].liens) {
      if (l === taches[i].pilotant || l.margeLibre === null) continue;
      const tete = pa.index.get(l.de)!;
      if (options.sousCritiquesDepuis !== undefined && tete.fin !== null && tete.fin < options.sousCritiquesDepuis) continue;
      sousCritiques.push({ tete: partage(tete), successeur: { cle: t.cle, nom: t.nom }, type: l.type, decalage: l.decalage, margeLibre: l.margeLibre, chaine: chainePilotante(pa, tete).map(partage) });
    }
  });
  sousCritiques.sort((a, b) => a.margeLibre - b.margeLibre);

  const datesContraintes: DateContrainte[] = [];
  const ajouter = (m: Maillon, origine: DateContrainte["origine"]): void => {
    if (m.enDateContrainte && !datesContraintes.some((d) => d.cle === m.cle)) datesContraintes.push({ cle: m.cle, nom: m.nom, debut: m.debut, fin: m.fin, dateContrainte: m.dateContrainte, enDateContrainte: true, origine });
  };
  for (const t of taches) ajouter(t, "chemin");
  for (const s of sousCritiques) for (const m of s.chaine) ajouter(m, "sous-critique");

  return { planning, parametres, cible, trouvee: true, taches, sousCritiques, datesContraintes };
}

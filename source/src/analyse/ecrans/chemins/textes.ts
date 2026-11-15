// Textes et tons de l'écran Chemins : lien pilotant, jours signés, types d'écart de l'évolution avec leur couleur (celle de l'onglet « ecart M_M-1 » du classeur ramenée aux tons de l'interface), verdicts.
import { formaterNombre, type Ton } from "../../../ui";
import type { LienAnalyse, LigneEvolution, TypeEcart, VerdictEvolution } from "../../calcul";

/** Jours ouvrés : « 12 j » ; avec `signe` : « +3 j », « −2 j » ; vide pour null. */
export const jours = (n: number | null, signe = false): string => (n === null ? "" : formaterNombre(n, { signe, unite: "j" }));

/** Lien écrit comme dans MS Project : « FD », « DD +2 j ». */
export const texteLien = (l: Pick<LienAnalyse, "type" | "decalage"> | null): string => (l === null ? "" : l.decalage ? `${l.type} ${jours(l.decalage, true)}` : l.type);

/** Libellé et ton de chaque type d'écart, dans l'ordre des priorités du classeur. */
export const TYPES_ECART: Record<TypeEcart, { libelle: string; ton: Ton; aide: string }> = {
  "ajout-lien": { libelle: "Ajout lien", ton: "avertissement", aide: "Le pilotant de M n'était pas un prédécesseur de l'activité en M-1 : un lien a été ajouté." },
  nouvelle: { libelle: "Nouvelle", ton: "info", aide: "Activité absente de M-1 : sa durée s'ajoute au chemin." },
  "suppression-lien": { libelle: "Suppression lien", ton: "defavorable", aide: "Le pilotant de M-1 n'est plus un prédécesseur de l'activité en M." },
  constante: { libelle: "Activité constante", ton: "favorable", aide: "Ni durée, ni décalage, ni calendrier, ni contrainte, ni pilotant n'ont changé." },
  duree: { libelle: "Evo durée", ton: "accent", aide: "La durée de l'activité a changé ; ce type masque les autres." },
  pilotant: { libelle: "Evo pred critique", ton: "neutre", aide: "Le prédécesseur pilotant a changé, le lien existait déjà." },
  contrainte: { libelle: "Evo date contrainte", ton: "discret", aide: "La date de contrainte est nouvelle, supprimée ou décalée." },
  calendrier: { libelle: "Evo calendrier", ton: "info", aide: "Écart que ni la durée ni le décalage n'expliquent, au-delà de la tolérance de calendrier." },
  decalage: { libelle: "Evo décalage", ton: "discret", aide: "Le décalage du lien pilotant a changé." },
};

/** Libellé affiché du type d'écart d'une ligne : le nom du lien ajouté ou supprimé, comme le classeur. */
export function libelleEcart(l: LigneEvolution): string {
  if (l.type === "ajout-lien") return `Ajout lien ${l.pilotantM?.nom ?? ""}`.trim();
  if (l.type === "suppression-lien") return `Suppression lien ${l.pilotantM1?.nom ?? ""}`.trim();
  if (l.type === "pilotant") return `Evo pred critique ${l.pilotantM1?.nom ?? "(pas de pilotant en M-1)"}`;
  return TYPES_ECART[l.type].libelle;
}

export const VERDICTS: Record<VerdictEvolution, { titre: string; ton: Ton; texte: string }> = {
  inchange: { titre: "Pas d'évolution du chemin", ton: "favorable", texte: "La cible suit les mêmes prédécesseurs pilotants en M et en M-1." },
  evolue: { titre: "Le chemin a évolué", ton: "avertissement", texte: "À partir du point de divergence, la cible ne suit plus les mêmes prédécesseurs pilotants." },
  "cible-absente-m": { titre: "Cible absente de M", ton: "defavorable", texte: "La cible n'est pas dans la version M : rien à comparer." },
  "cible-absente-m1": { titre: "Cible absente de M-1", ton: "info", texte: "La cible est nouvelle dans M : chaque activité de son chemin est comparée à M-1, sans point de divergence ni bilan." },
  "sans-m1": { titre: "Pas de version M-1", ton: "neutre", texte: "Choisissez une version de comparaison pour lire l'évolution du chemin." },
};

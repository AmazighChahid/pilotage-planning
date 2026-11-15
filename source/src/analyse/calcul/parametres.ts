// Paramètres réglables de l'analyse (R-seuils) : leur définition, leur valeur par défaut, leur lecture. L'écran Paramètres se construit sur DEFINITIONS.
import type { DefinitionParametre, Parametres } from "../types";
import { PARAMETRES_CHEMINS } from "./parametresChemins";
import { PARAMETRES_QUALITE } from "./parametresQualite";

/** Tous les paramètres, dans l'ordre de l'écran. */
export const DEFINITIONS: DefinitionParametre[] = [...PARAMETRES_QUALITE, ...PARAMETRES_CHEMINS];

const parCle = (): Map<string, DefinitionParametre> => new Map(DEFINITIONS.map((d) => [d.cle, d]));

/** Valeur d'un paramètre : celle de l'étude, sinon sa valeur par défaut ; une clé inconnue est une erreur de code. */
export function valeur(parametres: Parametres, cle: string): number {
  const definition = parCle().get(cle);
  if (!definition) throw new Error(`Paramètre inconnu : « ${cle} ».`);
  return parametres[cle] ?? definition.defaut;
}

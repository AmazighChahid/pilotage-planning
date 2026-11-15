// Gabarits (F51), partie pure : appliquer un gabarit à un document en gardant ce qui tient aux plannings, écrire et relire un fichier .mpgabarit.
import { GABARITS, modifierGraphique } from "../../modele";
import type { DocumentMP, Gabarit } from "../../types";

/** Extension des fichiers de gabarit. */
export const EXTENSION_GABARIT = ".mpgabarit";
// Marque et version du format de fichier.
const FORMAT = "mpgabarit";
const VERSION = 1;

/** Le document mis au gabarit : tout le graphique vient du gabarit, sauf éléments, retouches, objets, liens et noms de couloirs (gardés), titre et sous-titre saisis, instantané de comparaison ; les natures portées par un élément et absentes du gabarit sont gardées en fin de liste. Les sélections des sources ne changent pas. */
export function appliquerGabarit(doc: DocumentMP, gabarit: Gabarit): DocumentMP {
  const g = doc.graphique;
  const reglages = structuredClone(gabarit.graphique);
  const portees = g.natures.filter((n) => !reglages.natures.some((m) => m.id === n.id) && g.elements.some((e) => e.nature === n.id));
  return modifierGraphique(doc, { ...reglages, gabarit: gabarit.nom, natures: [...reglages.natures, ...portees], titre: { ...reglages.titre, texte: g.titre.texte, sousTitre: g.titre.sousTitre }, comparerA: g.comparerA });
}

/** Texte du fichier d'un gabarit (JSON). */
export const gabaritEnFichier = (gabarit: Gabarit): string => JSON.stringify({ format: FORMAT, version: VERSION, gabarit: { ...gabarit, integre: false } }, null, 2);

/** Gabarit lu d'un fichier .mpgabarit ; les réglages absents prennent ceux du gabarit par défaut. Un fichier qui n'est pas un gabarit lève une erreur qui dit pourquoi. */
export function lireGabarit(texte: string, fichier: string): Gabarit {
  let lu: unknown;
  try {
    lu = JSON.parse(texte);
  } catch (e) {
    throw new Error(`« ${fichier} » n'est pas un gabarit : JSON illisible (${(e as Error).message}).`);
  }
  const enveloppe = lu as { format?: unknown; version?: unknown; gabarit?: Partial<Gabarit> };
  if (enveloppe?.format !== FORMAT) throw new Error(`« ${fichier} » n'est pas un gabarit Master plan (format « ${String(enveloppe?.format)} », attendu « ${FORMAT} »).`);
  if (enveloppe.version !== VERSION) throw new Error(`« ${fichier} » : version ${String(enveloppe.version)} du format de gabarit, seule la version ${VERSION} se lit.`);
  const g = enveloppe.gabarit;
  if (!g || typeof g.nom !== "string" || !g.nom.trim() || typeof g.graphique !== "object" || g.graphique === null) throw new Error(`« ${fichier} » : le gabarit n'a pas de nom ou pas de réglages.`);
  const defaut = GABARITS[0];
  return { nom: g.nom.trim(), description: typeof g.description === "string" ? g.description : "", integre: false, graphique: { ...structuredClone(defaut.graphique), ...g.graphique, gabarit: g.nom.trim() }, selection: g.selection ?? structuredClone(defaut.selection) };
}

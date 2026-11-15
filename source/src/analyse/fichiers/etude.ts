// Fichier de l'étude (A02) : une archive « .analyse » qui contient etude.json ; écriture, et lecture avec contrôle de la version.
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { Etude } from "../types";

export const EXTENSION = ".analyse";
const ENTREE = "etude.json";
// Version de l'étude que cette page sait lire.
const VERSION: Etude["version"] = 1;

const brut = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Archive de l'étude, prête à écrire sur le disque. */
export function ecrireEtude(etude: Etude): Uint8Array {
  return zipSync({ [ENTREE]: strToU8(JSON.stringify(etude)) }, { level: 6 });
}

/** Étude lue d'une archive ; un fichier qui n'en est pas une, ou d'une version inconnue, lève une erreur qui le dit. */
export function lireEtude(octets: Uint8Array): Etude {
  let entrees: Record<string, Uint8Array>;
  try {
    entrees = unzipSync(octets, { filter: (entree) => entree.name === ENTREE });
  } catch (e) {
    throw new Error(`Ce fichier n'est pas une étude Analyse planning : ce n'est pas une archive .analyse (${brut(e)}).`);
  }
  const contenu = entrees[ENTREE];
  if (!contenu) throw new Error("Ce fichier n'est pas une étude Analyse planning : l'archive ne contient pas etude.json.");
  let lu: unknown;
  try {
    lu = JSON.parse(strFromU8(contenu));
  } catch (e) {
    throw new Error(`Étude abîmée : etude.json est illisible (${brut(e)}).`);
  }
  if (typeof lu !== "object" || lu === null || !("version" in lu)) throw new Error("Ce fichier n'est pas une étude Analyse planning : etude.json ne porte pas de version.");
  const version = lu.version;
  if (typeof version === "number" && version > VERSION) throw new Error(`Cette étude vient d'une version plus récente d'Analyse planning (version ${version} ; cette page lit la version ${VERSION}) : ouvre-la avec la dernière page livrée.`);
  if (version !== VERSION) throw new Error(`Version d'étude inconnue : « ${String(version)} ».`);
  // Une étude enregistrée avant le 21/11/2026 porte un champ « historique » désormais calculé : il est écarté.
  const { historique: _historique, ...etude } = lu as Etude & { historique?: unknown };
  if (!Array.isArray(etude.versions) || typeof etude.parametres !== "object" || etude.parametres === null || !Array.isArray(etude.journal)) throw new Error("Étude abîmée : versions, paramètres ou journal manquent dans etude.json.");
  return etude;
}

/** Nom de fichier proposé pour un titre : caractères interdits par Windows remplacés, extension ajoutée. */
export function nomDeFichier(titre: string): string {
  const base = titre.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 120) || "Analyse planning";
  return `${base}${EXTENSION}`;
}

/** Vrai pour un nom de fichier d'étude. */
export const estEtude = (nom: string): boolean => nom.toLowerCase().endsWith(EXTENSION);

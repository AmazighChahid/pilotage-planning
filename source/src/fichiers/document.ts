// Fichier du document (F02) : une archive « .masterplan » qui contient document.json ; écriture, et lecture avec contrôle de la version.
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { DocumentMP } from "../types";

export const EXTENSION = ".masterplan";
const ENTREE = "document.json";
// Version du document que cette page sait lire.
const VERSION: DocumentMP["version"] = 1;

const brut = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Archive du document, prête à écrire sur le disque. */
export function ecrireDocument(doc: DocumentMP): Uint8Array {
  return zipSync({ [ENTREE]: strToU8(JSON.stringify(doc)) }, { level: 6 });
}

/** Document lu d'une archive ; un fichier qui n'en est pas un, ou d'une version inconnue, lève une erreur qui le dit. */
export function lireDocument(octets: Uint8Array): DocumentMP {
  let entrees: Record<string, Uint8Array>;
  try {
    entrees = unzipSync(octets, { filter: (entree) => entree.name === ENTREE });
  } catch (e) {
    throw new Error(`Ce fichier n'est pas un document Master plan : ce n'est pas une archive .masterplan (${brut(e)}).`);
  }
  const contenu = entrees[ENTREE];
  if (!contenu) throw new Error("Ce fichier n'est pas un document Master plan : l'archive ne contient pas document.json.");
  let lu: unknown;
  try {
    lu = JSON.parse(strFromU8(contenu));
  } catch (e) {
    throw new Error(`Document Master plan abîmé : document.json est illisible (${brut(e)}).`);
  }
  if (typeof lu !== "object" || lu === null || !("version" in lu)) throw new Error("Ce fichier n'est pas un document Master plan : document.json ne porte pas de version.");
  const version = lu.version;
  if (typeof version === "number" && version > VERSION) throw new Error(`Ce document vient d'une version plus récente de Master plan (version ${version} ; cette page lit la version ${VERSION}) : ouvrez-le avec la dernière page livrée.`);
  if (version !== VERSION) throw new Error(`Version de document inconnue : «\u00a0${String(version)}\u00a0».`);
  const doc = lu as DocumentMP;
  if (!Array.isArray(doc.sources) || !Array.isArray(doc.instantanes) || typeof doc.graphique !== "object" || doc.graphique === null) throw new Error("Document Master plan abîmé : sous-projets, mises à jour ou graphique manquent dans document.json.");
  return doc;
}

/** Nom de fichier proposé pour un titre : caractères interdits par Windows remplacés, extension ajoutée. */
export function nomDeFichier(titre: string, suffixe = ""): string {
  const base = titre.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 120) || "Master plan";
  return `${base}${suffixe}${EXTENSION}`;
}

/** Vrai pour un nom de fichier de document. */
export const estDocument = (nom: string): boolean => nom.toLowerCase().endsWith(EXTENSION);

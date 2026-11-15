// Entrée du module lecture : un fichier de planning (.mpp, XML MS Project, .xer, Excel, CSV) → PlanningLu, sous Node comme dans le navigateur.
import type { CorrespondanceTableau, FormatSource, PlanningLu } from "../types";
import { avancementsHorsBornes, verifierCles } from "./commun";
import { lireMpp } from "./mpp";
import { lireMspdi } from "./mspdi";
import { devinerCorrespondance, lireFeuille, lireFeuilles, premieresLignes, type Fichier } from "./tableau";
import { lireXer, projetsDuXer as projetsXer, type ProjetXer } from "./xer";

export { devinerCorrespondance };
export type { ProjetXer };

// Extensions reconnues.
const EXTENSIONS: Record<string, FormatSource> = { mpp: "mpp", mpt: "mpp", xml: "mspdi", xer: "xer", xlsx: "excel", xlsm: "excel", csv: "csv", txt: "csv" };

/** Format d'un fichier : par son extension, sinon par son contenu. */
function reconnaitre({ nom, octets }: Fichier): FormatSource {
  const extension = /\.([^.\\/]+)$/.exec(nom)?.[1].toLowerCase() ?? "";
  // Conteneur OLE : .mpp, mais aussi classeur chiffré par mot de passe ou ancien .xls.
  const ole = octets[0] === 0xd0 && octets[1] === 0xcf && octets[2] === 0x11 && octets[3] === 0xe0;
  if (extension === "xls") throw new Error("Ce classeur est à l'ancien format .xls : ouvrez-le dans Excel et enregistrez-le au format .xlsx.");
  const format = EXTENSIONS[extension];
  if (format === "excel" && ole) throw new Error("Ce classeur est protégé par un mot de passe : ouvrez-le dans Excel, retirez le mot de passe (Fichier › Informations › Protéger le classeur) puis enregistrez-le.");
  if (format) return format;
  if (ole) return "mpp";
  if (octets[0] === 0x50 && octets[1] === 0x4b) return "excel";
  const debut = new TextDecoder("utf-8").decode(octets.subarray(0, 64)).trimStart();
  if (debut.startsWith("ERMHDR")) return "xer";
  if (debut.startsWith("<")) return "mspdi";
  return "csv";
}

/** Feuille d'un tableau désignée par la correspondance ; à défaut, la première qui a des en-têtes. */
async function feuilleChoisie(fichier: Fichier, format: "excel" | "csv", feuille: string | null) {
  const feuilles = await lireFeuilles(fichier, format);
  const choisie = feuille === null ? feuilles.find((f) => f.entetes.length) : feuilles.find((f) => f.nom === feuille);
  if (!choisie) throw new Error(feuille === null ? "Ce tableau ne contient aucune ligne d'en-têtes (au moins deux colonnes titrées)." : `La feuille « ${feuille} » est introuvable dans ce classeur.`);
  return choisie;
}

/** Options de lecture : `projetXer`, identifiant du projet à lire dans un XER qui en exporte plusieurs (voir projetsDuXer). */
export interface OptionsLecture { projetXer?: string }

/** Projets exportés d'un XER : à proposer quand il y en a plusieurs. */
export function projetsDuXer(fichier: Fichier): ProjetXer[] {
  return projetsXer(fichier.octets);
}

/** Lit un planning ; la correspondance des colonnes ne sert qu'aux tableaux (devinée si absente) ; sans option, un XER à plusieurs projets rend le premier, avec un avertissement. */
export async function lirePlanning(fichier: Fichier, correspondance?: CorrespondanceTableau, options?: OptionsLecture): Promise<PlanningLu> {
  const format = reconnaitre(fichier);
  let planning: PlanningLu;
  if (format === "mpp") planning = lireMpp(fichier.nom, fichier.octets);
  else if (format === "mspdi") planning = lireMspdi(fichier.nom, new TextDecoder("utf-8").decode(fichier.octets));
  else if (format === "xer") planning = lireXer(fichier.nom, fichier.octets, options?.projetXer);
  else {
    const f = await feuilleChoisie(fichier, format, correspondance?.feuille ?? null);
    planning = lireFeuille(fichier.nom, format, f, correspondance ?? devinerCorrespondance(f.entetes, f.nom));
  }
  verifierCles(planning.taches);
  // Avancement hors de 0 à 100 % : gardé tel quel, signalé.
  const hors = avancementsHorsBornes(planning.taches);
  if (hors) planning.avertissements.push(hors);
  return planning;
}

/** Feuilles d'un tableau Excel ou CSV, avec leurs en-têtes, leur nombre de lignes de données et les cinq premières en texte. */
export async function apercuTableau(fichier: Fichier): Promise<{ feuilles: { nom: string; entetes: string[]; lignes: number; apercu: string[][] }[] }> {
  const format = reconnaitre(fichier);
  if (format !== "excel" && format !== "csv") throw new Error("Ce fichier n'est pas un tableau Excel ou CSV.");
  const feuilles = await lireFeuilles(fichier, format);
  return { feuilles: feuilles.map((f) => ({ nom: f.nom, entetes: f.entetes, lignes: f.lignes.length, apercu: premieresLignes(f, 5) })) };
}

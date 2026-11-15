// Résultats de la palette : commandes cherchées, classées, groupées par section (50 au plus par section), la meilleure en tête ; sans saisie, récentes puis commandes de l'écran, sans les éléments.
import type { NomIcone } from "../ui";
import { evaluer, motsDe, preparer, type Passage, type Prepare } from "./recherche";

export type Section = "recentes" | "document" | "edition" | "inserer" | "miseEnForme" | "affichage" | "panneaux" | "instantanes" | "exporter" | "zoom" | "elements" | "aide";

export interface Commande {
  /** Identifiant stable d'une session à l'autre : il retient les commandes récentes. */
  id: string;
  section: Exclude<Section, "recentes">;
  libelle: string;
  detail?: string;
  /** Mots cherchés en plus du libellé (synonymes, sous-projet d'un élément), moins pesants. */
  cles?: string;
  icone: NomIcone;
  raccourci?: string;
  /** Rang dans l'écran courant : les plus utiles d'abord quand rien n'est saisi, et à score égal. */
  poids?: number;
  executer(): void;
}

export interface CommandePrete extends Commande { prete: { libelle: Prepare; cles: Prepare | null } }
export interface Trouvee { commande: CommandePrete; passages: Passage[] }
export interface Groupe { section: Section; elements: Trouvee[]; total: number }

export const TITRES: Record<Section, string> = { recentes: "Récentes", document: "Document", edition: "Édition", inserer: "Insérer", miseEnForme: "Mise en forme", affichage: "Affichage", panneaux: "Panneaux", instantanes: "Mises à jour", exporter: "Exporter", zoom: "Zoom", elements: "Aller à une phase ou un jalon", aide: "Aide et préférences" };
const ORDRE: Section[] = ["document", "edition", "inserer", "miseEnForme", "affichage", "panneaux", "instantanes", "exporter", "zoom", "elements", "aide"];
/** Sections trop longues pour être listées sans saisie. */
const SUR_SAISIE: Section[] = ["elements"];
export const MAXIMUM_PAR_SECTION = 50;
const RECENTES = 5;

export const preparerTout = (commandes: Commande[]): CommandePrete[] => commandes.map((c) => ({ ...c, prete: { libelle: preparer(c.libelle), cles: c.cles || c.detail ? preparer(`${c.detail ?? ""} ${c.cles ?? ""}`) : null } }));

export function classer(commandes: CommandePrete[], saisie: string, recentes: string[]): Groupe[] {
  const mots = motsDe(saisie);
  if (!mots.length) {
    const parId = new Map(commandes.map((c) => [c.id, c]));
    const dernieres = recentes.flatMap((id) => parId.get(id) ?? []).slice(0, RECENTES).map((commande) => ({ commande, passages: [] }));
    const groupes = ORDRE.filter((s) => !SUR_SAISIE.includes(s)).map((section): Groupe => {
      const elements = commandes.filter((c) => c.section === section).sort((a, b) => (b.poids ?? 0) - (a.poids ?? 0)).slice(0, MAXIMUM_PAR_SECTION).map((commande) => ({ commande, passages: [] }));
      return { section, elements, total: elements.length };
    });
    return [{ section: "recentes" as const, elements: dernieres, total: dernieres.length }, ...groupes].filter((g) => g.elements.length);
  }
  const parSection = new Map<Section, { trouvee: Trouvee; score: number }[]>();
  for (const commande of commandes) {
    const correspondance = evaluer(mots, commande.prete.libelle, commande.prete.cles);
    if (!correspondance) continue;
    const liste = parSection.get(commande.section) ?? [];
    liste.push({ trouvee: { commande, passages: correspondance.passages }, score: correspondance.score + (commande.poids ?? 0) / 10 });
    parSection.set(commande.section, liste);
  }
  const groupes = [...parSection].map(([section, liste]) => {
    liste.sort((a, b) => b.score - a.score);
    return { groupe: { section, elements: liste.slice(0, MAXIMUM_PAR_SECTION).map((x) => x.trouvee), total: liste.length }, meilleur: liste[0].score };
  });
  return groupes.sort((a, b) => b.meilleur - a.meilleur || ORDRE.indexOf(a.groupe.section) - ORDRE.indexOf(b.groupe.section)).map((g) => g.groupe);
}

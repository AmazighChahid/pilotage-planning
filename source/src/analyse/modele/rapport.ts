// Saisies du rapport A4 (A64) : les cinq zones libres et les deux logos de l'en-tête, gardés dans l'étude d'une analyse à l'autre ; opérations pures, et nom du fichier PDF horodaté (A65).
import type { Instant } from "../../types";
import type { Etude, SaisiesRapport } from "../types";

/** Zone de saisie du rapport : les trois décisions demandées sont trois zones. */
export type ZoneRapport = "risques" | "actionsCorrectives" | "decision1" | "decision2" | "decision3" | "actionsEngagees" | "prochaineRevue";

/** Zones dans l'ordre de la page, avec leur titre. */
export const ZONES_RAPPORT: { zone: ZoneRapport; titre: string }[] = [
  { zone: "risques", titre: "Risques et points durs" },
  { zone: "decision1", titre: "Décision demandée 1" },
  { zone: "decision2", titre: "Décision demandée 2" },
  { zone: "decision3", titre: "Décision demandée 3" },
  { zone: "actionsEngagees", titre: "Actions engagées" },
  { zone: "prochaineRevue", titre: "Prochaine revue" },
  { zone: "actionsCorrectives", titre: "Actions correctives proposées" },
];

const DECISIONS: Partial<Record<ZoneRapport, 0 | 1 | 2>> = { decision1: 0, decision2: 1, decision3: 2 };

/** Texte d'une zone. */
export function texteZone(saisies: SaisiesRapport, zone: ZoneRapport): string {
  const rang = DECISIONS[zone];
  if (rang !== undefined) return saisies.decisions[rang];
  return saisies[zone as Exclude<ZoneRapport, "decision1" | "decision2" | "decision3">];
}

/** Écrit le texte d'une zone ; un texte inchangé rend la même étude. */
export function saisirRapport(etude: Etude, zone: ZoneRapport, texte: string): Etude {
  if (texteZone(etude.rapport, zone) === texte) return etude;
  const rang = DECISIONS[zone];
  if (rang === undefined) return { ...etude, rapport: { ...etude.rapport, [zone]: texte } };
  const decisions: SaisiesRapport["decisions"] = [...etude.rapport.decisions];
  decisions[rang] = texte;
  return { ...etude, rapport: { ...etude.rapport, decisions } };
}

/** Vide les cinq zones, logos gardés ; déjà vides : la même étude. */
export function viderRapport(etude: Etude): Etude {
  const vide = ZONES_RAPPORT.every(({ zone }) => texteZone(etude.rapport, zone) === "");
  return vide ? etude : { ...etude, rapport: { ...etude.rapport, risques: "", actionsCorrectives: "", decisions: ["", "", ""], actionsEngagees: "", prochaineRevue: "" } };
}

/** Emplacement d'un logo dans l'en-tête du rapport. */
export type CoteLogo = "gauche" | "droite";
const CHAMP_LOGO: Record<CoteLogo, "logoGauche" | "logoDroite"> = { gauche: "logoGauche", droite: "logoDroite" };
/** Poids maximal d'une image de logo : l'étude la garde en URL de données. */
export const LOGO_OCTETS_MAX = 400 * 1024;
/** Types d'image admis, avec leur nom en clair. */
export const TYPES_LOGO: Record<string, string> = { "image/png": "PNG", "image/jpeg": "JPG", "image/svg+xml": "SVG" };

/** Logo d'un emplacement ; null : vide. */
export const logoDe = (saisies: SaisiesRapport, cote: CoteLogo): string | null => saisies[CHAMP_LOGO[cote]] ?? null;

/** Refus d'une image proposée comme logo, en clair ; null : admise. */
export function refusLogo(nom: string, type: string, octets: number): string | null {
  if (!(type in TYPES_LOGO)) return `« ${nom} » n'est pas une image PNG, JPG ou SVG (type lu : ${type || "inconnu"}).`;
  if (octets > LOGO_OCTETS_MAX) return `« ${nom} » est trop lourde pour un logo : ${Math.ceil(octets / 1024)} Ko, ${LOGO_OCTETS_MAX / 1024} Ko au plus.`;
  return null;
}

/** Pose (URL de données) ou retire (null) le logo d'un emplacement ; inchangé : la même étude. */
export function poserLogo(etude: Etude, cote: CoteLogo, url: string | null): Etude {
  if (logoDe(etude.rapport, cote) === url) return etude;
  const rapport = { ...etude.rapport };
  if (url === null) delete rapport[CHAMP_LOGO[cote]];
  else rapport[CHAMP_LOGO[cote]] = url;
  return { ...etude, rapport };
}

/** Nombre de zones remplies. */
export const zonesRemplies = (saisies: SaisiesRapport): number => ZONES_RAPPORT.filter(({ zone }) => texteZone(saisies, zone).trim() !== "").length;

/** Nom du PDF du rapport, horodaté à l'export : « Rapport - <titre de l'étude> - 20261121-143005.pdf » ; les caractères interdits dans un nom de fichier sont remplacés. */
export function nomRapport(titre: string, instant: Instant): string {
  const propre = titre.replace(/[\\/:*?"<>|]/g, "-").trim() || "Étude";
  const d = new Date(instant);
  const deux = (n: number) => String(n).padStart(2, "0");
  return `Rapport - ${propre} - ${d.getUTCFullYear()}${deux(d.getUTCMonth() + 1)}${deux(d.getUTCDate())}-${deux(d.getUTCHours())}${deux(d.getUTCMinutes())}${deux(d.getUTCSeconds())}.pdf`;
}

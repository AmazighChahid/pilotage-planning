// Séances 2MLA de l'étude (A52 à A57, A60, A63, A70) : créer, modifier, recalculer et supprimer une séance, saisir une ligne de la revue, appliquer une relecture, modifier la fiche synthèse, la liste des causes, la jauge et les colonnes ajoutées ; opérations pures, chacune rend une nouvelle étude sans toucher à l'ancienne.
import { formater, nouvelId } from "../../modele";
import type { Instant } from "../../types";
import { CAUSES_DEFAUT, COLONNES_DEFAUT_2MLA, evolutionSeance, fenetreSeance, ficheVide, reprendreSaisies, saisirRevue, seance, type EvolutionSeance, type SaisieRevue } from "../calcul";
import type { Cause, CouleurVoyant, Etude, FicheSynthese, LigneRevue, Seance2MLA, Voyant } from "../types";
import { versionDe } from "./etude";

/** Ce qui définit une séance avant ses lignes : la fenêtre, les deux versions, le périmètre. */
export type DefinitionSeance = Pick<Seance2MLA, "date" | "precedente" | "horizon" | "version" | "versionPrecedente" | "perimetre">;

const jj = (instant: Instant): string => formater(instant, "JJ/MM/AAAA");

/** Une saisie à poser sur une ligne de la revue, par sa clé. */
export interface SaisieLigne { cle: string; saisie: SaisieRevue }

/** La séance d'identifiant `id` ; introuvable : erreur qui la nomme. */
export function seanceDe(etude: Etude, id: string): Seance2MLA {
  const s = etude.seances.find((x) => x.id === id);
  if (!s) throw new Error(`Séance 2MLA introuvable dans l'étude « ${etude.titre} » : ${id}.`);
  return s;
}

/** Identifiant que prendra la prochaine séance créée. */
export const prochainIdSeance = (etude: Etude): string => nouvelId("s", etude.seances.map((s) => s.id));

/** Séance la plus récente avant la date ; `sauf` écarte une séance (celle qu'on recalcule) ; null s'il n'y en a pas. */
export function seancePrecedente(etude: Etude, date: Instant, sauf?: string): Seance2MLA | null {
  const avant = etude.seances.filter((s) => s.id !== sauf && s.date < date);
  return avant.length ? avant.reduce((a, b) => (b.date > a.date ? b : a)) : null;
}

/** A52 : définition proposée pour une séance à cette date : réunion précédente = date de la séance précédente, sinon réunion − 15 jours ; horizon = réunion + 2 mois ; version revue = M ; version précédente = M-1 ; tout le planning. */
export function seanceProposee(etude: Etude, date: Instant): DefinitionSeance {
  if (etude.m === null) throw new Error(`Étude « ${etude.titre} » sans version M : une séance 2MLA revue un planning.`);
  const fenetre = fenetreSeance(date, seancePrecedente(etude, date)?.date ?? null, etude.parametres);
  return { date, precedente: fenetre.precedente, horizon: fenetre.horizon, version: etude.m, versionPrecedente: etude.m1, perimetre: null };
}

/** Versions qu'une séance cite et que l'étude n'a plus : la séance ne peut plus se recalculer. */
export const versionsManquantes = (etude: Etude, d: DefinitionSeance): string[] => [d.version, d.versionPrecedente].filter((id): id is string => id !== null && !etude.versions.some((v) => v.id === id));

/** A53, A54, A56 : lignes de la revue d'après la définition, reprises de la séance précédente comprises. */
export function lignesSeance(etude: Etude, d: DefinitionSeance, sauf?: string): LigneRevue[] {
  if (d.precedente > d.date) throw new Error(`Réunion précédente (${jj(d.precedente)}) postérieure à la réunion (${jj(d.date)}).`);
  if (d.horizon < d.date) throw new Error(`Horizon (${jj(d.horizon)}) antérieur à la réunion (${jj(d.date)}).`);
  const m = versionDe(etude, d.version).planning;
  const m1 = d.versionPrecedente === null ? null : versionDe(etude, d.versionPrecedente).planning;
  return seance(m, m1, d, seancePrecedente(etude, d.date, sauf), etude.parametres);
}

// Séances rangées par date de réunion.
const ranger = (seances: Seance2MLA[]): Seance2MLA[] => [...seances].sort((a, b) => a.date - b.date);

/** Nom du périmètre pour la fiche : la branche du WBS, la valeur du champ, sinon le projet. */
function nomPerimetre(etude: Etude, d: DefinitionSeance): string {
  if (d.perimetre === null) return etude.projet.nom || etude.titre;
  return versionDe(etude, d.version).planning.taches.find((t) => t.cle === d.perimetre)?.nom ?? d.perimetre;
}

/** A52 : nouvelle séance d'identifiant `id`, ses lignes calculées, sa fiche vide à son périmètre près. */
export function creerSeance(etude: Etude, d: DefinitionSeance, id: string = prochainIdSeance(etude)): Etude {
  if (etude.seances.some((s) => s.id === id)) throw new Error(`Séance 2MLA déjà présente dans l'étude : ${id}.`);
  const nouvelle: Seance2MLA = { id, ...d, lignes: lignesSeance(etude, d), fiche: { ...ficheVide(), perimetre: nomPerimetre(etude, d) } };
  return { ...etude, seances: ranger([...etude.seances, nouvelle]) };
}

const changerSeance = (etude: Etude, id: string, maj: (s: Seance2MLA) => Seance2MLA): Etude => {
  const avant = seanceDe(etude, id);
  const apres = maj(avant);
  return apres === avant ? etude : { ...etude, seances: ranger(etude.seances.map((s) => (s.id === id ? apres : s))) };
};

/** R-saisie : lignes recalculées d'après la définition, sans perdre ce qui est saisi. */
const recalculer = (etude: Etude, s: Seance2MLA): LigneRevue[] => reprendreSaisies(lignesSeance(etude, s, s.id), s.lignes);

/** Change la définition d'une séance (fenêtre, versions, périmètre) ; ses lignes se recalculent, les saisies restent. */
export const modifierSeance = (etude: Etude, id: string, maj: Partial<DefinitionSeance>): Etude => changerSeance(etude, id, (s) => {
  const nouvelle = { ...s, ...maj };
  return { ...nouvelle, lignes: recalculer(etude, nouvelle) };
});

/** Recalcule les lignes d'une séance (planning ou paramètres changés) ; les saisies restent. */
export const recalculerSeance = (etude: Etude, id: string): Etude => changerSeance(etude, id, (s) => ({ ...s, lignes: recalculer(etude, s) }));

// Ligne calculée avant le 25/11/2026 : sans jugements ni avancement, elle n'est pas en retard pour autant.
const commeAvant = ({ jugements: _jugements, realise: _realise, ...ligne }: LigneRevue): LigneRevue => ligne;

/** Vrai si les lignes de la séance sont celles que donnerait un recalcul : sinon le planning, la séance précédente ou les paramètres ont changé depuis. */
export function seanceAJour(etude: Etude, s: Seance2MLA): boolean {
  const enregistrees = new Map(s.lignes.map((l) => [l.cle, l]));
  return JSON.stringify(recalculer(etude, s).map((l) => (enregistrees.get(l.cle)?.jugements ? l : commeAvant(l)))) === JSON.stringify(s.lignes);
}

/** Évolution des tâches de la séance depuis sa version précédente (statuts de l'écran Écarts, tâches supprimées de sa fenêtre) ; null sans version précédente. */
export const evolutionDe = (etude: Etude, s: Seance2MLA): EvolutionSeance | null => (s.versionPrecedente === null ? null : evolutionSeance(versionDe(etude, s.version).planning, versionDe(etude, s.versionPrecedente).planning, s, etude.parametres));

export function supprimerSeance(etude: Etude, id: string): Etude {
  seanceDe(etude, id);
  return { ...etude, seances: etude.seances.filter((s) => s.id !== id) };
}

/** A55 : pose une saisie sur une ligne de la revue ; une ligne absente est une erreur qui la nomme. */
export const saisirLigne = (etude: Etude, id: string, cle: string, saisie: SaisieRevue): Etude => appliquerSaisies(etude, id, [{ cle, saisie }]);

/** A55, A57 : pose plusieurs saisies d'un coup (relecture du fichier rempli) : un seul pas d'annulation. */
export const appliquerSaisies = (etude: Etude, id: string, saisies: SaisieLigne[]): Etude => changerSeance(etude, id, (s) => {
  const parCle = new Map(saisies.map((x) => [x.cle, x.saisie]));
  for (const cle of parCle.keys()) if (!s.lignes.some((l) => l.cle === cle)) throw new Error(`Ligne « ${cle} » absente de la revue de la séance du ${jj(s.date)}.`);
  return { ...s, lignes: s.lignes.map((l) => (parCle.has(l.cle) ? saisirRevue(l, parCle.get(l.cle)!) : l)) };
});

/** A60 : champs de la fiche synthèse (périmètre, participants, priorités, difficultés, succès, jalons clés, dates de transmission). */
export const modifierFiche = (etude: Etude, id: string, maj: Partial<Omit<FicheSynthese, "voyants">>): Etude => changerSeance(etude, id, (s) => ({ ...s, fiche: { ...s.fiche, ...maj } }));

/** A60 : couleur d'un voyant posée à la main ; null rend la couleur à l'outil. */
export const poserVoyant = (etude: Etude, id: string, voyant: Voyant, couleur: CouleurVoyant | null): Etude => changerSeance(etude, id, (s) => (s.fiche.voyants[voyant] === couleur ? s : { ...s, fiche: { ...s.fiche, voyants: { ...s.fiche.voyants, [voyant]: couleur } } }));

// ─────────────────────────────────────────────────────────────── Causes et jauge

const memeCode = (a: string, b: string): boolean => a.trim().toLocaleLowerCase("fr") === b.trim().toLocaleLowerCase("fr");

function verifierCode(etude: Etude, code: string, sauf?: string): void {
  if (!code.trim()) throw new Error("Une cause a besoin d'un code : il est vide.");
  const double = etude.causes.find((c) => c.code !== sauf && memeCode(c.code, code));
  if (double) throw new Error(`La cause « ${double.code} » existe déjà dans la liste de l'étude.`);
}

/** Ajoute une cause à la fin de la liste de l'étude. */
export function ajouterCause(etude: Etude, cause: Cause): Etude {
  verifierCode(etude, cause.code);
  return { ...etude, causes: [...etude.causes, { code: cause.code.trim(), description: cause.description.trim() }] };
}

/** Renomme ou redécrit une cause ; un code renommé suit dans les lignes de toutes les séances. */
export function modifierCause(etude: Etude, code: string, cause: Cause): Etude {
  if (!etude.causes.some((c) => c.code === code)) throw new Error(`Cause « ${code} » absente de la liste de l'étude.`);
  const nouveau = cause.code.trim();
  verifierCode(etude, nouveau, code);
  const causes = etude.causes.map((c) => (c.code === code ? { code: nouveau, description: cause.description.trim() } : c));
  if (nouveau === code) return { ...etude, causes };
  const seances = etude.seances.map((s) => (s.lignes.some((l) => l.cause === code) ? { ...s, lignes: s.lignes.map((l) => (l.cause === code ? { ...l, cause: nouveau } : l)) } : s));
  return { ...etude, causes, seances };
}

/** Retire une cause de la liste ; les lignes qui la portent la gardent (le bilan la compte toujours), l'écran la dit hors liste. */
export function retirerCause(etude: Etude, code: string): Etude {
  if (!etude.causes.some((c) => c.code === code)) throw new Error(`Cause « ${code} » absente de la liste de l'étude.`);
  return { ...etude, causes: etude.causes.filter((c) => c.code !== code) };
}

/** Nombre de lignes, toutes séances confondues, qui portent la cause. */
export const usagesCause = (etude: Etude, code: string): number => etude.seances.reduce((n, s) => n + s.lignes.filter((l) => l.cause === code).length, 0);

export const rendreCausesParDefaut = (etude: Etude): Etude => ({ ...etude, causes: CAUSES_DEFAUT.map((c) => ({ ...c })) });

/** Jauge du Pareto des causes, en occurrences (au moins 1). */
export function modifierJauge(etude: Etude, jauge: number): Etude {
  if (!Number.isFinite(jauge) || jauge < 1) throw new Error(`Jauge du Pareto : ${jauge} ; elle compte des occurrences, 1 au moins.`);
  return etude.jauge === jauge ? etude : { ...etude, jauge };
}

// ─────────────────────────────────────────────────────────────── Colonnes ajoutées (R-colonnes-2mla)

/** A70 : colonnes ajoutées à la revue et au fichier de préparation ; une étude qui n'en a pas choisi a celles par défaut (Avancement, Terminée). */
export const colonnes2mla = (etude: Etude): string[] => etude.colonnes2mla ?? COLONNES_DEFAUT_2MLA;

/** A70 : choisit les colonnes ajoutées, dans leur ordre d'affichage ; une colonne en double est refusée. */
export function choisirColonnes2mla(etude: Etude, colonnes: string[]): Etude {
  const double = colonnes.find((id, i) => colonnes.indexOf(id) !== i);
  if (double !== undefined) throw new Error(`Colonne 2MLA « ${double} » choisie deux fois.`);
  return etude.colonnes2mla?.join("\n") === colonnes.join("\n") ? etude : { ...etude, colonnes2mla: [...colonnes] };
}

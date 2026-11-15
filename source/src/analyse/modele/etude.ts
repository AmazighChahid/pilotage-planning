// Étude (A02, A04, A07, A08, A10) : opérations pures, chacune rend une nouvelle étude sans toucher à l'ancienne ; versions, choix de M et de M-1, paramètres, fiche du projet, cible, journal.
import { formater, nouvelId } from "../../modele";
import type { Instant, PlanningLu } from "../../types";
import { CAUSES_DEFAUT, dateEtatTableau, DEFINITIONS } from "../calcul";
import type { Etude, GroupeParametre, LigneJournal, Projet, VersionPlanning } from "../types";

/** Titre d'une étude tant qu'aucun planning ne lui a donné le sien. */
export const TITRE_NOUVELLE_ETUDE = "Nouvelle étude";
/** Lignes gardées dans le journal : les plus récentes. */
export const PLAFOND_JOURNAL = 200;
const JAUGE_DEFAUT = 20;

/** Étude vide. */
export function creerEtude(titre: string = TITRE_NOUVELLE_ETUDE): Etude {
  const maintenant = Date.now();
  return { version: 1, id: crypto.randomUUID(), titre, cree: maintenant, modifie: maintenant, projet: { nom: "", responsable: "" }, versions: [], m: null, m1: null, parametres: {}, cible: null, cibles: [], provisions: [], gantts: [], causes: CAUSES_DEFAUT.map((c) => ({ ...c })), jauge: JAUGE_DEFAUT, seances: [], rapport: { risques: "", actionsCorrectives: "", decisions: ["", "", ""], actionsEngagees: "", prochaineRevue: "" }, journal: [] };
}

/** La version d'identifiant `id` ; introuvable : erreur qui la nomme. */
export function versionDe(etude: Etude, id: string): VersionPlanning {
  const version = etude.versions.find((v) => v.id === id);
  if (!version) throw new Error(`Version introuvable dans l'étude « ${etude.titre} » : ${id}.`);
  return version;
}

/** Versions de la plus récente à la plus ancienne par date d'état ; sans date d'état : après les autres ; à égalité, la dernière ajoutée d'abord. */
export function trierVersions(versions: VersionPlanning[]): VersionPlanning[] {
  return [...versions].sort((a, b) => (b.dateEtat ?? -Infinity) - (a.dateEtat ?? -Infinity) || b.ajoutee - a.ajoutee || versions.indexOf(b) - versions.indexOf(a));
}

/** M et M-1 proposés : les deux versions les plus récentes par date d'état. */
export function versionsParDefaut(versions: VersionPlanning[]): { m: string | null; m1: string | null } {
  const [m, m1] = trierVersions(versions);
  return { m: m?.id ?? null, m1: m1?.id ?? null };
}

const majuscule = (texte: string): string => texte.charAt(0).toUpperCase() + texte.slice(1);

/** Libellé proposé à une version : le mois de sa date d'état (« Octobre 2026 »), puis le jour si le mois est pris, puis un numéro ; sans date d'état, le nom du fichier sans extension. */
export function libelleVersion(dateEtat: Instant | null, fichier: string, pris: string[]): string {
  const candidats = dateEtat === null ? [fichier.replace(/\.[^.\\/]+$/, "")] : [majuscule(formater(dateEtat, "MMMM AAAA")), formater(dateEtat, "J MMMM AAAA")];
  const libre = candidats.find((c) => !pris.includes(c));
  if (libre) return libre;
  const base = candidats[candidats.length - 1];
  let n = 2;
  while (pris.includes(`${base} (${n})`)) n++;
  return `${base} (${n})`;
}

/** Date d'état que porte un planning : celle du fichier, sinon celle de la colonne « Status date » d'un tableau (SA-28) ; null : aucune. */
export const dateEtatLue = (planning: PlanningLu): Instant | null => planning.dateEtat ?? dateEtatTableau(planning);

/** Ajoute un planning lu comme version, à sa date d'état ; M et M-1 redeviennent les deux versions les plus récentes (la version suivante fait de M le nouveau M-1). `fichierModifie` : date du fichier source, quand elle est connue. */
export function ajouterVersion(etude: Etude, planning: PlanningLu, ajoutee: Instant = Date.now(), fichierModifie: Instant | null = null): Etude {
  const dateEtat = dateEtatLue(planning);
  const version: VersionPlanning = { id: nouvelId("v", etude.versions.map((v) => v.id)), libelle: libelleVersion(dateEtat, planning.fichier, etude.versions.map((v) => v.libelle)), dateEtat, ajoutee, planning, ...(fichierModifie === null ? {} : { fichierModifie }) };
  const versions = [...etude.versions, version];
  return { ...etude, versions, ...versionsParDefaut(versions) };
}

/** SA-47 : remplace le planning d'une version par sa relecture ; la version garde son identifiant, son libellé, son rôle M ou M-1 et ce qui s'y rattache ; sa date d'état et la date du fichier deviennent celles du fichier relu. */
export function remplacerVersion(etude: Etude, id: string, planning: PlanningLu, fichierModifie: Instant | null = null): Etude {
  versionDe(etude, id);
  const remplacer = (v: VersionPlanning): VersionPlanning => {
    const { fichierModifie: _ancienne, ...reste } = v;
    return { ...reste, planning, dateEtat: dateEtatLue(planning), ...(fichierModifie === null ? {} : { fichierModifie }) };
  };
  return { ...etude, versions: etude.versions.map((v) => (v.id === id ? remplacer(v) : v)) };
}

/** Retire une version ; si elle était M ou M-1, le choix revient aux deux plus récentes. */
export function retirerVersion(etude: Etude, id: string): Etude {
  versionDe(etude, id);
  const versions = etude.versions.filter((v) => v.id !== id);
  const choix = etude.m === id || etude.m1 === id ? versionsParDefaut(versions) : { m: etude.m, m1: etude.m1 };
  return { ...etude, versions, ...choix };
}

/** Choisit la version analysée et la version de comparaison ; M-1 null : analyse sans comparaison. */
export function choisirVersions(etude: Etude, m: string, m1: string | null): Etude {
  versionDe(etude, m);
  if (m1 !== null) versionDe(etude, m1);
  if (m === m1) throw new Error(`M et M-1 sont la même version (« ${versionDe(etude, m).libelle} ») : la comparaison ne montrerait aucun écart.`);
  return etude.m === m && etude.m1 === m1 ? etude : { ...etude, m, m1 };
}

const changerVersion = (etude: Etude, id: string, maj: Partial<VersionPlanning>): Etude => {
  versionDe(etude, id);
  return { ...etude, versions: etude.versions.map((v) => (v.id === id ? { ...v, ...maj } : v)) };
};

/** Corrige la date d'état d'une version ; le planning lu garde celle du fichier. */
export const corrigerDateEtat = (etude: Etude, id: string, dateEtat: Instant | null): Etude => (versionDe(etude, id).dateEtat === dateEtat ? etude : changerVersion(etude, id, { dateEtat }));

export const renommerVersion = (etude: Etude, id: string, libelle: string): Etude => (versionDe(etude, id).libelle === libelle ? etude : changerVersion(etude, id, { libelle }));

export const renommerEtude = (etude: Etude, titre: string): Etude => (etude.titre === titre ? etude : { ...etude, titre });

/** Fiche du projet : nom, responsable. */
export const modifierProjet = (etude: Etude, projet: Partial<Projet>): Etude => ({ ...etude, projet: { ...etude.projet, ...projet } });

/** Règle un paramètre ; null, ou sa valeur par défaut : la clé quitte l'étude (une clé absente vaut sa valeur par défaut). */
export function modifierParametre(etude: Etude, cle: string, valeur: number | null): Etude {
  const definition = DEFINITIONS.find((d) => d.cle === cle);
  if (!definition) throw new Error(`Paramètre inconnu : « ${cle} ».`);
  const parametres = { ...etude.parametres };
  if (valeur === null || valeur === definition.defaut) delete parametres[cle];
  else parametres[cle] = valeur;
  return parametres[cle] === etude.parametres[cle] ? etude : { ...etude, parametres };
}

/** Rend aux valeurs par défaut les paramètres d'un groupe ; sans groupe : tous. */
export function rendreParDefaut(etude: Etude, groupe?: GroupeParametre): Etude {
  const cles = new Set(DEFINITIONS.filter((d) => groupe === undefined || d.groupe === groupe).map((d) => d.cle));
  const gardes = Object.entries(etude.parametres).filter(([cle]) => (groupe === undefined ? false : !cles.has(cle)));
  return gardes.length === Object.keys(etude.parametres).length ? etude : { ...etude, parametres: Object.fromEntries(gardes) };
}

/** Choisit la tâche cible des chemins et du Gantt ; null : aucune. */
export const choisirCible = (etude: Etude, cible: string | null): Etude => (etude.cible === cible ? etude : { ...etude, cible });

/** Porte une ligne au journal : elle remplace la ligne de même phase (une lecture relue, une analyse recalculée) ; seules les plus récentes sont gardées. */
export const journaliser = (etude: Etude, ligne: LigneJournal): Etude => ({ ...etude, journal: [...etude.journal.filter((l) => l.phase !== ligne.phase), ligne].slice(-PLAFOND_JOURNAL) });

// Jeu d'essai du Gantt, fabriqué en code (aucune donnée réelle) : un planning de démonstration en deux versions (M, et M-1 décalée), le chemin de sa mise en service (31 tâches, quatre phases, trois provisions), et trois chemins voisins pour la fusion (un prédécesseur, un autre qui partage son amont, un sans lien).
import type { Instant, PlanningLu, TacheLue } from "../../../types";
import { ajouterOuvres } from "../ouvres";
import type { TacheDuChemin } from "../phases";

/** Lundi 5 janvier 2026 : premier jour du planning. */
const ORIGINE = Date.UTC(2026, 0, 5);
const jourDe = (rang: number): Instant => ajouterOuvres(ORIGINE, rang);

// Récapitulatives : clé, nom, clé du parent.
const WBS: [string, string, string | null][] = [
  ["1", "Démonstrateur", null],
  ["10", "Études", "1"], ["100", "Avant-projet", "10"], ["105", "Projet détaillé", "10"],
  ["20", "Approvisionnements", "1"], ["200", "Consultations", "20"], ["205", "Fabrication", "20"], ["60", "Équipements secondaires", "20"],
  ["30", "Travaux", "1"], ["300", "Génie civil", "30"], ["305", "Montage", "30"],
  ["40", "Essais et mise en service", "1"], ["400", "Essais", "40"], ["405", "Mise en service", "40"],
  ["50", "Réglementaire", "1"],
  ["70", "Communication", "1"],
];

// Tâches : clé, nom, durée en jours ouvrés (0 : jalon), prédécesseurs (fin-début), récapitulative, et ce qui diffère dans M-1 (durée, ou tâche absente).
type Ligne = [cle: string, nom: string, duree: number, liens: string[], parent: string, m1?: { duree?: number; absente?: true }];
const TACHES: Ligne[] = [
  ["11", "Recueil des besoins", 10, [], "100"],
  ["12", "Esquisse", 15, ["11"], "100"],
  ["13", "Avant-projet sommaire", 20, ["12"], "100", { duree: 12 }],
  ["14", "Revue d'avant-projet", 5, ["13"], "100"],
  ["15", "Notes de calcul", 20, ["14"], "105"],
  ["16", "Plans d'exécution", 25, ["15"], "105"],
  ["17", "Dossier de consultation", 10, ["16"], "105"],
  ["18", "Validation du projet", 5, ["17"], "105"],
  ["19", "Provision études", 10, ["18"], "105"],
  ["21", "Appel d'offres", 20, ["19"], "200"],
  ["22", "Analyse des offres", 10, ["21"], "200"],
  ["23", "Négociation", 5, ["22"], "200"],
  ["24", "Commande passée", 0, ["23"], "200"],
  ["25", "Études du fournisseur", 15, ["24"], "205"],
  ["26", "Fabrication des équipements", 40, ["25"], "205", { duree: 35 }],
  ["27", "Aléa fournisseur", 15, ["26"], "205"],
  ["28", "Contrôles en usine", 10, ["27"], "205"],
  ["29", "Transport sur site", 5, ["28"], "205"],
  ["31", "Installation de chantier", 5, ["29", "53"], "300"],
  ["32", "Terrassements", 15, ["31"], "300"],
  ["33", "Massifs et dalles", 20, ["32"], "300"],
  ["34", "Reprise des massifs", 8, ["33"], "300", { absente: true }],
  ["35", "Montage des équipements", 25, ["34", "62"], "305"],
  ["36", "Raccordements", 15, ["35"], "305"],
  ["37", "Contrôles de montage", 5, ["36"], "305"],
  ["38", "Provision travaux", 15, ["37"], "305", { duree: 20 }],
  ["41", "Essais à vide", 10, ["38"], "400"],
  ["42", "Essais en charge", 15, ["41"], "400"],
  ["43", "Levée des réserves", 10, ["42"], "400"],
  ["44", "Formation des exploitants", 5, ["43"], "405"],
  ["45", "Mise en service", 0, ["44"], "405"],
  ["51", "Dossier réglementaire", 30, ["14"], "50"],
  ["52", "Instruction", 40, ["51"], "50"],
  ["53", "Autorisation obtenue", 0, ["52"], "50"],
  ["61", "Commande des équipements secondaires", 10, ["23"], "60"],
  ["62", "Réception des équipements secondaires", 30, ["61"], "60"],
  ["71", "Plan de communication", 15, [], "70"],
  ["72", "Réunion publique", 5, ["71"], "70"],
];

/** Cibles du jeu d'essai : la mise en service (chemin principal), un prédécesseur, un chemin qui partage son amont, un chemin sans lien. */
export const CIBLES_EXEMPLE = [{ cle: "45", nom: "Mise en service" }, { cle: "53", nom: "Autorisation obtenue" }, { cle: "62", nom: "Réception des équipements secondaires" }, { cle: "72", nom: "Réunion publique" }];
/** Provisions du chemin principal : fin des études, milieu de la fabrication, fin du montage. */
export const PROVISIONS_EXEMPLE = ["19", "27", "38"];

// Une version ordonnancée : par clé, rang du jour de début et de fin, durée, prédécesseurs présents.
interface Calcul { debut: number; fin: number; duree: number; liens: string[] }

// Passe avant, fin-début sans décalage ; dans M-1, une tâche absente cède ses prédécesseurs à ses successeurs.
function ordonnancer(m1: boolean): Map<string, Calcul> {
  const ligne = (cle: string): Ligne => TACHES.find((t) => t[0] === cle)!;
  const absente = (t: Ligne): boolean => m1 && t[5]?.absente === true;
  const liensDe = (cle: string): string[] => ligne(cle)[3].flatMap((de) => (absente(ligne(de)) ? liensDe(de) : [de]));
  const calculs = new Map<string, Calcul>();
  const calculer = (cle: string): Calcul => {
    const connu = calculs.get(cle);
    if (connu) return connu;
    const t = ligne(cle), liens = liensDe(cle), duree = (m1 ? t[5]?.duree : undefined) ?? t[2];
    const debut = Math.max(0, ...liens.map((de) => calculer(de).fin));
    const calcul = { debut, fin: debut + duree, duree, liens };
    calculs.set(cle, calcul);
    return calcul;
  };
  for (const t of TACHES) if (!absente(t)) calculer(t[0]);
  return calculs;
}

function planning(m1: boolean, calculs: Map<string, Calcul>, dateEtat: Instant): PlanningLu {
  const niveauDe = (cle: string | null): number => (cle === null ? 0 : 1 + niveauDe(WBS.find((w) => w[0] === cle)![2]));
  const sous = (cle: string): Calcul[] => [...TACHES.filter((t) => t[4] === cle).flatMap((t) => calculs.get(t[0]) ?? []), ...WBS.filter((w) => w[2] === cle).flatMap((w) => sous(w[0]))];
  const taches: TacheLue[] = [];
  const ajouter = (t: Omit<TacheLue, "rang" | "numero" | "avancement">) => taches.push({ ...t, rang: taches.length + 1, numero: Number(t.cle), avancement: t.fin !== null && t.fin <= dateEtat ? 100 : 0 });
  const parcourir = (parent: string | null) => {
    for (const [cle, nom] of WBS.filter((w) => w[2] === parent)) {
      const c = sous(cle);
      ajouter({ cle, nom, niveau: niveauDe(cle), parent, recap: true, jalon: false, debut: jourDe(Math.min(...c.map((x) => x.debut))), fin: jourDe(Math.max(...c.map((x) => x.fin))), champs: {}, liens: [] });
      for (const [k, n, , , p] of TACHES) {
        const x = calculs.get(k);
        if (p === cle && x) ajouter({ cle: k, nom: n, niveau: niveauDe(cle) + 1, parent: cle, recap: false, jalon: x.duree === 0, debut: jourDe(x.debut), fin: jourDe(x.fin), champs: { dureePrevue: x.duree }, liens: x.liens.map((de) => ({ de, type: "FD", decalage: 0 })) });
      }
      parcourir(cle);
    }
  };
  parcourir(null);
  return { format: "mspdi", fichier: m1 ? "Démonstrateur M-1.xml" : "Démonstrateur M.xml", titre: "Démonstrateur", dateEtat, debut: jourDe(0), fin: jourDe(Math.max(...[...calculs.values()].map((c) => c.fin))), taches, champs: [], avertissements: [] };
}

export interface ExempleGantt {
  m: PlanningLu;
  m1: PlanningLu;
  dateM: Instant;
  dateM1: Instant;
  /** Chemin d'une cible dans M : la chaîne de ses prédécesseurs pilotants, de l'origine à la cible, avec les dates de M-1. */
  cheminDe: (cible: string) => TacheDuChemin[];
}

/** Les deux versions du planning de démonstration et les chemins de ses cibles. */
export function exempleGantt(): ExempleGantt {
  const m = ordonnancer(false), avant = ordonnancer(true);
  const dateM = jourDe(130), dateM1 = jourDe(108);
  const recapitulatives = (cle: string | null): string[] => {
    const w = WBS.find((x) => x[0] === cle);
    return w ? [...recapitulatives(w[2]), w[1]] : [];
  };
  const cheminDe = (cible: string): TacheDuChemin[] => {
    const chaine: string[] = [];
    // Prédécesseur pilotant : celui qui finit le plus tard, le premier à égalité.
    for (let cle: string | undefined = cible; cle !== undefined; cle = m.get(cle)!.liens.reduce<string | undefined>((p, de) => (p === undefined || m.get(de)!.fin > m.get(p)!.fin ? de : p), undefined)) chaine.unshift(cle);
    return chaine.map((cle) => {
      const [, nom, , , parent] = TACHES.find((t) => t[0] === cle)!;
      const c = m.get(cle)!, a = avant.get(cle);
      return { cle, nom, debut: jourDe(c.debut), fin: jourDe(c.fin), duree: c.duree, decalage: 0, jalon: c.duree === 0, recapitulatives: recapitulatives(parent), m1: a ? { debut: jourDe(a.debut), fin: jourDe(a.fin), duree: a.duree } : null };
    });
  };
  return { m: planning(false, m, dateM), m1: planning(true, avant, dateM1), dateM, dateM1, cheminDe };
}

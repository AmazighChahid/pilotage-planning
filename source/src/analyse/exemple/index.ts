// Étude d'exemple : deux versions (M-1 et M) du même planning fabriqué, à un mois d'écart, et l'étude sur quatre mois (août à novembre) avec ses séances 2MLA ; dates, marges et avancements se calculent des durées et des liens (passe avant, passe arrière, jours ouvrés). Sert à l'accueil et aux essais de tous les écrans.
import { lireIso } from "../../modele";
import { JOUR, type ChampSource, type Instant, type PlanningLu, type TacheLue, type TypeLien, type Valeur } from "../../types";
import { ajouterOuvres, dureeOuvres, ecartOuvres, fenetreSeance } from "../calcul";
import { ajouterVersion, choisirCible, creerEtude, creerSeance, modifierProjet } from "../modele";
import type { Etude } from "../types";
import { DATE_ETAT_AOUT, DATE_ETAT_M, DATE_ETAT_M1, DATE_ETAT_NOV, ORIGINE_EXEMPLE, TACHES_EXEMPLE, TITRE_EXEMPLE, type TacheExemple } from "./taches";

/** « m1 » : septembre, « m » : octobre. */
export type VersionExemple = "aout" | "m1" | "m" | "nov";

const VERSIONS: Record<VersionExemple, { dateEtat: string; fichier: string; variantes: ("aout" | "m1" | "m" | "nov")[] }> = {
  aout: { dateEtat: DATE_ETAT_AOUT, fichier: "Exemple - août 2026.mpp", variantes: ["aout"] },
  m1: { dateEtat: DATE_ETAT_M1, fichier: "Exemple - septembre 2026.mpp", variantes: ["m1"] },
  m: { dateEtat: DATE_ETAT_M, fichier: "Exemple - octobre 2026.mpp", variantes: ["m"] },
  nov: { dateEtat: DATE_ETAT_NOV, fichier: "Exemple - novembre 2026.mpp", variantes: ["m", "nov"] },
};
/** Versions qui ont les tâches supprimées dans M et pas ses tâches nouvelles. */
const AVANT_M: VersionExemple[] = ["aout", "m1"];

const HEURE = JOUR / 24;
const instant = (texte: string): Instant => {
  const lu = lireIso(texte);
  if (lu === null) throw new Error(`Exemple : date illisible « ${texte} ».`);
  return lu;
};
const ORIGINE = instant(ORIGINE_EXEMPLE);
/** Rang d'un jour ouvré depuis le premier jour du projet, et retour. */
const rangDe = (date: Instant): number => ecartOuvres(ORIGINE, date);
const jourDe = (rang: number): Instant => ajouterOuvres(ORIGINE, rang);

/** Tâche à ordonnancer : ni récapitulative, ni niveau d'effort. */
interface Active { n: number; duree: number; liens: [de: number, type: TypeLien, decalage: number][]; contrainte: [type: string, rang: number] | null }
/** Rangs de jour : début au plus tôt, fin au plus tôt (exclue), fin au plus tard (exclue), marge libre. */
interface Calcul { es: number; ef: number; lf: number; libre: number }

/** Tâches d'une version, ses variantes appliquées. */
const tachesDe = (version: VersionExemple): TacheExemple[] => TACHES_EXEMPLE.filter((t) => !t.seulement || (t.seulement === "m1") === AVANT_M.includes(version)).map((t) => Object.assign({}, t, ...VERSIONS[version].variantes.map((v) => t[v])));

const activesDe = (taches: TacheExemple[]): Active[] => taches.flatMap((t) => (t.duree === undefined ? [] : [{ n: t.n, duree: t.duree, liens: (t.liens ?? []).map(([de, type = "FD", decalage = 0]): [number, TypeLien, number] => [de, type, decalage]), contrainte: t.contrainte ? [t.contrainte[0], rangDe(instant(t.contrainte[1]))] : null }]));

/** Début au plus tôt qu'un lien impose à sa tâche (R-entrainement). */
const entraine = (type: TypeLien, decalage: number, pred: Calcul, duree: number): number => (type === "FD" ? pred.ef + decalage : type === "DD" ? pred.es + decalage : type === "FF" ? pred.ef + decalage - duree : pred.es + decalage - duree);

function debutImpose(a: Active, es: number): number {
  if (!a.contrainte) return es;
  const [type, rang] = a.contrainte;
  if (type === "Début au plus tôt le") return Math.max(es, rang);
  if (type === "Doit commencer le") return rang;
  if (type === "Fin au plus tôt le") return Math.max(es, rang + 1 - a.duree);
  if (type === "Doit finir le") return rang + 1 - a.duree;
  return es;
}

function finImposee(a: Active, lf: number): number {
  if (!a.contrainte) return lf;
  const [type, rang] = a.contrainte;
  if (type === "Fin au plus tard le" || type === "Doit finir le") return Math.min(lf, rang + 1);
  if (type === "Début au plus tard le" || type === "Doit commencer le") return Math.min(lf, rang + a.duree);
  return lf;
}

/** Passe avant puis passe arrière sur le réseau des liens ; chaque passe se répète jusqu'à ne plus rien changer. */
function ordonnancer(actives: Active[]): Map<number, Calcul> {
  const calculs = new Map(actives.map((a) => [a.n, { es: 0, ef: a.duree, lf: 0, libre: 0 }]));
  const de = (n: number): Calcul => {
    const c = calculs.get(n);
    if (!c) throw new Error(`Exemple : l'activité ${n} est citée par un lien mais absente de la version.`);
    return c;
  };
  for (let change = true; change; ) {
    change = false;
    for (const a of actives) {
      const c = de(a.n);
      const es = debutImpose(a, Math.max(0, ...a.liens.map(([p, type, decalage]) => entraine(type, decalage, de(p), a.duree))));
      if (es !== c.es) change = true;
      c.es = es;
      c.ef = es + a.duree;
    }
  }
  const fin = Math.max(...[...calculs.values()].map((c) => c.ef));
  const successeurs = new Map<number, { vers: Active; type: TypeLien; decalage: number }[]>();
  for (const a of actives) for (const [p, type, decalage] of a.liens) successeurs.set(p, [...(successeurs.get(p) ?? []), { vers: a, type, decalage }]);
  for (const c of calculs.values()) c.lf = fin;
  for (let change = true; change; ) {
    change = false;
    for (const a of [...actives].reverse()) {
      const c = de(a.n);
      const bornes = (successeurs.get(a.n) ?? []).map(({ vers, type, decalage }) => {
        const s = de(vers.n);
        const ls = s.lf - vers.duree;
        return type === "FD" ? ls - decalage : type === "DD" ? ls - decalage + a.duree : type === "FF" ? s.lf - decalage : s.lf - decalage + a.duree;
      });
      const lf = finImposee(a, Math.min(fin, ...bornes));
      if (lf !== c.lf) change = true;
      c.lf = lf;
    }
  }
  for (const a of actives) {
    const c = de(a.n);
    const ecarts = (successeurs.get(a.n) ?? []).map(({ vers, type, decalage }) => de(vers.n).es - entraine(type, decalage, c, vers.duree));
    c.libre = Math.max(0, ecarts.length ? Math.min(...ecarts) : fin - c.ef);
  }
  return calculs;
}

/** Dates d'une tâche ordonnancée : de 8 h à 17 h ; un jalon qui clôt une chaîne se pose à 17 h, la veille ouvrée. */
function datesDe(a: Active, c: Calcul): { debut: Instant; fin: Instant } {
  if (a.duree > 0) return { debut: jourDe(c.es) + 8 * HEURE, fin: jourDe(c.ef - 1) + 17 * HEURE };
  const date = a.liens.length && c.es > 0 ? jourDe(c.es - 1) + 17 * HEURE : jourDe(c.es) + 8 * HEURE;
  return { debut: date, fin: date };
}

const CHAMPS: ChampSource[] = [
  { id: "wbs", titre: "WBS", type: "texte" },
  { id: "notes", titre: "Notes", type: "texte" },
  { id: "debutRef", titre: "Début de référence", type: "date" },
  { id: "finRef", titre: "Fin de référence", type: "date" },
  { id: "debutReel", titre: "Début réel", type: "date" },
  { id: "finReel", titre: "Fin réelle", type: "date" },
  { id: "critique", titre: "Critique", type: "indicateur" },
  { id: "ressources", titre: "Noms des ressources", type: "texte" },
  { id: "contrainte", titre: "Type de contrainte", type: "texte" },
  { id: "dateContrainte", titre: "Date de contrainte", type: "date" },
  { id: "dureePrevue", titre: "Durée", type: "duree" },
  { id: "margeTotale", titre: "Marge totale", type: "duree" },
  { id: "margeLibre", titre: "Marge libre", type: "duree" },
  { id: "typeActivite", titre: "Type d'activité", type: "texte" },
];

const plusTot = (dates: (Instant | null)[]): Instant | null => (dates.some((d) => d === null) || !dates.length ? null : Math.min(...dates.map(Number)));
const plusTard = (dates: (Instant | null)[]): Instant | null => (dates.some((d) => d === null) || !dates.length ? null : Math.max(...dates.map(Number)));
const date = (v: Valeur | undefined): Instant | null => (typeof v === "number" ? v : null);

/** Dates de référence : le planning de M-1 tel que prévu, sans avancement. */
function reference(): Map<number, { debut: Instant; fin: Instant }> {
  const actives = activesDe(tachesDe("m1"));
  const calculs = ordonnancer(actives);
  return new Map(actives.map((a) => [a.n, datesDe(a, calculs.get(a.n) as Calcul)]));
}

/** Planning d'exemple d'une version : « m1 » à la date d'état de fin septembre 2026, « m » un mois plus tard (une fabrication plus longue, trois tâches nouvelles, deux supprimées, un lien et une date contrainte changés) ; « aout » un mois avant M-1 (fabrication et couverture plus courtes), « nov » un mois après M (livraison plus courte, voiries et montage plus longs). */
export function planningExemple(version: VersionExemple): PlanningLu {
  const definitions = tachesDe(version);
  const actives = activesDe(definitions);
  const calculs = ordonnancer(actives);
  const refs = reference();
  const dateEtat = instant(VERSIONS[version].dateEtat);
  // Jours ouvrés achevés à la date d'état.
  const faits = rangDe(dateEtat) + 1;
  const compteurs = [0, 0, 0];
  const parents: (string | null)[] = [null, null, null];

  const taches = definitions.map((d, i): TacheLue => {
    compteurs[d.niveau - 1]++;
    compteurs.fill(0, d.niveau);
    parents[d.niveau] = String(d.n);
    const commun = { cle: String(d.n), numero: d.n, rang: i + 1, nom: d.nom, niveau: d.niveau, parent: parents[d.niveau - 1], liens: (d.liens ?? []).map(([de, type = "FD", decalage = 0]) => ({ de: String(de), type, decalage })) };
    const wbs = compteurs.slice(0, d.niveau).join(".");
    const active = actives.find((a) => a.n === d.n);
    const c = calculs.get(d.n);
    if (!active || !c) return { ...commun, recap: d.loe === undefined, jalon: false, debut: null, fin: null, avancement: null, champs: { wbs, notes: d.notes ?? null, ressources: d.ressources ?? null, contrainte: "Dès que possible", typeActivite: d.loe ? "loe" : null } };
    const { debut, fin } = datesDe(active, c);
    const theorique = c.ef <= faits ? 100 : c.es < faits && d.duree ? Math.round(((faits - c.es) / d.duree) * 100) : 0;
    const avancement = d.avancement ?? theorique;
    const finie = avancement === 100;
    const ref = refs.get(d.n);
    const marge = finie ? 0 : c.lf - c.ef;
    return { ...commun, recap: false, jalon: d.duree === 0, debut, fin, avancement, champs: { wbs, notes: d.notes ?? null, debutRef: ref?.debut ?? null, finRef: ref?.fin ?? null, debutReel: avancement > 0 ? debut : null, finReel: finie ? fin : null, critique: !finie && marge <= 0, ressources: d.ressources ?? null, contrainte: d.contrainte?.[0] ?? "Dès que possible", dateContrainte: d.contrainte ? instant(d.contrainte[1]) : null, dureePrevue: d.duree ?? 0, margeTotale: marge, margeLibre: finie ? 0 : Math.min(c.libre, Math.max(0, marge)), typeActivite: null } };
  });

  // Niveaux d'effort : du début d'une tâche à la fin d'une autre, avancement déduit de la date d'état.
  const parCle = new Map(taches.map((t) => [t.cle, t]));
  for (const d of definitions) {
    const t = parCle.get(String(d.n));
    const debut = d.loe && parCle.get(String(d.loe[0]))?.debut;
    const fin = d.loe && parCle.get(String(d.loe[1]))?.fin;
    if (!t || !debut || !fin) continue;
    const duree = dureeOuvres(debut, fin);
    const ecoules = Math.min(duree, Math.max(0, faits - rangDe(debut)));
    Object.assign(t, { debut, fin, avancement: Math.round((ecoules / duree) * 100) });
    Object.assign(t.champs, { dureePrevue: duree, debutReel: ecoules > 0 ? debut : null, finReel: ecoules === duree ? fin : null, critique: false });
  }

  // Récapitulatives, de la plus profonde à la plus haute : enveloppe de leurs tâches, avancement pondéré par les durées.
  for (const t of [...taches].reverse()) {
    if (!t.recap) continue;
    const enfants = taches.filter((e) => e.parent === t.cle);
    const poids = enfants.map((e) => Number(e.champs.dureePrevue ?? 0));
    const total = poids.reduce((s, p) => s + p, 0);
    Object.assign(t, { debut: plusTot(enfants.map((e) => e.debut)), fin: plusTard(enfants.map((e) => e.fin)), avancement: total ? Math.round(enfants.reduce((s, e, i) => s + (e.avancement ?? 0) * poids[i], 0) / total) : 0 });
    const commences = enfants.map((e) => date(e.champs.debutReel)).filter((d) => d !== null);
    Object.assign(t.champs, { dureePrevue: t.debut !== null && t.fin !== null ? dureeOuvres(t.debut, t.fin) : 0, debutRef: plusTot(enfants.map((e) => date(e.champs.debutRef)).filter((d) => d !== null)), finRef: plusTard(enfants.map((e) => date(e.champs.finRef)).filter((d) => d !== null)), debutReel: commences.length ? Math.min(...commences.map(Number)) : null, finReel: plusTard(enfants.map((e) => date(e.champs.finReel))), critique: enfants.some((e) => e.champs.critique === true) });
  }

  const debuts = taches.flatMap((t) => (t.debut === null ? [] : [t.debut]));
  const fins = taches.flatMap((t) => (t.fin === null ? [] : [t.fin]));
  return { format: "mpp", fichier: VERSIONS[version].fichier, titre: TITRE_EXEMPLE, dateEtat, debut: Math.min(...debuts), fin: Math.max(...fins), taches, champs: CHAMPS, avertissements: [] };
}

/** Clé de la tâche cible proposée par l'exemple : « Fin de projet ». */
export const CIBLE_EXEMPLE = "58";

/** Étude d'exemple : M-1 (septembre 2026) et M (octobre 2026), la fin de projet pour cible. */
export function etudeExemple(): Etude {
  const depart = modifierProjet(creerEtude(TITRE_EXEMPLE), { nom: TITRE_EXEMPLE, responsable: "Planificateur du projet" });
  const etude = ajouterVersion(ajouterVersion(depart, planningExemple("m1"), Date.now() - 1), planningExemple("m"));
  return choisirCible(etude, CIBLE_EXEMPLE);
}

/** Étude d'exemple sur quatre mois : août à novembre, novembre en M ; une séance 2MLA à chaque date d'état à partir de septembre, sa période précédente ouverte à la date d'état d'avant, réponses proposées sans saisie. */
export function etudeQuatreMois(): Etude {
  const depart = modifierProjet(creerEtude(`${TITRE_EXEMPLE} — août à novembre`), { nom: TITRE_EXEMPLE, responsable: "Planificateur du projet" });
  const ordre: VersionExemple[] = ["aout", "m1", "m", "nov"];
  const avecVersions = ordre.reduce((e, version, i) => ajouterVersion(e, planningExemple(version), Date.now() - ordre.length + i), depart);
  const etude = avecVersions.versions.slice(1).reduce((e, v, i) => creerSeance(e, { ...fenetreSeance(v.dateEtat as Instant, e.versions[i].dateEtat, e.parametres), version: v.id, versionPrecedente: e.versions[i].id }), avecVersions);
  return choisirCible(etude, CIBLE_EXEMPLE);
}

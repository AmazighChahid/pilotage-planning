// Test d'import filtré : inventaire des champs d'un planning lu, valeurs d'un champ, filtre sur une ou plusieurs valeurs, appliqué de même à M et à M-1. Calculs purs, sous Node.
// un lien entre une activité gardée et une activité écartée est coupé et signalé ; le champ se désigne par son identifiant dans les deux versions.
import { formater } from "../../modele";
import type { LienLu, PlanningLu, TacheLue, TypeChamp, TypeLien, Valeur } from "../../types";

/** Valeur d'une activité sans le champ, ou au champ vide. */
export const VIDE = "(vide)";

/** Champ d'un planning tel que l'inventaire le montre. */
export interface ChampInventaire { id: string; titre: string; type: TypeChamp; origine: string }

/** Champ de l'inventaire de M et de M-1 : activités où il est renseigné et nombre de valeurs distinctes, par version ; null quand la version manque. */
export interface LigneInventaire extends ChampInventaire {
  renseigneesM: number;
  valeursM: number;
  renseigneesM1: number | null;
  valeursM1: number | null;
  /** Titre du champ dans M-1 quand il diffère de celui de M. */
  titreM1: string | null;
}

/** Valeur d'un champ et son effectif parmi les activités non récapitulatives, par version. */
export interface ValeurChamp { valeur: string; m: number; m1: number | null }

export interface LienCoupe { de: string; vers: string; type: TypeLien; decalage: number; ecartee: string }

/** Résultat du filtre sur une version. */
export interface Filtrage {
  /** Le planning chargé : activités gardées, dans l'ordre de la source, liens vers les écartées retirés. */
  planning: PlanningLu;
  gardees: number;
  recapsGardees: number;
  ecartees: TacheLue[];
  liensCoupes: LienCoupe[];
  /** Activités gardées qui avaient un prédécesseur (un successeur) et n'en ont plus. */
  devenuesSansPredecesseur: string[];
  devenuesSansSuccesseur: string[];
  /** Le champ n'est renseigné sur aucune activité de cette version. */
  champAbsent: boolean;
}

/** Activité dont la version M-1 et la version M ne sont pas du même côté du filtre. */
export interface ChangementPerimetre { cle: string; nom: string; valeurM1: string; valeurM: string; gardeeM1: boolean; gardeeM: boolean }

// Propriétés directes d'une activité, montrées comme des champs standard.
const DIRECTS: ChampInventaire[] = [
  { id: "cle", titre: "Clé", type: "texte", origine: "Standard" },
  { id: "nom", titre: "Nom", type: "texte", origine: "Standard" },
  { id: "niveau", titre: "Niveau hiérarchique", type: "nombre", origine: "Standard" },
  { id: "debut", titre: "Début", type: "date", origine: "Standard" },
  { id: "fin", titre: "Fin", type: "date", origine: "Standard" },
  { id: "avancement", titre: "Avancement (%)", type: "nombre", origine: "Standard" },
  { id: "jalon", titre: "Jalon", type: "indicateur", origine: "Standard" },
];

export function origineDe(id: string): string {
  if (id.startsWith("udf:")) return "Champ utilisateur P6 (UDF)";
  if (id.startsWith("code:")) return "Code d'activité P6";
  if (id.startsWith("col:")) return "Colonne du tableau";
  if (/^code\d+$/.test(id)) return "Code hiérarchique MS Project";
  if (/^(texte|nombre|indicateur|date|debut|fin|duree|cout)\d+$/.test(id)) return "Champ personnalisé MS Project";
  return "Standard";
}

/** Valeur brute d'un champ d'une activité. */
export function valeurBrute(t: TacheLue, id: string): Valeur {
  if (id === "cle" || id === "nom" || id === "niveau" || id === "debut" || id === "fin" || id === "avancement" || id === "jalon") return t[id];
  return t.champs[id] ?? null;
}

/** Valeur d'un champ en texte, comme le filtre la compare : date au jour, nombre à la française, indicateur Oui / Non, vide « (vide) ». */
export function valeurTexte(v: Valeur, type: TypeChamp): string {
  if (v === null || v === "") return VIDE;
  if (typeof v === "boolean") return v ? "Oui" : "Non";
  if (typeof v === "number") return type === "date" ? formater(v, "JJ/MM/AAAA") : String(v).replace(".", ",");
  return v;
}

/** Champs d'un planning : propriétés directes, puis champs lus, dans l'ordre du lecteur. */
export function champsDe(planning: PlanningLu): ChampInventaire[] {
  return [...DIRECTS, ...planning.champs.map((c) => ({ id: c.id, titre: c.titre, type: c.type, origine: origineDe(c.id) }))];
}

/** Activités où le champ est renseigné, et nombre de valeurs distinctes. */
function compter(planning: PlanningLu, c: ChampInventaire): { renseignees: number; valeurs: number } {
  const valeurs = new Set<string>();
  let renseignees = 0;
  for (const t of planning.taches) {
    const v = valeurTexte(valeurBrute(t, c.id), c.type);
    if (v === VIDE) continue;
    renseignees++;
    valeurs.add(v);
  }
  return { renseignees, valeurs: valeurs.size };
}

/** Inventaire des champs de M et de M-1 : un champ par identifiant, ceux de M d'abord. */
export function inventaire(m: PlanningLu, m1: PlanningLu | null): LigneInventaire[] {
  const champsM = champsDe(m);
  const champsM1 = m1 ? champsDe(m1) : [];
  const ids = [...new Set([...champsM, ...champsM1].map((c) => c.id))];
  return ids.map((id) => {
    const cm = champsM.find((c) => c.id === id);
    const cm1 = champsM1.find((c) => c.id === id);
    const c = (cm ?? cm1)!;
    const dansM = compter(m, c);
    const dansM1 = m1 ? compter(m1, c) : null;
    return { ...c, renseigneesM: dansM.renseignees, valeursM: dansM.valeurs, renseigneesM1: dansM1?.renseignees ?? null, valeursM1: dansM1?.valeurs ?? null, titreM1: cm && cm1 && cm1.titre !== cm.titre ? cm1.titre : null };
  });
}

/** Effectif de chaque valeur du champ parmi les activités non récapitulatives. */
function effectifs(planning: PlanningLu, champ: ChampInventaire): Map<string, number> {
  const n = new Map<string, number>();
  for (const t of planning.taches) {
    if (t.recap) continue;
    const v = valeurTexte(valeurBrute(t, champ.id), champ.type);
    n.set(v, (n.get(v) ?? 0) + 1);
  }
  return n;
}

/** Valeurs du champ dans M et M-1 : les plus fréquentes dans M d'abord, « (vide) » en dernier. */
export function valeursDuChamp(m: PlanningLu, m1: PlanningLu | null, champ: ChampInventaire): ValeurChamp[] {
  const em = effectifs(m, champ);
  const em1 = m1 ? effectifs(m1, champ) : null;
  const valeurs = [...new Set([...em.keys(), ...(em1?.keys() ?? [])])];
  const lignes = valeurs.map((valeur) => ({ valeur, m: em.get(valeur) ?? 0, m1: em1 ? (em1.get(valeur) ?? 0) : null }));
  return lignes.sort((a, b) => Number(a.valeur === VIDE) - Number(b.valeur === VIDE) || b.m - a.m || (b.m1 ?? 0) - (a.m1 ?? 0) || a.valeur.localeCompare(b.valeur, "fr", { numeric: true }));
}

/** Filtre une version : activités non récapitulatives dont la valeur est retenue, leurs récapitulatives, liens entre activités gardées. */
export function filtrer(planning: PlanningLu, champ: ChampInventaire, retenues: ReadonlySet<string>): Filtrage {
  const parCle = new Map(planning.taches.map((t) => [t.cle, t]));
  const gardees = new Set<string>();
  for (const t of planning.taches) {
    if (t.recap || !retenues.has(valeurTexte(valeurBrute(t, champ.id), champ.type))) continue;
    gardees.add(t.cle);
    for (let p = t.parent; p !== null && !gardees.has(p); p = parCle.get(p)?.parent ?? null) gardees.add(p);
  }
  const liensCoupes: LienCoupe[] = [];
  const successeurs = new Map<string, number>();
  for (const t of planning.taches) {
    for (const l of t.liens) {
      successeurs.set(l.de, (successeurs.get(l.de) ?? 0) + 1);
      // Lien vers une clé hors du planning : il n'est ni gardé ni écarté par le filtre.
      if (!parCle.has(l.de)) continue;
      if (gardees.has(l.de) !== gardees.has(t.cle)) liensCoupes.push({ de: l.de, vers: t.cle, type: l.type, decalage: l.decalage, ecartee: gardees.has(t.cle) ? l.de : t.cle });
    }
  }
  const garde = (l: LienLu) => gardees.has(l.de) || !parCle.has(l.de);
  const taches = planning.taches.filter((t) => gardees.has(t.cle)).map((t) => ({ ...t, liens: t.liens.filter(garde) }));
  const successeursApres = new Map<string, number>();
  for (const t of taches) for (const l of t.liens) successeursApres.set(l.de, (successeursApres.get(l.de) ?? 0) + 1);
  const feuilles = taches.filter((t) => !t.recap);
  const titre = champ.titre;
  return {
    planning: { ...planning, taches, avertissements: [...planning.avertissements, `Filtre « ${titre} » : ${feuilles.length} activités gardées sur ${planning.taches.filter((t) => !t.recap).length}.`] },
    gardees: feuilles.length,
    recapsGardees: taches.length - feuilles.length,
    ecartees: planning.taches.filter((t) => !gardees.has(t.cle)),
    liensCoupes,
    devenuesSansPredecesseur: feuilles.filter((t) => t.liens.length === 0 && (parCle.get(t.cle)?.liens.length ?? 0) > 0).map((t) => t.cle),
    devenuesSansSuccesseur: feuilles.filter((t) => !successeursApres.has(t.cle) && successeurs.has(t.cle)).map((t) => t.cle),
    champAbsent: planning.taches.every((t) => valeurTexte(valeurBrute(t, champ.id), champ.type) === VIDE),
  };
}

/** Activités présentes dans M-1 et dans M, non récapitulatives, gardées dans l'une des versions seulement. */
export function changementsPerimetre(m: PlanningLu, m1: PlanningLu, champ: ChampInventaire, retenues: ReadonlySet<string>): ChangementPerimetre[] {
  const avant = new Map(m1.taches.filter((t) => !t.recap).map((t) => [t.cle, t]));
  const resultat: ChangementPerimetre[] = [];
  for (const t of m.taches) {
    const a = avant.get(t.cle);
    if (t.recap || !a) continue;
    const valeurM = valeurTexte(valeurBrute(t, champ.id), champ.type);
    const valeurM1 = valeurTexte(valeurBrute(a, champ.id), champ.type);
    if (retenues.has(valeurM) !== retenues.has(valeurM1)) resultat.push({ cle: t.cle, nom: t.nom, valeurM1, valeurM, gardeeM1: retenues.has(valeurM1), gardeeM: retenues.has(valeurM) });
  }
  return resultat;
}

// Comparaison de deux versions d'un planning, tâche par tâche (A23, A24, A26) : statut d'écart (R-statut, R-liens-modifies), compléments liens, contrainte, criticité, ressources, WBS, calendrier, deltas en jours ouvrés (R-ouvres), catégorie de retard et causes cumulées, commentaire d'analyse, compteurs.
import type { Instant, LienLu, PlanningLu } from "../../types";
import type { Parametres } from "../types";
import { ecartOuvres } from "./ouvres";
import { valeur } from "./parametres";
import { analyser, type PlanningAnalyse, type TacheAnalyse } from "./taches";
import { jours, nombre } from "./textes";

/** Statut d'écart principal, dans l'ordre des priorités (R-statut). */
export type StatutEcart = "nouvelle" | "supprimee" | "glissee" | "avancee" | "avancement" | "duree" | "dates" | "debut" | "inchangee";
/** Écarts d'attribut cumulés au statut principal, sans le remplacer. */
export type ComplementEcart = "liens" | "contrainte" | "criticite" | "ressources" | "wbs" | "calendrier";
export type CategorieRetard = "ajout" | "suppression" | "normale" | "retard" | "recuperation";
/** Signaux relevés sur une tâche en retard : des pistes à confirmer, toutes citées. */
export type CauseRetard = "ressource" | "contrainteDure" | "dureeAugmentee" | "regression";

export const LIBELLES_STATUT: Record<StatutEcart, string> = { nouvelle: "Nouvelle", supprimee: "Supprimée", glissee: "Glissée", avancee: "Avancée", avancement: "Avancement mis à jour", duree: "Durée modifiée", dates: "Dates modifiées", debut: "Début modifié", inchangee: "Inchangée" };
export const LIBELLES_COMPLEMENT: Record<ComplementEcart, string> = { liens: "Liens modifiés", contrainte: "Contrainte modifiée", criticite: "Criticité modifiée", ressources: "Ressources modifiées", wbs: "WBS modifié", calendrier: "Calendrier modifié" };
export const LIBELLES_CATEGORIE: Record<CategorieRetard, string> = { ajout: "Ajout de périmètre", suppression: "Suppression de périmètre", normale: "Variation normale", retard: "Retard", recuperation: "Récupération de délai" };
export const LIBELLES_CAUSE: Record<CauseRetard, string> = { ressource: "ressource non affectée", contrainteDure: "contrainte dure", dureeAugmentee: "durée augmentée", regression: "régression d'avancement" };

/** Ligne du registre de comparaison : une tâche, ses valeurs dans M-1 et dans M, ses écarts. */
export interface LigneComparaison {
  cle: string;
  /** Nom dans M ; dans M-1 pour une tâche supprimée. */
  nom: string;
  /** Récapitulative (ou niveau d'effort) dans M, dans M-1 pour une tâche supprimée : hors des compteurs, sans catégorie ni commentaire. */
  recap: boolean;
  jalon: boolean;
  niveau: number;
  wbs: string | null;
  /** Récapitulative de premier niveau dont dépend la tâche (branche du WBS) ; null pour une tâche de premier niveau. */
  branche: { cle: string; nom: string } | null;
  inactive: boolean;
  /** Terminée dans M : avancement à 100 % ou fin réelle. */
  terminee: boolean;
  statut: StatutEcart;
  /** Dans l'ordre liens, contrainte, criticité, ressources, WBS, calendrier. */
  complements: ComplementEcart[];
  dureeM1: number | null;
  dureeM: number | null;
  /** Jours ouvrés ; null si la tâche manque d'un côté. */
  deltaDuree: number | null;
  debutM1: Instant | null;
  debutM: Instant | null;
  /** Jours ouvrés, positif si le début recule ; null si un des deux débuts manque. */
  deltaDebut: number | null;
  finM1: Instant | null;
  finM: Instant | null;
  /** Écart de fin en jours ouvrés, positif si la fin recule ; null si une des deux fins manque. */
  retard: number | null;
  avancementM1: number | null;
  avancementM: number | null;
  /** Points de pourcentage. */
  deltaAvancement: number | null;
  critiqueM1: boolean | null;
  critiqueM: boolean | null;
  contrainteM1: string | null;
  contrainteM: string | null;
  dateContrainteM1: Instant | null;
  dateContrainteM: Instant | null;
  /** null pour une récapitulative. */
  categorie: CategorieRetard | null;
  /** Causes possibles d'un retard, toutes celles relevées ; vide : cause à investiguer. */
  causes: CauseRetard[];
  /** Retard d'un jalon de M, en jours ouvrés ; null : pas un jalon, ou pas de retard. */
  impactJalon: number | null;
  /** Segments du commentaire d'analyse ; vide : rien à signaler. */
  analyse: string[];
  /** Fin réelle de M contre sa fin de référence, en jours ouvrés ; null si l'une des deux manque. */
  retardReference: number | null;
}

/** Compteurs de la synthèse, sur les tâches non récapitulatives (R-population) : les mêmes que ceux du registre filtré par statut. */
export interface Compteurs {
  tachesM1: number;
  tachesM: number;
  nouvelles: number;
  supprimees: number;
  glissees: number;
  avancees: number;
  /** Jalons de M présents dans M-1. */
  jalons: number;
  /** Jalons dont la fin a reculé, même d'un jour. */
  jalonsGlisses: number;
}

export interface Comparaison {
  /** Une ligne par tâche de M, dans son ordre, puis les tâches de M-1 absentes de M, dans le leur. */
  lignes: LigneComparaison[];
  compteurs: Compteurs;
}

// Deux nombres lus de fichiers différents sont égaux à cette précision près.
const PRECISION = 1e-6;
const differe = (a: number | null, b: number | null): boolean => (a === null || b === null ? a !== b : Math.abs(a - b) > PRECISION);

/** Signature d'une liste de liens, indépendante de leur ordre (R-liens-modifies). */
const signature = (liens: LienLu[]): string => liens.map((l) => `${l.de}|${l.type}|${Math.round(l.decalage * 10000) / 10000}`).sort().join(";");

/** Ressources d'une tâche, indépendantes de leur ordre : « B; A » = « A; B ». */
const ressources = (t: TacheAnalyse): string => (t.ressources ?? "").split(/\s*[;,]\s*/).filter(Boolean).sort().join(";");

const terminee = (t: TacheAnalyse): boolean => (t.avancement ?? 0) >= 100 || t.finReel !== null;

/** Récapitulative de premier niveau au-dessus d'une tâche. */
function branche(pa: PlanningAnalyse, t: TacheAnalyse): { cle: string; nom: string } | null {
  let ancetre: TacheAnalyse | undefined;
  let parent = t.parent;
  while (parent !== null) {
    ancetre = pa.index.get(parent)!;
    parent = ancetre.parent;
  }
  return ancetre ? { cle: ancetre.cle, nom: ancetre.nom } : null;
}

/** Statut principal d'une tâche présente dans les deux versions : la première condition vraie l'emporte (R-statut). */
function statutPrincipal(m: TacheAnalyse, m1: TacheAnalyse, retard: number, seuil: number): StatutEcart {
  if (retard > seuil) return "glissee";
  if (retard < -seuil) return "avancee";
  if (differe(m.avancement, m1.avancement)) return "avancement";
  if (differe(m.duree, m1.duree)) return "duree";
  if (m.fin !== m1.fin) return "dates";
  if (m.debut !== m1.debut) return "debut";
  return "inchangee";
}

/** Écarts d'attribut d'une tâche présente dans les deux versions, cumulés (A24). */
function complements(m: TacheAnalyse, m1: TacheAnalyse): ComplementEcart[] {
  const resultat: ComplementEcart[] = [];
  if (signature(m.liens) !== signature(m1.liens)) resultat.push("liens");
  if (m.contrainte !== m1.contrainte || m.dateContrainte !== m1.dateContrainte) resultat.push("contrainte");
  if (m.critique !== null && m1.critique !== null && m.critique !== m1.critique) resultat.push("criticite");
  if (ressources(m) !== ressources(m1)) resultat.push("ressources");
  if (m.wbs !== m1.wbs) resultat.push("wbs");
  if (m.calendrier !== m1.calendrier) resultat.push("calendrier");
  return resultat;
}

/** Causes possibles du retard d'une tâche : tous les signaux relevés, sans en écarter. */
function causesRetard(m: TacheAnalyse, m1: TacheAnalyse, hausse: number): CauseRetard[] {
  const resultat: CauseRetard[] = [];
  if (m.ressources === null) resultat.push("ressource");
  if (m.contrainteDure) resultat.push("contrainteDure");
  if (m.duree !== null && m1.duree !== null && m.duree > m1.duree * (1 + hausse) + PRECISION) resultat.push("dureeAugmentee");
  if (m.avancement !== null && m1.avancement !== null && m.avancement < m1.avancement - PRECISION) resultat.push("regression");
  return resultat;
}

/** Segments de qualité d'une tâche de M, communs à tous les statuts. */
function remarques(m: TacheAnalyse, dureeLongue: number): string[] {
  const resultat: string[] = [];
  if (m.ressources === null) resultat.push("Ressource manquante (DCMA #10).");
  if ((m.avancement ?? 0) > 100) resultat.push("Avancement supérieur à 100 % : donnée invalide (DCMA #9).");
  if (m.duree !== null && m.duree > dureeLongue) resultat.push(`Durée supérieure à ${jours(dureeLongue)} : à décomposer (DCMA #8).`);
  if (m.contrainteDure) resultat.push("Contrainte dure : elle fragilise la logique du réseau (DCMA #5).");
  return resultat;
}

const memoire = new WeakMap<PlanningLu, { m1: PlanningLu; parametres: Parametres; resultat: Comparaison }>();

/** Compare la version M à la version M-1 ; le résultat est gardé tant que M, M-1 et les paramètres restent les mêmes. */
export function comparer(m: PlanningLu, m1: PlanningLu, parametres: Parametres): Comparaison {
  const connue = memoire.get(m);
  if (connue && connue.m1 === m1 && connue.parametres === parametres) return connue.resultat;
  const seuilRetard = valeur(parametres, "aace.retard");
  const seuilJalons = valeur(parametres, "aace.jalons");
  const dureeLongue = valeur(parametres, "dcma.dureeLongue");
  const hausse = valeur(parametres, "ecarts.dureeAugmentee") / 100;
  const paM = analyser(m);
  const paM1 = analyser(m1);

  /** Valeurs d'une tâche de M ou de M-1 : celles de M l'emportent pour l'identité de la ligne. */
  const ligne = (a: TacheAnalyse | null, b: TacheAnalyse | null): LigneComparaison => {
    const t = (a ?? b)!;
    const pa = a ? paM : paM1;
    const communs = { cle: t.cle, nom: t.nom, recap: t.recap, jalon: t.jalon, niveau: t.niveau, wbs: t.wbs, branche: branche(pa, t), inactive: t.inactive, terminee: a ? terminee(a) : false };
    const valeurs = {
      dureeM1: b?.duree ?? null, dureeM: a?.duree ?? null, debutM1: b?.debut ?? null, debutM: a?.debut ?? null, finM1: b?.fin ?? null, finM: a?.fin ?? null,
      avancementM1: b?.avancement ?? null, avancementM: a?.avancement ?? null, critiqueM1: b?.critique ?? null, critiqueM: a?.critique ?? null,
      contrainteM1: b?.contrainte ?? null, contrainteM: a?.contrainte ?? null, dateContrainteM1: b?.dateContrainte ?? null, dateContrainteM: a?.dateContrainte ?? null,
    };
    const retardReference = a && a.finRef !== null && a.finReel !== null ? ecartOuvres(a.finRef, a.finReel) : null;
    const sansEcart = { complements: [], deltaDuree: null, deltaDebut: null, retard: null, deltaAvancement: null, causes: [], impactJalon: null };
    if (!b) return { ...communs, ...valeurs, ...sansEcart, statut: "nouvelle", categorie: t.recap ? null : "ajout", analyse: t.recap ? [] : ["Nouvelle activité : vérifier son intégration dans la logique du réseau.", ...remarques(t, dureeLongue)], retardReference };
    if (!a) return { ...communs, ...valeurs, ...sansEcart, statut: "supprimee", categorie: t.recap ? null : "suppression", analyse: t.recap ? [] : ["Activité supprimée : documenter la justification (AACE 53R-06)."], retardReference };

    const retard = a.fin !== null && b.fin !== null ? ecartOuvres(b.fin, a.fin) : null;
    const ecartFin = retard ?? 0;
    const statut = statutPrincipal(a, b, ecartFin, seuilRetard);
    // Catégorie : la même borne que le statut, un écart égal au seuil reste une variation normale.
    const categorie: CategorieRetard | null = a.recap ? null : statut === "glissee" ? "retard" : statut === "avancee" ? "recuperation" : "normale";
    const analyse: string[] = [];
    if (!a.recap) {
      if (statut === "glissee") analyse.push(ecartFin >= seuilJalons && a.critique === true ? `Retard critique : ${jours(ecartFin)} ouvrés sur le chemin critique (seuil : ${jours(seuilJalons)}).` : `Retard significatif : ${jours(ecartFin)} ouvrés (seuil : ${jours(seuilRetard)}).`);
      if (statut === "avancee") analyse.push(`Récupération : ${jours(-ecartFin)} ouvrés d'avance sur M-1.`);
      analyse.push(...remarques(a, dureeLongue));
    }
    return {
      ...communs, ...valeurs, statut, complements: complements(a, b),
      deltaDuree: a.duree !== null && b.duree !== null ? a.duree - b.duree : null,
      deltaDebut: a.debut !== null && b.debut !== null ? ecartOuvres(b.debut, a.debut) : null,
      retard,
      deltaAvancement: a.avancement !== null && b.avancement !== null ? a.avancement - b.avancement : null,
      categorie,
      causes: categorie === "retard" ? causesRetard(a, b, hausse) : [],
      impactJalon: a.jalon && ecartFin > 0 ? ecartFin : null,
      analyse,
      retardReference,
    };
  };

  const lignes = [...paM.taches.map((a) => ligne(a, paM1.index.get(a.cle) ?? null)), ...paM1.taches.filter((b) => !paM.index.has(b.cle)).map((b) => ligne(null, b))];
  const taches = lignes.filter((l) => !l.recap);
  const compte = (statut: StatutEcart) => taches.filter((l) => l.statut === statut).length;
  const jalons = taches.filter((l) => l.jalon && l.statut !== "nouvelle" && l.statut !== "supprimee");
  const compteurs: Compteurs = {
    tachesM1: paM1.taches.filter((t) => !t.recap).length,
    tachesM: paM.taches.filter((t) => !t.recap).length,
    nouvelles: compte("nouvelle"),
    supprimees: compte("supprimee"),
    glissees: compte("glissee"),
    avancees: compte("avancee"),
    jalons: jalons.length,
    jalonsGlisses: jalons.filter((l) => l.impactJalon !== null).length,
  };
  const resultat = { lignes, compteurs };
  memoire.set(m, { m1, parametres, resultat });
  return resultat;
}

/** Texte de la catégorie de retard d'une ligne : « Retard : durée augmentée, contrainte dure », « Retard : cause à investiguer » ; vide pour une récapitulative. */
export function texteCategorie(ligne: LigneComparaison): string {
  if (ligne.categorie === null) return "";
  if (ligne.categorie !== "retard") return LIBELLES_CATEGORIE[ligne.categorie];
  return `Retard : ${ligne.causes.length ? ligne.causes.map((c) => LIBELLES_CAUSE[c]).join(", ") : "cause à investiguer"}`;
}

/** Texte du statut d'une ligne, compléments compris : « Glissée | Liens modifiés | Criticité modifiée ». */
export const texteStatut = (ligne: LigneComparaison): string => [LIBELLES_STATUT[ligne.statut], ...ligne.complements.map((c) => LIBELLES_COMPLEMENT[c])].join(" | ");

/** Texte du commentaire d'analyse d'une ligne ; « RAS » sans rien à signaler, vide pour une récapitulative. */
export const texteAnalyse = (ligne: LigneComparaison): string => (ligne.recap ? "" : ligne.analyse.length ? ligne.analyse.join(" | ") : "RAS");

/** Texte de l'impact d'un jalon : « Jalon retardé : 12 j ouvrés » ; vide sans retard. */
export const texteImpactJalon = (ligne: LigneComparaison): string => (ligne.impactJalon === null ? "" : `Jalon retardé : ${nombre(ligne.impactJalon)} j ouvrés`);

/** Nouvelles tâches de M (A26). */
export const nouvellesTaches = (comparaison: Comparaison): LigneComparaison[] => comparaison.lignes.filter((l) => l.statut === "nouvelle");

/** Tâches présentes dans les deux versions dont la durée change (A26). */
export const dureesModifiees = (comparaison: Comparaison): LigneComparaison[] => comparaison.lignes.filter((l) => l.deltaDuree !== null && Math.abs(l.deltaDuree) > PRECISION);

/** Tâches présentes dans les deux versions dont la date de contrainte change, apparaît ou disparaît (A26). */
export const contraintesModifiees = (comparaison: Comparaison): LigneComparaison[] => comparaison.lignes.filter((l) => l.statut !== "nouvelle" && l.statut !== "supprimee" && l.dateContrainteM !== l.dateContrainteM1);

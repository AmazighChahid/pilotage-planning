// Colonnes des tables de l'écran Écarts : le registre de comparaison (les vingt et une colonnes de l'existant, compléments et branche du WBS en plus), les nouvelles tâches, les durées et les dates de contrainte modifiées ; statut et ton de ligne de chaque statut d'écart.
import { datePlanning } from "../../../ecrans/communs";
import { Pastille, Tendance, type Ton } from "../../../ui";
import { ecartOuvres, LIBELLES_COMPLEMENT, LIBELLES_STATUT, nombre, signe, texteAnalyse, texteCategorie, texteImpactJalon, texteStatut, type LigneComparaison, type StatutEcart } from "../../calcul";
import type { ColonneRegistre } from "../../exports/registre";
import type { ColonneGrille, TonLigne } from "../communs";

/** Colonne d'une table d'écarts : celle de la grille, typée pour le classeur. */
export type ColonneEcart = ColonneGrille<LigneComparaison> & Pick<ColonneRegistre<LigneComparaison>, "genre">;

/** Ton de la pastille et de la ligne de chaque statut ; les couleurs de l'existant : nouvelle en vert, supprimée en rouge, glissée en ambre, avancée en bleu, avancement en violet. */
export const TONS_ECART: Record<StatutEcart, { pastille: Ton; ligne: TonLigne | null; fond: string | null }> = {
  nouvelle: { pastille: "favorable", ligne: "ajoutee", fond: "#DCFCE7" },
  supprimee: { pastille: "defavorable", ligne: "supprimee", fond: "#FEE2E2" },
  glissee: { pastille: "avertissement", ligne: "avertissement", fond: "#FEF3C7" },
  avancee: { pastille: "info", ligne: "info", fond: "#DBEAFE" },
  avancement: { pastille: "accent", ligne: "neutre", fond: "#EDE9FE" },
  duree: { pastille: "neutre", ligne: null, fond: null },
  dates: { pastille: "neutre", ligne: null, fond: null },
  debut: { pastille: "neutre", ligne: null, fond: null },
  inchangee: { pastille: "discret", ligne: null, fond: null },
};

const ecrireNombre = (v: number | null, decimales = 1): string => (v === null ? "" : nombre(v, Number.isInteger(v) ? 0 : decimales));
const ecrireEcart = (v: number | null, decimales = 1): string => (v === null || Math.abs(v) < 1e-9 ? "" : signe(v, Number.isInteger(v) ? 0 : decimales));
const ecrireCritique = (v: boolean | null): string => (v === null ? "" : v ? "Oui" : "Non");
const date = (v: number | null): string => (v === null ? "" : datePlanning(v));

/** Écart de jours en tendance : un recul est défavorable, une avance favorable. */
function ecartJours(v: number | null) {
  if (v === null || v === 0) return v === 0 ? "0" : "";
  return <Tendance sens={v > 0 ? "plusTard" : "plusTot"} lecture={v > 0 ? "defavorable" : "favorable"} valeur={signe(v)} />;
}

/** Statut principal en pastille, compléments en texte à sa suite. */
function statut(l: LigneComparaison) {
  const ton = TONS_ECART[l.statut].pastille;
  return (
    <span className="ea-statut">
      <Pastille ton={ton}>{LIBELLES_STATUT[l.statut]}</Pastille>
      {l.complements.map((c) => <small key={c}>{LIBELLES_COMPLEMENT[c]}</small>)}
    </span>
  );
}

const cle: ColonneEcart = { id: "cle", titre: "N°", largeur: 78, valeur: (l) => l.cle };
const nom: ColonneEcart = { id: "nom", titre: "Activité", largeur: 260, souple: true, valeur: (l) => l.nom, rendu: (l) => <span className={`ea-nom${l.recap ? " recap" : ""}`} style={{ paddingLeft: Math.max(0, l.niveau - 1) * 12 }}>{l.nom}</span> };
const colStatut: ColonneEcart = { id: "statut", titre: "Statut", largeur: 210, valeur: (l) => texteStatut(l), rendu: statut };
const branche: ColonneEcart = { id: "branche", titre: "Branche du WBS", largeur: 170, valeur: (l) => l.branche?.nom ?? "" };
const jours = (id: string, titre: string, lire: (l: LigneComparaison) => number | null): ColonneEcart => ({ id, titre, largeur: 112, alignement: "droite", genre: "nombre", valeur: lire, texte: (l) => ecrireNombre(lire(l)) });
const delta = (id: string, titre: string, lire: (l: LigneComparaison) => number | null, rendu?: (l: LigneComparaison) => ReturnType<typeof ecartJours>): ColonneEcart => ({ id, titre, largeur: 112, alignement: "droite", genre: "nombre", valeur: lire, texte: (l) => ecrireEcart(lire(l)), rendu });
const colDate = (id: string, titre: string, lire: (l: LigneComparaison) => number | null): ColonneEcart => ({ id, titre, largeur: 100, genre: "date", valeur: lire, texte: (l) => date(lire(l)) });

/** Retard contre la référence quand le planning M ne porte aucune fin de référence (un XER) : la colonne le dit, en titre et dans chaque cellule. */
const SANS_REFERENCE = "non mesuré : pas de référence dans ce planning";
const sansReference: ColonneEcart = { id: "retardReference", titre: "Retard / référence (j) — non mesuré", largeur: 290, valeur: () => SANS_REFERENCE, triable: false, aide: "Le planning M ne porte aucune fin de référence : le retard contre la référence ne se calcule pas." };

/** Les colonnes du registre de comparaison, dans l'ordre de l'existant ; `reference` : le planning M porte des fins de référence. */
export const colonnesRegistre = (reference: boolean): ColonneEcart[] => [
  cle,
  nom,
  colStatut,
  jours("dureeM1", "Durée M-1 (j)", (l) => l.dureeM1),
  jours("dureeM", "Durée M (j)", (l) => l.dureeM),
  delta("deltaDuree", "Δ durée (j)", (l) => l.deltaDuree),
  colDate("debutM1", "Début M-1", (l) => l.debutM1),
  colDate("debutM", "Début M", (l) => l.debutM),
  delta("deltaDebut", "Δ début (j)", (l) => l.deltaDebut, (l) => ecartJours(l.deltaDebut)),
  colDate("finM1", "Fin M-1", (l) => l.finM1),
  colDate("finM", "Fin M", (l) => l.finM),
  jours("avancementM1", "% M-1", (l) => l.avancementM1),
  jours("avancementM", "% M", (l) => l.avancementM),
  delta("deltaAvancement", "Δ %", (l) => l.deltaAvancement),
  { id: "critiqueM1", titre: "Critique M-1", largeur: 92, alignement: "centre", valeur: (l) => ecrireCritique(l.critiqueM1) },
  { id: "critiqueM", titre: "Critique M", largeur: 92, alignement: "centre", valeur: (l) => ecrireCritique(l.critiqueM) },
  delta("retard", "Retard (j)", (l) => l.retard, (l) => ecartJours(l.retard)),
  { id: "categorie", titre: "Catégorie de retard", largeur: 220, valeur: (l) => texteCategorie(l) },
  { id: "impact", titre: "Impact jalons", largeur: 180, valeur: (l) => texteImpactJalon(l) },
  { id: "analyse", titre: "Analyse AACE", largeur: 380, valeur: (l) => texteAnalyse(l), aide: "Commentaire d'analyse : retard, récupération, remarques de qualité de l'activité" },
  reference ? delta("retardReference", "Retard / référence (j)", (l) => l.retardReference, (l) => ecartJours(l.retardReference)) : sansReference,
  branche,
];

/** Nouvelles tâches de M (A26). */
export const COLONNES_NOUVELLES: ColonneEcart[] = [cle, nom, colDate("debutM", "Début", (l) => l.debutM), colDate("finM", "Fin", (l) => l.finM), jours("dureeM", "Durée (j)", (l) => l.dureeM), branche, { id: "analyse", titre: "Analyse", largeur: 380, valeur: (l) => texteAnalyse(l) }];

/** Tâches dont la durée change (A26). */
export const COLONNES_DUREES: ColonneEcart[] = [
  cle,
  nom,
  jours("dureeM1", "Durée M-1 (j)", (l) => l.dureeM1),
  jours("dureeM", "Durée M (j)", (l) => l.dureeM),
  { id: "deltaDuree", titre: "Δ durée (j)", largeur: 110, alignement: "droite", genre: "nombre", valeur: (l) => l.deltaDuree, texte: (l) => ecrireEcart(l.deltaDuree), rendu: (l) => (l.deltaDuree === null ? "" : <Tendance sens={l.deltaDuree > 0 ? "hausse" : "baisse"} lecture="neutre" valeur={ecrireEcart(l.deltaDuree)} />) },
  colStatut,
  delta("retard", "Retard (j)", (l) => l.retard, (l) => ecartJours(l.retard)),
  branche,
];

/** Écart en jours ouvrés entre deux dates de contrainte ; vide si l'une manque. */
const ecartContrainte = (l: LigneComparaison): number | null => (l.dateContrainteM1 !== null && l.dateContrainteM !== null ? ecartOuvres(l.dateContrainteM1, l.dateContrainteM) : null);

/** Tâches dont la date de contrainte change, apparaît ou disparaît (A26). */
export const COLONNES_CONTRAINTES: ColonneEcart[] = [
  cle,
  nom,
  { id: "contrainteM1", titre: "Contrainte M-1", largeur: 160, valeur: (l) => l.contrainteM1 ?? "Dès que possible" },
  colDate("dateContrainteM1", "Date M-1", (l) => l.dateContrainteM1),
  { id: "contrainteM", titre: "Contrainte M", largeur: 160, valeur: (l) => l.contrainteM ?? "Dès que possible" },
  colDate("dateContrainteM", "Date M", (l) => l.dateContrainteM),
  { id: "ecart", titre: "Écart (j ouvrés)", largeur: 120, alignement: "droite", genre: "nombre", valeur: ecartContrainte, texte: (l) => ecrireEcart(ecartContrainte(l)), rendu: (l) => ecartJours(ecartContrainte(l)) },
  colStatut,
];

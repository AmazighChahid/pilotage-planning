// Rapport d'import du test d'import filtré, en classeur Excel : filtre et bilan par version, champs du planning, activités chargées et écartées, liens coupés, changements de périmètre.
import ExcelJS from "exceljs";
import { datePlanning } from "../../ecrans/communs";
import type { PlanningLu, TacheLue } from "../../types";
import { valeurBrute, valeurTexte, type ChangementPerimetre, type ChampInventaire, type Filtrage, type LigneInventaire } from "./filtre";

/** Une version filtrée : son nom (M, M-1), son planning lu et le résultat du filtre. */
export interface VersionFiltree { nom: string; lu: PlanningLu; filtrage: Filtrage }

export interface EntreeRapport { champ: ChampInventaire; retenues: string[]; versions: VersionFiltree[]; inventaire: LigneInventaire[]; changements: ChangementPerimetre[] | null }

// Teintes des registres d'Analyse planning : en-tête violet, texte blanc.
const VIOLET = "FF4B2882";
const BLANC = "FFFFFFFF";

/** Feuille à en-tête figé et filtrable ; largeur de chaque colonne en caractères. */
function feuille(classeur: ExcelJS.Workbook, nom: string, colonnes: [string, number][], lignes: (string | number | null)[][]): void {
  const onglet = classeur.addWorksheet(nom, { views: [{ state: "frozen", ySplit: 1 }] });
  onglet.columns = colonnes.map(([titre, largeur]) => ({ header: titre, width: largeur }));
  onglet.getRow(1).eachCell((c) => { c.font = { bold: true, color: { argb: BLANC } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: VIOLET } }; });
  onglet.addRows(lignes);
  if (lignes.length) onglet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: colonnes.length } };
}

const activite = (t: TacheLue, champ: ChampInventaire) => [t.cle, t.nom, t.niveau, t.recap ? "oui" : "non", datePlanning(t.debut), datePlanning(t.fin), valeurTexte(valeurBrute(t, champ.id), champ.type)];
const COLONNES_ACTIVITE = (champ: ChampInventaire): [string, number][] => [["Clé", 12], ["Activité", 46], ["Niveau", 8], ["Récapitulative", 14], ["Début", 12], ["Fin", 12], [champ.titre, 18]];

export async function classeurRapport({ champ, retenues, versions, inventaire, changements }: EntreeRapport): Promise<Uint8Array> {
  const classeur = new ExcelJS.Workbook();
  classeur.creator = "Analyse planning — test d'import filtré";
  const bilan: (string | number | null)[][] = [["Champ", champ.titre], ["Identifiant", champ.id], ["Origine", champ.origine], ["Valeurs retenues", retenues.join(" ; ")]];
  for (const v of versions) {
    bilan.push([`${v.nom} : fichier`, v.lu.fichier], [`${v.nom} : activités gardées`, v.filtrage.gardees], [`${v.nom} : récapitulatives gardées`, v.filtrage.recapsGardees], [`${v.nom} : activités et récapitulatives écartées`, v.filtrage.ecartees.length], [`${v.nom} : liens coupés`, v.filtrage.liensCoupes.length], [`${v.nom} : devenues sans prédécesseur`, v.filtrage.devenuesSansPredecesseur.length], [`${v.nom} : devenues sans successeur`, v.filtrage.devenuesSansSuccesseur.length]);
  }
  if (changements) bilan.push(["Activités qui changent de périmètre entre M-1 et M", changements.length]);
  feuille(classeur, "Filtre", [["Rubrique", 46], ["Valeur", 60]], bilan);
  feuille(classeur, "Champs", [["Champ", 30], ["Identifiant", 22], ["Origine", 30], ["Type", 12], ["Renseignées M", 14], ["Valeurs M", 11], ["Renseignées M-1", 16], ["Valeurs M-1", 12]], inventaire.map((c) => [c.titre, c.id, c.origine, c.type, c.renseigneesM, c.valeursM, c.renseigneesM1, c.valeursM1]));
  for (const v of versions) {
    feuille(classeur, `Chargées ${v.nom}`, COLONNES_ACTIVITE(champ), v.filtrage.planning.taches.map((t) => activite(t, champ)));
    feuille(classeur, `Écartées ${v.nom}`, COLONNES_ACTIVITE(champ), v.filtrage.ecartees.map((t) => activite(t, champ)));
    feuille(classeur, `Liens coupés ${v.nom}`, [["Prédécesseur", 14], ["Successeur", 14], ["Type", 8], ["Décalage (j)", 12], ["Activité écartée", 16]], v.filtrage.liensCoupes.map((l) => [l.de, l.vers, l.type, l.decalage, l.ecartee]));
  }
  if (changements) feuille(classeur, "Changements de périmètre", [["Clé", 12], ["Activité", 46], ["Valeur M-1", 18], ["Valeur M", 18], ["Gardée M-1", 12], ["Gardée M", 12]], changements.map((c) => [c.cle, c.nom, c.valeurM1, c.valeurM, c.gardeeM1 ? "oui" : "non", c.gardeeM ? "oui" : "non"]));
  return new Uint8Array(await classeur.xlsx.writeBuffer());
}

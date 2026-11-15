// Exemple embarqué : un planning d'essai, et le document « master » à quatre sous-projets de la maquette ; sert à « Essayer avec l'exemple » et aux bancs d'essai.
import { ajouterObjet, creerDocument, ajouterSource, GABARITS, lier, lireIso, POLICE, renommerElement, retoucher, supprimerElement } from "../modele";
import { JOUR, type DocumentMP, type Instant, type Objet, type PlanningLu, type TacheLue } from "../types";
import { DATE_ETAT_EXEMPLE, TACHES_EXEMPLE, TITRE_EXEMPLE } from "./taches";

const instant = (texte: string): Instant => {
  const lu = lireIso(texte);
  if (lu === null) throw new Error(`Exemple : date illisible « ${texte} ».`);
  return lu;
};
/** Date d'état de l'exemple. */
export const dateEtatExemple = (): Instant => instant(DATE_ETAT_EXEMPLE);

/** Planning d'exemple. `decalage` (jours) déplace toutes les dates ; l'avancement est alors recalculé d'après la date d'état. `glissement` : les tâches de N° unique ≥ `depuis` glissent de `jours` (une mise à jour à essayer). */
export function planningExemple(decalage = 0, fichier = "Exemple.mpp", glissement?: { depuis: number; jours: number }): PlanningLu {
  const etat = dateEtatExemple();
  const taches = TACHES_EXEMPLE.map(([numero, nom, niveau, parent, recap, jalon, debutTexte, finTexte, avancementLu, finie, liens], i): TacheLue => {
    const pas = (decalage + (glissement && numero >= glissement.depuis ? glissement.jours : 0)) * JOUR;
    const debut = instant(debutTexte) + pas, fin = instant(finTexte) + pas;
    const recalcule = decalage !== 0;
    const avancement = !recalcule ? avancementLu : fin <= etat ? 100 : debut >= etat ? 0 : Math.round(((etat - debut) / (fin - debut)) * 100);
    const terminee = recalcule ? fin <= etat : finie === 1;
    return { cle: String(numero), numero, rang: i + 1, nom, niveau, parent: parent === null ? null : String(parent), recap: recap === 1, jalon: jalon === 1, debut, fin, avancement, champs: { finReel: terminee ? fin : null }, liens: liens.map(([de, type]) => ({ de: String(de), type, decalage: 0 })) };
  });
  return { format: "mpp", fichier, titre: TITRE_EXEMPLE, dateEtat: etat, debut: Math.min(...taches.map((t) => t.debut ?? Infinity)), fin: Math.max(...taches.map((t) => t.fin ?? -Infinity)), taches, champs: [{ id: "finReel", titre: "Fin réelle", type: "date" }], avertissements: [] };
}

const texteObjet = { police: POLICE, taille: 10, gras: false, italique: false, couleur: "#3F3F3F", alignement: "gauche" } as const;
const OBJETS: Omit<Objet, "id">[] = [
  { type: "bande", ancre: { type: "periode", debut: instant("2026-08-03T00:00"), fin: instant("2026-08-29T00:00"), y: 0 }, l: 0, h: 0, texte: "Trêve estivale", styleTexte: { ...texteObjet, gras: true, alignement: "centre" }, fond: "#FBAE40", contour: null, epaisseur: 1, tirets: false, opacite: 0.2, image: null, instantane: null },
  { type: "encadre", ancre: { type: "element", element: "s1:27", dj: 40, dy: 46 }, l: 150, h: 36, texte: "Point d'attention : démarrage des travaux", styleTexte: { ...texteObjet }, fond: "#FFFFFF", contour: "#F26B43", epaisseur: 1.5, tirets: false, opacite: 1, image: null, instantane: null },
];

/** Document de la maquette : quatre sous-projets (copies décalées du planning d'exemple), une phase liée à deux tâches, une phase retirée, deux objets. */
export function documentExemple(): DocumentMP {
  const gabarit = GABARITS[0];
  let doc = creerDocument("Planning directeur — rang 0", gabarit);
  const sousProjets: [string, number][] = [["Sous-projet A", 0], ["Sous-projet B", 76], ["Sous-projet C", -48], ["Sous-projet D", 160]];
  for (const [nom, decalage] of sousProjets) doc = ajouterSource(doc, planningExemple(decalage, `${nom}.mpp`), { nom, selection: structuredClone(gabarit.selection), correspondance: null, date: dateEtatExemple() });
  // Sous-projet B : une phase liée à deux tâches (APS et APD). Sous-projet D : une phase et son jalon retirés, leurs tâches figurent au bilan.
  doc = renommerElement(lier(doc, "s2:1", "7"), "s2:1", "Avant-projet (APS + APD)", "Avant-projet");
  doc = supprimerElement(supprimerElement(doc, "s4:22"), "s4:26");
  // Jalons majeurs de chaque sous-projet : « Bon pour exécution » et « Fin de projet ».
  for (const source of doc.sources) for (const cle of ["21", "39"]) doc = retoucher(doc, `${source.id}:${cle}`, { majeur: true });
  for (const objet of OBJETS) doc = ajouterObjet(doc, objet);
  return doc;
}

/** Mise à jour à essayer sur le document d'exemple : dans le sous-projet A, la réalisation et la suite glissent de 30 jours. */
export function miseAJourExemple(): Record<string, PlanningLu> {
  return { s1: planningExemple(0, "Sous-projet A.mpp", { depuis: 27, jours: 30 }) };
}

// Légende : entrées de la vue (couleurs, symboles) et repères automatiques (jalons, date d'état, glissement, référence, échéance, critique) ; en bandeau (haut, bas) ou en colonne (droite).
import type { ItemVue, Prim } from "../types";
import { C, eclaircir, T } from "./apparence";
import { largeurTexte, texte, type Contexte } from "./contexte";
import { natif } from "./elements";
import { cheminSymbole } from "./formes";

/** Entrée de légende : sa clé (pour la masquer ou la renommer), son texte, son dessin posé à (x, centre). */
export interface Entree { cle: string; texte: string; dessin: (x: number, yc: number) => Prim[]; l: number }

/** Pastille d'une barre : reste à faire en entier, réalisé sur la moitié gauche. */
const demiBarre = (fort: string, clair: string) => (x: number, yc: number): Prim[] => [
  { t: "rect", x, y: yc - 5, l: 22, h: 10, rx: 3, fond: clair },
  { t: "chemin", d: `M${x + 3},${yc - 5}h9v10h-9a3,3 0 0 1 -3,-3v-4a3,3 0 0 1 3,-3z`, fond: fort },
];

/** Entrées de la légende, dans l'ordre, sans les masquées, avec les textes renommés. */
export function entreesLegende(ctx: Contexte, visibles: ItemVue[]): Entree[] {
  const g = ctx.g, a = g.afficher, j = g.jalon;
  const entrees: Entree[] = [];
  const ajouter = (cle: string, contenu: string, l: number, dessin: Entree["dessin"]) => entrees.push({ cle, texte: contenu, l, dessin });
  for (const e of ctx.vue.legende) {
    // Le jalon du style par défaut est déjà dit par « Jalon atteint » et « Jalon à venir » : pas de troisième entrée.
    if (e.genre === "jalon" && (e.symbole ?? j.symbole) === j.symbole && e.couleur === j.couleur) continue;
    if (e.genre === "tache") ajouter(e.cle, e.texte, 22, demiBarre(e.couleur, e.couleurReste ?? eclaircir(e.couleur)));
    else ajouter(e.cle, e.texte, 12, (x, yc) => [{ t: "chemin", d: cheminSymbole(e.symbole ?? j.symbole, x + 6, yc, 5.5), fond: e.couleur, ...natif(e.symbole ?? j.symbole, x + 6, yc, 5.5) }]);
  }
  const barres = visibles.filter((i) => i.genre === "tache"), jalons = visibles.filter((i) => i.genre === "jalon");
  if (a.avancement && ctx.vue.legende.some((e) => e.genre === "tache")) ajouter("auto:realise", "(foncé : réalisé)", 0, () => []);
  if (jalons.some((i) => i.atteint)) ajouter("auto:atteint", "Jalon atteint", 12, (x, yc) => [{ t: "chemin", d: cheminSymbole(j.symbole, x + 6, yc, 5.5), fond: j.couleur, ...natif(j.symbole, x + 6, yc, 5.5) }]);
  if (jalons.some((i) => !i.atteint)) ajouter("auto:avenir", "Jalon à venir", 12, (x, yc) => [{ t: "chemin", d: cheminSymbole(j.symbole, x + 6, yc, 4.5), fond: g.page.fond, trait: j.couleur, ep: 2, ...natif(j.symbole, x + 6, yc, 4.5) }]);
  if (a.dateEtat && ctx.vue.dateEtat !== null) ajouter("auto:etat", "Date d'état", 2, (x, yc) => [{ t: "ligne", x1: x + 1, y1: yc - 7, x2: x + 1, y2: yc + 7, trait: C.turquoise, ep: 2 }]);
  if (a.glissements && visibles.some((i) => i.precedent && (i.precedent.debut !== i.debut || i.precedent.fin !== i.fin))) ajouter("auto:glissement", "Position précédente", 22, (x, yc) => [{ t: "rect", x, y: yc - 5, l: 22, h: 10, rx: 3, trait: C.encrePied, ep: 1, tirets: "3 2" }]);
  if (a.reference && barres.some((i) => i.reference)) ajouter("auto:reference", "Référence", 22, (x, yc) => [{ t: "rect", x, y: yc - 1.5, l: 22, h: 3, rx: 1.5, fond: C.gris }]);
  if (a.echeance && visibles.some((i) => i.echeance)) ajouter("auto:echeance", "Échéance", 8, (x, yc) => [{ t: "ligne", x1: x + 4, y1: yc - 3, x2: x + 4, y2: yc + 7, trait: C.corail, ep: 1.5 }, { t: "chemin", d: `M${x + 0.5},${yc - 7}L${x + 7.5},${yc - 7}L${x + 4},${yc - 2.5}Z`, fond: C.corail }]);
  if (a.critique && barres.some((i) => i.critique)) ajouter("auto:critique", "Critique", 22, (x, yc) => [{ t: "rect", x, y: yc - 5, l: 22, h: 10, rx: 3, fond: C.lavande, trait: C.corail, ep: 1.5 }]);
  return entrees.filter((e) => !g.legende.masquees.includes(e.cle)).map((e) => ({ ...e, texte: g.legende.textes[e.cle] ?? e.texte }));
}

/** Largeur d'une entrée : dessin, espace, texte. */
const largeurEntree = (ctx: Contexte, e: Entree) => e.l + (e.l ? 6 : 0) + largeurTexte(ctx, e.texte, T.legende);

/** Encombrement de la légende : en bandeau, sa hauteur pour une largeur donnée ; à droite, sa largeur. */
export function mesurerLegende(ctx: Contexte, entrees: Entree[], largeur: number): { h: number; l: number } {
  if (!entrees.length) return { h: 0, l: 0 };
  const titre = ctx.g.legende.titre;
  if (ctx.g.legende.position === "droite") return { l: Math.ceil(Math.max(...entrees.map((e) => largeurEntree(ctx, e)), titre ? largeurTexte(ctx, titre, T.legende, true) : 0) + 24), h: entrees.length * 18 + (titre ? 18 : 0) + 14 };
  return { h: rangees(ctx, entrees, largeur).length * 20 + 10, l: largeur };
}

/** Répartition en rangées d'un bandeau : une entrée passe à la rangée suivante quand elle ne tient plus. */
function rangees(ctx: Contexte, entrees: Entree[], largeur: number): { e: Entree | null; x: number }[][] {
  const titre = ctx.g.legende.titre;
  const lignes: { e: Entree | null; x: number }[][] = [[]];
  let x = 12;
  if (titre) { lignes[0].push({ e: null, x }); x += largeurTexte(ctx, titre, T.legende, true) + 18; }
  for (const e of entrees) {
    const l = largeurEntree(ctx, e);
    if (x + l > largeur - 12 && lignes[lignes.length - 1].length) { lignes.push([]); x = 12; }
    lignes[lignes.length - 1].push({ e, x });
    x += l + 18;
  }
  return lignes;
}

/** Dessine la légende dans sa boîte. */
export function dessinerLegende(ctx: Contexte, entrees: Entree[], x: number, y: number, l: number, h: number) {
  if (!entrees.length) return;
  const titre = ctx.g.legende.titre;
  ctx.calques.fond.push({ t: "rect", x, y, l, h, rx: 4, fond: C.bande });
  const poser = (e: Entree | null, xe: number, yc: number) => {
    if (!e) { ctx.calques.habillage.push(texte(ctx, xe, yc + 3.5, titre, T.legende, { gras: true, couleur: C.violetFonce })); return; }
    const enfants = [...e.dessin(xe, yc), texte(ctx, xe + e.l + (e.l ? 6 : 0), yc + 3.5, e.texte, T.legende, { couleur: C.encreLegende })];
    ctx.calques.habillage.push({ t: "groupe", id: e.cle, role: "legende", boite: { x: xe, y: yc - 8, l: largeurEntree(ctx, e), h: 16 }, enfants });
  };
  if (ctx.g.legende.position === "droite") {
    let yc = y + 16;
    if (titre) { poser(null, x + 12, yc); yc += 18; }
    for (const e of entrees) { poser(e, x + 12, yc); yc += 18; }
    return;
  }
  rangees(ctx, entrees, l).forEach((rangee, i) => { for (const p of rangee) poser(p.e, x + p.x, y + 15 + i * 20); });
}

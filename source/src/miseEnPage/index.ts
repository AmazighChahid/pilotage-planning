// Mise en page : la vue calculée et les réglages du graphique deviennent une scène (primitives en px de page, par calques, et géométrie pour l'éditeur). Fonction pure, sans DOM.
import { ajouterJours, debutMois, debutPeriode } from "../modele";
import { JOUR, type DocumentMP, type Geo, type Instant, type ItemVue, type Mesure, type NomCalque, type Prim, type Scene, type Vue } from "../types";
import { C, T } from "./apparence";
import { largeurTexte, type Contexte } from "./contexte";
import { dessinerLigne, type Accroche } from "./elements";
import { dessinerAxe, dessinerCouloirs, dessinerDateEtat, dessinerEntete, dessinerMajeurs, dessinerPied, dessinerTitre, placerMajeurs, titreChamp, valeurColonne } from "./habillage";
import { dessinerLegende, entreesLegende, mesurerLegende } from "./legende";
import { dessinerLiens } from "./liens";
import { dessinerObjets, objetsAffiches } from "./objets";
import { decouperPages, hauteurFormat } from "./page";
import { arbreCouloirs, feuilles, largeursColonnes, mesurerCouloir, placerCouloir, rangerFeuille, type Couloir } from "./rangement";

export { mesureApprochee } from "./mesure";

/** Premier jour du mois qui suit celui de `t`, ou `t` s'il tombe un premier du mois à minuit. */
const finMois = (t: Instant) => (debutMois(t) === t ? t : debutPeriode(ajouterJours(debutMois(t), 31), "mois"));

const CALQUES: NomCalque[] = ["fond", "bandes", "barres", "liens", "jalons", "textes", "objets", "habillage"];
/** Réduction la plus forte de la hauteur des lignes pour tenir dans un format fixe ; en deçà, la page se découpe. */
const FACTEUR_MIN = 0.7;

/** Scène de la page : en format fixe, la hauteur des lignes se réduit jusqu'à tenir ; si elle ne tient pas lisible, la scène s'allonge et se découpe en pages. */
export function mettreEnPage(doc: DocumentMP, vue: Vue, mesure: Mesure): Scene {
  const hauteurPage = hauteurFormat(doc.graphique.page);
  let facteur = 1, r = composer(doc, vue, mesure, facteur, hauteurPage);
  while (hauteurPage !== null && r.contenu > hauteurPage && facteur > FACTEUR_MIN + 1e-9) {
    facteur = Math.round((facteur - 0.05) * 100) / 100;
    r = composer(doc, vue, mesure, facteur, hauteurPage);
  }
  const largeur = doc.graphique.page.largeur;
  if (hauteurPage === null || r.contenu <= hauteurPage) return { ...r.scene, pages: [{ x: 0, y: 0, l: largeur, h: r.scene.hauteur }] };
  // Trop long même réduit : mise en page à pleine hauteur de ligne, découpée en pages du format.
  r = composer(doc, vue, mesure, 1, null);
  const pages = decouperPages(largeur, r.contenu, hauteurPage, r.coupesCouloirs, r.coupesLignes);
  return { ...r.scene, hauteur: pages[pages.length - 1].y + hauteurPage, pages };
}

/** Une mise en page complète pour un facteur de hauteur de ligne donné. */
function composer(doc: DocumentMP, vue: Vue, mesure: Mesure, facteur: number, hauteurPage: number | null) {
  const g = doc.graphique, a = g.afficher, M = g.page.marge, W = g.page.largeur;
  const calques = Object.fromEntries(CALQUES.map((n) => [n, [] as Prim[]])) as Record<NomCalque, Prim[]>;
  const ctx: Contexte = { doc, g, vue, mesure, police: g.barre.police, facteur, largeur: W, marge: M, t0: 0, t1: 0, x0: 0, x1: 0, pxJour: 0, x: () => 0, calques };

  const visibles = vue.items.filter((i) => !i.masque);

  // Bornes de l'axe : saisies, ou calculées sur les éléments visibles et arrondies au mois.
  const dates = visibles.flatMap((i) => [i.debut, i.fin, ...(a.glissements && i.precedent ? [i.precedent.debut, i.precedent.fin] : []), ...(a.reference && i.reference ? [i.reference.debut, i.reference.fin] : [])]);
  if (!dates.length) dates.push(vue.dateEtat ?? Date.UTC(2026, 0, 1));
  ctx.t0 = !g.axe.auto && g.axe.debut !== null ? g.axe.debut : debutMois(Math.min(...dates));
  ctx.t1 = !g.axe.auto && g.axe.fin !== null ? g.axe.fin : finMois(Math.max(...dates));
  if (ctx.t1 <= ctx.t0) ctx.t1 = finMois(ajouterJours(ctx.t0, 1));

  // Ce qui se dessine, et où : les éléments qui touchent la fenêtre de l'axe (bornes saisies) ; jalons posés sur leur porteur (R-jalon-porteur), jalons majeurs sur la ligne du haut.
  const fenetre = visibles.filter((i) => i.fin >= ctx.t0 && i.debut <= ctx.t1);
  const parId = new Map(fenetre.map((i) => [i.id, i]));
  const surPorteur = (i: ItemVue) => i.genre === "jalon" && a.jalonsSurLignes && i.porteur !== null && parId.get(i.porteur)?.genre === "tache";
  const majeurs = a.jalonsMajeurs ? fenetre.filter((i) => i.majeur) : [];
  const dansCouloirs = fenetre.filter((i) => !surPorteur(i) && !(a.jalonsMajeurs && i.majeur && i.genre === "jalon"));
  const portes = new Map<string, ItemVue[]>();
  for (const i of fenetre) if (surPorteur(i)) portes.set(i.porteur!, [...(portes.get(i.porteur!) ?? []), i]);

  // Largeurs : colonnes de libellés des couloirs, colonnes de texte (gantt), légende à droite ; le reste va au temps.
  const racine = arbreCouloirs(ctx, dansCouloirs);
  const largeurs = largeursColonnes(ctx, racine);
  let xc = M;
  const colonnesEntete = g.couloirs.slice(0, 3).flatMap((reg, k) => { const x = xc; xc += largeurs[k]; return largeurs[k] ? [{ x, l: largeurs[k], titre: titreChamp(ctx, reg.champ) }] : []; });
  // Colonne de texte : sa largeur réglée, élargie au besoin pour que ni son titre ni sa plus longue valeur ne soient coupés.
  const colonnesTexte = (g.disposition === "gantt" ? g.colonnes.slice(0, 5) : []).map((c) => {
    const l = Math.ceil(Math.max(c.largeur, largeurTexte(ctx, c.titre, T.entete, true) + 24, ...dansCouloirs.map((i) => largeurTexte(ctx, valeurColonne(i, c.champ), T.colonne) + 12)));
    const x = xc;
    xc += l;
    return { x, l, champ: c.champ, titre: c.titre };
  });
  const entrees = a.legende ? entreesLegende(ctx, visibles) : [];
  const legendeDroite = g.legende.position === "droite" ? mesurerLegende(ctx, entrees, 0) : null;
  ctx.x0 = xc;
  ctx.x1 = W - M - (legendeDroite?.l ? legendeDroite.l + 12 : 0);
  ctx.pxJour = (ctx.x1 - ctx.x0) / ((ctx.t1 - ctx.t0) / JOUR);
  // Un instant hors de la fenêtre se ramène à son bord : une barre à cheval sur une borne saisie s'y coupe.
  ctx.x = (t) => ctx.x0 + ((Math.min(Math.max(t, ctx.t0), ctx.t1) - ctx.t0) / (ctx.t1 - ctx.t0)) * (ctx.x1 - ctx.x0);

  // De haut en bas : en-tête, titre, légende du haut, axe, jalons majeurs, couloirs.
  let y = dessinerEntete(ctx);
  // Sous-titre et chiffres clés comptent ce que la page montre : les éléments de la fenêtre de l'axe.
  y += dessinerTitre(ctx, y, fenetre);
  const bandeau = g.legende.position === "droite" ? null : mesurerLegende(ctx, entrees, W - 2 * M);
  let yLegende = 0;
  if (bandeau?.h && g.legende.position === "haut") { yLegende = y; y += bandeau.h + (a.dateEtat ? 20 : 8); }
  const yAxe = y;
  y += dessinerAxe(ctx, yAxe, [...colonnesEntete, ...colonnesTexte], false);
  const geo: Geo = { t0: ctx.t0, t1: ctx.t1, x0: ctx.x0, x1: ctx.x1, haut: y, bas: 0, items: {}, lignes: [], couloirs: [] };
  const placementMajeurs = majeurs.length ? placerMajeurs(ctx, majeurs) : null;
  const yMajeurs = y;
  if (placementMajeurs) y += placementMajeurs.h;

  const chemins = new Map<Couloir, string[]>();
  const parcourir = (c: Couloir, chemin: string[]) => { chemins.set(c, chemin); c.enfants.forEach((e) => parcourir(e, [...chemin, e.cle])); };
  parcourir(racine, []);
  for (const f of feuilles(racine)) rangerFeuille(ctx, f, chemins.get(f)!, portes);
  mesurerCouloir(ctx, racine);
  placerCouloir(ctx, racine, y);
  const bas = y + racine.h;
  geo.bas = bas;

  // Lignes et couloirs : fonds, colonnes, éléments, géométrie.
  dessinerCouloirs(ctx, racine, y, bas, largeurs, colonnesTexte);
  const accroches = new Map<string, Accroche>();
  const lignes = feuilles(racine).flatMap((f) => f.lignes);
  for (const l of lignes) { dessinerLigne(ctx, l, geo, accroches); geo.lignes.push({ cle: l.cle, y: l.y, h: l.h, couloirs: l.couloirs }); }
  const tous = (c: Couloir): Couloir[] => [...(c.niveau >= 0 ? [c] : []), ...c.enfants.flatMap(tous)];
  geo.couloirs = tous(racine).map((c) => ({ cle: c.cle, niveau: c.niveau, y: c.y, h: c.h, libelle: c.libelle }));
  if (placementMajeurs) dessinerMajeurs(ctx, yMajeurs, placementMajeurs, new Set(Object.keys(geo.items)), geo);
  dessinerDateEtat(ctx, yAxe, bas);
  dessinerLiens(ctx, visibles, accroches);

  // Sous les lignes : étiquettes des périodes, axe répété, légende du bas, pied.
  y = bas;
  const yEtiquettes = y;
  if (objetsAffiches(ctx).some((o) => o.type === "bande" && o.texte)) y += 18;
  dessinerObjets(ctx, geo, yEtiquettes);
  if (g.axe.bas) { y += 2; y += dessinerAxe(ctx, y, [], true); }
  if (bandeau?.h && g.legende.position === "bas") { y += y === bas ? 8 : 4; yLegende = y; y += bandeau.h; }
  if (bandeau?.h) dessinerLegende(ctx, entrees, M, yLegende, W - 2 * M, bandeau.h);
  if (legendeDroite?.l) dessinerLegende(ctx, entrees, ctx.x1 + 12, geo.haut, legendeDroite.l, legendeDroite.h);
  const contenu = Math.max(y + 20, legendeDroite ? geo.haut + legendeDroite.h + 20 : 0);
  const hauteur = hauteurPage !== null && contenu <= hauteurPage ? hauteurPage : contenu;
  dessinerPied(ctx, hauteur - 6);

  const scene: Scene = { largeur: W, hauteur, fond: g.page.fond || C.blanc, calques: CALQUES.map((nom) => ({ nom, prims: calques[nom] })), geo, pages: [] };
  return { scene, contenu, coupesCouloirs: [...feuilles(racine).map((f) => f.y), bas], coupesLignes: lignes.map((l) => l.y) };
}

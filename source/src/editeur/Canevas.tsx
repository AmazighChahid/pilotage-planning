// Canevas de l'éditeur (F21, F32, F33, F37, F40) : la page centrée, zoom et défilement, sélection (clic, Ctrl+clic, rectangle, Ctrl+A), gestes à la souris (éléments, libellés, objets et poignées, couloirs, liens, pose), édition sur place, menus contextuels, clavier.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent as SourisReact } from "react";
import { SELECTION_VIDE, useActions, useSession, type Selection } from "../etat";
import { ajouterLien, ajouterObjet, COULEURS, modifierGraphique, modifierObjet, nommerCouloir, nommerEntreeLegende, nouvelId, ordonnerCouloirs, renommerElement, retoucher, supprimerElement, supprimerLien, supprimerObjet } from "../modele";
import { SceneSvg } from "../rendu";
import type { Boite, DocumentMP, Objet, Prim, Scene, TypeLien, Vue } from "../types";
import { MenuPoint, useDire, useRaccourci, Vide, type ElementMenu } from "../ui";
import { aimanter, aimanterBord, ciblesDe, guidesDe } from "./aimantation";
import { ancrer, boiteDe, elementSous, elementsDans, indexer, normaliser, objetsDans, pxParJour, rattachementDe, toucher, zoneBarre, type Touche } from "./geometrie";
import { angleCale, etirer, type Geste, type Poignee, type Point } from "./gestes";
import { bornerZoom, changerLocal, useLocal } from "./local";
import { avecTexte, menuCouloir, menuElements, menuFond, menuLegende, menuLien, menuObjets, type ContexteMenus } from "./menus";
import { deplacerObjets, deposerSurLigne, dupliquerObjets, lignesPossibles, objetNeuf, placePeriode } from "./operations";
import type { Edition } from "./Saisie";
import { Superposition } from "./Superposition";
import "./editeur.css";

/** Au-delà de cette distance (px d'écran), un appui devient un glisser. */
const DEPART = 3;
/** Seuil d'aimantation et tolérance de prise, en px d'écran. */
const SEUIL = 6;
/** Marge autour de la page dans le canevas, en px d'écran. */
const GOUTTIERE = 28;
/** Taille d'un objet posé d'un simple clic, en px de page. */
const DEFAUT: Record<Objet["type"], { l: number; h: number }> = { texte: { l: 160, h: 26 }, encadre: { l: 170, h: 40 }, rect: { l: 120, h: 64 }, ellipse: { l: 120, h: 64 }, ligne: { l: 120, h: 0 }, fleche: { l: 120, h: 0 }, image: { l: 0, h: 0 }, bande: { l: 0, h: 0 } };
const NOMS: Record<Objet["type"], string> = { texte: "Texte", encadre: "Encadré", rect: "Rectangle", ellipse: "Ellipse", ligne: "Trait", fleche: "Flèche", image: "Image", bande: "Période" };
/** Noms féminins : accord des messages de pose. */
const FEMININS = new Set<Objet["type"]>(["ellipse", "fleche", "image", "bande"]);
const CURSEURS: Partial<Record<Objet["type"], string>> = { texte: "text", encadre: "text", bande: "col-resize" };
const estTrait = (o: Pick<Objet, "type">) => o.type === "ligne" || o.type === "fleche";
const arrondi = (v: number) => Math.round(v * 2) / 2;

/** La page du document ouvert, sur laquelle on travaille ; sans document, un état vide. */
export function Canevas() {
  const { doc, vue, scene } = useSession();
  if (!doc || !vue || !scene) return <div className="ed-canevas ed-sans-page"><Vide compact titre="Aucune page" texte="Ouvrez un document ou essayez l'exemple : sa page s'affichera ici." /></div>;
  return <Page doc={doc} vue={vue} scene={scene} />;
}

function Page({ doc, vue, scene }: { doc: DocumentMP; vue: Vue; scene: Scene }) {
  const session = useSession();
  const actions = useActions();
  const local = useLocal();
  const dire = useDire();
  const geo = scene.geo, objets = doc.graphique.objets, police = doc.graphique.barre.police;
  const z = session.zoom === "ajuste" ? local.zoomAjuste : session.zoom;
  const index = useMemo(() => indexer(scene), [scene]);
  const defile = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const fichier = useRef<HTMLInputElement>(null);
  const geste = useRef<Geste | null>(null);
  const [apercu, setApercu] = useState<Geste | null>(null);
  const [survol, setSurvol] = useState<Touche | null>(null);
  const [edition, setEdition] = useState<Edition | null>(null);
  const [menu, setMenu] = useState<{ point: Point; elements: ElementMenu[] } | null>(null);
  // Point de pose d'une image, en attendant le fichier choisi ; boîte tracée s'il y en a une.
  const poseImage = useRef<{ p: Point; boite: Boite | null } | null>(null);
  // Point de la page à garder sous le pointeur pendant un zoom à la molette.
  const ancreZoom = useRef<{ px: number; py: number; cx: number; cy: number } | null>(null);
  const zCourant = useRef(z);
  zCourant.current = z;
  const sel = session.selection;
  const objetsChoisis = sel.genre === "objet" ? sel.ids.filter((id) => objets.some((o) => o.id === id)) : [];
  const objet = (id: string) => objets.find((o) => o.id === id) ?? null;
  const groupe = (id: string) => index.groupes.find((g) => g.id === id) ?? null;

  // Zooms « ajusté » et « page entière » d'après la place du canevas.
  useLayoutEffect(() => {
    const el = defile.current;
    if (!el) return;
    const mesurer = () => {
      const l = (el.clientWidth - 2 * GOUTTIERE) / scene.largeur, h = (el.clientHeight - 2 * GOUTTIERE) / scene.hauteur;
      changerLocal({ zoomAjuste: Math.round(bornerZoom(l) * 1000) / 1000, zoomPage: Math.round(bornerZoom(Math.min(l, h)) * 1000) / 1000 });
    };
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(el);
    mesurer();
    return () => observateur.disconnect();
  }, [scene.largeur, scene.hauteur]);

  // Molette avec Ctrl : zoom autour du pointeur, le navigateur ne zoome pas l'application.
  useEffect(() => {
    const el = defile.current;
    if (!el) return;
    const molette = (e: WheelEvent) => {
      if (!e.ctrlKey || !svg.current) return;
      e.preventDefault();
      const r = svg.current.getBoundingClientRect(), zc = zCourant.current;
      ancreZoom.current = { px: (e.clientX - r.left) / zc, py: (e.clientY - r.top) / zc, cx: e.clientX, cy: e.clientY };
      actions.zoomer(Math.round(bornerZoom(zc * Math.exp(-e.deltaY * 0.0015)) * 1000) / 1000);
    };
    el.addEventListener("wheel", molette, { passive: false });
    return () => el.removeEventListener("wheel", molette);
  }, [actions]);
  useLayoutEffect(() => {
    const a = ancreZoom.current;
    ancreZoom.current = null;
    if (!a || !svg.current || !defile.current) return;
    const r = svg.current.getBoundingClientRect();
    defile.current.scrollLeft += r.left + a.px * z - a.cx;
    defile.current.scrollTop += r.top + a.py * z - a.cy;
  }, [z]);

  useRaccourci("Ctrl+Z", () => actions.annuler());
  useRaccourci("Ctrl+Y", () => actions.retablir());
  useRaccourci("Ctrl+Maj+Z", () => actions.retablir());

  // Pendant une pose, un lien ou un geste, les infobulles des éléments se taisent (editeur.css) : elles cacheraient ce qu'on vise.
  const outilActif = !!session.pose || !!apercu?.bouge || !!edition;
  useEffect(() => {
    if (!outilActif) return;
    document.documentElement.dataset.edOutil = "";
    return () => { delete document.documentElement.dataset.edOutil; };
  }, [outilActif]);

  // ─── Sélection

  // Choisir n'ouvre aucun panneau : un panneau qui s'ouvre rétrécit le canevas et change l'échelle de la page sous le pointeur (D11).
  const choisir = (s: Selection) => actions.choisir(s);
  /** Ouvre, même rouvre, le panneau d'un élément (format) ou d'un objet : au relâchement d'un clic sans glisser, par Entrée, par un Ctrl+clic (D10). */
  const ouvrirFormat = (genre: Selection["genre"]) => {
    if (genre === "element") actions.ouvrirPanneau("format");
    else if (genre === "objet") actions.ouvrirPanneau("objet");
  };
  /** Ctrl+clic : ajoute ou retire de la sélection ; un autre genre la remplace. Un clic sans geste : le panneau s'ouvre. */
  const basculer = (genre: "element" | "objet" | "lien", id: string) => {
    const ids = sel.genre !== genre ? [id] : sel.ids.includes(id) ? sel.ids.filter((x) => x !== id) : [...sel.ids, id];
    choisir(ids.length ? { genre, ids } : SELECTION_VIDE);
    if (ids.length) ouvrirFormat(genre);
  };
  const toucherEn = (p: Point) => toucher(index, geo, objets, p.x, p.y, SEUIL / z, objetsChoisis);

  // Repères d'aimantation fixes : barres et symboles, page, zone du temps ; les objets s'y ajoutent, sauf ceux qu'on bouge.
  const fixes = useMemo<Boite[]>(() => [...Object.values(geo.items).map(zoneBarre), { x: 0, y: 0, l: scene.largeur, h: scene.hauteur }, { x: geo.x0, y: geo.haut, l: geo.x1 - geo.x0, h: geo.bas - geo.haut }], [scene]);
  const voisins = (sauf: string[]) => [...fixes, ...index.groupes.filter((g) => g.role === "objet" && !sauf.includes(g.id)).map((g) => g.boite)];
  /** Boîte d'un objet telle que dessinée (un texte grandit avec ses lignes) ; un trait garde son vecteur. */
  const boiteObjet = (o: Objet): Boite | null => {
    const b = boiteDe(o, geo);
    if (!b || estTrait(o) || o.type === "bande") return b;
    const g = groupe(o.id);
    return g ? { ...b, h: g.boite.h } : b;
  };

  // ─── Objets : pose, suppression, copie

  /** Ajoute un objet, le choisit et le dit ; un texte s'ouvre aussitôt à la saisie. */
  const creer = (o: Omit<Objet, "id">, sous: string | null) => {
    const id = nouvelId("o", objets.map((x) => x.id));
    actions.modifier((d) => ajouterObjet(d, o));
    actions.poser(null);
    // La pose s'achève au relâchement : le panneau de l'objet s'ouvre sans geste en cours.
    choisir({ genre: "objet", ids: [id] });
    ouvrirFormat("objet");
    const b = boiteDe(o, geo);
    if (b && (o.type === "texte" || o.type === "encadre")) setEdition({ sorte: "objet", id, boite: b, valeur: o.texte, style: o.styleTexte, fond: o.fond ?? scene.fond, multiligne: true });
    const nom = sous && vue.items.find((i) => i.id === sous)?.nom;
    const e = FEMININS.has(o.type) ? "e" : "", pronom = e ? "elle" : "il";
    dire(o.type === "bande" ? "Période posée : elle garde ses dates à chaque mise à jour." : nom ? `${NOMS[o.type]} rattaché${e} à « ${nom} » : ${pronom} le suivra à chaque mise à jour.` : `${NOMS[o.type]} posé${e} sur la page, à position fixe.`, { ton: "info" });
  };
  /** Pose un objet dans une boîte : rattaché à l'élément sous son point de départ, ou sous son centre, sinon à la page. */
  const poser = (type: Objet["type"], b: Boite, depart: Point) => {
    if (type === "bande") return creer(objetNeuf("bande", placePeriode(geo, b.x, b.x + (b.l || 30 * pxParJour(geo))), police), null);
    if (type === "image") {
      poseImage.current = { p: depart, boite: b.l && b.h ? normaliser(b) : null };
      actions.poser(null);
      fichier.current?.click();
      return;
    }
    const n = estTrait({ type }) ? b : normaliser(b), c = normaliser(b);
    const sous = elementSous(geo, depart.x, depart.y) ?? elementSous(geo, c.x + c.l / 2, c.y + c.h / 2);
    creer(objetNeuf(type, ancrer({ type }, n, sous ? { type: "element", element: sous } : { type: "page" }, geo), police), sous);
  };
  const inserer = (type: Objet["type"], x: number, y: number) => poser(type, { x, y, ...DEFAUT[type] }, { x, y });
  /** Image choisie : lue en URL de données, à sa taille (200 px au plus) ou dans la boîte tracée. */
  const chargerImage = (f: File) => {
    const pose = poseImage.current;
    poseImage.current = null;
    if (!pose) return;
    const echec = () => dire(`Image illisible : « ${f.name} ». Choisir un fichier PNG, JPG, GIF ou SVG.`, { ton: "erreur" });
    const lecteur = new FileReader();
    lecteur.onerror = echec;
    lecteur.onload = () => {
      const url = String(lecteur.result), img = new Image();
      img.onerror = echec;
      img.onload = () => {
        const cadre = pose.boite ?? { x: pose.p.x, y: pose.p.y, l: 200, h: 200 };
        const k = Math.min(cadre.l / img.width, cadre.h / img.height, pose.boite ? Infinity : 1);
        const b = { x: cadre.x, y: cadre.y, l: Math.round(img.width * k), h: Math.round(img.height * k) };
        const sous = elementSous(geo, pose.p.x, pose.p.y);
        creer(objetNeuf("image", ancrer({ type: "image" }, b, sous ? { type: "element", element: sous } : { type: "page" }, geo), police, url), sous);
      };
      img.src = url;
    };
    lecteur.readAsDataURL(f);
  };
  const supprimerObjets = (ids: string[]) => {
    if (!ids.length) return;
    actions.modifier((d) => ids.reduce((x, id) => (x.graphique.objets.some((o) => o.id === id) ? supprimerObjet(x, id) : x), d));
    actions.choisir(SELECTION_VIDE);
    dire(ids.length > 1 ? `${ids.length} objets supprimés.` : "Objet supprimé.", { action: { libelle: "Annuler", executer: actions.annuler } });
  };
  /** Supprime les liens tracés à la main parmi `ids` ; un lien lu dans le planning ne se supprime pas, le message le dit. */
  const supprimerLiens = (ids: string[]) => {
    const traces = ids.filter((id) => doc.graphique.liens.some((l) => l.id === id));
    if (!traces.length) {
      dire("Un lien lu dans le planning (prédécesseur) ne se supprime pas ici : masquer les liens des plannings dans « Affichage ».", { ton: "info" });
      return;
    }
    actions.modifier((d) => traces.reduce((x, id) => supprimerLien(x, id), d));
    actions.choisir(SELECTION_VIDE);
    dire(traces.length > 1 ? `${traces.length} liens supprimés.` : "Lien supprimé.", { action: { libelle: "Annuler", executer: actions.annuler } });
  };
  const supprimerElements = (ids: string[]) => {
    if (!ids.length) return;
    actions.modifier((d) => ids.reduce((x, id) => (x.graphique.elements.some((e) => e.id === id) ? supprimerElement(x, id) : x), d));
    actions.choisir(SELECTION_VIDE);
    dire(`${ids.length > 1 ? `${ids.length} phases et jalons supprimés` : "Phase ou jalon supprimé"} ; une phase ou un jalon venu du planning se rétablit depuis le panneau des phases et jalons masqués.`, { action: { libelle: "Annuler", executer: actions.annuler } });
  };
  const dupliquer = (ids: string[]) => {
    if (!ids.length) return;
    const { copies } = dupliquerObjets(doc, geo, ids);
    actions.modifier((d) => dupliquerObjets(d, geo, ids).doc);
    actions.choisir({ genre: "objet", ids: copies });
  };
  /** Encadré de commentaire sous un élément, qui le suit. */
  const encadrer = (id: string) => {
    const g = geo.items[id];
    if (!g) return;
    creer(objetNeuf("encadre", ancrer({ type: "encadre" }, { x: g.x1, y: g.yb + g.hb + 12, ...DEFAUT.encadre }, { type: "element", element: id }, geo), police), id);
  };

  // ─── Édition sur place

  /** Ce qu'on édite d'une cible : sa boîte dans la page, son texte, son apparence. */
  const editionDe = (t: Touche): Edition | null => {
    const texteDe = (prims: Prim[], rang: number) => prims.filter((p): p is Extract<Prim, { t: "texte" }> => p.t === "texte")[rang];
    const styleDe = (p: Extract<Prim, { t: "texte" }>) => ({ police: p.police, taille: p.taille, gras: !!p.gras || (p.graisse ?? 0) >= 600, italique: !!p.italique, couleur: p.couleur, alignement: "gauche" as const });
    const fond = scene.fond;
    switch (t.sorte) {
      case "objet": {
        const o = objet(t.id), b = o && boiteObjet(o);
        if (!o || !b || !avecTexte(o)) return null;
        const boite = o.type === "bande" ? { x: b.x + b.l / 2 - 90, y: geo.bas + 1, l: 180, h: 17 } : normaliser(b);
        return { sorte: "objet", id: o.id, boite, valeur: o.texte, style: o.type === "bande" ? { ...o.styleTexte, alignement: "centre" } : o.styleTexte, fond: o.type === "bande" ? fond : o.fond ?? fond, multiligne: o.type !== "bande" };
      }
      case "element": {
        const item = vue.items.find((i) => i.id === t.id), el = doc.graphique.elements.find((e) => e.id === t.id), g = geo.items[t.id];
        if (!item || !el || !g) return null;
        const st = item.style, l = index.libelles.get(t.id)?.boite;
        const y = l ? l.y - 2 : g.yb + g.hb / 2 - st.taille * 0.8 - 2;
        return { sorte: "court", id: t.id, boite: { x: (l ?? zoneBarre(g)).x - 3, y, l: Math.max((l?.l ?? 0) + 40, 150), h: st.taille * 1.6 + 4 }, valeur: el.court ?? item.court, style: { police: st.police, taille: st.taille, gras: st.gras, italique: st.italique, couleur: st.couleurTexte, alignement: "gauche" }, fond, multiligne: false };
      }
      case "couloir": {
        const g = groupe(t.cle), tx = g && texteDe(g.prim.enfants, 0);
        if (!g || !tx) return null;
        return { sorte: "couloir", id: t.cle, boite: { x: tx.x - 4, y: tx.y - tx.taille - 3, l: Math.max(g.boite.l - 14, 140), h: tx.taille * 1.5 + 4 }, valeur: vue.nomsCouloirs[t.cle] ?? tx.texte, style: styleDe(tx), fond, multiligne: false };
      }
      case "titre": {
        const g = groupe("titre"), tx = g && texteDe(g.prim.enfants, t.partie === "titre" ? 0 : 1);
        if (!g || !tx) return null;
        return { sorte: t.partie, id: "titre", boite: { x: tx.x - 4, y: tx.y - tx.taille - 1, l: Math.max(tx.largeur + 80, 300), h: tx.taille * 1.45 }, valeur: t.partie === "titre" ? doc.graphique.titre.texte || doc.titre : tx.texte, style: styleDe(tx), fond, multiligne: false };
      }
      case "legende": {
        const g = groupe(t.cle), tx = g && texteDe(g.prim.enfants, 0);
        if (!g || !tx) return null;
        return { sorte: "legende", id: t.cle, boite: { x: tx.x - 3, y: g.boite.y - 1, l: Math.max(tx.largeur + 40, 130), h: g.boite.h + 2 }, valeur: tx.texte, style: styleDe(tx), fond, multiligne: false };
      }
      case "lien":
      case "fond":
        return null;
    }
  };
  const editer = (t: Touche) => {
    const e = editionDe(t);
    if (e) setEdition(e);
  };
  const valider = (valeur: string) => {
    const ed = edition;
    setEdition(null);
    defile.current?.focus({ preventScroll: true });
    if (!ed || valeur === ed.valeur) return;
    const net = valeur.trim();
    actions.modifier((d) => {
      switch (ed.sorte) {
        case "objet": return d.graphique.objets.some((o) => o.id === ed.id) ? modifierObjet(d, ed.id, { texte: valeur }) : d;
        case "court": return renommerElement(d, ed.id, d.graphique.elements.find((e) => e.id === ed.id)?.nom ?? null, net || null);
        case "couloir": return nommerCouloir(d, ed.id, net || null);
        case "titre": return modifierGraphique(d, { titre: { ...d.graphique.titre, texte: net } });
        case "sousTitre": return modifierGraphique(d, { titre: { ...d.graphique.titre, sousTitre: net } });
        case "legende": return nommerEntreeLegende(d, ed.id, net || null);
      }
    });
  };

  // ─── Menus contextuels

  const ctx: ContexteMenus = { doc, vue, geo, actions, editer, inserer, supprimerElements, supprimerObjets, supprimerLiens, dupliquer, encadrer, toutAfficher: () => { actions.zoomer(local.zoomPage); defile.current?.scrollTo({ left: 0, top: 0 }); } };
  const ouvrirMenu = (p: Point, e: SourisReact<SVGSVGElement>) => {
    e.preventDefault();
    const t = toucherEn(p);
    let elements: ElementMenu[];
    if (t.sorte === "objet") {
      const ids = objetsChoisis.includes(t.id) ? objetsChoisis : [t.id];
      if (!objetsChoisis.includes(t.id)) choisir({ genre: "objet", ids });
      elements = menuObjets(ctx, ids);
    } else if (t.sorte === "element") {
      const ids = sel.genre === "element" && sel.ids.includes(t.id) ? sel.ids : [t.id];
      if (ids.length === 1 && sel.ids[0] !== t.id) choisir({ genre: "element", ids });
      elements = menuElements(ctx, ids);
    } else if (t.sorte === "couloir") {
      choisir({ genre: "couloir", ids: [t.cle] });
      elements = menuCouloir(ctx, t.cle);
    } else if (t.sorte === "legende") {
      choisir({ genre: "legende", ids: [t.cle] });
      elements = menuLegende(ctx, t.cle);
    } else if (t.sorte === "lien") {
      if (!(sel.genre === "lien" && sel.ids.includes(t.id))) choisir({ genre: "lien", ids: [t.id] });
      elements = menuLien(ctx, t.id);
    } else if (t.sorte === "titre") {
      elements = [
        { libelle: "Modifier le titre", icone: "modifier", action: () => editer({ sorte: "titre", partie: "titre" }) },
        { libelle: "Modifier le sous-titre", icone: "modifier", action: () => editer({ sorte: "titre", partie: "sousTitre" }) },
        { type: "separateur" },
        { libelle: "Propriétés du graphique", icone: "reglages", action: () => actions.ouvrirPanneau("proprietes") },
      ];
    } else elements = menuFond(ctx, p.x, p.y);
    setMenu({ point: { x: e.clientX, y: e.clientY }, elements });
  };

  // ─── Gestes au pointeur

  const commencer = (g: Geste, e: SourisReact<SVGSVGElement>) => {
    geste.current = g;
    setApercu(g);
    svg.current?.setPointerCapture((e.nativeEvent as PointerEvent).pointerId);
  };
  const appui = (p: Point, e: SourisReact<SVGSVGElement>) => {
    const cible = e.target as Element;
    if (e.button !== 0 || cible.closest(".ed-saisie")) return;
    defile.current?.focus({ preventScroll: true });
    setMenu(null);
    const poignee = cible.closest("[data-poignee]")?.getAttribute("data-poignee") as Poignee | undefined;
    const choisi = objetsChoisis.length === 1 ? objet(objetsChoisis[0]) : null;
    const b0 = choisi && boiteObjet(choisi);
    if (poignee && choisi && b0) return commencer({ sorte: "etirer", id: choisi.id, poignee, p0: p, boite0: estTrait(choisi) ? b0 : normaliser(b0), boite: b0, bouge: false, guides: [] }, e);
    if (session.pose && session.pose !== "lien") return commencer({ sorte: "trace", type: session.pose, p0: p, p, bouge: false, carre: false }, e);
    const t = toucherEn(p);
    if (session.pose === "lien") {
      const g = t.sorte === "element" ? geo.items[t.id] : null;
      if (t.sorte === "element" && g) return commencer({ sorte: "lien", de: t.id, cote: p.x < (g.x1 + g.x2) / 2 ? "D" : "F", p0: p, p, vers: null, coteVers: "D", bouge: false }, e);
      dire("Lien : commencer le geste sur une phase ou un jalon, le finir sur une autre phase ou un autre jalon.", { ton: "info" });
      return;
    }
    const ctrl = e.ctrlKey || e.metaKey;
    switch (t.sorte) {
      case "objet": {
        if (ctrl) return basculer("objet", t.id);
        const ids = objetsChoisis.includes(t.id) ? objetsChoisis : [t.id];
        if (!objetsChoisis.includes(t.id)) choisir({ genre: "objet", ids });
        const o = objet(t.id), b = o && boiteObjet(o);
        if (b) commencer({ sorte: "objets", ids, principal: t.id, p0: p, boite0: normaliser(b), bouge: false, dx: 0, dy: 0, guides: [] }, e);
        return;
      }
      case "element": {
        if (ctrl) return basculer("element", t.id);
        if (!(sel.genre === "element" && sel.ids.includes(t.id))) choisir({ genre: "element", ids: [t.id] });
        if (t.partie === "libelle") return commencer({ sorte: "libelle", id: t.id, p0: p, bouge: false, dx: 0, dy: 0 }, e);
        // Geste même sans ligne où déposer : son relâchement sans glisser ouvre le panneau.
        return commencer({ sorte: "element", id: t.id, p0: p, bouge: false, dy: 0, cible: null, aPart: false }, e);
      }
      case "couloir": {
        choisir({ genre: "couloir", ids: [t.cle] });
        if (geo.couloirs.find((c) => c.cle === t.cle)?.niveau === 0) commencer({ sorte: "couloir", cle: t.cle, p0: p, bouge: false, dy: 0, rang: 0 }, e);
        return;
      }
      case "legende":
        return choisir({ genre: "legende", ids: [t.cle] });
      case "titre":
        return actions.choisir(SELECTION_VIDE);
      case "lien":
        return ctrl ? basculer("lien", t.id) : choisir({ genre: "lien", ids: [t.id] });
      case "fond":
        return commencer({ sorte: "lasso", p0: p, p, base: ctrl ? sel : SELECTION_VIDE, bouge: false }, e);
    }
  };

  const mouvement = (p: Point, e: SourisReact<SVGSVGElement>) => {
    const g = geste.current;
    if (!g) return survoler(p);
    const bouge = g.bouge || Math.hypot(p.x - g.p0.x, p.y - g.p0.y) >= DEPART / z;
    if (!bouge) return;
    let suite: Geste;
    switch (g.sorte) {
      case "objets": {
        let dx = p.x - g.p0.x, dy = p.y - g.p0.y;
        // Maj : le déplacement suit l'axe dominant.
        if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        const a = aimanter({ ...g.boite0, x: g.boite0.x + dx, y: g.boite0.y + dy }, voisins(g.ids), SEUIL / z);
        suite = { ...g, bouge, dx: arrondi(a.x - g.boite0.x), dy: arrondi(a.y - g.boite0.y), guides: a.guides };
        break;
      }
      case "etirer": {
        const autres = voisins([g.id]), cibles = { x: ciblesDe(autres, "x"), y: ciblesDe(autres, "y") };
        const fixe = g.poignee === "debut" ? { x: g.boite0.x + g.boite0.l, y: g.boite0.y + g.boite0.h } : { x: g.boite0.x, y: g.boite0.y };
        const q = (g.poignee === "debut" || g.poignee === "fin") && e.shiftKey ? angleCale(fixe, p) : p;
        const b = etirer(g.boite0, g.poignee, q, e.shiftKey, (v, axe) => aimanterBord(v, cibles[axe], SEUIL / z));
        suite = { ...g, bouge, boite: b, guides: guidesDe(normaliser(b), autres) };
        break;
      }
      case "element": {
        const lignes = lignesPossibles(geo, vue, g.id);
        const l = lignes.find((x) => p.y < x.y + x.h) ?? lignes[lignes.length - 1];
        suite = { ...g, bouge, dy: lignes.length ? p.y - g.p0.y : 0, cible: l?.cle ?? null, aPart: e.shiftKey };
        break;
      }
      case "libelle":
        suite = { ...g, bouge, dx: p.x - g.p0.x, dy: p.y - g.p0.y };
        break;
      case "couloir": {
        const autres = geo.couloirs.filter((c) => c.niveau === 0 && c.cle !== g.cle);
        suite = { ...g, bouge, dy: p.y - g.p0.y, rang: autres.filter((c) => c.y + c.h / 2 < p.y).length };
        break;
      }
      case "lasso":
        suite = { ...g, bouge, p };
        break;
      case "trace": {
        // Maj : trait à 45°, forme carrée ; une période ne se trace qu'en largeur.
        let q = p;
        if (g.type === "bande") q = { x: p.x, y: g.p0.y };
        else if (e.shiftKey && (g.type === "ligne" || g.type === "fleche")) q = angleCale(g.p0, p);
        else if (e.shiftKey) { const c = Math.max(Math.abs(p.x - g.p0.x), Math.abs(p.y - g.p0.y)); q = { x: g.p0.x + Math.sign(p.x - g.p0.x || 1) * c, y: g.p0.y + Math.sign(p.y - g.p0.y || 1) * c }; }
        suite = { ...g, bouge, p: q, carre: e.shiftKey };
        break;
      }
      case "lien": {
        const t = toucherEn(p);
        const vers = t.sorte === "element" && t.id !== g.de && geo.items[t.id] ? t.id : null;
        const gv = vers ? geo.items[vers] : null;
        suite = { ...g, bouge, p, vers, coteVers: gv && p.x > (gv.x1 + gv.x2) / 2 ? "F" : "D" };
        break;
      }
    }
    geste.current = suite;
    setApercu(suite);
  };

  const lacher = (_p: Point, e: SourisReact<SVGSVGElement>) => {
    const g = geste.current;
    geste.current = null;
    setApercu(null);
    if (!g) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (!g.bouge) {
      // Simple clic : une pose prend la taille par défaut ; un clic sur un élément ou un objet n'en garde qu'un et ouvre son panneau ; un clic sur le fond vide la sélection.
      if (g.sorte === "trace") inserer(g.type, g.p0.x, g.p0.y);
      else if (g.sorte === "objets" || g.sorte === "etirer") {
        const id = g.sorte === "objets" ? g.principal : g.id;
        if (objetsChoisis.length !== 1 || objetsChoisis[0] !== id) choisir({ genre: "objet", ids: [id] });
        ouvrirFormat("objet");
      } else if (g.sorte === "element" || g.sorte === "libelle") {
        if (sel.genre !== "element" || sel.ids.length !== 1 || sel.ids[0] !== g.id) choisir({ genre: "element", ids: [g.id] });
        ouvrirFormat("element");
      } else if (g.sorte === "lasso" && !ctrl) actions.choisir(SELECTION_VIDE);
      return;
    }
    switch (g.sorte) {
      case "objets":
        return actions.modifier((d) => deplacerObjets(d, geo, g.ids, g.dx, g.dy));
      case "etirer": {
        const o = objet(g.id);
        if (o) actions.modifier((d) => modifierObjet(d, g.id, ancrer(o, estTrait(o) ? g.boite : normaliser(g.boite), rattachementDe(o.ancre), geo)));
        return;
      }
      case "element":
        if (g.cible && (g.aPart || g.cible !== geo.items[g.id]?.ligne)) actions.modifier((d) => deposerSurLigne(d, geo, vue, g.id, g.cible!, g.aPart));
        return;
      case "libelle": {
        const r = doc.graphique.retouches[g.id]?.libelle ?? { dx: 0, dy: 0 };
        return actions.modifier((d) => retoucher(d, g.id, { libelle: { dx: arrondi(r.dx + g.dx), dy: arrondi(r.dy + g.dy) } }));
      }
      case "couloir": {
        const avant = geo.couloirs.filter((c) => c.niveau === 0).sort((a, b) => a.y - b.y).map((c) => c.cle);
        const ordre = avant.filter((c) => c !== g.cle);
        ordre.splice(g.rang, 0, g.cle);
        if (ordre.join() !== avant.join()) actions.modifier((d) => ordonnerCouloirs(d, 0, ordre));
        return;
      }
      case "lasso": {
        const zone = normaliser({ x: g.p0.x, y: g.p0.y, l: g.p.x - g.p0.x, h: g.p.y - g.p0.y });
        const elements = elementsDans(geo, zone), dedans = elements.length ? [] : objetsDans(geo, objets, zone);
        const genre = elements.length ? "element" : dedans.length ? "objet" : null;
        const ids = [...(g.base.genre === genre ? g.base.ids : []), ...elements, ...dedans];
        return choisir(genre ? { genre, ids: [...new Set(ids)] } : g.base);
      }
      case "trace":
        return poser(g.type, { x: g.p0.x, y: g.p0.y, l: g.p.x - g.p0.x, h: g.p.y - g.p0.y }, g.p0);
      case "lien": {
        if (!g.vers) return;
        const vers = g.vers, type = `${g.cote}${g.coteVers}` as TypeLien;
        actions.modifier((d) => ajouterLien(d, { de: g.de, vers, type, couleur: COULEURS.encre }));
        actions.poser(null);
        const nom = (id: string) => vue.items.find((i) => i.id === id)?.nom ?? id;
        dire(`Lien tracé de « ${nom(g.de)} » à « ${nom(vers)} ».`, { ton: "succes" });
        return;
      }
    }
  };

  const abandonner = () => {
    geste.current = null;
    setApercu(null);
  };

  /** Survol hors geste : la cible sous le pointeur donne le curseur et le contour d'un objet. */
  const survoler = (p: Point) => {
    const t = session.pose ? null : toucherEn(p);
    if (JSON.stringify(t) !== JSON.stringify(survol)) setSurvol(t);
  };

  const surPointeur = (_cible: unknown, p: Point, e: SourisReact<SVGSVGElement>) => {
    switch (e.type) {
      case "pointerdown": return appui(p, e);
      case "pointermove": return mouvement(p, e);
      case "pointerup": return lacher(p, e);
      case "pointercancel": return abandonner();
      case "dblclick": {
        if ((e.target as Element).closest(".ed-saisie") || session.pose) return;
        const t = toucherEn(p);
        if (t.sorte !== "fond") editer(t.sorte === "element" ? { ...t, partie: "libelle" } : t);
        return;
      }
      case "contextmenu": return ouvrirMenu(p, e);
    }
  };

  // ─── Clavier (canevas actif)

  const clavier = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest(".ed-saisie")) return;
    const ctrl = e.ctrlKey || e.metaKey, touche = e.key.toLowerCase();
    if (e.key === "Escape") {
      e.preventDefault();
      if (geste.current) abandonner();
      else if (session.pose) actions.poser(null);
      else actions.choisir(SELECTION_VIDE);
    } else if (ctrl && touche === "a") {
      e.preventDefault();
      choisir({ genre: "element", ids: Object.keys(geo.items) });
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      if (sel.genre === "objet") supprimerObjets(objetsChoisis);
      else if (sel.genre === "lien") supprimerLiens(sel.ids);
      else if (sel.genre === "element") supprimerElements(sel.ids);
    } else if (ctrl && touche === "d") {
      e.preventDefault();
      dupliquer(objetsChoisis);
    } else if (e.key === "Enter" && (sel.genre === "element" || sel.genre === "objet") && sel.ids.length) {
      // Entrée sur un élément ou un objet choisi : son panneau ; F2 écrit sur place.
      e.preventDefault();
      ouvrirFormat(sel.genre);
    } else if ((e.key === "F2" || e.key === "Enter") && sel.ids.length === 1) {
      e.preventDefault();
      const id = sel.ids[0];
      if (sel.genre === "objet") editer({ sorte: "objet", id });
      else if (sel.genre === "element") editer({ sorte: "element", id, partie: "libelle" });
      else if (sel.genre === "couloir") editer({ sorte: "couloir", cle: id });
      else if (sel.genre === "legende") editer({ sorte: "legende", cle: id });
    } else if (e.key.startsWith("Arrow") && objetsChoisis.length) {
      e.preventDefault();
      const pas = e.shiftKey ? 10 : 1;
      const dx = e.key === "ArrowLeft" ? -pas : e.key === "ArrowRight" ? pas : 0, dy = e.key === "ArrowUp" ? -pas : e.key === "ArrowDown" ? pas : 0;
      // Les appuis successifs sur les flèches ne font qu'un pas d'annulation.
      actions.modifier((d) => deplacerObjets(d, geo, objetsChoisis, dx, dy), `fleches:${objetsChoisis.join(",")}`);
    }
  };

  // ─── Rendu

  // Contours de sélection dessinés par la scène : éléments (et leur double sur la ligne des jalons majeurs), couloir, entrée de légende ; pendant un rectangle de sélection, ce qu'il prend.
  const enLasso = apercu?.sorte === "lasso" && apercu.bouge ? elementsDans(geo, normaliser({ x: apercu.p0.x, y: apercu.p0.y, l: apercu.p.x - apercu.p0.x, h: apercu.p.y - apercu.p0.y })) : null;
  const glisse = (apercu?.sorte === "element" || apercu?.sorte === "couloir") && apercu.bouge ? (apercu.sorte === "element" ? apercu.id : apercu.cle) : null;
  const contours = enLasso ?? (sel.genre === "element" ? sel.ids.filter((id) => id !== glisse).flatMap((id) => [id, `majeur:${id}`]) : sel.genre === "couloir" || sel.genre === "legende" ? sel.ids.filter((id) => id !== glisse) : []);
  const ligneVisee = (() => {
    if (apercu?.sorte !== "element" || !apercu.bouge || !apercu.cible) return null;
    const lignes = lignesPossibles(geo, vue, apercu.id), rang = lignes.findIndex((l) => l.cle === apercu.cible);
    return rang < 0 ? null : { y: lignes[rang].y, h: lignes[rang].h, rang, meme: lignes[rang].cle === geo.items[apercu.id]?.ligne };
  })();
  const curseur = (() => {
    if (session.pose) return (session.pose === "lien" ? undefined : CURSEURS[session.pose]) ?? "crosshair";
    if (apercu?.bouge && apercu.sorte !== "lasso" && apercu.sorte !== "trace" && apercu.sorte !== "etirer") return "grabbing";
    if (!survol) return "default";
    if (survol.sorte === "lien") return "pointer";
    if (survol.sorte === "objet" || (survol.sorte === "element" && survol.partie === "libelle")) return "move";
    if (survol.sorte === "element") return lignesPossibles(geo, vue, survol.id).length ? "grab" : "pointer";
    if (survol.sorte === "couloir") return geo.couloirs.find((c) => c.cle === survol.cle)?.niveau === 0 ? "grab" : "pointer";
    return survol.sorte === "fond" ? "default" : "pointer";
  })();

  return (
    <div ref={defile} className={`ed-canevas${session.pose ? " en-pose" : ""}`} tabIndex={0} role="application" aria-label="Page du planning : clic pour choisir, glisser pour déplacer, double clic pour écrire, clic droit pour le menu" aria-roledescription="canevas" data-essai="canevas" style={{ cursor: curseur, "--zoom": z } as CSSProperties} onKeyDown={clavier} onPointerLeave={() => setSurvol(null)}>
      <div className="ed-feuille" style={{ padding: GOUTTIERE }}>
        <SceneSvg ref={svg} scene={scene} echelle={z} selection={contours} className="ed-page" onPointer={surPointeur}>
          <Superposition scene={scene} doc={doc} vue={vue} index={index} z={z} geste={apercu} choisis={objetsChoisis} survol={survol?.sorte === "objet" || survol?.sorte === "lien" ? survol.id : null} liensChoisis={sel.genre === "lien" ? sel.ids : []} ligneVisee={ligneVisee} edition={edition} onValider={valider} onAnnuler={() => { setEdition(null); defile.current?.focus({ preventScroll: true }); }} />
        </SceneSvg>
      </div>
      <input ref={fichier} type="file" accept="image/*" hidden data-essai="fichier-image" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) chargerImage(f); }} />
      <MenuPoint point={menu?.point ?? null} elements={menu?.elements ?? []} onFermer={() => setMenu(null)} />
    </div>
  );
}

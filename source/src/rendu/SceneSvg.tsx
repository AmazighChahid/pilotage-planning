// Scène à l'écran : un SVG par calques, chaque groupe repérable par l'éditeur (data-id, data-role), détails d'une phase ou d'un jalon au survol (court délai) ou au focus clavier, contour de sélection, calques posés par-dessus.
import { useMergeRefs } from "@floating-ui/react";
import { createElement, Fragment, memo, useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactElement, type ReactNode, type Ref } from "react";
import type { Boite, Info, Prim, RoleGroupe, Scene } from "../types";
import { BulleAncree } from "../ui";
import { definitions, fondDeScene, noeudPrim, type Noeud, type OptionsDessin } from "./dessin";
import "./rendu.css";

/** Groupe touché par le pointeur. */
export interface CibleScene {
  id: string;
  role: RoleGroupe;
}

export interface ProprietesSceneSvg {
  scene: Scene;
  /** Px d'écran par px de page ; 1 par défaut. */
  echelle?: number;
  /** Identifiants des groupes à entourer. */
  selection?: string[];
  /** Calques de l'appelant, dessinés par-dessus la scène, dans le repère de la page. */
  children?: ReactNode;
  /** Pointeur enfoncé, déplacé, relâché, annulé, double clic, menu contextuel (`evenement.type`) : groupe touché et point en px de page. */
  onPointer?: (cible: CibleScene | null, point: { x: number; y: number }, evenement: MouseEvent<SVGSVGElement>) => void;
  ref?: Ref<SVGSVGElement>;
  className?: string;
}

// Écart entre une boîte sélectionnée et son contour, en px d'écran.
const ecartSelection = 3;
// Délai du survol avant que les détails d'un groupe s'ouvrent, en ms.
const DELAI_DETAILS = 400;

// Attribut SVG en propriété React : « stroke-width » devient strokeWidth, « xml:space » xmlSpace ; les data-* restent tels quels.
const nomReact = (nom: string) => (nom.startsWith("data-") ? nom : nom.replace(/[-:]([a-z])/g, (_, lettre: string) => lettre.toUpperCase()));

/** Élément React d'une balise décrite. */
function enReact(noeud: Noeud, key?: number): ReactElement {
  const props: Record<string, unknown> = { key };
  for (const [nom, valeur] of Object.entries(noeud.attrs)) if (valeur !== undefined) props[nomReact(nom)] = valeur;
  return createElement(noeud.balise, props, noeud.texte ?? noeud.enfants?.map((enfant, i) => enReact(enfant, i)));
}

// Clé stable d'une primitive : l'identifiant d'un groupe, sinon sa place.
const cle = (p: Prim, i: number) => (p.t === "groupe" ? `g${p.id}` : i);

/** Une primitive ; un groupe qui porte des détails reçoit une cible de survol et le focus au clavier. */
const Primitive = memo(function Primitive({ p, o }: { p: Prim; o: OptionsDessin }) {
  if (p.t !== "groupe") return enReact(noeudPrim(p, o));
  return (
    <g data-id={p.id} data-role={p.role} data-bulle={p.info ? "" : undefined} tabIndex={p.info ? 0 : undefined} aria-label={p.info?.titre}>
      {p.info && <rect className="scene-cible" x={p.boite.x} y={p.boite.y} width={p.boite.l} height={p.boite.h} style={{ "--m": Math.min(p.boite.l, p.boite.h) } as CSSProperties} />}
      {p.enfants.map((enfant, i) => <Primitive key={cle(enfant, i)} p={enfant} o={o} />)}
    </g>
  );
});

const Calque = memo(function Calque({ nom, prims, o }: { nom: string; prims: Prim[]; o: OptionsDessin }) {
  return <g data-calque={nom}>{prims.map((p, i) => <Primitive key={cle(p, i)} p={p} o={o} />)}</g>;
});

/** Définitions (clips, motifs, flèches) et fond de page. */
const Fond = memo(function Fond({ scene, o }: { scene: Scene; o: OptionsDessin }) {
  const defs = definitions(scene, o);
  return (
    <>
      {defs.length > 0 && <defs>{defs.map((def, i) => enReact(def, i))}</defs>}
      {enReact(fondDeScene(scene))}
    </>
  );
});

/** Boîte et infobulle de chaque groupe, sous-groupes compris, par identifiant. */
function groupes(scene: Scene): Map<string, { boite: Boite; info?: Info }> {
  const carte = new Map<string, { boite: Boite; info?: Info }>();
  const parcourir = (p: Prim) => {
    if (p.t !== "groupe") return;
    carte.set(p.id, { boite: p.boite, info: p.info });
    p.enfants.forEach(parcourir);
  };
  scene.calques.forEach((calque) => calque.prims.forEach(parcourir));
  return carte;
}

/** Contenu de l'infobulle : titre, puis les rangs, valeur en avant. */
function ContenuBulle({ info }: { info: Info }) {
  return (
    <div className="scene-bulle">
      <p className="scene-bulle-titre">{info.titre}</p>
      <dl>
        {info.rangs.map(([libelle, valeur], i) => (
          <Fragment key={i}>
            <dt>{libelle}</dt>
            <dd>{valeur}</dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}

export function SceneSvg({ scene, echelle = 1, selection = [], children, onPointer, ref, className }: ProprietesSceneSvg) {
  // Préfixe des définitions : plusieurs scènes dans une même page ne partagent pas leurs identifiants.
  const prefixe = "mp" + useId().replace(/[^A-Za-z0-9]/g, "");
  const o = useMemo<OptionsDessin>(() => ({ prefixe, pdf: false }), [prefixe]);
  const carte = useMemo(() => groupes(scene), [scene]);
  const [bulle, setBulle] = useState<{ ancre: Element; info: Info } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const fusion = useMergeRefs([svg, ref]);
  // Groupe visé (sous le pointeur, sinon au focus), attente du délai de survol, détails ouverts par le focus, dernier geste au clavier.
  const vise = useRef<Element | null>(null);
  const minuterie = useRef<number | undefined>(undefined);
  const parFocus = useRef(false);
  const clavier = useRef(false);
  /** Ferme les détails et abandonne l'attente ; le groupe visé reste retenu (un clic ne les rouvre pas tant que le pointeur ne quitte pas le groupe). */
  const taire = useCallback(() => {
    window.clearTimeout(minuterie.current);
    parFocus.current = false;
    setBulle(null);
  }, []);
  /** Ferme les détails et oublie le groupe visé : le prochain survol les rouvre. */
  const fermer = useCallback(() => {
    vise.current = null;
    taire();
  }, [taire]);

  /** Ouvre l'infobulle de détail d'un groupe. */
  const montrer = useCallback((g: Element | null) => {
    const info = g?.isConnected ? carte.get(g.getAttribute("data-id")!)?.info : undefined;
    if (g && info) setBulle((avant) => (avant?.ancre === g ? avant : { ancre: g, info }));
  }, [carte]);
  /** Survol : un nouveau groupe visé ouvre ses détails après le délai ; hors d'un groupe, ou bouton enfoncé (un geste), ils se ferment. Le même groupe garde ce qui est ouvert ou attendu. */
  const viser = (cible: EventTarget, boutons: number) => {
    const g = (cible as Element).closest("[data-bulle]");
    if (g && g === vise.current && boutons === 0) return;
    taire();
    vise.current = g;
    if (g && boutons === 0) minuterie.current = window.setTimeout(() => montrer(g), DELAI_DETAILS);
  };
  /** Focus donné au clavier (Tab) sur un groupe : ses détails s'ouvrent aussitôt ; un focus rendu après un clic n'ouvre rien. */
  const focaliser = (cible: EventTarget) => {
    const g = (cible as Element).closest("[data-bulle]");
    if (!g || !clavier.current) return;
    vise.current = g;
    parFocus.current = true;
    montrer(g);
  };
  // Dernier geste : touche ou pointeur ; la fenêtre quittée ferme les détails ; le composant retiré abandonne l'attente.
  useEffect(() => {
    const touche = () => { clavier.current = true; };
    const pointeur = () => { clavier.current = false; };
    window.addEventListener("keydown", touche, true);
    window.addEventListener("pointerdown", pointeur, true);
    window.addEventListener("blur", fermer);
    return () => {
      window.removeEventListener("keydown", touche, true);
      window.removeEventListener("pointerdown", pointeur, true);
      window.removeEventListener("blur", fermer);
      window.clearTimeout(minuterie.current);
    };
  }, [fermer]);
  /** Relaie un événement de pointeur : groupe touché et point en px de page. */
  const relayer = (evenement: MouseEvent<SVGSVGElement>) => {
    if (!onPointer) return;
    const g = (evenement.target as Element).closest("[data-id]");
    const point = new DOMPoint(evenement.clientX, evenement.clientY).matrixTransform(evenement.currentTarget.getScreenCTM()!.inverse());
    onPointer(g ? { id: g.getAttribute("data-id")!, role: g.getAttribute("data-role") as RoleGroupe } : null, { x: point.x, y: point.y }, evenement);
  };
  const ecart = ecartSelection / echelle;

  return (
    <>
      <svg ref={fusion} className={className ? `scene ${className}` : "scene"} width={scene.largeur * echelle} height={scene.hauteur * echelle} viewBox={`0 0 ${scene.largeur} ${scene.hauteur}`} style={{ "--echelle": echelle } as CSSProperties} onPointerOver={(e) => viser(e.target, e.buttons)} onPointerLeave={fermer} onFocus={(e) => focaliser(e.target)} onBlur={() => { if (parFocus.current) taire(); }} onPointerDown={(e) => { taire(); relayer(e); }} onPointerMove={relayer} onPointerUp={relayer} onPointerCancel={relayer} onDoubleClick={relayer} onContextMenu={relayer}>
        <Fond scene={scene} o={o} />
        {scene.calques.map((calque) => <Calque key={calque.nom} nom={calque.nom} prims={calque.prims} o={o} />)}
        <g>
          {selection.map((id) => {
            const boite = carte.get(id)?.boite;
            return boite && <rect key={id} className="scene-selection" x={boite.x - ecart} y={boite.y - ecart} width={boite.l + 2 * ecart} height={boite.h + 2 * ecart} rx={ecart} />;
          })}
        </g>
        {children}
      </svg>
      <BulleAncree ancre={bulle?.ancre ?? null} onFermer={fermer} placement="top" libelle={bulle?.info.titre ?? ""}>
        {bulle && <ContenuBulle info={bulle.info} />}
      </BulleAncree>
    </>
  );
}

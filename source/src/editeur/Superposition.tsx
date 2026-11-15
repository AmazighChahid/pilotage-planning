// Calque de l'éditeur posé sur la scène, dans le repère de la page : pages, survol, liens choisis, cadres et poignées des objets choisis, guides, retours visuels des gestes (fantômes, lignes de dépôt, mesures), édition sur place.
import type { ReactNode } from "react";
import { formater } from "../modele";
import type { Boite, DocumentMP, Geo, Objet, Scene, Vue } from "../types";
import { boiteDe, deplacer, normaliser, pxParJour, tDe, zoneBarre, type IndexScene } from "./geometrie";
import { poigneesDe, type Geste } from "./gestes";
import { Saisie, type Edition } from "./Saisie";

interface Proprietes {
  scene: Scene;
  doc: DocumentMP;
  vue: Vue;
  index: IndexScene;
  /** Zoom : px d'écran par px de page ; retours visuels à taille d'écran constante. */
  z: number;
  geste: Geste | null;
  /** Objets choisis. */
  choisis: string[];
  /** Objet ou lien sous le pointeur, hors geste. */
  survol: string | null;
  /** Liens choisis : leur tracé s'allume. */
  liensChoisis: string[];
  /** Ligne visée pendant le glisser d'un élément, et son rang dans le couloir. */
  ligneVisee: { y: number; h: number; rang: number; meme: boolean } | null;
  edition: Edition | null;
  onValider: (valeur: string) => void;
  onAnnuler: () => void;
}

/** Valeur d'attribut sûre dans un sélecteur CSS entre guillemets. */
const attr = (v: string) => v.replace(/["\\]/g, "\\$&");
const groupe = (id: string) => `.ed-page g[data-id="${attr(id)}"]`;
const texteDeRang = (rang: number) => `.ed-page g[data-calque="textes"] > :nth-child(${rang + 1})`;

/** Étiquette à taille d'écran constante, posée sous (ou sur) un point de la page. */
function Etiquette({ x, y, z, dessus, children }: { x: number; y: number; z: number; dessus?: boolean; children: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${1 / z})`} className="ed-etiquette-g">
      <foreignObject x={-300} y={dessus ? -34 : 8} width={600} height={28}>
        <div className="ed-etiquette-cadre"><span className="ed-etiquette">{children}</span></div>
      </foreignObject>
    </g>
  );
}

/** Écart signé en jours, écrit court. */
const jours = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(Math.round(n))} j`;

/** Ce que devient le rattachement d'un objet déplacé : dit pendant le geste. */
function rattachementDit(o: Objet, geo: Geo, vue: Vue, dx: number, dy: number): string {
  const place = deplacer(o, geo, dx, dy);
  if (!place) return "";
  const a = place.ancre;
  if (a.type === "page") return `Page · x ${Math.round(a.x)} · y ${Math.round(a.y)}`;
  if (a.type === "periode") return `Période · ${formater(a.debut, "JJ/MM/AAAA")} → ${formater(a.fin, "JJ/MM/AAAA")}`;
  const nom = vue.items.find((i) => i.id === a.element)?.nom ?? a.element;
  return `Suit « ${nom} » · ${jours(a.dj)} depuis son début`;
}

export function Superposition({ scene, doc, vue, index, z, geste, choisis, survol, liensChoisis, ligneVisee, edition, onValider, onAnnuler }: Proprietes) {
  const geo = scene.geo, objets = doc.graphique.objets, e = 1 / z;
  const parId = new Map(objets.map((o) => [o.id, o]));
  const boite = (id: string) => { const o = parId.get(id); const b = o && boiteDe(o, geo); return o && b ? { o, b: o.type === "ligne" || o.type === "fleche" ? b : index.groupes.find((g) => g.id === id)?.boite ?? b } : null; };
  const regles: string[] = [];
  const dessins: ReactNode[] = [];

  // Pages du découpage : un trait et un numéro à chaque coupure.
  scene.pages.slice(1).forEach((p, i) => dessins.push(
    <g key={`page${i}`}>
      <line className="ed-coupure" x1={0} y1={p.y} x2={scene.largeur} y2={p.y} />
      <Etiquette x={scene.largeur / 2} y={p.y} z={z}>{`Page ${i + 2}`}</Etiquette>
    </g>,
  ));

  // Liens : tracé choisi allumé, tracé survolé souligné.
  const trace = (id: string) => index.liens.get(id)?.map(([x, y]) => `${x},${y}`).join(" ");
  for (const id of liensChoisis) if (trace(id)) dessins.push(<polyline key={`lien${id}`} className="ed-lien-choisi" points={trace(id)} />);
  if (survol && !geste && index.liens.has(survol) && !liensChoisis.includes(survol)) dessins.push(<polyline key="lien-survol" className="ed-lien-survol" points={trace(survol)} />);

  // Survol d'un objet non choisi : son contour en pointillés.
  const vise = survol && !choisis.includes(survol) && !geste ? boite(survol) : null;
  if (vise) dessins.push(<rect key="survol" className="ed-survol" {...rectDe(normaliser(vise.b), 3 * e)} />);

  // Objets choisis : cadre, poignées (un seul objet), fantôme pendant un étirement.
  const enCours = geste?.sorte === "etirer" ? geste : null;
  for (const id of choisis) {
    const v = boite(id);
    if (!v) continue;
    const trait = v.o.type === "ligne" || v.o.type === "fleche";
    const glisse = geste?.sorte === "objets" && geste.bouge && geste.ids.includes(id) ? { dx: geste.dx, dy: v.o.type === "bande" ? 0 : geste.dy } : { dx: 0, dy: 0 };
    const b = enCours?.id === id && enCours.bouge ? enCours.boite : { ...v.b, x: v.b.x + glisse.dx, y: v.b.y + glisse.dy };
    if (enCours?.id === id && enCours.bouge) regles.push(`${groupe(id)} { opacity: .35; }`);
    if (trait) dessins.push(<line key={`cadre${id}`} className="ed-cadre-trait" x1={b.x} y1={b.y} x2={b.x + b.l} y2={b.y + b.h} />);
    else dessins.push(<rect key={`cadre${id}`} className="ed-cadre" {...rectDe(normaliser(b), 2 * e)} />);
    if (choisis.length !== 1 || (geste && geste.sorte !== "etirer")) continue;
    const r = 4.5 * e;
    const poignees = poigneesDe(trait ? b : normaliser(b), trait).filter((p) => v.o.type !== "bande" || p.poignee === "e" || p.poignee === "w");
    dessins.push(<g key={`poignees${id}`}>{poignees.map((p) => <rect key={p.poignee} data-poignee={p.poignee} className={`ed-poignee ${p.poignee}`} x={p.x - r} y={p.y - r} width={2 * r} height={2 * r} rx={r / 2.5} />)}</g>);
    if (enCours?.id === id && enCours.bouge) dessins.push(<Etiquette key="mesure" x={b.x + b.l / 2} y={Math.max(b.y, b.y + b.h)} z={z}>{trait ? `${Math.round(Math.hypot(b.l, b.h))} px` : `${Math.round(Math.abs(b.l))} × ${Math.round(Math.abs(b.h))}`}</Etiquette>);
  }

  // Guides d'alignement.
  const guides = geste && (geste.sorte === "objets" || geste.sorte === "etirer") && geste.bouge ? geste.guides : [];
  guides.forEach((g, i) => dessins.push(g.axe === "x" ? <line key={`guide${i}`} className="ed-guide" x1={g.position} y1={g.debut - 6} x2={g.position} y2={g.fin + 6} /> : <line key={`guide${i}`} className="ed-guide" x1={g.debut - 6} y1={g.position} x2={g.fin + 6} y2={g.position} />));

  if (geste?.bouge) switch (geste.sorte) {
    case "objets": {
      for (const id of geste.ids) regles.push(`${groupe(id)} { transform: translate(${geste.dx}px, ${parId.get(id)?.type === "bande" ? 0 : geste.dy}px); }`);
      const v = boite(geste.principal);
      if (v) { const b = normaliser(v.b); dessins.push(<Etiquette key="ancre" x={b.x + b.l / 2 + geste.dx} y={b.y + b.h + (v.o.type === "bande" ? 0 : geste.dy)} z={z}>{rattachementDit(v.o, geo, vue, geste.dx, geste.dy)}</Etiquette>); }
      break;
    }
    case "element": {
      regles.push(`${groupe(geste.id)}, ${groupe(`majeur:${geste.id}`)} { transform: translate(0, ${geste.dy}px); filter: drop-shadow(0 3px 5px var(--voile)); }`);
      for (const rang of index.libelles.get(geste.id)?.rangs ?? []) regles.push(`${texteDeRang(rang)} { transform: translate(0, ${geste.dy}px); }`);
      if (ligneVisee) {
        const g = geo.items[geste.id];
        dessins.push(<rect key="depot" className={`ed-depot${geste.aPart ? " a-part" : ""}`} x={geo.x0} y={ligneVisee.y} width={geo.x1 - geo.x0} height={ligneVisee.h} rx={3} />);
        dessins.push(<Etiquette key="depot-texte" x={(g.x1 + g.x2) / 2} y={g.yb + g.hb + geste.dy} z={z}>{geste.aPart ? "Sur une ligne à part" : ligneVisee.meme ? "Reste sur sa ligne" : `Sur la ligne ${ligneVisee.rang + 1} du couloir`}</Etiquette>);
      }
      break;
    }
    case "libelle": {
      for (const rang of index.libelles.get(geste.id)?.rangs ?? []) regles.push(`${texteDeRang(rang)} { transform: translate(${geste.dx}px, ${geste.dy}px); }`);
      const l = index.libelles.get(geste.id)?.boite;
      if (l) dessins.push(<rect key="libelle" className="ed-cadre" {...rectDe({ ...l, x: l.x + geste.dx, y: l.y + geste.dy }, 2 * e)} />);
      break;
    }
    case "couloir": {
      // Le libellé reste pâli à sa place ; son fantôme suit le pointeur, au-dessus des autres couloirs.
      regles.push(`${groupe(geste.cle)} { opacity: .35; }`);
      const c = index.groupes.find((x) => x.id === geste.cle);
      const nom = vue.nomsCouloirs[geste.cle] ?? geo.couloirs.find((x) => x.cle === geste.cle)?.libelle ?? "";
      if (c) dessins.push(
        <g key="fantome" className="ed-fantome" transform={`translate(0 ${geste.dy})`}>
          <rect x={c.boite.x} y={c.boite.y} width={c.boite.l} height={c.boite.h} rx={3} />
          <text x={c.boite.x + 12} y={c.boite.y + 20}>{nom}</text>
        </g>,
      );
      const premiers = geo.couloirs.filter((c) => c.niveau === 0).sort((a, b) => a.y - b.y);
      const autres = premiers.filter((c) => c.cle !== geste.cle);
      const y = geste.rang < autres.length ? autres[geste.rang].y : autres.length ? autres[autres.length - 1].y + autres[autres.length - 1].h : geo.haut;
      dessins.push(<line key="insertion" className="ed-insertion" x1={doc.graphique.page.marge} y1={y} x2={geo.x1} y2={y} />);
      break;
    }
    case "lasso":
      dessins.push(<rect key="lasso" className="ed-lasso" {...rectDe(normaliser({ x: geste.p0.x, y: geste.p0.y, l: geste.p.x - geste.p0.x, h: geste.p.y - geste.p0.y }), 0)} />);
      break;
    case "trace": {
      const b = { x: geste.p0.x, y: geste.p0.y, l: geste.p.x - geste.p0.x, h: geste.p.y - geste.p0.y }, n = normaliser(b);
      if (geste.type === "bande") {
        dessins.push(<rect key="trace" className="ed-trace-bande" x={n.x} y={geo.haut} width={n.l} height={geo.bas - geo.haut} />);
        dessins.push(<Etiquette key="dates" x={n.x + n.l / 2} y={geo.bas} z={z}>{`${formater(tDe(geo, n.x), "JJ/MM/AAAA")} → ${formater(tDe(geo, n.x + n.l), "JJ/MM/AAAA")} · ${Math.max(1, Math.round(n.l / pxParJour(geo)))} j`}</Etiquette>);
      } else if (geste.type === "ligne" || geste.type === "fleche") {
        dessins.push(<line key="trace" className="ed-trace-trait" x1={b.x} y1={b.y} x2={b.x + b.l} y2={b.y + b.h} markerEnd={geste.type === "fleche" ? "url(#ed-pointe)" : undefined} />);
      } else if (geste.type === "ellipse") dessins.push(<ellipse key="trace" className="ed-trace" cx={n.x + n.l / 2} cy={n.y + n.h / 2} rx={n.l / 2} ry={n.h / 2} />);
      else dessins.push(<rect key="trace" className="ed-trace" {...rectDe(n, 0)} rx={geste.type === "rect" ? 3 : 5} />);
      if (geste.type !== "bande") dessins.push(<Etiquette key="mesure" x={n.x + n.l / 2} y={n.y + n.h} z={z}>{`${Math.round(n.l)} × ${Math.round(n.h)}`}</Etiquette>);
      break;
    }
    case "lien": {
      const de = geo.items[geste.de], vers = geste.vers ? geo.items[geste.vers] : null;
      const xa = geste.cote === "D" ? de.x1 : de.x2, ya = de.yb + de.hb / 2;
      const xb = vers ? (geste.coteVers === "D" ? vers.x1 : vers.x2) : geste.p.x, yb = vers ? vers.yb + vers.hb / 2 : geste.p.y;
      dessins.push(<rect key="de" className="ed-lien-bout" {...rectDe(zoneBarre(de), 3 * e)} />);
      if (vers) dessins.push(<rect key="vers" className="ed-lien-bout vise" {...rectDe(zoneBarre(vers), 3 * e)} />);
      dessins.push(<line key="lien" className="ed-trace-lien" x1={xa} y1={ya} x2={xb} y2={yb} markerEnd="url(#ed-pointe)" />);
      dessins.push(<circle key="origine" className="ed-lien-origine" cx={xa} cy={ya} r={3.5 * e} />);
      const dit = { D: "début", F: "fin" };
      if (vers) dessins.push(<Etiquette key="type" x={xb} y={yb + vers.hb / 2} z={z}>{`${dit[geste.cote]} → ${dit[geste.coteVers]} de « ${vue.items.find((i) => i.id === geste.vers)?.nom ?? geste.vers} »`}</Etiquette>);
      break;
    }
  }

  return (
    <g className="ed-superposition">
      <defs>
        <marker id="ed-pointe" viewBox="0 0 10 10" refX={8} refY={5} markerWidth={7} markerHeight={7} orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" className="ed-pointe" /></marker>
      </defs>
      {regles.length > 0 && <style>{regles.join("\n")}</style>}
      {dessins}
      {edition && <Saisie key={`${edition.sorte}:${edition.id}`} edition={edition} onValider={onValider} onAnnuler={onAnnuler} />}
    </g>
  );
}

/** Attributs d'un rectangle SVG d'une boîte, élargie de `marge`. */
function rectDe(b: Boite, marge: number) {
  return { x: b.x - marge, y: b.y - marge, width: Math.max(0, b.l + 2 * marge), height: Math.max(0, b.h + 2 * marge) };
}

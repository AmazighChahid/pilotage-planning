// Banc de la mise en page : charge Test.mpxj.json et fabrique la vue d'essai, ou prend la vraie vue de l'exemple ; met en page et dessine la scène en SVG (rendu minimal, le vrai rendu est celui du lot 4). Réglages lus dans l'adresse.
import { useMemo, useState, type ReactNode } from "react";
import { ajouterJours, modifierGraphique, retoucher } from "../modele";
import type { Boite, Graphique, Mesure, Prim, Scene } from "../types";
import { Bascule, Segmente } from "../ui";
import { documentExemple } from "../exemple";
import { calculerVue } from "../moteur";
import { mettreEnPage } from "./index";
import { graphiqueFrise, jeuEssai, versGantt, type JsonMpxj } from "./jeuEssai";

const POLICES_SECOURS = `"Segoe UI", Arial, sans-serif`;
const pinceau = document.createElement("canvas").getContext("2d")!;
/** Mesure du navigateur : le canevas, avec la même pile de polices que le dessin. */
const mesureCanevas: Mesure = (texte, police, taille, gras, italique) => {
  pinceau.font = `${italique ? "italic " : ""}${gras ? 700 : 400} ${taille}px ${police}, ${POLICES_SECOURS}`;
  return pinceau.measureText(texte).width;
};

type Format = "auto" | "16:9" | "A4";
const parametres = new URLSearchParams(location.search);
const OPTIONS = ["liens", "reference", "critique", "echeance", "pourcentage", "weekends", "axeBas", "niveaux", "jalonsPropres", "formes", "lignePartagee"] as const;
type Option = (typeof OPTIONS)[number];
const LIBELLES: Record<Option, string> = { liens: "Liens", reference: "Référence", critique: "Critique", echeance: "Échéances", pourcentage: "Pourcentages", weekends: "Week-ends", axeBas: "Axe en bas", niveaux: "Deux niveaux de couloirs", jalonsPropres: "Jalons à leur place", formes: "Formes et symboles", lignePartagee: "Ligne partagée (vraie vue)" };
type Position = "bas" | "haut" | "droite";
const FORMES = ["arrondie", "chevron", "fleche", "rectangle", "fine", "crochets"] as const;
const MOTIFS = ["plein", "hachures", "points", "contour"] as const;
const SYMBOLES = ["losange", "triangle", "triangleBas", "rond", "carre", "etoile", "drapeau", "hexagone", "croix", "coche", "fleche", "goutte"] as const;

/** Graphique d'essai selon les réglages du banc. */
function graphique(disposition: "frise" | "gantt", format: Format, options: Set<Option>, legende: Position): Graphique {
  const base = graphiqueFrise();
  const g = disposition === "gantt" ? versGantt(base) : base;
  return {
    ...g,
    page: { ...g.page, format },
    axe: { ...g.axe, weekends: options.has("weekends"), bas: options.has("axeBas") },
    couloirs: options.has("niveaux") ? [...g.couloirs, { champ: "nature", tri: "source", afficherLibelle: true }] : g.couloirs,
    legende: { ...g.legende, position: legende },
    afficher: { ...g.afficher, jalonsSurLignes: !options.has("jalonsPropres"), liens: g.afficher.liens || options.has("liens"), reference: options.has("reference"), critique: options.has("critique"), echeance: options.has("echeance"), pourcentage: options.has("pourcentage") },
  };
}

// ─────────────────────────────────────────────────────────────── Rendu minimal d'une scène

let compteur = 0;
/** Dessin SVG d'une primitive ; motifs et découpes déclarés au fil de l'eau dans `defs`. */
function dessiner(p: Prim, defs: ReactNode[], cle: string): ReactNode {
  const decoupe = (b: Boite & { rx?: number }) => { const id = `d${++compteur}`; defs.push(<clipPath key={id} id={id}><rect x={b.x} y={b.y} width={b.l} height={b.h} rx={b.rx} /></clipPath>); return `url(#${id})`; };
  // Remplissage : la couleur, ou un motif de hachures ou de points dans cette couleur.
  const remplir = (fond: string | undefined, motif: string | undefined) => {
    if (motif !== "hachures" && motif !== "points") return fond ?? "none";
    const id = `m${++compteur}`;
    defs.push(<pattern key={id} id={id} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform={motif === "hachures" ? "rotate(45)" : undefined}>{motif === "hachures" ? <rect width={1.6} height={5} fill={fond} /> : <circle cx={2.5} cy={2.5} r={1} fill={fond} />}</pattern>);
    return `url(#${id})`;
  };
  switch (p.t) {
    case "rect": {
      const fond = remplir(p.fond, p.motif);
      return <rect key={cle} x={p.x} y={p.y} width={Math.max(0, p.l)} height={Math.max(0, p.h)} rx={p.rx} fill={fond} stroke={p.trait} strokeWidth={p.ep} strokeDasharray={p.tirets} opacity={p.opacite} clipPath={p.clip ? decoupe(p.clip) : undefined} />;
    }
    case "ellipse": return <ellipse key={cle} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={p.fond ?? "none"} stroke={p.trait} strokeWidth={p.ep} strokeDasharray={p.tirets} opacity={p.opacite} />;
    case "ligne": {
      const pointe = p.fleche ? (() => { const l = Math.hypot(p.x2 - p.x1, p.y2 - p.y1) || 1, ux = (p.x2 - p.x1) / l, uy = (p.y2 - p.y1) / l; return `M${p.x2},${p.y2}L${p.x2 - ux * 7 - uy * 4},${p.y2 - uy * 7 + ux * 4}L${p.x2 - ux * 7 + uy * 4},${p.y2 - uy * 7 - ux * 4}Z`; })() : null;
      return <g key={cle}><line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={p.trait} strokeWidth={p.ep} strokeDasharray={p.tirets} />{pointe && <path d={pointe} fill={p.trait} />}</g>;
    }
    case "chemin": return <path key={cle} d={p.d} fill={remplir(p.fond, p.motif)} stroke={p.trait} strokeWidth={p.ep} strokeDasharray={p.tirets} opacity={p.opacite} strokeLinejoin="round" />;
    case "texte": return <text key={cle} x={p.x} y={p.y} fontFamily={`${p.police}, ${POLICES_SECOURS}`} fontSize={p.taille} fontWeight={p.graisse ?? (p.gras ? 700 : 400)} fontStyle={p.italique ? "italic" : undefined} fill={p.couleur} textAnchor={p.ancre === "milieu" ? "middle" : p.ancre === "fin" ? "end" : "start"} stroke={p.halo} strokeWidth={p.halo ? Math.max(2, 0.22 * p.taille) : undefined} strokeLinejoin="round" paintOrder="stroke" clipPath={p.clip ? decoupe(p.clip) : undefined}>{p.texte}</text>;
    case "image": return <image key={cle} x={p.x} y={p.y} width={p.l} height={p.h} href={p.href} opacity={p.opacite} />;
    case "groupe": return <g key={cle} data-role={p.role} data-id={p.id}>{p.info && <title>{[p.info.titre, ...p.info.rangs.map(([k, v]) => `${k} : ${v}`)].join("\n")}</title>}{p.enfants.map((e, i) => dessiner(e, defs, `${cle}.${i}`))}</g>;
  }
}

/** Scène entière : calques dans l'ordre, découpes et motifs, limites des pages en pointillés. */
function SceneSvg({ scene }: { scene: Scene }) {
  const defs: ReactNode[] = [];
  const calques = scene.calques.map((c) => <g key={c.nom} data-calque={c.nom}>{c.prims.map((p, i) => dessiner(p, defs, `${c.nom}${i}`))}</g>);
  return (
    <svg id="page" viewBox={`0 0 ${scene.largeur} ${scene.hauteur}`} width={scene.largeur} height={scene.hauteur} style={{ display: "block", background: scene.fond }}>
      <defs>{defs}</defs>
      {calques}
      {scene.pages.length > 1 && scene.pages.slice(1).map((p, i) => <line key={i} x1={0} x2={scene.largeur} y1={p.y} y2={p.y} stroke="#F26B43" strokeDasharray="6 4" strokeWidth={1.5} />)}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────── Banc

export default function Banc() {
  const [json, setJson] = useState<JsonMpxj | null>(null);
  const [disposition, setDisposition] = useState<"frise" | "gantt">(parametres.get("disposition") === "gantt" ? "gantt" : "frise");
  const [format, setFormat] = useState<Format>((parametres.get("format") as Format) ?? "auto");
  const [maj, setMaj] = useState(parametres.has("maj"));
  const [legende, setLegende] = useState<Position>((parametres.get("legende") as Position) ?? "bas");
  const [options, setOptions] = useState(new Set((parametres.get("options") ?? "").split(",").filter((o): o is Option => (OPTIONS as readonly string[]).includes(o))));
  const [vraie, setVraie] = useState(parametres.get("vue") === "vraie");
  const resultat = useMemo(() => {
    // Vraie vue : document de l'exemple (modèle) → vue du moteur → mise en page, réglages du premier gabarit (format au choix).
    if (vraie) {
      let doc = documentExemple();
      // Disposition gantt du banc : réglages du gabarit « Gantt simple ».
      if (disposition === "gantt") doc = modifierGraphique(doc, { disposition: "gantt", hauteurLigne: 20, barre: { ...doc.graphique.barre, hauteur: 12, gras: false }, afficher: { ...doc.graphique.afficher, dates: "debutFin" } });
      // Ligne partagée (D12) : les phases du sous-projet A déposées sur une même ligne, comme un dépôt fait dans l'éditeur.
      if (options.has("lignePartagee")) for (const i of calculerVue(doc).items) if (i.source === "s1" && i.genre === "tache") doc = retoucher(doc, i.id, { ligne: "partagee" });
      const enFormat = { ...doc, graphique: { ...doc.graphique, page: { ...doc.graphique.page, format } } };
      const debut = performance.now();
      const scene = mettreEnPage(enFormat, calculerVue(enFormat), mesureCanevas);
      return { scene, duree: performance.now() - debut };
    }
    if (!json) return null;
    const { doc, vue } = jeuEssai(json, { maj, graphique: graphique(disposition, format, options, legende) });
    // Deuxième niveau de couloirs : la nature de la phase ; ses jalons la suivent.
    if (options.has("niveaux")) for (const i of vue.items) i.couloirs = [i.source, String(vue.items.find((p) => p.id === (i.porteur ?? i.id))?.champs.nature ?? "")];
    // Échéances d'essai : la réalisation de chaque sous-projet a une échéance vingt jours avant sa fin.
    if (options.has("echeance")) for (const i of vue.items) if (i.champs.nature === "Travaux") i.echeance = ajouterJours(i.fin, -20);
    // Catalogue : chaque phase prend une forme et un motif, chaque jalon un symbole, tour à tour.
    if (options.has("formes")) vue.items.forEach((i, n) => { i.style = i.genre === "tache" ? { ...i.style, forme: FORMES[n % FORMES.length], motif: MOTIFS[Math.floor(n / FORMES.length) % MOTIFS.length] } : { ...i.style, symbole: SYMBOLES[n % SYMBOLES.length] }; });
    const debut = performance.now();
    const scene = mettreEnPage(doc, vue, mesureCanevas);
    return { scene, duree: performance.now() - debut };
  }, [vraie, json, disposition, format, maj, options, legende]);
  const basculer = (o: Option) => setOptions((avant) => { const s = new Set(avant); if (s.has(o)) s.delete(o); else s.add(o); return s; });
  return (
    <div style={{ minHeight: "100vh", background: "var(--fond)", color: "var(--encre)", padding: "14px 20px 30px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14, marginBottom: 14 }}>
        <strong>Mise en page</strong>
        <Segmente libelle="Vue" valeur={vraie ? "vraie" : "essai"} onChange={(v) => setVraie(v === "vraie")} options={[{ valeur: "essai", libelle: "Jeu d'essai" }, { valeur: "vraie", libelle: "Vraie vue (exemple)" }]} />
        <input id="fichier" type="file" accept=".json" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setJson(JSON.parse(await f.text()) as JsonMpxj); }} />
        <Segmente libelle="Disposition" valeur={disposition} onChange={setDisposition} options={[{ valeur: "frise", libelle: "Frise" }, { valeur: "gantt", libelle: "Gantt" }]} />
        <Segmente libelle="Format" valeur={format} onChange={setFormat} options={[{ valeur: "auto", libelle: "Automatique" }, { valeur: "16:9", libelle: "16:9" }, { valeur: "A4", libelle: "A4" }]} />
        <Segmente libelle="Légende" valeur={legende} onChange={setLegende} options={[{ valeur: "bas", libelle: "Légende en bas" }, { valeur: "haut", libelle: "En haut" }, { valeur: "droite", libelle: "À droite" }]} />
        <Bascule libelle="Après mise à jour" active={maj} onChange={setMaj} />
        {OPTIONS.map((o) => <Bascule key={o} libelle={LIBELLES[o]} active={options.has(o)} onChange={() => basculer(o)} />)}
        {resultat && <span id="bilan" style={{ color: "var(--encre-2)" }}>{`${Math.round(resultat.scene.largeur)} × ${Math.round(resultat.scene.hauteur)} px · ${resultat.scene.pages.length} page(s) · ${resultat.duree.toFixed(1)} ms`}</span>}
      </div>
      {resultat && <div id="feuille" style={{ width: resultat.scene.largeur, margin: "0 auto", boxShadow: "var(--elevation-3)", borderRadius: 4, overflow: "hidden" }}><SceneSvg scene={resultat.scene} /></div>}
    </div>
  );
}

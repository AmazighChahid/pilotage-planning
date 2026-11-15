// Onglet « Logigramme » (A36, H13) : la tâche à droite, ses prédécesseurs rangés en colonnes par rang d'éloignement, reliés par leurs liens ; le lien pilotant est marqué, les tâches du chemin de la cible aussi. Glisser déplace, la molette zoome autour du pointeur, un clic sur une tâche ouvre sa fiche ; la profondeur se règle.
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { datePlanning } from "../../../ecrans/communs";
import type { PlanningLu } from "../../../types";
import { BoutonIcone, ChampNombre, formaterNombre, Pastille, transitionSouple, useMouvementReduit } from "../../../ui";
import { logigramme, type Chemin, type NoeudLogigramme } from "../../calcul";
import { useActions } from "../../etat";
import { ChoixTache } from "./ChoixTache";
import { texteLien } from "./textes";

const L = 210;
const H = 58;
const ECART_X = 90;
const ECART_Y = 18;
const MARGE = 40;
const ZOOM_MIN = 0.15;
const ZOOM_MAX = 2.5;
// Zoom de départ minimal : en dessous, les noms des tâches ne se lisent plus.
const ZOOM_LISIBLE = 0.9;

interface Vue { x: number; y: number; k: number }

const raccourci = (texte: string, n: number): string => (texte.length > n ? `${texte.slice(0, n - 1)}…` : texte);

export function Logigramme({ planning, chemin }: { planning: PlanningLu; chemin: Chemin }) {
  const actions = useActions();
  const reduit = useMouvementReduit();
  const [cle, setCle] = useState(chemin.cible);
  const donnees = useMemo(() => logigramme(planning, cle), [planning, cle]);
  const rangMax = donnees.rangs.length - 1;
  const [profondeur, setProfondeur] = useState(Math.min(rangMax, 6));
  useEffect(() => setProfondeur(Math.min(rangMax, 6)), [rangMax]);
  const surChemin = useMemo(() => new Set(chemin.taches.map((t) => t.cle)), [chemin]);

  // Positions : une colonne par rang, la tâche à droite ; chaque colonne centrée sur la plus haute.
  const { positions, largeur, hauteur, noeuds } = useMemo(() => {
    const rangs = donnees.rangs.slice(0, profondeur + 1);
    const plusHaute = Math.max(...rangs.map((r) => r.length));
    const hauteur = plusHaute * (H + ECART_Y) - ECART_Y + 2 * MARGE;
    const largeur = rangs.length * (L + ECART_X) - ECART_X + 2 * MARGE;
    const positions = new Map<string, { x: number; y: number }>();
    rangs.forEach((cles, rang) => {
      const decalage = ((plusHaute - cles.length) * (H + ECART_Y)) / 2;
      cles.forEach((c, i) => positions.set(c, { x: MARGE + (rangs.length - 1 - rang) * (L + ECART_X), y: MARGE + decalage + i * (H + ECART_Y) }));
    });
    return { positions, largeur, hauteur, noeuds: donnees.noeuds.filter((n) => positions.has(n.cle)) };
  }, [donnees, profondeur]);
  const aretes = donnees.aretes.filter((a) => positions.has(a.de) && positions.has(a.vers));

  const zone = useRef<HTMLDivElement>(null);
  const [vue, setVue] = useState<Vue>({ x: 0, y: 0, k: 1 });
  // « Tout voir » : le logigramme entier dans la zone, centré.
  const ajuster = () => {
    const boite = zone.current?.getBoundingClientRect();
    if (!boite) return;
    const k = Math.min(1, Math.max(ZOOM_MIN, Math.min(boite.width / largeur, boite.height / hauteur)));
    setVue({ k, x: (boite.width - largeur * k) / 2, y: Math.max(0, (boite.height - hauteur * k) / 2) });
  };
  // Vue de départ : pas en dessous d'un zoom lisible ; ce qui dépasse part à gauche, la tâche reste visible à droite.
  const depart = () => {
    const boite = zone.current?.getBoundingClientRect();
    if (!boite) return;
    const k = Math.min(1, Math.max(ZOOM_LISIBLE, Math.min(boite.width / largeur, boite.height / hauteur)));
    setVue({ k, x: Math.min((boite.width - largeur * k) / 2, boite.width - largeur * k), y: (boite.height - hauteur * k) / 2 });
  };
  useEffect(depart, [largeur, hauteur]);
  const zoomer = (facteur: number, cx?: number, cy?: number) => setVue((v) => {
    const boite = zone.current?.getBoundingClientRect();
    const px = cx ?? (boite ? boite.width / 2 : 0);
    const py = cy ?? (boite ? boite.height / 2 : 0);
    const k = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.k * facteur));
    return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
  });
  const roulette = (e: WheelEvent<HTMLDivElement>) => {
    const boite = e.currentTarget.getBoundingClientRect();
    zoomer(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - boite.left, e.clientY - boite.top);
  };
  // Glisser : le déplacement est suivi ; un appui sans déplacement reste un clic.
  const glisse = useRef<{ x: number; y: number; vue: Vue; bouge: boolean; noeud: string | null } | null>(null);
  const appuyer = (e: PointerEvent<HTMLDivElement>) => {
    // La tâche sous le pointeur se lit à l'appui : ensuite la zone capture le pointeur et reçoit seule les événements.
    glisse.current = { x: e.clientX, y: e.clientY, vue, bouge: false, noeud: (e.target as Element).closest("[data-noeud]")?.getAttribute("data-noeud") ?? null };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const bouger = (e: PointerEvent<HTMLDivElement>) => {
    const g = glisse.current;
    if (!g) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) g.bouge = true;
    if (g.bouge) setVue({ ...g.vue, x: g.vue.x + dx, y: g.vue.y + dy });
  };
  const lacher = () => {
    const g = glisse.current;
    glisse.current = null;
    if (g && !g.bouge && g.noeud) actions.ouvrirTache(g.noeud);
  };

  const noeud = (n: NoeudLogigramme) => {
    const p = positions.get(n.cle)!;
    const classes = ["lg-noeud", n.rang === 0 ? "racine" : "", surChemin.has(n.cle) ? "chemin" : "", n.jalon ? "jalon" : ""].filter(Boolean).join(" ");
    return (
      <motion.g key={n.cle} className={classes} data-noeud={n.cle} data-essai="noeud" initial={reduit ? false : { opacity: 0, x: p.x + 16, y: p.y }} animate={{ opacity: 1, x: p.x, y: p.y }} transition={{ ...transitionSouple, delay: reduit ? 0 : Math.min(n.rang, 8) * 0.03 }}>
        <rect width={L} height={H} rx={8} />
        <text x={10} y={17} className="lg-cle">{n.cle}{n.jalon ? " · jalon" : ""}{n.recap ? ` · ${raccourci(n.recap, 18)}` : ""}</text>
        <text x={10} y={34} className="lg-nom">{raccourci(n.nom, 30)}<title>{n.nom}</title></text>
        <text x={10} y={50} className="lg-dates">{datePlanning(n.debut)} → {datePlanning(n.fin)}</text>
      </motion.g>
    );
  };

  return (
    <div className="ch-onglet-logigramme">
      <div className="ch-barre">
        <div className="ch-logi-choix"><ChoixTache planning={planning} libelle="Activité du logigramme" placeholder="Autre activité : n° ou nom…" onChoix={setCle} essai="logi-tache" /></div>
        <span className="ch-logi-titre"><b>{donnees.noeuds[0]?.nom}</b> <span className="chiffres">({cle})</span>{cle !== chemin.cible && <button type="button" className="an-lien" onClick={() => setCle(chemin.cible)}>revenir à la cible</button>}</span>
        <div className="ch-logi-profondeur"><ChampNombre libelle="Rangs montrés" valeur={profondeur} min={0} max={rangMax} onChange={(v) => setProfondeur(v ?? rangMax)} /></div>
        <span className="ch-logi-compte chiffres" data-essai="logi-compte">{formaterNombre(noeuds.length)} / {formaterNombre(donnees.noeuds.length)} activités · {formaterNombre(rangMax)} rangs</span>
        <span className="ch-legende"><Pastille ton="accent">Lien pilotant</Pastille><Pastille ton="info">Chemin de la cible</Pastille></span>
        <BoutonIcone icone="zoomMoins" libelle="Dézoomer" onClick={() => zoomer(1 / 1.25)} data-essai="logi-dezoomer" />
        <BoutonIcone icone="zoomPlus" libelle="Zoomer" onClick={() => zoomer(1.25)} data-essai="logi-zoomer" />
        <BoutonIcone icone="pleinEcran" libelle="Tout voir" onClick={ajuster} data-essai="logi-ajuster" />
      </div>
      <div ref={zone} className="lg-zone" onWheel={roulette} onPointerDown={appuyer} onPointerMove={bouger} onPointerUp={lacher} onPointerCancel={() => { glisse.current = null; }} data-essai="logigramme" data-zoom={vue.k.toFixed(2)}>
        <svg width="100%" height="100%" role="img" aria-label={`Logigramme des prédécesseurs de ${donnees.noeuds[0]?.nom ?? cle}`}>
          <defs>
            <marker id="lg-fleche" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" className="lg-pointe" /></marker>
            <marker id="lg-fleche-pilotant" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" className="lg-pointe pilotant" /></marker>
          </defs>
          <g transform={`translate(${vue.x} ${vue.y}) scale(${vue.k})`}>
            {aretes.map((a) => {
              const de = positions.get(a.de)!, vers = positions.get(a.vers)!;
              const x1 = de.x + L, y1 = de.y + H / 2, x2 = vers.x, y2 = vers.y + H / 2;
              const courbe = Math.max(40, Math.abs(x2 - x1) / 2);
              return (
                <g key={`${a.de}>${a.vers}`} className={a.pilotant ? "lg-arete pilotant" : "lg-arete"} data-essai={a.pilotant ? "arete-pilotante" : "arete"}>
                  <path d={`M${x1} ${y1} C${x1 + courbe} ${y1} ${x2 - courbe} ${y2} ${x2} ${y2}`} markerEnd={`url(#${a.pilotant ? "lg-fleche-pilotant" : "lg-fleche"})`} />
                  {a.pilotant && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 6} textAnchor="middle" className="lg-lien">{texteLien(a)}</text>}
                  <title>{`${a.de} → ${a.vers} : ${texteLien(a)}${a.pilotant ? " (pilotant)" : ""}`}</title>
                </g>
              );
            })}
            {noeuds.map(noeud)}
          </g>
        </svg>
      </div>
    </div>
  );
}

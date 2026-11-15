// Visite guidée du premier affichage de l'éditeur : cinq repères posés sur des éléments réels (affectation, page, barre d'outils, panneaux de droite, Mettre à jour), halo qui glisse de l'un à l'autre ; jamais rejouée d'elle-même.
import { FloatingPortal } from "@floating-ui/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { useSession } from "../etat";
import { apparition, Bouton, Touche, transitionSouple, usePreference, useRaccourci } from "../ui";
import { useEtatAide } from "./etat";
import { CLE_VISITE } from "./Preferences";
import type { Repos } from "./repos";

interface Rect { x: number; y: number; l: number; h: number }

const trouver = (essai: string) => document.querySelector(`[data-essai="${essai}"]`);

/** Repères, dans l'ordre du travail ; `touche` et `geste` : la touche dessinée et ce qu'elle fait. */
const REPERES: { titre: string; texte: string; touche?: string; geste?: string; cibles: () => (Element | null)[] }[] = [
  { titre: "Rattacher les tâches", texte: "Le panneau de rattachement des tâches : créez des phases et rattachez chacune à une ou plusieurs tâches du planning par leur N° unique. Le bilan compte les tâches que rien ne couvre encore. Sa largeur se règle en glissant son bord ; il passe en plein écran ou se masque d'un clic.", cibles: () => [trouver("panneau-gauche") ?? trouver("panneau-affectation")] },
  { titre: "La page se travaille comme une diapositive", texte: "Cliquez une phase pour la choisir et ouvrir son format ; glissez-la sur une autre ligne ; double-cliquez un libellé pour l'écrire ; clic droit pour le menu de ce qui est sous le pointeur ; Ctrl+molette zoome autour du pointeur. Le pointeur posé sur une phase ou un jalon montre ses dates, son avancement, ses tâches rattachées, son glissement.", cibles: () => [document.querySelector(".ed-centre")] },
  { titre: "La barre d'outils", texte: "Insérer un texte, une forme, une période, une image ou un lien ; passer de la frise au gantt ; colorer les barres par nature, sous-projet ou champ ; montrer l'avancement, les jalons, la légende, les glissements ; régler le zoom.", cibles: () => [trouver("barre-outils")] },
  { titre: "Les panneaux de droite", texte: "Propriétés du graphique (elles vont dans les gabarits), règles de mise en forme, mises à jour, phases et jalons masqués, gabarits. Le format d'une phase ou d'un jalon s'ouvre quand on le choisit sur la page.", cibles: () => [trouver("panneaux-droite"), trouver("panneau-droit")] },
  { titre: "Mettre à jour chaque mois", texte: "Déposez les plannings suivants : l'écran des changements liste ce qui a glissé, est apparu ou a disparu, et rien ne s'applique avant de valider. Retouches et objets sont gardés. Tout le reste se cherche dans la palette.", touche: "Ctrl+K", geste: "ouvre la palette de commandes", cibles: () => [trouver("mettre-a-jour")] },
];
const MARGE = 6;
const ECART_CARTE = 14;
/** Délai laissé à l'éditeur pour s'installer avant la visite. */
const ATTENTE = 900;

/** Rectangle qui englobe les cibles présentes, élargi de la marge du halo ; null si aucune n'est à l'écran. */
function englober(elements: (Element | null)[]): Rect | null {
  const rects = elements.flatMap((e) => (e ? [e.getBoundingClientRect()] : [])).filter((r) => r.width > 0 && r.height > 0);
  if (!rects.length) return null;
  const x = Math.max(2, Math.min(...rects.map((r) => r.left)) - MARGE), y = Math.max(2, Math.min(...rects.map((r) => r.top)) - MARGE);
  return { x, y, l: Math.min(innerWidth - 2, Math.max(...rects.map((r) => r.right)) + MARGE) - x, h: Math.min(innerHeight - 2, Math.max(...rects.map((r) => r.bottom)) + MARGE) - y };
}

/** Voile percé à la place du repère : polygone à deux contours, la règle pair-impair fait le trou. */
const trouDe = (r: Rect) => `polygon(evenodd, 0px 0px, ${innerWidth}px 0px, ${innerWidth}px ${innerHeight}px, 0px ${innerHeight}px, 0px 0px, ${r.x}px ${r.y}px, ${r.x + r.l}px ${r.y}px, ${r.x + r.l}px ${r.y + r.h}px, ${r.x}px ${r.y + r.h}px, ${r.x}px ${r.y}px)`;

/** Place de la carte : sous le repère, sinon dessus, sinon à droite, sinon à gauche, sinon au milieu du repère ; toujours dans la fenêtre. */
function placer(r: Rect, l: number, h: number): { x: number; y: number } {
  const borne = (v: number, max: number) => Math.min(Math.max(16, v), max - 16);
  if (r.y + r.h + ECART_CARTE + h < innerHeight - 16) return { x: borne(r.x + r.l - l, innerWidth - l), y: r.y + r.h + ECART_CARTE };
  if (r.y - ECART_CARTE - h > 16) return { x: borne(r.x, innerWidth - l), y: r.y - ECART_CARTE - h };
  const y = borne(r.y + r.h / 2 - h / 2, innerHeight - h);
  if (r.x + r.l + ECART_CARTE + l < innerWidth - 16) return { x: r.x + r.l + ECART_CARTE, y };
  if (r.x - ECART_CARTE - l > 16) return { x: r.x - ECART_CARTE - l, y };
  return { x: borne(r.x + r.l / 2 - l / 2, innerWidth - l), y };
}

/** Visite ; elle ne part qu'à l'éditeur au repos (affectation hors plein écran, aucune mise à jour en attente) et cède à une fenêtre modale. */
export function Visite({ repos }: { repos: Repos }) {
  const session = useSession();
  const { visite: demandes } = useEtatAide();
  const [vue, setVue] = usePreference(CLE_VISITE, false);
  const [rang, setRang] = useState<number | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const carte = useRef<HTMLDivElement>(null);
  const suivant = useRef<HTMLButtonElement>(null);
  const titre = useId();
  const prete = session.ecran === "editeur" && !!session.doc && session.attente === null && session.affectation !== "plein" && !session.palette && !repos.modale;

  // Une demande (aide, palette, préférences) remet la visite à faire : elle part dès que l'éditeur est prêt.
  useEffect(() => {
    if (demandes) setVue(false);
  }, [demandes]);

  useEffect(() => {
    if (vue || !prete || repos.appui || rang !== null) return;
    const minuterie = window.setTimeout(() => {
      setVue(true);
      setRang(0);
    }, ATTENTE);
    return () => window.clearTimeout(minuterie);
  }, [vue, prete, repos.appui, rang]);

  // Quitter l'éditeur, ouvrir la palette, une fenêtre modale, l'affectation en plein écran ou une mise à jour met fin à la visite.
  useEffect(() => {
    if (!prete) setRang(null);
  }, [prete]);

  useEffect(() => {
    if (rang !== null) suivant.current?.focus();
  }, [rang]);

  // Le halo suit ses cibles image par image : panneau qui s'ouvre ou change de largeur, fenêtre redimensionnée.
  useEffect(() => {
    if (rang === null) return;
    let image = 0;
    const suivre = () => {
      const r = englober(REPERES[rang].cibles());
      setRect((avant) => (r && (!avant || Math.abs(avant.x - r.x) + Math.abs(avant.y - r.y) + Math.abs(avant.l - r.l) + Math.abs(avant.h - r.h) > 0.5) ? r : avant));
      image = requestAnimationFrame(suivre);
    };
    suivre();
    return () => cancelAnimationFrame(image);
  }, [rang]);

  const finir = () => {
    setRang(null);
    setRect(null);
  };
  useRaccourci("Échap", finir, { actif: rang !== null });

  const repere = rang === null ? null : REPERES[rang];
  const place = rect && carte.current ? placer(rect, carte.current.offsetWidth, carte.current.offsetHeight) : { x: innerWidth / 2 - 180, y: innerHeight / 3 };
  return (
    <FloatingPortal>
      <AnimatePresence>
        {repere && rang !== null && (
          <motion.div key="visite" className="ai-visite" data-essai="visite" data-rang={rang} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {rect && (
              <>
                <motion.div className="ai-voile" initial={false} animate={{ clipPath: trouDe(rect) }} transition={transitionSouple} />
                <motion.div className="ai-halo" data-essai="halo-visite" initial={false} animate={{ x: rect.x, y: rect.y, width: rect.l, height: rect.h }} transition={transitionSouple} />
              </>
            )}
            <motion.div ref={carte} className="ai-visite-carte" role="dialog" aria-modal="false" aria-labelledby={titre} initial={false} animate={{ x: place.x, y: place.y }} transition={transitionSouple}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={rang} variants={apparition} initial="cache" animate="visible" exit="sortie">
                  <span className="ai-visite-rang">Repère {rang + 1} sur {REPERES.length}</span>
                  <h2 id={titre}>{repere.titre}</h2>
                  <p>{repere.texte}</p>
                  {repere.touche && <p className="ai-visite-touche"><Touche raccourci={repere.touche} /> {repere.geste}</p>}
                </motion.div>
              </AnimatePresence>
              <footer>
                <span className="ai-visite-points" aria-hidden="true">{REPERES.map((_, i) => <span key={i} className={i === rang ? "actif" : undefined}>{i === rang && <motion.span layoutId={`${titre}-point`} className="ai-visite-point" transition={transitionSouple} />}</span>)}</span>
                <Bouton variante="discret" taille="petit" onClick={finir} data-essai="visite-passer">Passer</Bouton>
                <Bouton ref={suivant} variante="principal" taille="petit" iconeFin={rang < REPERES.length - 1 ? "suivant" : "coche"} onClick={() => (rang < REPERES.length - 1 ? setRang(rang + 1) : finir())} data-essai="visite-suivant">{rang < REPERES.length - 1 ? "Suivant" : "Terminer"}</Bouton>
              </footer>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </FloatingPortal>
  );
}

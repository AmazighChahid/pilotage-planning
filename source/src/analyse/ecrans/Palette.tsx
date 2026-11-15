// Palette de commandes de l'analyse (Ctrl+K) : commandes de l'écran affiché (useCommandesEcran), aller à un écran, enregistrer, ouvrir, changer de version, habillage, mouvement ; recherche tolérante de Master plan (commandes/recherche.ts), clavier complet. L'habillage de la palette est celui de Master plan (commandes.css).
import { FloatingFocusManager, FloatingNode, FloatingPortal, useDismiss, useFloating, useFloatingNodeId, useInteractions, useRole } from "@floating-ui/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import "../../commandes/commandes.css";
import { evaluer, motsDe, preparer, type Passage } from "../../commandes/recherche";
import { texteErreur } from "../../ecrans/communs";
import { basculerHabillage, cleMouvement, duree, fondu, Icone, Touche, transitionFerme, transitionRebond, transitionSortie, useDire, useHabillage, usePreference, useRaccourci, Vide, type NomIcone } from "../../ui";
import { useActions, useCommandesDeclarees, useSession } from "../etat";
import { choisirVersions, trierVersions } from "../modele";
import { RAIL } from "./navigation";
import { useParcours } from "./parcours";

type Section = "ecran" | "aller" | "etude" | "versions" | "affichage";
const TITRES: Record<Section, string> = { ecran: "Sur cet écran", aller: "Aller à", etude: "Étude", versions: "Versions", affichage: "Affichage" };
const ORDRE: Section[] = ["ecran", "aller", "etude", "versions", "affichage"];

interface Commande {
  id: string;
  section: Section;
  libelle: string;
  detail?: string;
  /** Mots cherchés en plus du libellé. */
  cles?: string;
  icone: NomIcone;
  raccourci?: string;
  executer(): void;
}

/** Tout ce que la palette sait faire sur l'écran courant ; une commande impossible n'y figure pas. */
function useCommandes(): Commande[] {
  const { etude, ecran, peutAnnuler, peutRetablir } = useSession();
  const actions = useActions();
  const parcours = useParcours();
  const dire = useDire();
  const declarees = useCommandesDeclarees();
  const habillage = useHabillage();
  const [, setMouvement] = usePreference(cleMouvement, "systeme");
  const affichage: Commande[] = [
    { id: "habillage", section: "affichage", libelle: habillage === "sombre" ? "Passer à l'habillage clair" : "Passer à l'habillage sombre", cles: "thème couleurs nuit jour", icone: habillage === "sombre" ? "soleil" : "lune", executer: () => void basculerHabillage({ x: innerWidth / 2, y: 0 }).catch((e: unknown) => dire(`Bascule d'habillage impossible : ${texteErreur(e)}`, { ton: "erreur" })) },
    { id: "mouvement-reduit", section: "affichage", libelle: "Mouvement réduit", cles: "animations transitions", icone: "oeilBarre", executer: () => setMouvement("reduit") },
    { id: "mouvement-complet", section: "affichage", libelle: "Mouvement complet", cles: "animations transitions", icone: "oeil", executer: () => setMouvement("complet") },
    { id: "mouvement-systeme", section: "affichage", libelle: "Mouvement selon le réglage de Windows", cles: "animations transitions système", icone: "reglages", executer: () => setMouvement("systeme") },
  ];
  const fichiers: Commande[] = [
    { id: "ouvrir", section: "etude", libelle: "Ouvrir une étude…", cles: "fichier analyse", icone: "dossierOuvert", raccourci: "Ctrl+O", executer: parcours.ouvrir },
    { id: "plannings", section: "etude", libelle: etude ? "Ajouter un planning…" : "Nouvelle étude depuis des plannings…", cles: "version fichier mpp xer xml excel csv déposer", icone: "plus", executer: parcours.choisirPlannings },
    { id: "exemple", section: "etude", libelle: "Ouvrir l'étude d'exemple", cles: "essai démonstration", icone: "tableauDeBord", executer: parcours.essayerExemple },
    { id: "exemple-quatre-mois", section: "etude", libelle: "Ouvrir l'exemple sur quatre mois", cles: "essai démonstration août novembre 2mla séances", icone: "calendrier", executer: parcours.essayerQuatreMois },
  ];
  if (!etude) return [...fichiers, ...affichage];
  const versions = trierVersions(etude.versions);
  const choisir = (m: string, m1: string | null) => actions.modifier((e) => choisirVersions(e, m, m1));
  return [
    ...declarees.map((c): Commande => ({ ...c, id: `ecran-${c.id}`, section: "ecran" })),
    ...RAIL.filter((e) => e.ecran !== ecran).map((e): Commande => ({ id: `aller-${e.ecran}`, section: "aller", libelle: `Aller à ${e.libelle}`, detail: e.contenu, icone: e.icone, executer: () => actions.aller(e.ecran) })),
    { id: "enregistrer", section: "etude", libelle: "Enregistrer l'étude", icone: "enregistrer", raccourci: "Ctrl+S", executer: () => void parcours.enregistrer() },
    { id: "enregistrer-sous", section: "etude", libelle: "Enregistrer l'étude sous…", cles: "copie autre nom", icone: "enregistrer", raccourci: "Ctrl+Maj+S", executer: () => void parcours.enregistrer(true) },
    ...fichiers,
    ...(peutAnnuler ? [{ id: "annuler", section: "etude", libelle: "Annuler la dernière modification", icone: "annuler", raccourci: "Ctrl+Z", executer: actions.annuler } satisfies Commande] : []),
    ...(peutRetablir ? [{ id: "retablir", section: "etude", libelle: "Rétablir la modification annulée", icone: "retablir", raccourci: "Ctrl+Y", executer: actions.retablir } satisfies Commande] : []),
    { id: "fermer", section: "etude", libelle: "Fermer l'étude et revenir à l'accueil", icone: "accueil", executer: parcours.fermer },
    ...versions.filter((v) => v.id !== etude.m).map((v): Commande => ({ id: `m-${v.id}`, section: "versions", libelle: `Analyser la version ${v.libelle}`, detail: "Version M", cles: "changer m", icone: "versions", executer: () => choisir(v.id, v.id === etude.m1 ? etude.m : etude.m1) })),
    ...versions.filter((v) => v.id !== etude.m1 && v.id !== etude.m && etude.m !== null).map((v): Commande => ({ id: `m1-${v.id}`, section: "versions", libelle: `Comparer à la version ${v.libelle}`, detail: "Version M-1", cles: "changer m-1 comparaison", icone: "comparer", executer: () => { if (etude.m) choisir(etude.m, v.id); } })),
    ...(etude.m && etude.m1 ? [{ id: "inverser", section: "versions", libelle: "Échanger M et M-1", cles: "inverser permuter", icone: "comparer", executer: () => { if (etude.m && etude.m1) choisir(etude.m1, etude.m); } } satisfies Commande, { id: "sans-m1", section: "versions", libelle: "Analyser sans comparaison", detail: "M-1 : aucune", icone: "fermer", executer: () => { if (etude.m) choisir(etude.m, null); } } satisfies Commande] : []),
    ...affichage,
  ];
}

/** Libellé avec ses passages trouvés surlignés. */
function Surligne({ texte, passages }: { texte: string; passages: Passage[] }) {
  const morceaux = [];
  let i = 0;
  for (const [debut, fin] of passages) {
    if (debut > i) morceaux.push(texte.slice(i, debut));
    morceaux.push(<mark key={debut}>{texte.slice(Math.max(debut, i), fin)}</mark>);
    i = Math.max(i, fin);
  }
  return <>{morceaux}{texte.slice(i)}</>;
}

/** Catalogue figé à l'ouverture : la saisie ne le recalcule pas. */
function Contenu({ onFermer }: { onFermer: () => void }) {
  const commandes = useCommandes();
  const [pretes] = useState(() => commandes.map((c) => ({ commande: c, libelle: preparer(c.libelle), cles: c.cles || c.detail ? preparer(`${c.detail ?? ""} ${c.cles ?? ""}`) : null })));
  const [saisie, setSaisie] = useState("");
  const [active, setActive] = useState(0);
  const liste = useId();
  const pastille = useId();
  const zone = useRef<HTMLDivElement>(null);
  // Sans saisie : toutes les commandes, par section ; avec : celles qui répondent, la meilleure en tête de sa section, la section de la meilleure en tête.
  const trouvees = useMemo(() => {
    const mots = motsDe(saisie);
    const notees = pretes.flatMap((p) => {
      const correspondance = mots.length ? evaluer(mots, p.libelle, p.cles) : { score: 0, passages: [] };
      return correspondance ? [{ commande: p.commande, passages: correspondance.passages, score: correspondance.score }] : [];
    });
    const parSection = ORDRE.map((section) => notees.filter((n) => n.commande.section === section).sort((a, b) => b.score - a.score));
    if (mots.length) parSection.sort((a, b) => (b[0]?.score ?? -Infinity) - (a[0]?.score ?? -Infinity));
    return parSection.flat();
  }, [pretes, saisie]);
  useEffect(() => setActive(0), [saisie]);
  // Accolades voulues : scrollIntoView rend une promesse dans Edge, que React prendrait pour le nettoyage de l'effet.
  useEffect(() => { zone.current?.querySelector(".cm-commande.active")?.scrollIntoView({ block: "nearest" }); }, [active]);

  const executer = (commande: Commande) => {
    onFermer();
    // La palette rend d'abord le focus à l'écran ; ce que la commande ouvre vient ensuite.
    window.setTimeout(commande.executer, duree.rapide * 1000);
  };
  const toucher = (evenement: KeyboardEvent<HTMLInputElement>) => {
    const n = trouvees.length;
    const gestes: Record<string, () => void> = { ArrowDown: () => setActive((active + 1) % n), ArrowUp: () => setActive((active - 1 + n) % n), Home: () => setActive(0), End: () => setActive(n - 1), Enter: () => executer(trouvees[active].commande) };
    const geste = gestes[evenement.key];
    if (!geste || !n) return;
    evenement.preventDefault();
    geste();
  };
  const idOption = (rang: number) => `${liste}-${rang}`;
  return (
    <>
      <div className="cm-saisie">
        <Icone nom="recherche" taille={18} />
        <input type="text" role="combobox" aria-expanded="true" aria-controls={liste} aria-autocomplete="list" aria-activedescendant={trouvees[active] ? idOption(active) : undefined} aria-label="Chercher une commande" placeholder="Chercher un écran, une action, une version…" autoComplete="off" spellCheck={false} autoFocus value={saisie} onChange={(evenement) => setSaisie(evenement.target.value)} onKeyDown={toucher} data-essai="palette-saisie" />
        <Touche raccourci="Échap" discret />
      </div>
      <div ref={zone} className="cm-zone an-palette-zone" id={liste} role="listbox" aria-label="Commandes">
        {trouvees.length === 0 && <div className="cm-vide" data-essai="palette-vide"><Vide compact illustration="recherche" titre="Aucune commande" texte={`Rien ne répond à « ${saisie} ». Essayez le nom d'un écran, « enregistrer » ou « habillage ».`} /></div>}
        {trouvees.map(({ commande, passages }, rang) => {
          const estActive = rang === active;
          return (
            <div key={commande.id}>
              {(rang === 0 || trouvees[rang - 1].commande.section !== commande.section) && <div role="presentation" className="cm-titre">{TITRES[commande.section]}</div>}
              <div id={idOption(rang)} role="option" aria-selected={estActive} className={`cm-commande${estActive ? " active" : ""}`} data-id={commande.id} onPointerMove={() => { if (!estActive) setActive(rang); }} onClick={() => executer(commande)}>
                {estActive && <motion.span layoutId={pastille} className="cm-pastille" transition={transitionFerme} />}
                <span className="cm-icone"><Icone nom={commande.icone} taille={16} /></span>
                <span className="cm-libelle"><Surligne texte={commande.libelle} passages={passages} /></span>
                {commande.detail && <span className="cm-detail">{commande.detail}</span>}
                {commande.raccourci && <Touche raccourci={commande.raccourci} discret />}
              </div>
            </div>
          );
        })}
      </div>
      <footer className="cm-pied">
        <span className="cm-aides"><Touche raccourci="↑" discret /><Touche raccourci="↓" discret /> parcourir <Touche raccourci="Entrée" discret /> exécuter</span>
        <span className="cm-compte chiffres" aria-live="polite">{trouvees.length} commande{trouvees.length > 1 ? "s" : ""}</span>
      </footer>
    </>
  );
}

/** Palette de commandes, affichée quand `Session.palette` est vrai ; Ctrl+K l'ouvre et la ferme, partout. Sans propriété. */
export function Palette() {
  const { palette } = useSession();
  const actions = useActions();
  useRaccourci("Ctrl+K", () => actions.ouvrirPalette(!palette), { dansLesChamps: true });
  const nodeId = useFloatingNodeId();
  const { refs, context } = useFloating({ nodeId, open: palette, onOpenChange: (ouverte) => { if (!ouverte) actions.ouvrirPalette(false); } });
  const { getFloatingProps } = useInteractions([useDismiss(context, { outsidePressEvent: "mousedown" }), useRole(context, { role: "dialog" })]);
  return (
    <FloatingNode id={nodeId}>
      <FloatingPortal>
        <AnimatePresence>
          {palette && (
            <motion.div key="voile" className="cm-voile" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: fondu }} exit={{ opacity: 0, transition: transitionSortie }}>
              <FloatingFocusManager context={context}>
                <motion.div ref={refs.setFloating} className="cm-palette" aria-label="Palette de commandes" data-essai="palette-commandes" style={{ transformOrigin: "50% 0" }} initial={{ opacity: 0, scale: 0.94, y: -18 }} animate={{ opacity: 1, scale: 1, y: 0, transition: transitionRebond }} exit={{ opacity: 0, scale: 0.97, y: -8, transition: transitionSortie }} {...getFloatingProps()}>
                  <Contenu onFermer={() => actions.ouvrirPalette(false)} />
                </motion.div>
              </FloatingFocusManager>
            </motion.div>
          )}
        </AnimatePresence>
      </FloatingPortal>
    </FloatingNode>
  );
}

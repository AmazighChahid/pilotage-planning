// Panneau d'aide (F1) : tiroir à droite, sans voile, l'éditeur reste utilisable ; le processus en six étapes, les formats lus, ce que deviennent retouches et objets à la mise à jour, où sont les outils, briques et licences.
import { FloatingFocusManager, FloatingNode, FloatingPortal, useDismiss, useFloating, useFloatingNodeId, useInteractions, useRole } from "@floating-ui/react";
import { AnimatePresence, motion } from "motion/react";
import { useRef } from "react";
import { Bouton, BoutonIcone, cascade, Icone, transitionSortie, transitionSouple, type NomIcone } from "../ui";

const ETAPES: { icone: NomIcone; titre: string; texte: string }[] = [
  { icone: "plus", titre: "Créer", texte: "Déposez un ou plusieurs plannings sur l'accueil (ou « Nouveau document »). L'assistant lit chacun, puis fait choisir un gabarit, un titre, la sélection des tâches (toutes, un niveau, un champ indicateur, un filtre, ou à la main) et la date de la mise à jour. Pour un tableau Excel ou CSV, il propose le rôle de chaque colonne : vérifiez-le avant de créer." },
  { icone: "panneauGauche", titre: "Rattacher", texte: "Le panneau de rattachement des tâches, à gauche, en volet ou en plein écran : créez des phases et rattachez chacune à une ou plusieurs tâches par leur N° unique. Une phase rattachée à plusieurs tâches dessine un segment par tâche. Le bilan compte les tâches que rien ne couvre encore." },
  { icone: "reglages", titre: "Mettre en forme", texte: "D'abord les propriétés du graphique (structure, axe, barres, jalons, couleurs, page, légende, filtre) : elles vont dans les gabarits. Puis les règles de mise en forme, réévaluées à chaque mise à jour. Enfin les retouches à la main sur la page et les objets ajoutés (textes, formes, périodes, images, liens)." },
  { icone: "actualiser", titre: "Mettre à jour", texte: "« Mettre à jour », en haut à droite : déposez les plannings du mois. L'écran des changements liste ce qui est nouveau, disparu, glissé, renommé ; rien ne s'applique avant de valider, en nouvelle mise à jour ou en remplacement de celle affichée." },
  { icone: "versions", titre: "Comparer", texte: "Le panneau des mises à jour passe de l'une à l'autre (Alt+← et Alt+→ quand il est ouvert). Les glissements se lisent par rapport à la mise à jour précédente, ou à celle choisie : ancienne position en filigrane, écart en jours." },
  { icone: "exporter", titre: "Sortir", texte: "« Exporter » : PNG, JPG, SVG, PDF vectoriel, PowerPoint à formes modifiables, Excel sur trame de Gantt, CSV des phases et jalons, presse-papiers, impression, copie anonymisée. Enregistrer (Ctrl+S) écrit le document .masterplan." },
];

/** Formats lus, avec ce qu'il faut en savoir. */
const FORMATS: [string, string][] = [
  ["MS Project .mpp", "Project 2010 à 365, lu directement."],
  ["XML MS Project", "Fichier « Enregistrer sous XML » de Project."],
  ["Primavera P6 .xer", "Export XER de P6 ; champs utilisateur et codes d'activité lus."],
  ["Excel .xlsx, CSV", "Une ligne par tâche ; les colonnes sont devinées puis corrigées dans l'assistant."],
];

const BRIQUES: [string, string][] = [["Lecteur .mpp (dérivé de MPXJ)", "LGPL 2.1 ou ultérieure"], ["cfb", "Apache 2.0"], ["React, Motion, Immer, fflate, ExcelJS, jsPDF, svg2pdf.js, PptxGenJS, Floating UI, TanStack Virtual", "MIT"]];

export function Panneau({ ouvert, fermer, raccourcis, visite }: { ouvert: boolean; fermer: () => void; raccourcis: () => void; visite: () => void }) {
  const nodeId = useFloatingNodeId();
  const corps = useRef<HTMLDivElement>(null);
  // Élément actif à l'ouverture : il retrouve le focus à la fermeture ; rien d'actif (body) : focus laissé tel quel, sinon Floating UI le donnerait au premier bouton de la page.
  const retour = useRef<HTMLElement | null>(null);
  const etaitOuvert = useRef(false);
  if (ouvert && !etaitOuvert.current) retour.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  etaitOuvert.current = ouvert;
  const { refs, context } = useFloating({ nodeId, open: ouvert, onOpenChange: (etat) => { if (!etat) fermer(); } });
  const { getFloatingProps } = useInteractions([useDismiss(context, { outsidePress: false }), useRole(context, { role: "dialog" })]);
  let rang = 0;
  return (
    <FloatingNode id={nodeId}>
      <FloatingPortal>
        <AnimatePresence>
          {ouvert && (
            <FloatingFocusManager context={context} modal={false} initialFocus={corps} returnFocus={retour.current ? retour : false}>
              <motion.aside ref={refs.setFloating} className="ai-panneau" aria-label="Aide" data-essai="panneau-aide" initial={{ opacity: 0, x: 48 }} animate={{ opacity: 1, x: 0, transition: transitionSouple }} exit={{ opacity: 0, x: 32, transition: transitionSortie }} {...getFloatingProps()}>
                <header className="ai-panneau-entete">
                  <Icone nom="aide" taille={18} />
                  <h2>Aide</h2>
                  <BoutonIcone icone="fermer" libelle="Fermer l'aide" raccourci="Échap" onClick={fermer} />
                </header>
                <div ref={corps} className="ai-panneau-corps" tabIndex={-1}>
                  <div className="ai-panneau-actions">
                    <Bouton taille="petit" icone="clavier" raccourci="?" onClick={raccourcis}>Raccourcis</Bouton>
                    <Bouton taille="petit" icone="presenter" onClick={visite}>Rejouer la visite</Bouton>
                  </div>
                  <section aria-labelledby="ai-etapes">
                    <h3 id="ai-etapes">Le processus en six étapes</h3>
                    <ol className="ai-gestes">
                      {ETAPES.map((e, i) => (
                        <motion.li key={e.titre} variants={cascade} custom={rang++} initial="cache" animate="visible">
                          <span className="ai-geste-rang chiffres">{i + 1}</span>
                          <div>
                            <h4><Icone nom={e.icone} taille={16} />{e.titre}</h4>
                            <p>{e.texte}</p>
                          </div>
                        </motion.li>
                      ))}
                    </ol>
                  </section>
                  <motion.section variants={cascade} custom={rang++} initial="cache" animate="visible" aria-labelledby="ai-formats">
                    <h3 id="ai-formats">Formats lus</h3>
                    <table className="ai-briques">
                      <tbody>
                        {FORMATS.map(([format, texte]) => <tr key={format}><td><b>{format}</b></td><td>{texte}</td></tr>)}
                      </tbody>
                    </table>
                    <p className="ai-note">Master plan lit et met en forme : il ne recalcule aucune date et n'écrit jamais dans un planning. Rien ne quitte ce poste.</p>
                  </motion.section>
                  <motion.section variants={cascade} custom={rang++} initial="cache" animate="visible" aria-labelledby="ai-miseajour">
                    <h3 id="ai-miseajour">À la mise à jour</h3>
                    <ul className="ai-liste">
                      <li><b>Retouches</b> (couleur, forme, ligne, libellé d'une phase ou d'un jalon) : gardées telles quelles ; elles passent toujours après le gabarit et les règles.</li>
                      <li><b>Objet rattaché à une phase ou à un jalon</b> : il le suit, au même nombre de jours depuis son début et à la même hauteur dans sa ligne.</li>
                      <li><b>Objet rattaché à une période</b> : il garde ses dates ; <b>rattaché à la page</b> : il garde sa place.</li>
                      <li><b>Phases et jalons automatiques</b> : une tâche nouvelle qui répond à la sélection devient une phase ou un jalon, une tâche qui n'y répond plus perd le sien. Une phase rattachée à la main n'est jamais retirée ; une phase ou un jalon supprimé à la main ne revient pas.</li>
                      <li><b>Tâche disparue</b> : elle reste dans les mises à jour anciennes ; une phase ou un jalon dont toutes les tâches ont disparu ne se dessine plus et figure dans l'écran des changements.</li>
                      <li><b>Règles</b> : réévaluées sur les nouvelles dates ; une phase ou un jalon peut changer de couleur s'il entre ou sort d'une règle.</li>
                    </ul>
                  </motion.section>
                  <motion.section variants={cascade} custom={rang++} initial="cache" animate="visible" aria-labelledby="ai-outils">
                    <h3 id="ai-outils">Où sont les outils</h3>
                    <p>En haut : le document (enregistrer, renommer, copie anonymisée), annuler et rétablir, les panneaux de droite (propriétés, règles, mises à jour, phases et jalons masqués, gabarits), Mettre à jour, Exporter. Dessous, la barre d'outils : insérer, disposition, couleur, affichage, zoom. Clic droit sur la page : le menu de ce qui est sous le pointeur. Le pointeur posé sur une phase ou un jalon montre ses détails&nbsp;: ses dates, son avancement, ses tâches rattachées, son glissement.</p>
                    <p><b>Ctrl+K</b> ouvre la palette : tout ce que font les boutons s'y cherche par son nom, et le nom d'une phase ou d'un jalon y mène sur la page.</p>
                    <p>Le document s'enregistre en fichier .masterplan ; entre deux enregistrements, chaque modification est gardée dans le navigateur et se reprend depuis l'accueil.</p>
                  </motion.section>
                  <motion.section variants={cascade} custom={rang++} initial="cache" animate="visible" aria-labelledby="ai-briques">
                    <h3 id="ai-briques">Briques et licences</h3>
                    <table className="ai-briques">
                      <thead><tr><th>Brique</th><th>Licence</th></tr></thead>
                      <tbody>
                        {BRIQUES.map(([nom, licence]) => <tr key={nom}><td>{nom}</td><td>{licence}</td></tr>)}
                      </tbody>
                    </table>
                  </motion.section>
                </div>
              </motion.aside>
            </FloatingFocusManager>
          )}
        </AnimatePresence>
      </FloatingPortal>
    </FloatingNode>
  );
}

// Barre du haut de l'éditeur : document (menu fichier), état d'enregistrement, annuler et rétablir, Mettre à jour, Exporter, Enregistrer ; titres et icônes des panneaux de droite.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { BarreAide } from "../../aide";
import { useActions, useSession, type PanneauDroit } from "../../etat";
import { Bouton, BoutonIcone, Champ, echange, Fenetre, Icone, Menu, Pastille, type ElementMenu, type NomIcone } from "../../ui";
import { BoutonHabillage, Marque } from "../communs";
import { useParcours } from "../parcours";
import { Exporter } from "./Exporter";

/** Panneaux de droite, avec leur titre et leur icône. */
export const PANNEAUX: Record<NonNullable<PanneauDroit>, { titre: string; icone: NomIcone }> = {
  proprietes: { titre: "Propriétés du graphique", icone: "reglages" },
  regles: { titre: "Règles de mise en forme", icone: "pinceau" },
  instantanes: { titre: "Mises à jour", icone: "versions" },
  masques: { titre: "Phases et jalons masqués", icone: "oeilBarre" },
  gabarits: { titre: "Gabarits", icone: "tableauDeBord" },
  format: { titre: "Format de la phase ou du jalon", icone: "modifier" },
  objet: { titre: "Format de l'objet", icone: "rectangle" },
};
// Panneaux ouverts par leur bouton de la barre d'outils.
export const DE_LA_BARRE: NonNullable<PanneauDroit>[] = ["proprietes", "regles", "instantanes", "masques", "gabarits"];

/** État d'enregistrement du document, qui change sur place. */
function EtatEnregistrement() {
  const { enregistrement } = useSession();
  const etat = { propre: { ton: "favorable", icone: "coche", texte: "Enregistré" }, modifie: { ton: "avertissement", icone: "horloge", texte: "Non enregistré" }, enCours: { ton: "info", icone: "enregistrer", texte: "Enregistrement…" } } as const;
  const e = etat[enregistrement];
  return (
    <span className="ed-etat-doc" aria-live="polite" data-essai="etat-enregistrement" data-etat={enregistrement}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={enregistrement} variants={echange} initial="cache" animate="visible" exit="sortie"><Pastille ton={e.ton} icone={e.icone}>{e.texte}</Pastille></motion.span>
      </AnimatePresence>
    </span>
  );
}

/** Fenêtre « Renommer le document » : le nom du document, proposé au fichier, distinct du titre de la page. */
function Renommer({ ouverte, onFermer }: { ouverte: boolean; onFermer: () => void }) {
  const { doc } = useSession();
  const actions = useActions();
  const [nom, setNom] = useState("");
  useEffect(() => { if (ouverte && doc) setNom(doc.titre); }, [ouverte]);
  const valider = () => {
    const propre = nom.trim();
    if (propre && doc && propre !== doc.titre) actions.modifier((d) => ({ ...d, titre: propre }));
    onFermer();
  };
  return (
    <Fenetre ouverte={ouverte} onFermer={onFermer} titre="Renommer le document" description="Le nom du document est proposé pour son fichier ; le titre de la page se règle dans les propriétés du graphique." largeur={460} pied={<><Bouton variante="discret" onClick={onFermer}>Annuler</Bouton><Bouton variante="principal" disabled={!nom.trim()} onClick={valider} data-essai="valider-nom">Renommer</Bouton></>}>
      <form onSubmit={(evenement) => { evenement.preventDefault(); valider(); }}>
        <Champ libelle="Nom du document" valeur={nom} onChange={setNom} autoFocus />
      </form>
    </Fenetre>
  );
}

export function BarreHaut() {
  const session = useSession();
  const actions = useActions();
  const parcours = useParcours();
  const [renommer, setRenommer] = useState(false);
  const doc = session.doc;
  if (!doc) return null;
  const enMiseAJour = session.attente?.mode === "miseAJour";
  const fichier: ElementMenu[] = [
    { type: "titre", libelle: "Document" },
    { libelle: "Nouveau document…", icone: "plus", action: () => parcours.nouveau() },
    { libelle: "Ouvrir…", icone: "dossierOuvert", raccourci: "Ctrl+O", action: parcours.ouvrir },
    { libelle: "Renommer le document…", icone: "modifier", action: () => setRenommer(true) },
    { libelle: "Plannings du document…", icone: "versions", action: () => parcours.demanderPlannings() },
    { type: "separateur" },
    { libelle: "Enregistrer", icone: "enregistrer", raccourci: "Ctrl+S", action: () => void parcours.enregistrer() },
    { libelle: "Enregistrer sous…", icone: "enregistrer", raccourci: "Ctrl+Maj+S", action: () => void parcours.enregistrer(true) },
    { libelle: "Copie anonymisée…", icone: "oeilBarre", action: () => void parcours.copieAnonymisee() },
    { type: "separateur" },
    { libelle: "Fermer et revenir à l'accueil", icone: "accueil", action: parcours.fermer },
  ];
  return (
    <header className="ec-barre ed-barre">
      <button type="button" className="ed-accueil" onClick={parcours.fermer} aria-label="Revenir à l'accueil" title="Revenir à l'accueil"><Marque seule /></button>
      <Menu elements={fichier}>
        <button type="button" className="ed-doc" data-essai="menu-document">
          <span className="ed-doc-texte">
            <b>{doc.titre}</b>
            <small>{parcours.nomFichier ?? "Jamais enregistré"}</small>
          </span>
          <Icone nom="chevronBas" taille={14} />
        </button>
      </Menu>
      <EtatEnregistrement />
      <span className="ed-filet" />
      <BoutonIcone icone="annuler" libelle="Annuler" raccourci="Ctrl+Z" disabled={!session.peutAnnuler || enMiseAJour} onClick={actions.annuler} data-essai="annuler" />
      <BoutonIcone icone="retablir" libelle="Rétablir" raccourci="Ctrl+Y" disabled={!session.peutRetablir || enMiseAJour} onClick={actions.retablir} data-essai="retablir" />
      <div className="ec-barre-fin">
        {enMiseAJour ? (
          <>
            <Pastille ton="info" icone="actualiser">Mise à jour en attente de validation</Pastille>
            <Bouton variante="discret" icone="fermer" onClick={() => actions.attendre(null)} data-essai="abandonner-mise-a-jour">Abandonner la mise à jour</Bouton>
          </>
        ) : (
          <>
            <Bouton variante="marque" icone="actualiser" onClick={() => parcours.demanderMiseAJour()} data-essai="mettre-a-jour">Mettre à jour</Bouton>
            <Exporter />
            <Bouton variante="principal" icone="enregistrer" etat={session.enregistrement === "enCours" ? "chargement" : "repos"} onClick={() => void parcours.enregistrer()} data-essai="enregistrer">Enregistrer</Bouton>
          </>
        )}
        <BoutonHabillage />
        <BarreAide />
      </div>
      <Renommer ouverte={renommer} onFermer={() => setRenommer(false)} />
    </header>
  );
}

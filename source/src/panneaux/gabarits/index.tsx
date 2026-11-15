// Panneau des gabarits (F51) : galerie des gabarits intégrés et de ceux de l'utilisateur, chacun avec l'aperçu du document courant dans ce gabarit ; appliquer (un pas d'annulation), enregistrer comme gabarit, exporter, importer, supprimer.
import { useEffect, useRef, useState } from "react";
import { mesureCanevas, useActions, useSession } from "../../etat";
import { sceneEnSvg } from "../../exports/svg";
import { telecharger } from "../../fichiers/telechargement";
import { mettreEnPage } from "../../miseEnPage";
import { enGabarit, GABARITS } from "../../modele";
import { calculerVue } from "../../moteur";
import type { DocumentMP, Gabarit } from "../../types";
import { Bouton, BoutonIcone, Champ, Fenetre, Icone, Menu, Pastille, Squelette, useDire, Vide, type ElementMenu } from "../../ui";
import { Note, Section } from "../proprietes/controles";
import { appliquerGabarit, EXTENSION_GABARIT, gabaritEnFichier, lireGabarit } from "./logique";
import { ecrireGabaritsUtilisateur, lireGabaritsUtilisateur } from "./memoire";
import "./gabarits.css";

export { appliquerGabarit, EXTENSION_GABARIT, gabaritEnFichier, lireGabarit } from "./logique";

export interface ProprietesApercuGabarit {
  /** Document redessiné dans le gabarit : le document ouvert ; dans l'assistant de création, un document provisoire fait des plannings déposés (`creerDocument` puis `ajouterSource`), ou `documentExemple()` avant tout dépôt. */
  doc: DocumentMP;
  gabarit: Gabarit;
}

/** Aperçu réel d'un gabarit : la page du document mise au gabarit, en image SVG qui prend la largeur de son cadre (rapport 16:10, haut de la page). Calculé après l'affichage, un squelette en attendant ; à poser dans un cadre de largeur fixée. */
export function ApercuGabarit({ doc, gabarit }: ProprietesApercuGabarit) {
  const [image, setImage] = useState<string | null>(null);
  const g = doc.graphique;
  // Recalculé quand change ce que le gabarit garde du document : plannings, éléments, retouches, objets, liens, titre.
  useEffect(() => {
    const minuterie = window.setTimeout(() => {
      const mis = appliquerGabarit(doc, gabarit);
      setImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(sceneEnSvg(mettreEnPage(mis, calculerVue(mis), mesureCanevas)))}`);
    }, 0);
    return () => window.clearTimeout(minuterie);
  }, [gabarit, doc.instantanes, doc.courant, doc.sources, g.elements, g.retouches, g.objets, g.liens, g.nomsCouloirs, g.titre.texte]);
  return <span className="gb-apercu">{image ? <img src={image} alt={`Aperçu du gabarit « ${gabarit.nom} »`} draggable={false} /> : <Squelette forme="bloc" largeur="100%" hauteur="100%" />}</span>;
}

export function Gabarits() {
  const { doc } = useSession();
  const actions = useActions();
  const dire = useDire();
  const [siens, setSiens] = useState<Gabarit[]>(lireGabaritsUtilisateur);
  const [enregistrer, setEnregistrer] = useState(false);
  const choix = useRef<HTMLInputElement>(null);
  if (!doc) return <Vide compact titre="Gabarits" texte="Ouvrez un document pour lui appliquer un gabarit." />;

  const garder = (liste: Gabarit[]) => {
    setSiens(liste);
    ecrireGabaritsUtilisateur(liste);
  };
  // Un gabarit du même nom est remplacé à sa place ; sinon il s'ajoute en fin de liste.
  const ajouter = (gabarit: Gabarit) => garder(siens.some((s) => s.nom === gabarit.nom) ? siens.map((s) => (s.nom === gabarit.nom ? gabarit : s)) : [...siens, gabarit]);
  const appliquer = (gabarit: Gabarit) => {
    actions.modifier((d) => appliquerGabarit(d, gabarit));
    dire(`Gabarit « ${gabarit.nom} » appliqué`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  const exporter = (gabarit: Gabarit) => telecharger(`${gabarit.nom}${EXTENSION_GABARIT}`, gabaritEnFichier(gabarit), "application/json");
  const supprimer = (gabarit: Gabarit) => {
    const avant = siens;
    garder(siens.filter((s) => s.nom !== gabarit.nom));
    dire(`Gabarit « ${gabarit.nom} » supprimé`, { action: { libelle: "Annuler", executer: () => garder(avant) } });
  };
  const importer = async (fichier: File | undefined) => {
    if (!fichier) return;
    try {
      const gabarit = lireGabarit(await fichier.text(), fichier.name);
      ajouter(gabarit);
      dire(`Gabarit « ${gabarit.nom} » importé`, { ton: "succes" });
    } catch (e) {
      dire((e as Error).message, { ton: "erreur" });
    }
  };
  const carte = (gabarit: Gabarit) => <CarteGabarit key={`${gabarit.integre ? "i" : "u"}:${gabarit.nom}`} doc={doc} gabarit={gabarit} onAppliquer={() => appliquer(gabarit)} onExporter={() => exporter(gabarit)} onSupprimer={gabarit.integre ? undefined : () => supprimer(gabarit)} />;

  return (
    <div className="pp-panneau gb" data-essai="gabarits">
      <div className="gb-tete">
        <h2>Gabarits</h2>
        <p>Appliquer un gabarit change tout le graphique ; phases, jalons, retouches, objets, liens et titre sont gardés.</p>
        <div className="gb-boutons">
          <Bouton taille="petit" variante="principal" icone="enregistrer" data-essai="enregistrer-gabarit" onClick={() => setEnregistrer(true)}>Enregistrer comme gabarit</Bouton>
          <Bouton taille="petit" icone="televerser" data-essai="importer-gabarit" onClick={() => choix.current?.click()}>Importer</Bouton>
        </div>
        <input ref={choix} type="file" accept={`${EXTENSION_GABARIT},application/json`} hidden data-essai="fichier-gabarit" onChange={(e) => { void importer(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      <Section titre={`Les vôtres (${siens.length})`}>
        {siens.length === 0 ? <Note>Aucun gabarit enregistré : réglez le graphique, puis « Enregistrer comme gabarit ». Ils restent dans ce navigateur ; exportez-les pour les partager.</Note> : <div className="gb-grille">{siens.map(carte)}</div>}
      </Section>
      <Section titre={`Intégrés (${GABARITS.length})`}>
        <div className="gb-grille">{GABARITS.map(carte)}</div>
      </Section>
      <FenetreEnregistrer ouverte={enregistrer} onFermer={() => setEnregistrer(false)} existants={siens.map((s) => s.nom)} onEnregistrer={(nom, description) => {
        ajouter(enGabarit(doc, nom, description));
        setEnregistrer(false);
        dire(`Gabarit « ${nom} » enregistré dans ce navigateur`, { ton: "succes", action: { libelle: "Exporter", executer: () => exporter(enGabarit(doc, nom, description)) } });
      }} />
    </div>
  );
}

/** Carte d'un gabarit : aperçu (un clic l'applique), nom, marque du gabarit appliqué, description, menu. */
function CarteGabarit({ doc, gabarit, onAppliquer, onExporter, onSupprimer }: { doc: DocumentMP; gabarit: Gabarit; onAppliquer: () => void; onExporter: () => void; onSupprimer?: () => void }) {
  const courant = doc.graphique.gabarit === gabarit.nom;
  const menu: ElementMenu[] = [
    { libelle: "Appliquer", icone: "coche", action: onAppliquer },
    { libelle: `Exporter en ${EXTENSION_GABARIT}`, icone: "exporter", action: onExporter },
    ...(onSupprimer ? [{ type: "separateur" as const }, { libelle: "Supprimer", icone: "supprimer" as const, danger: true, action: onSupprimer }] : []),
  ];
  return (
    <article className={`gb-carte${courant ? " courant" : ""}`} data-essai={`gabarit-${gabarit.nom}`} aria-current={courant || undefined}>
      <button type="button" className="gb-vignette" aria-label={`Appliquer le gabarit « ${gabarit.nom} »`} data-essai="appliquer" onClick={onAppliquer}>
        <ApercuGabarit doc={doc} gabarit={gabarit} />
        <span className="gb-voile"><Icone nom="coche" taille={16} />Appliquer</span>
      </button>
      <div className="gb-pied">
        <strong title={gabarit.nom}>{gabarit.nom}</strong>
        <Menu elements={menu} placement="bottom-end">
          <BoutonIcone icone="points" libelle={`Actions du gabarit « ${gabarit.nom} »`} taille="petit" data-essai="menu" />
        </Menu>
      </div>
      {courant && <Pastille ton="accent">Appliqué</Pastille>}
      {gabarit.description && <p className="gb-description" title={gabarit.description}>{gabarit.description}</p>}
    </article>
  );
}

/** Fenêtre « Enregistrer comme gabarit » : nom (un gabarit de l'utilisateur du même nom est remplacé), description. */
function FenetreEnregistrer({ ouverte, onFermer, existants, onEnregistrer }: { ouverte: boolean; onFermer: () => void; existants: string[]; onEnregistrer: (nom: string, description: string) => void }) {
  const [nom, setNom] = useState("");
  const [description, setDescription] = useState("");
  const [tente, setTente] = useState(false);
  useEffect(() => {
    if (!ouverte) return;
    setNom("");
    setDescription("");
    setTente(false);
  }, [ouverte]);
  const net = nom.trim();
  const erreur = !net ? "Donnez un nom au gabarit" : GABARITS.some((g) => g.nom === net) ? "Ce nom est celui d'un gabarit intégré" : null;
  const valider = () => {
    setTente(true);
    if (!erreur) onEnregistrer(net, description.trim());
  };
  return (
    <Fenetre ouverte={ouverte} onFermer={onFermer} titre="Enregistrer comme gabarit" description="Tout le graphique, sans ce qui tient aux plannings (phases, jalons, retouches, objets, liens), gardé dans ce navigateur." largeur={440} pied={<><Bouton variante="discret" onClick={onFermer}>Annuler</Bouton><Bouton variante="principal" data-essai="valider-gabarit" onClick={valider}>Enregistrer</Bouton></>}>
      <div data-essai="nom-gabarit">
        <Champ libelle="Nom" valeur={nom} autoFocus placeholder="Revue mensuelle du programme" erreur={tente ? erreur : null} aide={existants.includes(net) ? "Remplace votre gabarit du même nom" : undefined} onChange={setNom} onKeyDown={(e) => { if (e.key === "Enter") valider(); }} />
      </div>
      <div data-essai="description-gabarit">
        <Champ libelle="Description" multiligne valeur={description} placeholder="À quoi il sert, ce qu'il montre" onChange={setDescription} />
      </div>
    </Fenetre>
  );
}

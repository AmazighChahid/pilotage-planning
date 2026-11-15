// Barre du haut de l'analyse : marque (retour à l'accueil), titre de l'étude modifiable sur place, état d'enregistrement, annuler et rétablir, versions M et M-1 choisies dans deux menus, alerte des clés sans correspondance (SA-10), cible rappelée, ouvrir, enregistrer, palette, aide de l'écran, habillage.
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, type KeyboardEvent } from "react";
import { BoutonHabillage, datePlanning } from "../../ecrans/communs";
import { Bouton, BoutonIcone, Carte, choixMouvement, cleMouvement, echange, Icone, Infobulle, Menu, Pastille, Segmente, Touche, usePreference, type ChoixMouvement, type ElementMenu } from "../../ui";
import { analyser } from "../calcul";
import { useActions, useSession } from "../etat";
import { choisirVersions, clesSansCorrespondance, renommerEtude, trierVersions } from "../modele";
import type { VersionPlanning } from "../types";
import icone from "../icone.svg";
import { APropos } from "./APropos";
import { entreeDe, RACCOURCIS } from "./navigation";
import { useParcours } from "./parcours";

/** Marque de l'application ; `seule` : le logo sans le nom. */
export function Marque({ seule = false }: { seule?: boolean }) {
  return (
    <div className="ec-marque">
      <img className="ec-logo" src={icone} alt="" width={28} height={28} />
      {!seule && <b>Analyse <span>planning</span></b>}
    </div>
  );
}

/** État d'enregistrement de l'étude, qui change sur place. */
function EtatEnregistrement() {
  const { enregistrement } = useSession();
  const etat = { propre: { ton: "favorable", icone: "coche", texte: "Enregistrée" }, modifie: { ton: "avertissement", icone: "horloge", texte: "Non enregistrée" }, enCours: { ton: "info", icone: "enregistrer", texte: "Enregistrement…" } } as const;
  const e = etat[enregistrement];
  return (
    <span className="ed-etat-doc" aria-live="polite" data-essai="etat-enregistrement" data-etat={enregistrement}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={enregistrement} variants={echange} initial="cache" animate="visible" exit="sortie"><Pastille ton={e.ton} icone={e.icone}>{e.texte}</Pastille></motion.span>
      </AnimatePresence>
    </span>
  );
}

/** Titre de l'étude : un clic le rend modifiable ; Entrée ou la sortie du champ valide, Échap abandonne. */
function Titre() {
  const { etude } = useSession();
  const actions = useActions();
  const parcours = useParcours();
  const [saisie, setSaisie] = useState<string | null>(null);
  if (!etude) return null;
  const valider = () => {
    const propre = saisie?.trim();
    if (propre) actions.modifier((e) => renommerEtude(e, propre));
    setSaisie(null);
  };
  const toucher = (evenement: KeyboardEvent<HTMLInputElement>) => {
    if (evenement.key === "Enter") valider();
    else if (evenement.key === "Escape") {
      evenement.stopPropagation();
      setSaisie(null);
    }
  };
  if (saisie !== null) return <input className="an-titre-saisie" aria-label="Titre de l'étude" value={saisie} autoFocus onFocus={(evenement) => evenement.target.select()} onChange={(evenement) => setSaisie(evenement.target.value)} onBlur={valider} onKeyDown={toucher} data-essai="titre-saisie" />;
  return (
    <button type="button" className="ed-doc an-titre" title="Renommer l'étude" onClick={() => setSaisie(etude.titre)} data-essai="titre-etude">
      <span className="ed-doc-texte">
        <b>{etude.titre}</b>
        <small>{parcours.nomFichier ?? "Jamais enregistrée"}</small>
      </span>
      <Icone nom="modifier" taille={14} />
    </button>
  );
}

const detailVersion = (v: VersionPlanning): string => `${v.libelle} · ${v.dateEtat === null ? "sans date d'état" : datePlanning(v.dateEtat)}`;

/** Menus des versions : M (version analysée) et M-1 (version de comparaison) ; choisir pour l'une la version de l'autre les échange. */
function Versions() {
  const { etude, m, m1 } = useSession();
  const actions = useActions();
  const cles = useMemo(() => clesSansCorrespondance(m, m1), [m, m1]);
  if (!etude) return null;
  const versions = trierVersions(etude.versions);
  const choisir = (suivantM: string, suivantM1: string | null) => actions.modifier((e) => choisirVersions(e, suivantM, suivantM1));
  const pourM: ElementMenu[] = [{ type: "titre", libelle: "Version analysée (M)" }, ...versions.map((v): ElementMenu => ({ libelle: detailVersion(v), coche: v.id === etude.m, action: () => choisir(v.id, v.id === etude.m1 ? etude.m : etude.m1) }))];
  const pourM1: ElementMenu[] = [
    { type: "titre", libelle: "Version de comparaison (M-1)" },
    ...versions.map((v): ElementMenu => ({ libelle: detailVersion(v), coche: v.id === etude.m1, desactive: etude.m === null || (v.id === etude.m && etude.m1 === null), action: () => choisir(v.id === etude.m && etude.m1 ? etude.m1 : etude.m ?? v.id, v.id) })),
    { type: "separateur" },
    { libelle: "Aucune : analyse sans comparaison", coche: etude.m1 === null, desactive: etude.m === null, action: () => { if (etude.m) choisir(etude.m, null); } },
  ];
  const sansVersion = versions.length === 0;
  return (
    <div className="an-versions" role="group" aria-label="Versions comparées">
      <Menu elements={pourM}>
        <button type="button" className="an-version" disabled={sansVersion} data-essai="menu-m" data-version={etude.m ?? ""}>
          <small>M</small>
          <b>{m?.libelle ?? "À choisir"}</b>
          <Icone nom="chevronBas" taille={12} />
        </button>
      </Menu>
      <Icone nom="comparer" taille={14} />
      <Menu elements={pourM1}>
        <button type="button" className="an-version" disabled={sansVersion} data-essai="menu-m1" data-version={etude.m1 ?? ""}>
          <small>M-1</small>
          <b>{m1?.libelle ?? "Aucune"}</b>
          <Icone nom="chevronBas" taille={12} />
        </button>
      </Menu>
      {cles && (
        <Infobulle contenu={cles}>
          <button type="button" className="an-alerte-cles" aria-label={cles} onClick={() => actions.aller("plannings")} data-essai="alerte-cles"><Icone nom="avertissement" taille={14} /><span>Clés sans correspondance</span></button>
        </Infobulle>
      )}
    </div>
  );
}

/** Rappel de la cible des chemins et du Gantt : son nom, lu dans M ; un clic mène aux chemins. */
function Cible() {
  const { etude, m } = useSession();
  const actions = useActions();
  if (!etude || !m) return null;
  const tache = etude.cible === null ? null : analyser(m.planning).index.get(etude.cible) ?? null;
  return (
    <button type="button" className={`an-cible${etude.cible === null ? " absente" : ""}`} title={etude.cible === null ? "Choisir la cible dans l'écran Chemins" : "Voir le chemin de la cible"} onClick={() => actions.aller("chemins")} data-essai="cible" data-cle={etude.cible ?? ""}>
      <Icone nom="drapeau" taille={14} />
      <small>Cible</small>
      <b>{etude.cible === null ? "Aucune" : tache ? tache.nom : `${etude.cible} (absente de M)`}</b>
    </button>
  );
}

const MOUVEMENTS: { valeur: ChoixMouvement; libelle: string }[] = [{ valeur: "systeme", libelle: "Système" }, { valeur: "complet", libelle: "Complet" }, { valeur: "reduit", libelle: "Réduit" }];

/** Aide de l'écran affiché (A66) : ce qu'il montre, ce qu'on y fait, les raccourcis ; et le réglage du mouvement (A67). */
function Aide() {
  const { ecran } = useSession();
  const [mouvement, setMouvement] = usePreference(cleMouvement, "systeme");
  const [apropos, setApropos] = useState(false);
  const entree = entreeDe(ecran);
  return (
    <>
      <APropos ouverte={apropos} onFermer={() => setApropos(false)} />
      <Carte libelle="Aide" classe="an-aide" essai="aide" declencheur={<BoutonIcone icone="aide" libelle="Aide de cet écran et raccourcis" placementInfobulle="bottom" data-essai="ouvrir-aide" />}>
        {entree && (
          <section>
            <h3>{entree.libelle}</h3>
            <p>{entree.contenu}</p>
            <p className="an-aide-gestes"><b>Ce qu'on y fait.</b> {entree.gestes}</p>
          </section>
        )}
        <section>
          <h3>Raccourcis</h3>
          <ul className="an-aide-raccourcis">
            {RACCOURCIS.map((r) => <li key={r.touches}><span>{r.action}</span><Touche raccourci={r.touches} /></li>)}
          </ul>
        </section>
        <section>
          <h3>Mouvement</h3>
          <Segmente libelle="Mouvement de l'interface" taille="petit" valeur={choixMouvement(mouvement)} options={MOUVEMENTS} onChange={setMouvement} />
        </section>
        <section>
          <Bouton variante="secondaire" taille="petit" icone="info" onClick={() => setApropos(true)} data-essai="aide-apropos">À propos de l'outil : cadrage, mode d'emploi, gestion de projet</Bouton>
        </section>
      </Carte>
    </>
  );
}

export function BarreHaut() {
  const session = useSession();
  const actions = useActions();
  const parcours = useParcours();
  if (!session.etude) return null;
  const etude: ElementMenu[] = [
    { type: "titre", libelle: "Étude" },
    { libelle: "Ouvrir une étude…", icone: "dossierOuvert", raccourci: "Ctrl+O", action: parcours.ouvrir },
    { libelle: "Ajouter un planning…", icone: "plus", action: parcours.choisirPlannings },
    { type: "separateur" },
    { libelle: "Enregistrer", icone: "enregistrer", raccourci: "Ctrl+S", action: () => void parcours.enregistrer() },
    { libelle: "Enregistrer sous…", icone: "enregistrer", raccourci: "Ctrl+Maj+S", action: () => void parcours.enregistrer(true) },
    { type: "separateur" },
    { libelle: "Fermer et revenir à l'accueil", icone: "accueil", action: parcours.fermer },
  ];
  return (
    <header className="ec-barre an-barre" data-essai="barre-haut">
      <button type="button" className="ed-accueil" onClick={parcours.fermer} aria-label="Revenir à l'accueil" title="Revenir à l'accueil" data-essai="retour-accueil"><Marque seule /></button>
      <Titre />
      <EtatEnregistrement />
      <span className="ed-filet" />
      <BoutonIcone icone="annuler" libelle="Annuler" raccourci="Ctrl+Z" placementInfobulle="bottom" disabled={!session.peutAnnuler} onClick={actions.annuler} data-essai="annuler" />
      <BoutonIcone icone="retablir" libelle="Rétablir" raccourci="Ctrl+Y" placementInfobulle="bottom" disabled={!session.peutRetablir} onClick={actions.retablir} data-essai="retablir" />
      <span className="ed-filet" />
      <Versions />
      <Cible />
      <div className="ec-barre-fin">
        <button type="button" className="an-chercher" onClick={() => actions.ouvrirPalette(true)} data-essai="ouvrir-palette">
          <Icone nom="recherche" taille={14} />
          <span>Commandes</span>
          <Touche raccourci="Ctrl+K" discret />
        </button>
        <Menu elements={etude} placement="bottom-end">
          <BoutonIcone icone="dossierOuvert" libelle="Étude : ouvrir, ajouter un planning, enregistrer sous" placementInfobulle="bottom" data-essai="menu-etude" />
        </Menu>
        <Bouton variante="principal" icone="enregistrer" etat={session.enregistrement === "enCours" ? "chargement" : "repos"} onClick={() => void parcours.enregistrer()} data-essai="enregistrer">Enregistrer</Bouton>
        <Aide />
        <BoutonHabillage />
      </div>
    </header>
  );
}

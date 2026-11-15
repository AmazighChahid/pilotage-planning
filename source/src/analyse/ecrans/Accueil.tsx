// Accueil (A01) : nouvelle étude par un ou deux plannings déposés ou choisis, ouvrir une étude, étude d'exemple ; études récentes ; reprise de la dernière étude non enregistrée ; le processus en huit étapes ; « À propos de l'outil ».
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { BoutonHabillage, horodate, pluriel } from "../../ecrans/communs";
import { Bouton, BoutonIcone, cascade, Icone, Squelette, Touche, Vide, type NomIcone } from "../../ui";
import { useActions } from "../etat";
import type { Recent } from "../fichiers";
import { APropos } from "./APropos";
import { Marque } from "./BarreHaut";
import { useParcours } from "./parcours";

const PROCESSUS: [string, string][] = [
  ["Charger", "Le planning M, puis M-1 s'il existe"],
  ["Lire la synthèse", "Score, compteurs, statuts, tendance"],
  ["Contrôler la qualité", "Chaque indicateur, ses activités en défaut"],
  ["Lire les écarts", "Registre de comparaison, décalages"],
  ["Remonter un chemin", "Cible, pilotants, sous-critiques"],
  ["Dessiner le Gantt", "Phases, provisions, vision M-1"],
  ["Tenir le 2MLA", "Séance, revue, fiche synthèse"],
  ["Sortir", "Rapport A4, Gantt, registres"],
];

interface TuileAccueil { cle: string; icone: NomIcone; titre: string; texte: string; raccourci?: string; ton?: "marque"; action: () => void }

function Recents() {
  const { recents, rouvrir, retirer } = useParcours();
  const [enCours, setEnCours] = useState<string | null>(null);
  const ouvrir = async (id: string) => {
    setEnCours(id);
    await rouvrir(id);
    setEnCours(null);
  };
  return (
    <section className="ac-recents" aria-labelledby="an-recents-titre" data-essai="recents">
      <header className="ac-section-tete">
        <h2 id="an-recents-titre">Études récentes</h2>
        {recents && recents.length > 0 && <span className="ac-compte">{pluriel(recents.length, "étude")} · 12 au plus</span>}
      </header>
      {recents === null && <div className="ac-recents-attente"><Squelette lignes={4} /></div>}
      {recents?.length === 0 && <Vide compact illustration="dossier" titre="Aucune étude récente" texte="Les études créées, ouvertes ou enregistrées ici s'y retrouvent, avec leur brouillon." />}
      {recents && recents.length > 0 && (
        <ul className="ac-liste">
          <AnimatePresence initial={false}>
            {recents.map((r: Recent, i) => (
              <motion.li key={r.id} layout className="ac-recent" variants={cascade} custom={i} initial="cache" animate="visible" exit="sortie" data-essai="recent">
                <button type="button" className="ac-recent-ouvrir" disabled={enCours !== null} aria-busy={enCours === r.id || undefined} onClick={() => void ouvrir(r.id)}>
                  <span className="ac-recent-icone">{enCours === r.id ? <span className="rond" /> : <Icone nom="indicateur" taille={18} />}</span>
                  <span className="ac-recent-texte">
                    <b>{r.titre}</b>
                    <small>{r.fichier ?? "Non enregistrée : rouverte par son brouillon"}</small>
                  </span>
                  <span className="ac-recent-sources chiffres">{pluriel(r.sources, "version")}</span>
                  <span className="ac-recent-date">{horodate(r.date)}</span>
                </button>
                <span className="ac-recent-actions">
                  <BoutonIcone icone="fermer" taille="petit" libelle="Retirer de la liste" onClick={() => retirer(r.id)} data-essai="retirer-recent" />
                </span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}

export function Accueil() {
  const parcours = useParcours();
  const actions = useActions();
  const { reprise } = parcours;
  const [apropos, setApropos] = useState(false);
  const tuiles: TuileAccueil[] = [
    { cle: "nouvelle", icone: "plus", titre: "Nouvelle étude", texte: "Depuis un ou deux plannings", action: parcours.choisirPlannings },
    { cle: "ouvrir", icone: "dossierOuvert", titre: "Ouvrir", texte: "Une étude .analyse", raccourci: "Ctrl+O", action: parcours.ouvrir },
    { cle: "commandes", icone: "commande", titre: "Commandes", texte: "Tout faire au clavier", raccourci: "Ctrl+K", action: () => actions.ouvrirPalette(true) },
    { cle: "exemple", icone: "tableauDeBord", titre: "Essayer avec l'exemple", texte: "Deux versions d'un planning de 60 activités", ton: "marque", action: parcours.essayerExemple },
    { cle: "exemple-quatre-mois", icone: "calendrier", titre: "Exemple sur quatre mois", texte: "Août à novembre, trois séances 2MLA", action: parcours.essayerQuatreMois },
  ];
  return (
    <>
      <header className="ec-barre">
        <Marque />
        <div className="ec-barre-fin">
          <Bouton variante="discret" taille="petit" icone="info" onClick={() => setApropos(true)} data-essai="ouvrir-apropos">À propos de l'outil</Bouton>
          <BoutonHabillage />
        </div>
      </header>
      <APropos ouverte={apropos} onFermer={() => setApropos(false)} />
      <main className="ac-corps vue-ecran" data-essai="ecran-accueil">
        <div className="ac-page">
          <AnimatePresence>
            {reprise && (
              <motion.div key={reprise.etude.id} className="ac-reprise" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} data-essai="reprise">
                <Icone nom="historique" taille={18} />
                <span><b>« {reprise.etude.titre} »</b> n'a pas été enregistrée : dernière modification {horodate(reprise.garde)}.</span>
                <Bouton variante="principal" taille="petit" onClick={() => void parcours.reprendre()} data-essai="reprendre">Reprendre</Bouton>
              </motion.div>
            )}
          </AnimatePresence>
          <section className="ac-tete">
            <p className="ac-surtitre">Analyse de planning</p>
            <h1>Du planning du mois à son analyse</h1>
            <p>Lisez un planning MS Project, Primavera P6 ou Excel à deux dates d'état, contrôlez sa qualité, comparez-le activité par activité, remontez le chemin qui commande une échéance et tenez la revue 2MLA.</p>
          </section>
          <div className="ac-tuiles an-tuiles-cinq">
            {tuiles.map((t, i) => (
              <motion.button key={t.cle} type="button" className={`ac-tuile${t.ton ? ` ${t.ton}` : ""}`} onClick={t.action} variants={cascade} custom={i} initial="cache" animate="visible" whileHover={{ y: -2 }} data-essai={t.cle}>
                <span className="ac-tuile-icone"><Icone nom={t.icone} taille={20} /></span>
                <span className="ac-tuile-texte">
                  <b>{t.titre}</b>
                  <small>{t.texte}</small>
                </span>
                {t.raccourci && <Touche raccourci={t.raccourci} discret />}
              </motion.button>
            ))}
          </div>
          <div className="ac-bas">
            <div className="ac-gauche">
              <Recents />
              <section className="ac-processus an-processus" aria-labelledby="an-processus-titre">
                <header className="ac-section-tete"><h2 id="an-processus-titre">En huit étapes</h2><span className="ac-compte">chaque mois, la version suivante s'ajoute à l'étude</span></header>
                <ol>
                  {PROCESSUS.map(([titre, texte], i) => (
                    <motion.li key={titre} variants={cascade} custom={i} initial="cache" animate="visible">
                      <span className="ac-processus-rang chiffres">{i + 1}</span>
                      <span className="ac-recent-texte"><b>{titre}</b><small>{texte}</small></span>
                    </motion.li>
                  ))}
                </ol>
              </section>
            </div>
            <aside className="ac-cote">
              <div className="ac-depot">
                <span className="ac-depot-icone"><Icone nom="televerser" taille={22} /></span>
                <b>Déposez un ou deux plannings ici</b>
                <p>Ou n'importe où sur cette page. Le plus récent devient la version M, l'autre la version M-1 ; leurs formats peuvent différer.</p>
                <ul className="ac-formats">
                  {[".mpp", ".xml", ".xer", ".xlsx", ".csv"].map((f) => <li key={f}>{f}</li>)}
                </ul>
                <Bouton variante="secondaire" taille="petit" icone="dossier" onClick={parcours.choisirPlannings} data-essai="choisir-plannings">Choisir des plannings…</Bouton>
              </div>
              <ul className="ac-garanties">
                <li><Icone nom="cadenas" taille={16} /><span><b>Rien ne quitte ce poste.</b> Les plannings sont lus dans le navigateur, sans serveur.</span></li>
                <li><Icone nom="historique" taille={16} /><span><b>Brouillon gardé</b> à chaque modification, même avant le premier enregistrement.</span></li>
                <li><Icone nom="oeil" taille={16} /><span><b>Lecture seule.</b> L'outil n'écrit jamais dans un planning.</span></li>
              </ul>
            </aside>
          </div>
        </div>
      </main>
    </>
  );
}

// Accueil (F01) : présentation et frise des six étapes ; nouveau, ouvrir, mettre à jour, exemple ; documents récents ; reprise du dernier document non enregistré ; dépôt de fichiers sur toute la page.
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { BarreAide } from "../aide";
import { depuisFichier, EXTENSIONS_PLANNING, type Recent } from "../fichiers";
import { Bouton, BoutonIcone, cascade, Fenetre, Icone, Squelette, Touche, Vide, type NomIcone } from "../ui";
import { BoutonHabillage, horodate, Marque, pluriel, useDepotPage } from "./communs";
import { useParcours } from "./parcours";

const PROCESSUS: [string, string][] = [
  ["Créer", "Plannings importés, gabarit, choix des tâches"],
  ["Rattacher", "Phases et jalons rattachés aux tâches par N°\u00a0unique"],
  ["Mettre en forme", "Couloirs, règles, retouches, objets"],
  ["Mettre à jour", "Le planning suivant, ses changements validés"],
  ["Comparer", "Glissements d'une mise à jour à l'autre"],
  ["Sortir", "PNG, PDF, PowerPoint, Excel, impression"],
];

interface Tuile { cle: string; icone: NomIcone; titre: string; texte: string; raccourci?: string; ton?: "marque"; desactive?: boolean; action: () => void }

function Tuiles({ tuiles }: { tuiles: Tuile[] }) {
  return (
    <div className="ac-tuiles">
      {tuiles.map((t, i) => (
        <motion.button key={t.cle} type="button" className={`ac-tuile${t.ton ? ` ${t.ton}` : ""}`} disabled={t.desactive} onClick={t.action} variants={cascade} custom={i} initial="cache" animate="visible" whileHover={t.desactive ? undefined : { y: -2 }} data-essai={t.cle}>
          <span className="ac-tuile-icone"><Icone nom={t.icone} taille={20} /></span>
          <span className="ac-tuile-texte">
            <b>{t.titre}</b>
            <small>{t.texte}</small>
          </span>
          {t.raccourci && <Touche raccourci={t.raccourci} discret />}
        </motion.button>
      ))}
    </div>
  );
}

function Recents({ onMettreAJour }: { onMettreAJour: (id: string) => void }) {
  const { recents, rouvrir, retirer } = useParcours();
  const [enCours, setEnCours] = useState<string | null>(null);
  const ouvrir = async (id: string) => {
    setEnCours(id);
    await rouvrir(id);
    setEnCours(null);
  };
  return (
    <section className="ac-recents" aria-labelledby="ac-recents-titre" data-essai="recents">
      <header className="ac-section-tete">
        <h2 id="ac-recents-titre">Documents récents</h2>
        {recents && recents.length > 0 && <span className="ac-compte">{pluriel(recents.length, "document")} · 12 au plus</span>}
      </header>
      {recents === null && <div className="ac-recents-attente"><Squelette lignes={4} /></div>}
      {recents?.length === 0 && <Vide compact illustration="dossier" titre="Aucun document récent" texte="Les documents créés, ouverts ou enregistrés ici s'y retrouvent, avec leur brouillon." />}
      {recents && recents.length > 0 && (
        <ul className="ac-liste">
          <AnimatePresence initial={false}>
            {recents.map((r: Recent, i) => (
              <motion.li key={r.id} layout className="ac-recent" variants={cascade} custom={i} initial="cache" animate="visible" exit="sortie" data-essai="recent">
                <button type="button" className="ac-recent-ouvrir" disabled={enCours !== null} aria-busy={enCours === r.id || undefined} onClick={() => void ouvrir(r.id)}>
                  <span className="ac-recent-icone">{enCours === r.id ? <span className="rond" /> : <Icone nom="fichier" taille={18} />}</span>
                  <span className="ac-recent-texte">
                    <b>{r.titre}</b>
                    <small>{r.fichier ?? "Non enregistré : rouvert par son brouillon"}</small>
                  </span>
                  <span className="ac-recent-sources chiffres">{pluriel(r.sources, "planning")}</span>
                  <span className="ac-recent-date">{horodate(r.date)}</span>
                </button>
                <span className="ac-recent-actions">
                  <BoutonIcone icone="actualiser" taille="petit" libelle="Mettre à jour avec de nouveaux plannings" onClick={() => onMettreAJour(r.id)} />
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
  const champ = useRef<HTMLInputElement>(null);
  const [choixMiseAJour, setChoixMiseAJour] = useState(false);
  const { gestionnaires, voile } = useDepotPage(parcours.recevoir, { titre: "Déposez vos plannings", texte: "MS Project, XML, Primavera P6, Excel ou CSV : l'assistant de création s'ouvre. Un document .masterplan s'ouvre directement." });
  const { reprise, recents } = parcours;
  const mettreAJour = async (id: string) => {
    setChoixMiseAJour(false);
    if (await parcours.rouvrir(id)) parcours.demanderMiseAJour();
  };

  const tuiles: Tuile[] = [
    { cle: "nouveau", icone: "plus", titre: "Nouveau document", texte: "Depuis un ou plusieurs plannings", action: () => parcours.nouveau() },
    { cle: "ouvrir", icone: "dossierOuvert", titre: "Ouvrir", texte: "Un document .masterplan", raccourci: "Ctrl+O", action: parcours.ouvrir },
    { cle: "mettre-a-jour", icone: "actualiser", titre: "Mettre à jour", texte: recents?.length ? "Avec les plannings du mois" : "Aucun document récent", desactive: !recents?.length, action: () => setChoixMiseAJour(true) },
    { cle: "exemple", icone: "tableauDeBord", titre: "Essayer avec l'exemple", texte: "Le master à quatre sous-projets", ton: "marque", action: parcours.essayerExemple },
  ];

  return (
    <div className="ec ac" {...gestionnaires}>
      <header className="ec-barre">
        <Marque />
        <div className="ec-barre-fin">
          <BoutonHabillage />
          <BarreAide />
        </div>
      </header>
      <main className="ac-corps vue-ecran">
        <div className="ac-page">
          <AnimatePresence>
            {reprise && (
              <motion.div key={reprise.doc.id} className="ac-reprise" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} data-essai="reprise">
                <Icone nom="historique" taille={18} />
                <span><b>« {reprise.doc.titre} »</b> n'a pas été enregistré : dernière modification {horodate(reprise.garde)}.</span>
                <Bouton variante="principal" taille="petit" onClick={() => void parcours.reprendre()} data-essai="reprendre">Reprendre</Bouton>
              </motion.div>
            )}
          </AnimatePresence>
          <section className="ac-tete">
            <p className="ac-surtitre">Master plan</p>
            <h1>Du planning détaillé au master plan</h1>
            <p>Importez les plannings MS Project, Primavera P6 ou Excel de chaque sous-projet : leurs phases et jalons se rangent en couloirs sur un même graphique. À chaque échéance, la mise à jour garde le gabarit et vos retouches, et montre les glissements.</p>
          </section>
          <ol className="ac-etapes" aria-label="En six étapes, d'une échéance à l'autre">
            {PROCESSUS.map(([titre, texte], i) => (
              <motion.li key={titre} variants={cascade} custom={i} initial="cache" animate="visible">
                <span className="ac-processus-rang chiffres">{i + 1}</span>
                <span className="ac-recent-texte"><b>{titre}</b><small>{texte}</small></span>
              </motion.li>
            ))}
          </ol>
          <Tuiles tuiles={tuiles} />
          <div className="ac-bas">
            <div className="ac-gauche">
              <Recents onMettreAJour={(id) => void mettreAJour(id)} />
            </div>
            <aside className="ac-cote">
              <div className="ac-depot">
                <span className="ac-depot-icone"><Icone nom="televerser" taille={22} /></span>
                <b>Déposez vos plannings ici</b>
                <p>Ou n'importe où sur cette page. Plusieurs plannings forment un master, un sous-projet chacun.</p>
                <ul className="ac-formats">
                  {[".mpp", ".xml", ".xer", ".xlsx", ".csv"].map((f) => <li key={f}>{f}</li>)}
                </ul>
                <Bouton variante="secondaire" taille="petit" icone="dossier" onClick={() => champ.current?.click()} data-essai="choisir-plannings">Choisir des plannings…</Bouton>
                <input ref={champ} type="file" multiple accept={[...EXTENSIONS_PLANNING, ".masterplan"].join(",")} hidden data-essai="champ-plannings" onChange={(evenement) => {
                  const fichiers = [...(evenement.target.files ?? [])];
                  evenement.target.value = "";
                  if (fichiers.length) parcours.recevoir(fichiers.map(depuisFichier));
                }} />
              </div>
            </aside>
          </div>
        </div>
      </main>
      {voile}
      <Fenetre ouverte={choixMiseAJour} onFermer={() => setChoixMiseAJour(false)} titre="Mettre à jour un document" description="Choisissez le document : il s'ouvre, puis vous déposez les plannings de la nouvelle échéance." largeur={560}>
        <ul className="ac-choix">
          {(recents ?? []).map((r) => (
            <li key={r.id}>
              <button type="button" className="ac-choix-ligne" onClick={() => void mettreAJour(r.id)}>
                <Icone nom="fichier" taille={18} />
                <span className="ac-recent-texte"><b>{r.titre}</b><small>{pluriel(r.sources, "planning")} · {horodate(r.date)}</small></span>
                <Icone nom="chevronDroite" taille={16} />
              </button>
            </li>
          ))}
        </ul>
      </Fenetre>
    </div>
  );
}

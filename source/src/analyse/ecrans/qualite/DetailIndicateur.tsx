// Détail d'un indicateur : valeurs M-1 et M, statut, pénalité, seuil et paramètres qui le portent (lien vers Paramètres), aide de lecture des causes d'écart (A21), tâches en défaut (A20), chacune ouvrant sa fiche.
import { AnimatePresence, motion } from "motion/react";
import { useMemo } from "react";
import { datePlanning, pluriel } from "../../../ecrans/communs";
import { apparition, Bouton, formaterNombre, Pastille, Vide } from "../../../ui";
import { analyser, DEFINITIONS, nombre, valeur, type Indicateur, type TacheAnalyse } from "../../calcul";
import { useActions, useSession } from "../../etat";
import { Grille, Statut, type ColonneGrille } from "../communs";
import { decimalesDuPas } from "../communs/echelle";
import { AIDES } from "./aides";
import { Valeur } from "./ListeIndicateurs";

const ecrireJours = (v: number | null): string => (v === null ? "" : formaterNombre(v, { decimales: Number.isInteger(v) ? 0 : 1, unite: "j" }));

const COLONNES: ColonneGrille<TacheAnalyse>[] = [
  { id: "cle", titre: "N°", largeur: 74, valeur: (t) => t.cle },
  { id: "nom", titre: "Activité", largeur: 220, souple: true, valeur: (t) => t.nom },
  { id: "debut", titre: "Début", largeur: 98, valeur: (t) => t.debut, texte: (t) => datePlanning(t.debut) },
  { id: "fin", titre: "Fin", largeur: 98, valeur: (t) => t.fin, texte: (t) => datePlanning(t.fin) },
  { id: "duree", titre: "Durée", largeur: 78, alignement: "droite", valeur: (t) => t.duree, texte: (t) => ecrireJours(t.duree) },
  { id: "marge", titre: "Marge", largeur: 78, alignement: "droite", valeur: (t) => t.margeTotale, texte: (t) => ecrireJours(t.margeTotale) },
  { id: "avancement", titre: "%", largeur: 62, alignement: "droite", valeur: (t) => t.avancement, texte: (t) => (t.avancement === null ? "" : `${nombre(t.avancement)} %`) },
];

/** Paramètre qui porte le seuil : libellé, valeur courante, modifié ou non. */
function Parametre({ cle }: { cle: string }) {
  const { etude } = useSession();
  const definition = DEFINITIONS.find((d) => d.cle === cle);
  if (!etude || !definition) throw new Error(`Paramètre inconnu cité par l'aide d'un indicateur : « ${cle} ».`);
  const courante = valeur(etude.parametres, cle);
  return (
    <li data-essai="parametre-seuil" data-cle={cle} data-valeur={courante}>
      <span>{definition.libelle}</span>
      <b className="chiffres">{formaterNombre(courante, { decimales: decimalesDuPas(courante), unite: definition.unite === "ratio" || definition.unite === "points" ? undefined : definition.unite })}</b>
      {etude.parametres[cle] !== undefined && <Pastille ton="avertissement">Modifié</Pastille>}
    </li>
  );
}

export function DetailIndicateur({ indicateur }: { indicateur: Indicateur }) {
  const session = useSession();
  const actions = useActions();
  const aide = AIDES[indicateur.cle];
  const taches = useMemo(() => {
    if (!session.m) return [];
    const index = analyser(session.m.planning).index;
    return indicateur.taches.flatMap((cle) => index.get(cle) ?? []);
  }, [session.m, indicateur]);
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.article key={indicateur.cle} className="ql-detail" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="detail-indicateur" data-cle={indicateur.cle}>
        <header className="ql-detail-tete">
          <div>
            <small>{indicateur.reference}</small>
            <h2>{indicateur.libelle}</h2>
          </div>
          <Statut etat={indicateur.statut} libelle={indicateur.cle === "cpli" || indicateur.cle === "spi" ? "Non calculé" : undefined} />
        </header>
        <div className="ql-chiffres">
          <div><small>M-1</small><Valeur mesure={indicateur.m1} absente="—" /></div>
          <div><small>M</small><Valeur mesure={indicateur.m} absente="non mesuré" /></div>
          <div><small>Seuil</small><b className="chiffres" data-essai="detail-seuil">{indicateur.seuil}</b></div>
          <div><small>Score</small><span className="ql-penalite">{indicateur.penalite === 0 ? "hors score" : indicateur.horsSeuil ? `−${nombre(indicateur.penalite)} points` : `${nombre(indicateur.penalite)} points en jeu`}</span></div>
        </div>
        {indicateur.motif && <p className="ql-motif" data-essai="motif">{indicateur.motif}</p>}
        <p className="ql-commentaire">{indicateur.commentaire}</p>

        <section className="ql-section ql-taches">
          <h3>{taches.length ? `${pluriel(taches.length, "activité")} en défaut dans M` : "Activités en défaut"}</h3>
          {indicateur.cle === "supprimees" && indicateur.m && indicateur.m.numerateur ? (
            <Vide compact illustration="comparaison" titre={`${pluriel(indicateur.m.numerateur, "activité supprimée", "activités supprimées")}`} texte="Elles ne sont plus dans M : le registre des écarts les montre avec leurs valeurs de M-1." action={<Bouton variante="secondaire" taille="petit" icone="tableau" onClick={() => actions.aller("ecarts", "supprimee")}>Voir dans les écarts</Bouton>} />
          ) : taches.length ? (
            <Grille libelle={`Activités en défaut : ${indicateur.libelle}`} lignes={taches} colonnes={COLONNES} cle={(t) => t.cle} onLigne={(t) => actions.ouvrirTache(t.cle)} choisie={session.tache} hauteur={Math.min(440, 84 + taches.length * 34)} exportCsv={`Activités en défaut - ${indicateur.libelle}`} essai="taches-defaut" />
          ) : (
            <p className="ql-aucune">{indicateur.statut === "nonMesure" ? "Indicateur non mesuré : aucune activité à citer." : "Aucune activité en défaut."}</p>
          )}
        </section>

        {aide.parametres.length > 0 && (
          <section className="ql-section">
            <h3>Seuil réglé dans les paramètres</h3>
            <ul className="ql-parametres">{aide.parametres.map((cle) => <Parametre key={cle} cle={cle} />)}</ul>
            <Bouton variante="discret" taille="petit" icone="reglages" onClick={() => actions.aller("parametres")} data-essai="vers-parametres">Régler dans Paramètres</Bouton>
          </section>
        )}

        <section className="ql-section">
          <h3>Lire un écart</h3>
          <dl className="ql-aide">
            <dt>Ce qui est compté</dt><dd>{aide.compte}</dd>
            <dt>Statut</dt><dd>{aide.statut}</dd>
            {aide.causes.length > 0 && <><dt>Causes fréquentes</dt><dd><ul>{aide.causes.map((c) => <li key={c}>{c}</li>)}</ul></dd></>}
            <dt>À vérifier</dt><dd>{aide.verifier}</dd>
          </dl>
        </section>
      </motion.article>
    </AnimatePresence>
  );
}

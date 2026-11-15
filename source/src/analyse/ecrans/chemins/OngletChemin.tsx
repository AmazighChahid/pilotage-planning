// Onglet « Chemin » (A29 à A31) : la chaîne pilotante de la cible, de la cible à l'origine, en M, en M-1, ou les deux côte à côte (colonnes de l'onglet Synthèse du classeur, critique et marge du planning à côté, H4) ; une tâche choisie montre ses prédécesseurs, pilotant d'abord, marge libre et chaîne amont de chacun.
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { datePlanning } from "../../../ecrans/communs";
import { apparition, Bouton, Icone, Pastille, Segmente, transitionSouple, usePreference, Vide } from "../../../ui";
import { detailPredecesseurs, type Chemin, type TacheChemin } from "../../calcul";
import { useActions } from "../../etat";
import { Grille, type ColonneGrille, type TonLigne } from "../communs";
import { jours, texteLien } from "./textes";

type LigneChemin = TacheChemin & { rang: number };
type Vue = "m" | "m1" | "deux";

const COLONNES_ABREGEES: ColonneGrille<LigneChemin>[] = [
  { id: "rang", titre: "#", largeur: 48, alignement: "droite", valeur: (t) => t.rang, aide: "Rang dans le chemin : 0 pour la cible" },
  { id: "cle", titre: "N°", largeur: 70, valeur: (t) => t.cle },
  { id: "nom", titre: "Activité", largeur: 220, souple: true, valeur: (t) => t.nom, rendu: (t) => <span className="ch-nom">{t.jalon && <Icone nom="drapeau" taille={12} />}{t.nom}</span> },
  { id: "debut", titre: "Début", largeur: 98, valeur: (t) => t.debut, texte: (t) => datePlanning(t.debut) },
  { id: "fin", titre: "Fin", largeur: 98, valeur: (t) => t.fin, texte: (t) => datePlanning(t.fin) },
  { id: "duree", titre: "Durée", largeur: 74, alignement: "droite", valeur: (t) => t.duree, texte: (t) => jours(t.duree) },
  { id: "lien", titre: "Lien pilotant", largeur: 104, valeur: (t) => (t.pilotant ? `${t.pilotant.type}${t.pilotant.decalage}` : null), texte: (t) => (t.pilotant ? texteLien(t.pilotant) : "Origine"), aide: "Type et décalage du lien vers l'activité suivante du chemin (son prédécesseur pilotant)" },
  { id: "ecart", titre: "Écart", largeur: 70, alignement: "droite", valeur: (t) => t.ecartPilotant, texte: (t) => jours(t.ecartPilotant), aide: "Jours ouvrés de la fin du pilotant au début de l'activité" },
];

const recap = (rang: number): ColonneGrille<LigneChemin> => ({ id: `recap${rang}`, titre: `Récap. ${rang + 1}`, largeur: 150, valeur: (t) => t.recaps[rang]?.nom ?? null, aide: rang === 0 ? "Récapitulative directe" : `Récapitulative de rang ${rang + 1}` });

const COLONNES: ColonneGrille<LigneChemin>[] = [
  ...COLONNES_ABREGEES,
  recap(0), recap(1), recap(2), recap(3),
  { id: "contrainte", titre: "Date contrainte", largeur: 132, valeur: (t) => t.dateContrainte, texte: (t) => datePlanning(t.dateContrainte).replace("—", ""), rendu: (t) => (t.dateContrainte === null ? null : <span className="ch-contrainte">{datePlanning(t.dateContrainte)}{t.enDateContrainte && <Pastille ton="avertissement">Tenue</Pastille>}</span>), aide: "« Tenue » : l'activité commence à sa date de contrainte (signalement, le chemin continue)" },
  { id: "debutPil", titre: "Début pil.", largeur: 98, valeur: (t) => t.debutPilotage, texte: (t) => (t.debutPilotage === null ? "" : datePlanning(t.debutPilotage)), aide: "Date de pilotage : décalage du lien pilotant sous le seuil des paramètres" },
  { id: "finPil", titre: "Fin pil.", largeur: 98, valeur: (t) => t.finPilotage, texte: (t) => (t.finPilotage === null ? "" : datePlanning(t.finPilotage)) },
  { id: "critique", titre: "Critique (planning)", largeur: 132, valeur: (t) => t.critique, texte: (t) => (t.critique === null ? "" : t.critique ? "Oui" : "Non"), rendu: (t) => (t.critique === null ? null : t.critique ? <Pastille ton="defavorable">Critique</Pastille> : <Pastille ton="discret">Non</Pastille>), aide: "Critique selon le planning, à lire à côté du chemin recalculé par les liens (H4)" },
  { id: "marge", titre: "Marge totale", largeur: 104, alignement: "droite", valeur: (t) => t.margeTotale, texte: (t) => jours(t.margeTotale) },
];

// Couleurs de l'onglet Synthèse du classeur : début à la date de contrainte, jalon.
const tonChemin = (t: LigneChemin): TonLigne | null => (t.enDateContrainte ? "avertissement" : t.jalon ? "info" : null);

function GrilleChemin({ chemin, version, abregee, choisie, onChoisir }: { chemin: Chemin | null; version: "M" | "M-1"; abregee: boolean; choisie: string | null; onChoisir: (cle: string) => void }) {
  const lignes = useMemo(() => chemin?.taches.map((t, rang) => ({ ...t, rang })) ?? [], [chemin]);
  if (!chemin) return <div className="ch-vide"><Vide compact illustration="comparaison" titre="Pas de version M-1" texte="Choisissez une version de comparaison dans la barre du haut." /></div>;
  if (!chemin.trouvee) return <div className="ch-vide"><Vide compact illustration="recherche" titre={`Cible absente de ${version}`} texte={`L'activité ${chemin.cible} n'est pas dans cette version : pas de chemin.`} /></div>;
  return (
    <Grille libelle={`Chemin de la cible en ${version}`} lignes={lignes} colonnes={abregee ? COLONNES_ABREGEES : COLONNES} cle={(t) => t.cle} onLigne={(t) => onChoisir(t.cle)} choisie={choisie} ton={tonChemin}
      filtres={[{ id: "contraintes", libelle: "Date contrainte tenue", ton: "avertissement", garde: (t) => t.enDateContrainte }, { id: "jalons", libelle: "Jalons", ton: "info", garde: (t) => t.jalon }, { id: "noncritiques", libelle: "Non critiques au planning", ton: "neutre", garde: (t) => t.critique === false }]}
      exportCsv={`Chemin ${version} - ${chemin.cible}`} essai={`chemin-${version === "M" ? "m" : "m1"}`} />
  );
}

/** A30 : prédécesseurs de la tâche choisie, pilotant d'abord puis par marge libre ; chaque chaîne amont se déplie. */
function Predecesseurs({ chemin, cle, onFermer }: { chemin: Chemin; cle: string; onFermer: () => void }) {
  const actions = useActions();
  const tache = chemin.planning.taches.find((t) => t.cle === cle);
  const liste = useMemo(() => detailPredecesseurs(chemin.planning, cle), [chemin.planning, cle]);
  const [ouverts, setOuverts] = useState<string[]>([]);
  const basculer = (de: string) => setOuverts((o) => (o.includes(de) ? o.filter((x) => x !== de) : [...o, de]));
  return (
    <motion.section className="ch-preds" aria-label="Prédécesseurs de l'activité" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="predecesseurs-tache" data-cle={cle}>
      <header className="ch-preds-tete">
        <h3>Prédécesseurs de <b>{tache?.nom ?? cle}</b> <span className="chiffres">({cle})</span></h3>
        <span>{liste.length ? `${liste.length} lien${liste.length > 1 ? "s" : ""}, le pilotant d'abord` : "Aucun prédécesseur : origine du chemin"}</span>
        <Bouton variante="discret" taille="petit" icone="fichier" onClick={() => actions.ouvrirTache(cle)} data-essai="ouvrir-fiche">Fiche</Bouton>
        <Bouton variante="discret" taille="petit" icone="fermer" onClick={onFermer}>Fermer</Bouton>
      </header>
      <ul className="ch-preds-liste">
        {liste.map((p) => {
          const ouvert = ouverts.includes(p.de);
          return (
            <li key={p.de} className={p.pilotant ? "pilotant" : undefined} data-essai="predecesseur" data-cle={p.de}>
              <div className="ch-pred">
                {p.pilotant ? <Pastille ton="accent">Pilotant</Pastille> : <span className="ch-marge chiffres" title="Marge libre : jours ouvrés de sa date d'entraînement à celle du pilotant">{p.margeLibre === null ? "sans date" : `${jours(p.margeLibre)} de marge`}</span>}
                <span className="ch-pred-lien chiffres">{texteLien(p)}</span>
                <button type="button" className="an-lien ch-pred-nom" disabled={p.nom === null} onClick={() => actions.ouvrirTache(p.de)}><span className="chiffres">{p.de}</span> {p.nom ?? "Hors du planning"}</button>
                <span className="ch-pred-date chiffres">{p.entrainement === null ? "" : `entraîne au ${datePlanning(p.entrainement)}`}</span>
                {p.chaine.length > 1 && <Bouton variante="discret" taille="petit" icone={ouvert ? "chevronHaut" : "chevronBas"} onClick={() => basculer(p.de)} data-essai="deplier-chaine">Chaîne amont ({p.chaine.length - 1})</Bouton>}
              </div>
              <AnimatePresence initial={false}>
                {ouvert && (
                  <motion.ol className="ch-chaine" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitionSouple}>
                    {p.chaine.slice(1).map((m) => (
                      <li key={m.cle}>
                        <button type="button" className="an-lien" onClick={() => actions.ouvrirTache(m.cle)}><span className="chiffres">{m.cle}</span> {m.nom}</button>
                        <span className="chiffres">{datePlanning(m.debut)} → {datePlanning(m.fin)}</span>
                        {m.enDateContrainte && <Pastille ton="avertissement" icone="avertissement">Date contrainte</Pastille>}
                      </li>
                    ))}
                  </motion.ol>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}

export function OngletChemin({ m, m1 }: { m: Chemin; m1: Chemin | null }) {
  const [lue, setVue] = usePreference("analyse.chemins.vue", "m");
  const vue: Vue = lue === "m1" || lue === "deux" ? lue : "m";
  const [choisie, setChoisie] = useState<{ cle: string; version: "m" | "m1" } | null>(null);
  const avecM1 = m1 !== null;
  const montree = avecM1 ? vue : "m";
  const choisir = (version: "m" | "m1") => (cle: string) => setChoisie(choisie?.cle === cle && choisie.version === version ? null : { cle, version });
  const cheminChoisi = choisie?.version === "m1" ? m1 : m;
  return (
    <div className="ch-onglet-chemin">
      <div className="ch-barre">
        <Segmente libelle="Version montrée" taille="petit" valeur={montree} onChange={(v: Vue) => { setVue(v); setChoisie(null); }} options={avecM1 ? [{ valeur: "m", libelle: "M" }, { valeur: "m1", libelle: "M-1" }, { valeur: "deux", libelle: "Côte à côte", icone: "colonnes" }] : [{ valeur: "m", libelle: "M" }]} />
        <span className="ch-legende"><Pastille ton="avertissement">Date contrainte tenue</Pastille><Pastille ton="info">Jalon</Pastille><span>Une ligne montre les prédécesseurs de l'activité.</span></span>
      </div>
      <div className={`ch-grilles${montree === "deux" ? " deux" : ""}`} data-vue={montree}>
        {montree !== "m1" && <div className="ch-grille"><GrilleChemin chemin={m} version="M" abregee={montree === "deux"} choisie={choisie?.version === "m" ? choisie.cle : null} onChoisir={choisir("m")} /></div>}
        {montree !== "m" && <div className="ch-grille"><GrilleChemin chemin={m1} version="M-1" abregee={montree === "deux"} choisie={choisie?.version === "m1" ? choisie.cle : null} onChoisir={choisir("m1")} /></div>}
      </div>
      <AnimatePresence>{choisie && cheminChoisi && <Predecesseurs key={`${choisie.version}:${choisie.cle}`} chemin={cheminChoisi} cle={choisie.cle} onFermer={() => setChoisie(null)} />}</AnimatePresence>
    </div>
  );
}

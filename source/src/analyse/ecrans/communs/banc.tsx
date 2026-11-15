// Banc des composants communs, sur l'étude d'exemple : tuiles, statuts, barres, courbe, grille (61 tâches, ou 15 000 lignes fabriquées), fiche d'une tâche, état vide d'un écran. Il se construit seul (construire.ps1 -Banc analyse/ecrans/communs) et s'ouvre dans la page par #communs.
import { useMemo, useState } from "react";
import { BoutonHabillage, datePlanning } from "../../../ecrans/communs";
import { formater } from "../../../modele";
import { formaterNombre, Segmente } from "../../../ui";
import { analyser, type TacheAnalyse } from "../../calcul";
import { FournisseurEtude, useActions, useSession } from "../../etat";
import { etudeExemple } from "../../exemple";
import { Barres, Courbe, EcranVide, FicheTache, Grille, Statut, Tuile, Tuiles, type ColonneGrille, type EtatStatut, type FiltreGrille } from "./index";

const ETATS: EtatStatut[] = ["conforme", "vigilance", "alerte", "nonMesure"];

const COLONNES: ColonneGrille<TacheAnalyse>[] = [
  { id: "cle", titre: "N°", largeur: 76, valeur: (t) => t.cle },
  { id: "wbs", titre: "WBS", largeur: 80, valeur: (t) => t.wbs },
  { id: "nom", titre: "Activité", largeur: 280, souple: true, valeur: (t) => t.nom },
  { id: "debut", titre: "Début", largeur: 104, valeur: (t) => t.debut, texte: (t) => datePlanning(t.debut) },
  { id: "fin", titre: "Fin", largeur: 104, valeur: (t) => t.fin, texte: (t) => datePlanning(t.fin) },
  { id: "duree", titre: "Durée", largeur: 84, alignement: "droite", valeur: (t) => t.duree, texte: (t) => (t.duree === null ? "" : `${formaterNombre(t.duree)} j`) },
  { id: "avancement", titre: "Avancement", largeur: 110, alignement: "droite", valeur: (t) => t.avancement, texte: (t) => (t.avancement === null ? "" : `${t.avancement} %`) },
  { id: "marge", titre: "Marge totale", largeur: 116, alignement: "droite", aide: "En jours ouvrés, telle que le planning la donne", valeur: (t) => t.margeTotale, texte: (t) => (t.margeTotale === null ? "" : `${formaterNombre(t.margeTotale)} j`) },
  { id: "statut", titre: "Statut", largeur: 124, triable: false, valeur: (t) => (t.critique ? "alerte" : (t.margeTotale ?? 99) < 5 ? "vigilance" : "conforme"), rendu: (t) => (t.recap ? null : <Statut etat={t.critique ? "alerte" : (t.margeTotale ?? 99) < 5 ? "vigilance" : "conforme"} />) },
];

/** Tâches fabriquées en nombre, pour éprouver la grille : les tâches de l'exemple répétées, chacune sous une clé propre. */
const enNombre = (taches: TacheAnalyse[], nombre: number): TacheAnalyse[] => Array.from({ length: nombre }, (_, i) => ({ ...taches[i % taches.length], cle: String(i + 1), nom: `${taches[i % taches.length].nom} (${Math.floor(i / taches.length) + 1})` }));

function Composants() {
  const { m, m1, tache } = useSession();
  const actions = useActions();
  const [volume, setVolume] = useState<"exemple" | "nombre">("exemple");
  const [choisie, setChoisie] = useState<string>("aucune");
  // Lignes que la grille affiche, dans son ordre (onAffichees) : leur nombre et la première.
  const [affichees, setAffichees] = useState("");
  if (!m || !m1) throw new Error("Banc des composants communs : l'étude d'exemple doit porter M et M-1.");
  const planM = analyser(m.planning), planM1 = analyser(m1.planning);
  const lignes = useMemo(() => (volume === "exemple" ? planM.taches : enNombre(planM.taches, 15000)), [volume, planM]);

  // Chiffres de démonstration, comptés ici : les écrans les tiendront des calculs de l'analyse.
  const feuilles = planM.taches.filter((t) => !t.recap);
  const nouvelles = feuilles.filter((t) => !planM1.index.has(t.cle));
  const supprimees = planM1.taches.filter((t) => !t.recap && !planM.index.has(t.cle));
  const communes = feuilles.flatMap((t) => { const avant = planM1.index.get(t.cle); return avant && avant.fin !== null && t.fin !== null ? [{ t, ecart: t.fin - avant.fin }] : []; });
  const glissees = communes.filter((c) => c.ecart > 0).length, avancees = communes.filter((c) => c.ecart < 0).length;
  const phases = planM.taches.filter((t) => t.niveau === 1);
  const sous = (plan: typeof planM, phase: TacheAnalyse) => plan.taches.filter((t) => !t.recap && t.wbs?.startsWith(`${phase.wbs}.`)).length;
  const ressources = [...new Set(feuilles.flatMap((t) => (t.ressources ? [t.ressources] : [])))];
  // Tâches achevées en cumul, mois par mois, d'après leur fin prévue.
  const mois = Array.from({ length: 15 }, (_, i) => Date.UTC(2026, i, 1));
  const cumul = (plan: typeof planM) => mois.map((_, i) => plan.taches.filter((t) => !t.recap && t.fin !== null && t.fin < (mois[i + 1] ?? Infinity)).length);

  const filtres: FiltreGrille<TacheAnalyse>[] = [
    { id: "critiques", libelle: "Critiques", ton: "defavorable", garde: (t) => t.critique === true },
    { id: "jalons", libelle: "Jalons", ton: "accent", garde: (t) => t.jalon },
    { id: "encours", libelle: "En cours", ton: "info", garde: (t) => !t.recap && t.debutReel !== null && t.finReel === null },
    { id: "nouvelles", libelle: "Nouvelles", ton: "favorable", garde: (t) => !planM1.index.has(t.cle) },
  ];
  return (
    <div className="bc-cadre">
    <div className="bc" data-essai="banc-communs">
      <header className="bc-tete">
        <div>
          <h1>Composants communs de l'analyse</h1>
          <p>Étude d'exemple : {m1.libelle} (M-1) et {m.libelle} (M). Chaque fichier de <code>ecrans/communs/</code> porte un exemple d'appel en tête.</p>
        </div>
        <BoutonHabillage />
      </header>

      <section className="bc-section" data-essai="banc-tuiles">
        <h2>Tuile</h2>
        <Tuiles>
          <Tuile rang={0} libelle="Activités de M-1" valeur={planM1.taches.length} detail={m1.libelle} icone="versions" />
          <Tuile rang={1} libelle="Activités de M" valeur={planM.taches.length} detail={m.libelle} icone="versions" />
          <Tuile rang={2} libelle="Nouvelles" valeur={nouvelles.length} ton="info" detail="absentes de M-1" onClick={() => setChoisie("nouvelles")} essai="tuile-nouvelles" />
          <Tuile rang={3} libelle="Supprimées" valeur={supprimees.length} ton="avertissement" detail="absentes de M" />
          <Tuile rang={4} libelle="Glissées" valeur={glissees} ton="defavorable" detail={`${formaterNombre((glissees / communes.length) * 100, { decimales: 1 })} % des activités communes`} />
          <Tuile rang={5} libelle="Avancées" valeur={avancees} ton="favorable" />
          <Tuile rang={6} libelle="Adhérence 2MLA" valeur={null} detail="Aucune séance" />
        </Tuiles>
        <p className="bc-note" data-essai="tuile-choisie">Tuile cliquée : {choisie}</p>
      </section>

      <section className="bc-section" data-essai="banc-statuts">
        <h2>Statut</h2>
        <div className="bc-rangee">
          {ETATS.map((etat) => <Statut key={etat} etat={etat} />)}
          <Statut etat="alerte" libelle="Hors seuil" />
          {ETATS.map((etat) => <Statut key={etat} etat={etat} compact />)}
        </div>
      </section>

      <section className="bc-section bc-deux">
        <div className="bc-carte" data-essai="banc-barres">
          <h2>Barres</h2>
          <p className="bc-note">Activités par phase, M-1 et M, avec une ligne de seuil ; un clic sur une phase la nomme.</p>
          <Barres libelle="Activités par phase" categories={phases.map((p) => p.nom)} series={[{ nom: m1.libelle, valeurs: phases.map((p) => { const avant = planM1.taches.find((t) => t.cle === p.cle); return avant ? sous(planM1, avant) : null; }) }, { nom: m.libelle, valeurs: phases.map((p) => sous(planM, p)) }]} unite="activités" seuil={{ valeur: 12, libelle: "Seuil 12" }} onCategorie={(rang) => setChoisie(phases[rang].nom)} essai="barres" />
        </div>
        <div className="bc-carte" data-essai="banc-barres-couchees">
          <h2>Barres couchées</h2>
          <p className="bc-note">Jours de travail par ressource : des libellés longs se lisent mieux en lignes.</p>
          <Barres couchees libelle="Jours par ressource" categories={ressources} series={[{ nom: "Jours ouvrés", valeurs: ressources.map((r) => feuilles.filter((t) => t.ressources === r).reduce((s, t) => s + (t.duree ?? 0), 0)) }]} unite="j" essai="barres-couchees" />
        </div>
      </section>

      <section className="bc-section bc-carte" data-essai="banc-courbe">
        <h2>Courbe</h2>
        <p className="bc-note">Activités achevées en cumul d'après leur fin prévue, M-1 et M ; le repère suit la souris, les flèches du clavier aussi.</p>
        <Courbe libelle="Activités achevées en cumul" categories={mois.map((d) => formater(d, "MMM AA"))} series={[{ nom: m1.libelle, valeurs: cumul(planM1) }, { nom: m.libelle, valeurs: cumul(planM) }]} unite="activités" seuil={{ valeur: feuilles.length, libelle: "Toutes" }} hauteur={260} essai="courbe" />
      </section>

      <section className="bc-section" data-essai="banc-grille">
        <header className="bc-rangee">
          <h2>Grille</h2>
          <Segmente libelle="Volume de la grille" taille="petit" valeur={volume} options={[{ valeur: "exemple", libelle: "61 activités" }, { valeur: "nombre", libelle: "15 000 lignes" }]} onChange={setVolume} />
          <p className="bc-note">Un clic sur une ligne ouvre la fiche de l'activité. <span data-essai="grille-affichees">Affichées : {affichees}</span></p>
        </header>
        <div className="bc-grille">
          <Grille libelle="Activités de M" lignes={lignes} colonnes={COLONNES} cle={(t) => t.cle} onLigne={(t) => actions.ouvrirTache(planM.index.has(t.cle) ? t.cle : "58")} choisie={tache} ton={(t) => (t.critique ? "defavorable" : !planM1.index.has(t.cle) && volume === "exemple" ? "ajoutee" : null)} filtres={filtres} exportCsv="Activités de M" onAffichees={(l) => setAffichees(`${l.length} · ${l[0]?.nom ?? "aucune"}`)} essai="grille" />
        </div>
      </section>

      <section className="bc-section bc-carte" data-essai="banc-vide">
        <h2>État vide d'un écran</h2>
        <EcranVide besoin="m1" illustration="comparaison" titre="Le registre des écarts arrive ici" texte="Comparaison activité par activité de M-1 à M." />
      </section>
    </div>
      <FicheTache cle={tache} m={m} m1={m1} onFermer={() => actions.ouvrirTache(null)} onTache={actions.ouvrirTache} />
    </div>
  );
}

export default function Banc() {
  const [etude] = useState(etudeExemple);
  return (
    <FournisseurEtude etude={etude}>
      <Composants />
    </FournisseurEtude>
  );
}

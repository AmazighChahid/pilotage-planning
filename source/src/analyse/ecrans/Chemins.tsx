// Écran Chemins (A28 à A37) : choix de la cible par son n° unique ou son nom, rappelée avec sa fin ; onglets Chemin (M, M-1, côte à côte, prédécesseurs d'une tâche), Évolution, Sous-critiques, Dates contraintes, Prédécesseurs complets et matrice des cibles, Logigramme, Jalons M / M-1 ; renvoi aux contrôles des liens de l'écran Qualité (`aller("qualite", "liens")`). Calculs du lot B par le cache de la session ; un changement de cible garde l'écran vivant pendant le calcul.
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { datePlanning, pluriel } from "../../ecrans/communs";
import { apparition, Bouton, Onglets, Progression, useDire, Vide } from "../../ui";
import { analyser, estJalon } from "../calcul";
import { useActions, useSession } from "../etat";
import { choisirCible } from "../modele";
import { useChemins } from "./chemins/calculs";
import "./chemins/chemins.css";
import { ChoixTache } from "./chemins/ChoixTache";
import { OngletContraintes, OngletJalons, OngletSousCritiques } from "./chemins/Listes";
import { Logigramme } from "./chemins/Logigramme";
import { OngletChemin } from "./chemins/OngletChemin";
import { OngletEvolution } from "./chemins/OngletEvolution";
import { OngletPredecesseurs } from "./chemins/OngletPredecesseurs";
import { jours } from "./chemins/textes";
import { EcranVide, Page, Tuile, Tuiles } from "./communs";

const ONGLETS = ["chemin", "evolution", "sousCritiques", "contraintes", "predecesseurs", "logigramme", "jalons"] as const;
type Onglet = (typeof ONGLETS)[number];

/** Aucune cible : la choisir, ou prendre un des derniers jalons de M. */
function SansCible() {
  const { m } = useSession();
  const actions = useActions();
  const dire = useDire();
  const jalons = useMemo(() => (m ? analyser(m.planning).taches.filter((t) => estJalon(t) && !t.recap && t.fin !== null).sort((a, b) => b.fin! - a.fin!).slice(0, 6) : []), [m]);
  if (!m) return null;
  const choisir = (cle: string) => {
    actions.modifier((e) => choisirCible(e, cle));
    dire(`Cible de l'étude : « ${m.planning.taches.find((t) => t.cle === cle)?.nom ?? cle} ».`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  return (
    <div className="pg-vide" data-essai="sans-cible">
      <div className="ch-sans-cible">
        <Vide illustration="recherche" titre="Choisissez l'activité cible" texte="Son chemin est la chaîne de ses prédécesseurs pilotants, jusqu'à une activité sans prédécesseur. Cherchez-la par son n° unique ou son nom." />
        <ChoixTache planning={m.planning} libelle="Cible" onChoix={choisir} essai="choix-cible-vide" />
        {jalons.length > 0 && (
          <div className="ch-suggestions">
            <span>Derniers jalons de M :</span>
            {jalons.map((j) => <Bouton key={j.cle} variante="secondaire" taille="petit" icone="drapeau" onClick={() => choisir(j.cle)} data-essai="jalon-propose">{j.nom}</Bouton>)}
          </div>
        )}
      </div>
    </div>
  );
}

export function Chemins() {
  const { etude, m, m1, demande } = useSession();
  const actions = useActions();
  const dire = useDire();
  const [onglet, setOnglet] = useState<Onglet>(ONGLETS.includes(demande as Onglet) ? (demande as Onglet) : "chemin");
  const cible = etude?.cible ?? null;
  // Le calcul suit la cible en différé : l'écran garde l'ancien chemin, et le dit, le temps du nouveau calcul.
  const cibleCalculee = useDeferredValue(cible);
  const enCalcul = cibleCalculee !== cible;
  const { m: cheminM, m1: cheminM1, evolution } = useChemins(cibleCalculee);

  if (!etude || !m) return <Page titre="Chemins" essai="chemins"><EcranVide besoin="m" titre="" texte="" /></Page>;
  const choisir = (cle: string) => {
    if (cle === cible) return;
    actions.modifier((e) => choisirCible(e, cle));
    dire(`Cible de l'étude : « ${m.planning.taches.find((t) => t.cle === cle)?.nom ?? cle} ».`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  const tete = cheminM?.trouvee ? cheminM.taches[0] : null;
  const sousTitre = !cible ? "Aucune cible choisie" : tete ? <span data-essai="rappel-cible"><b>{tete.nom}</b> (n° {tete.cle}) · fin le {datePlanning(tete.fin)} · chemin de {pluriel(cheminM!.taches.length, "activité")}</span> : `Cible ${cible} absente de la version M`;
  const choix = <div className="ch-choix-tete"><ChoixTache planning={m.planning} libelle="Changer de cible" placeholder="Cible : n° unique ou nom…" onChoix={choisir} essai="choix-cible" /></div>;

  let corps;
  if (!cible) corps = <SansCible />;
  else if (!cheminM || !cheminM.trouvee) corps = <div className="pg-vide"><Vide illustration="recherche" titre="Cible absente de M" texte={`Aucune activité de n° « ${cible} » dans la version M (${m.libelle}). Choisissez une autre cible.`} /></div>;
  else {
    const glissement = evolution?.lignes[0]?.deltaFin ?? null;
    const critiques = cheminM.taches.filter((t) => t.critique).length;
    const contenu: Record<Onglet, () => ReactNode> = {
      chemin: () => <OngletChemin m={cheminM} m1={cheminM1} />,
      evolution: () => (evolution ? <OngletEvolution evolution={evolution} /> : null),
      sousCritiques: () => <OngletSousCritiques chemin={cheminM} />,
      contraintes: () => <OngletContraintes chemin={cheminM} />,
      predecesseurs: () => <OngletPredecesseurs />,
      logigramme: () => <Logigramme key={cheminM.cible} planning={m.planning} chemin={cheminM} />,
      jalons: () => <OngletJalons m={cheminM} m1={cheminM1} />,
    };
    corps = (
      <>
        <div className="ch-tuiles">
          <Tuiles>
            <Tuile rang={0} libelle="Activités du chemin" valeur={cheminM.taches.length} icone="lien" detail={cheminM1?.trouvee ? `${cheminM1.taches.length} en M-1` : "de la cible à l'origine"} essai="tuile-taches" />
            <Tuile rang={1} libelle="Glissement de la fin" valeur={glissement} signe unite="j" ton={glissement === null ? "discret" : glissement > 0 ? "defavorable" : glissement < 0 ? "favorable" : "neutre"} detail={glissement === null ? (m1 ? "cible absente de M-1" : "sans M-1") : "jours ouvrés depuis M-1"} onClick={m1 ? () => setOnglet("evolution") : undefined} essai="tuile-glissement" />
            <Tuile rang={2} libelle="Sous-critiques" valeur={cheminM.sousCritiques.length} ton={cheminM.sousCritiques.some((s) => s.margeLibre <= 0) ? "avertissement" : "discret"} detail={cheminM.sousCritiques.length ? `marge minimale ${jours(cheminM.sousCritiques[0].margeLibre)}` : "aucun"} onClick={() => setOnglet("sousCritiques")} essai="tuile-sous-critiques" />
            <Tuile rang={3} libelle="Dates contraintes tenues" valeur={cheminM.datesContraintes.length} ton={cheminM.datesContraintes.length ? "avertissement" : "discret"} onClick={() => setOnglet("contraintes")} />
            <Tuile rang={4} libelle="Critiques selon le planning" valeur={critiques} detail={`sur ${pluriel(cheminM.taches.length, "activité")} du chemin recalculé`} ton={critiques < cheminM.taches.length ? "info" : "favorable"} />
          </Tuiles>
        </div>
        <div className="an-onglets ch-onglets">
          <Onglets libelle="Vues du chemin" valeur={onglet} onChange={(id) => setOnglet(id as Onglet)} onglets={[
            { id: "chemin", libelle: "Chemin", icone: "lien" },
            { id: "evolution", libelle: "Évolution", icone: "comparer" },
            { id: "sousCritiques", libelle: "Sous-critiques", icone: "classement", compte: cheminM.sousCritiques.length },
            { id: "contraintes", libelle: "Dates contraintes", icone: "cadenas", compte: cheminM.datesContraintes.length },
            { id: "predecesseurs", libelle: "Prédécesseurs", icone: "lignes" },
            { id: "logigramme", libelle: "Logigramme", icone: "pont" },
            { id: "jalons", libelle: "Jalons M / M-1", icone: "drapeau" },
          ]} />
          <Bouton variante="discret" taille="petit" icone="avertissement" iconeFin="suivant" onClick={() => actions.aller("qualite", "liens")} data-essai="vers-controles-liens">Contrôles des liens (Qualité)</Bouton>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={onglet} className="ch-contenu" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai={`onglet-${onglet}`}>{contenu[onglet]()}</motion.div>
        </AnimatePresence>
      </>
    );
  }
  return (
    <Page titre="Chemins" sousTitre={sousTitre} actions={choix} essai="chemins" pleine>
      <div className={`ch-ecran${enCalcul ? " en-calcul" : ""}`} aria-busy={enCalcul}>
        {enCalcul && <div className="ch-calcul" data-essai="calcul-chemin"><Progression valeur={null} libelle="Calcul du chemin de la nouvelle cible…" /></div>}
        {corps}
      </div>
    </Page>
  );
}

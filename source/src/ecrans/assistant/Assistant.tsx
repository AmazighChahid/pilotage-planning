// Assistant de création (F03) : plannings, gabarit, réglages ; « Créer » ouvre le document dans l'éditeur. Dépôt de plannings sur toute la page à chaque étape.
import { useEffect, useMemo, useRef, useState } from "react";
import { BarreAide } from "../../aide";
import { useActions } from "../../etat";
import type { Recu } from "../../fichiers";
import { ajouterSource, creerDocument, debutJour, depuisDate, figer, GABARITS } from "../../modele";
import type { DocumentMP, Gabarit, Instant, Selection } from "../../types";
import { Bouton, Etapes, transitionDeVue, useDire } from "../../ui";
import { BoutonHabillage, Marque, pluriel, texteErreur, useDepotPage } from "../communs";
import { Limite } from "../Limite";
import { useParcours } from "../parcours";
import { EtapeGabarit } from "./Gabarit";
import { nomDeSource, type EntreePlanning } from "./lecture";
import { useLectures } from "./lectures";
import { EtapePlannings } from "./Plannings";
import { EtapeReglages } from "./Reglages";
import { selectionPour, type LigneCompte } from "./selection";

type Etape = "plannings" | "gabarit" | "reglages";
const ORDRE: Etape[] = ["plannings", "gabarit", "reglages"];

export function Assistant() {
  const parcours = useParcours();
  const actions = useActions();
  const dire = useDire();
  const lectures = useLectures();
  const { entrees, lus, enLecture, refuses } = lectures;
  const [etape, setEtape] = useState<Etape>("plannings");
  const [gabarit, setGabarit] = useState(0);
  const [titre, setTitre] = useState<string | null>(null);
  const [date, setDate] = useState<Instant | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  // Plannings pour lesquels l'utilisateur garde le mode demandé même s'il ne retient aucune tâche.
  const [refus, setRefus] = useState<Record<string, boolean>>({});

  const ajouter = (recus: Recu[]) => {
    if (lectures.ajouter(recus) && etape !== "plannings") void transitionDeVue(() => setEtape("plannings"), "arriere");
  };

  // Les plannings reçus de l'accueil sont lus à l'ouverture de l'assistant.
  const depart = useRef(parcours.depart);
  useEffect(() => {
    // Le mode strict de React rejoue l'effet : les plannings ne se lisent qu'une fois.
    const recus = depart.current;
    depart.current = [];
    if (recus.length) ajouter(recus);
  }, []);

  const premier = lus[0]?.planning ?? null;

  // Plannings lus tenus dans la session, en attente de création.
  useEffect(() => {
    actions.attendre(lus.length ? { mode: "creation", plannings: lus.map((e) => ({ fichier: e.nom, planning: e.planning!, source: null })) } : null);
  }, [entrees]);

  const gabaritChoisi: Gabarit = GABARITS[gabarit];
  const titreFinal = titre ?? (premier?.titre || lus[0]?.source || "Planning directeur");
  const dateEtat = premier?.dateEtat ?? null;
  const dateFinale = date ?? (dateEtat !== null ? debutJour(dateEtat) : debutJour(depuisDate(new Date())));
  const selectionFinale = selection ?? gabaritChoisi.selection;
  const nomDe = (e: EntreePlanning) => e.source.trim() || nomDeSource(e.nom);
  /** Sélection propre à un planning : celle demandée, ou toutes ses tâches quand elle n'en retient aucune (D2). */
  const pour = (e: EntreePlanning, sel: Selection) => selectionPour(figer(e.planning!), sel, nomDe(e), dateFinale, !!refus[e.id]);

  /** Document que « Créer » ouvrira ; `seul` : le premier planning seulement (aperçus des gabarits). */
  const fabriquer = (g: Gabarit, sel: Selection, seul: boolean): DocumentMP => {
    let doc = creerDocument(titreFinal, g);
    for (const e of seul ? lus.slice(0, 1) : lus) doc = ajouterSource(doc, e.planning!, { nom: nomDe(e), selection: structuredClone(pour(e, sel).selection), correspondance: e.correspondance, date: dateFinale });
    return doc;
  };
  const comptes: LigneCompte[] = lus.map((e) => {
    const r = pour(e, selectionFinale);
    return { id: e.id, source: nomDe(e), total: e.planning!.taches.length, gardees: r.gardees.length, jalons: r.gardees.filter((t) => t.jalon).length, repli: r.repli, vide: r.vide, demande: selectionFinale.mode };
  });
  // Clé des aperçus : ils se recalculent quand les plannings lus ou les réglages changent.
  const cleLus = useMemo(() => lus.map((e) => `${e.id}:${e.source}:${e.planning?.taches.length}:${JSON.stringify(e.correspondance)}:${!!refus[e.id]}`).join("|"), [entrees, refus]);
  const cleReglages = `${cleLus}|${gabarit}|${titreFinal}|${dateFinale}|${JSON.stringify(selectionFinale)}`;

  const aller = (cible: Etape) => void transitionDeVue(() => setEtape(cible), ORDRE.indexOf(cible) < ORDRE.indexOf(etape) ? "arriere" : "avant");
  const choisirGabarit = (rang: number) => {
    setGabarit(rang);
    // Un autre gabarit propose sa sélection, tant que l'utilisateur n'en a pas réglé une.
    setSelection(null);
  };
  const creer = () => {
    try {
      parcours.creer(fabriquer(gabaritChoisi, selectionFinale, false));
    } catch (e) {
      dire(`Document non créé : ${texteErreur(e)}`, { ton: "erreur" });
    }
  };
  const annuler = () => {
    actions.attendre(null);
    void transitionDeVue(() => actions.aller("accueil"), "arriere");
  };

  const { gestionnaires, voile } = useDepotPage(ajouter, { titre: "Ajoutez des plannings", texte: "Chaque planning devient un sous-projet du document." });
  const rang = ORDRE.indexOf(etape);
  const pret = lus.length > 0 && !enLecture;
  const etapes = [
    { id: "plannings", libelle: "Plannings", detail: lus.length ? pluriel(lus.length, "planning lu", "plannings lus") : "À déposer" },
    { id: "gabarit", libelle: "Gabarit", detail: gabaritChoisi.nom },
    { id: "reglages", libelle: "Réglages", detail: "Titre, date, sélection" },
  ];

  return (
    <div className="ec as" {...gestionnaires}>
      <header className="ec-barre">
        <Marque />
        <span className="ec-titre-ecran">Nouveau document</span>
        <div className="as-fil">
          <Etapes etapes={etapes} courante={etape} onChoisir={(id) => aller(id as Etape)} libelle="Étapes de la création" />
        </div>
        <div className="ec-barre-fin">
          <BoutonHabillage />
          <BarreAide />
        </div>
      </header>
      <main className="as-corps vue-ecran" data-etape={etape}>
        <Limite nom="Assistant de création" compacte>
          {etape === "plannings" && <EtapePlannings entrees={entrees} onAjouter={ajouter} onSource={(id, source) => lectures.modifier(id, { source })} onCorrespondance={lectures.corriger} onRetirer={lectures.retirer} />}
          {etape === "gabarit" && <EtapeGabarit choisi={gabarit} onChoisir={choisirGabarit} fabriquer={(g) => fabriquer(g, g.selection, true)} cle={cleLus} />}
          {etape === "reglages" && <EtapeReglages entrees={lus} titre={titreFinal} onTitre={setTitre} date={dateFinale} dateEtat={dateEtat} onDate={setDate} selection={selectionFinale} onSelection={setSelection} comptes={comptes} onRefus={(id, r) => setRefus((avant) => ({ ...avant, [id]: r }))} fabriquer={() => fabriquer(gabaritChoisi, selectionFinale, false)} cle={cleReglages} />}
        </Limite>
      </main>
      <footer className="as-pied">
        <p className="as-pied-bilan">
          {lus.length > 0 ? <><b>{pluriel(lus.length, "planning")}</b> · {pluriel(lus.reduce((n, e) => n + (e.planning?.taches.length ?? 0), 0), "tâche")}</> : "Aucun planning lu pour l'instant."}
          {enLecture && <span> · lecture en cours…</span>}
          {refuses > 0 && <span className="as-pied-refus"> · {pluriel(refuses, "fichier refusé", "fichiers refusés")}, laissé{refuses > 1 ? "s" : ""} de côté</span>}
        </p>
        <Bouton variante="discret" onClick={annuler} data-essai="annuler-assistant">Annuler</Bouton>
        {rang > 0 && <Bouton variante="secondaire" icone="retour" onClick={() => aller(ORDRE[rang - 1])} data-essai="precedent">Précédent</Bouton>}
        {rang < ORDRE.length - 1
          ? <Bouton variante="principal" iconeFin="suivant" disabled={!pret} onClick={() => aller(ORDRE[rang + 1])} data-essai="suivant">Suivant</Bouton>
          : <Bouton variante="principal" icone="coche" disabled={!pret} onClick={creer} data-essai="creer">Créer le document</Bouton>}
      </footer>
      {voile}
    </div>
  );
}

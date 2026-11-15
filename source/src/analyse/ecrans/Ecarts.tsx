// Écran Écarts (A23 à A27) : registre de comparaison de M-1 à M (statut et compléments, filtre par statut, recherche, tri, couleur de ligne, fiche au clic, exports CSV et Excel des lignes affichées), onglets Nouvelles tâches, Durée modifiée, Date contrainte modifiée, Décalages. Demandes reçues (`aller("ecarts", demande)`) : un statut (« glissee »…), « jalons », ou un onglet (« onglet:nouvelles »…).
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { pluriel } from "../../ecrans/communs";
import { apparition, Bascule, Onglets } from "../../ui";
import { analyser, contraintesModifiees, dureesModifiees, LIBELLES_COMPLEMENT, LIBELLES_STATUT, nouvellesTaches, type ComplementEcart, type StatutEcart } from "../calcul";
import { useCommandesEcran, useSession } from "../etat";
import { EcranVide, Page } from "./communs";
import { COLONNES_CONTRAINTES, COLONNES_DUREES, COLONNES_NOUVELLES, colonnesRegistre, TONS_ECART } from "./ecarts/colonnes";
import { Decalages } from "./ecarts/Decalages";
import "./ecarts/ecarts.css";
import { TableEcarts, type FiltreEcart } from "./ecarts/TableEcarts";
import { useComparaison, useDecalages } from "./resultats";

type Onglet = "registre" | "nouvelles" | "durees" | "contraintes" | "decalages";
const ONGLETS: Onglet[] = ["registre", "nouvelles", "durees", "contraintes", "decalages"];
const STATUTS = Object.keys(LIBELLES_STATUT) as StatutEcart[];
// Compléments lus dans leurs libellés : un complément ajouté au calcul a sa pastille sans autre code.
const COMPLEMENTS = Object.keys(LIBELLES_COMPLEMENT) as ComplementEcart[];

/** Pastilles du registre : un statut principal chacune, puis les compléments, puis les jalons glissés. */
const FILTRES: FiltreEcart[] = [
  ...STATUTS.map((s): FiltreEcart => ({ id: s, libelle: LIBELLES_STATUT[s], ton: TONS_ECART[s].pastille, garde: (l) => l.statut === s })),
  ...COMPLEMENTS.map((c): FiltreEcart => ({ id: c, libelle: LIBELLES_COMPLEMENT[c], ton: "neutre", garde: (l) => l.complements.includes(c) })),
  { id: "jalons", libelle: "Jalons glissés", ton: "defavorable", garde: (l) => l.impactJalon !== null },
];

/** Onglet et pastilles qu'une demande ouvre. */
function lireDemande(demande: string | null): { onglet: Onglet; enfoncees: string[] } | null {
  if (!demande) return null;
  if (demande.startsWith("onglet:")) {
    const onglet = demande.slice(7) as Onglet;
    return ONGLETS.includes(onglet) ? { onglet, enfoncees: [] } : null;
  }
  return FILTRES.some((f) => f.id === demande) ? { onglet: "registre", enfoncees: [demande] } : demande === "tout" ? { onglet: "registre", enfoncees: [] } : null;
}

export function Ecarts() {
  const { m, m1, demande } = useSession();
  const comparaison = useComparaison();
  const resultatDecalages = useDecalages();
  const depart = lireDemande(demande);
  const [onglet, setOnglet] = useState<Onglet>(depart?.onglet ?? "registre");
  const [enfoncees, setEnfoncees] = useState<string[]>(depart?.enfoncees ?? []);
  const [recherche, setRecherche] = useState("");
  const [recaps, setRecaps] = useState(false);
  // Une nouvelle demande, l'écran déjà affiché : elle choisit l'onglet et les pastilles.
  useEffect(() => {
    const lue = lireDemande(demande);
    if (!lue) return;
    setOnglet(lue.onglet);
    setEnfoncees(lue.enfoncees);
    setRecherche("");
  }, [demande]);

  const listes = useMemo(() => {
    if (!comparaison || !m) return null;
    // Fins de référence : sans aucune dans M (un XER), la colonne du retard contre la référence dit qu'il n'est pas mesuré.
    const reference = analyser(m.planning).taches.some((t) => t.finRef !== null);
    // Récapitulatives hors des compteurs (R-population) : masquées par défaut pour que les pastilles comptent comme la synthèse.
    return { colonnes: colonnesRegistre(reference), registre: comparaison.lignes.filter((l) => recaps || !l.recap), nouvelles: nouvellesTaches(comparaison), durees: dureesModifiees(comparaison), contraintes: contraintesModifiees(comparaison) };
  }, [comparaison, recaps, m]);

  const filtrerStatut = (id: string) => {
    setOnglet("registre");
    setEnfoncees([id]);
  };
  useCommandesEcran(listes ? [
    { id: "registre", libelle: "Voir le registre de comparaison", cles: "écarts tableau", icone: "tableau", executer: () => setOnglet("registre") },
    { id: "glissees", libelle: "Filtrer les activités glissées", detail: pluriel(listes.registre.filter((l) => l.statut === "glissee").length, "activité"), cles: "retard statut", icone: "plusTard", executer: () => filtrerStatut("glissee") },
    { id: "nouvelles", libelle: "Voir les nouvelles activités", cles: "ajout", icone: "ligneAjoutee", executer: () => setOnglet("nouvelles") },
    { id: "durees", libelle: "Voir les activités dont la durée change", cles: "durée modifiée", icone: "horloge", executer: () => setOnglet("durees") },
    { id: "contraintes", libelle: "Voir les dates de contrainte modifiées", cles: "contrainte", icone: "calendrier", executer: () => setOnglet("contraintes") },
    { id: "decalages", libelle: "Voir les décalages par classe, profondeur et WBS", cles: "KPI décalage", icone: "graphiqueBarres", executer: () => setOnglet("decalages") },
  ] : []);

  if (!m || !m1 || !comparaison || !listes || !resultatDecalages) {
    return <Page titre="Écarts" essai="ecarts"><EcranVide besoin="m1" illustration="comparaison" titre="Aucune comparaison" texte="Le registre des écarts compare deux versions : choisissez M et M-1." /></Page>;
  }
  const c = comparaison.compteurs;
  const contenu: Record<Onglet, () => ReactNode> = {
    registre: () => (
      <TableEcarts libelle="Registre de comparaison" lignes={listes.registre} colonnes={listes.colonnes} nomExport={`Registre ${m.libelle} - ${m1.libelle}`} filtres={FILTRES} enfoncees={enfoncees} onEnfoncees={setEnfoncees} recherche={recherche} onRecherche={setRecherche} essai="registre"
        reglage={<div className="ea-recaps"><Bascule active={recaps} onChange={setRecaps} libelle="Récapitulatives" /></div>} />
    ),
    nouvelles: () => <TableEcarts libelle="Nouvelles activités" lignes={listes.nouvelles} colonnes={COLONNES_NOUVELLES} nomExport={`Nouvelles activités ${m.libelle}`} essai="table-nouvelles" />,
    durees: () => <TableEcarts libelle="Durée modifiée" lignes={listes.durees} colonnes={COLONNES_DUREES} nomExport={`Durées modifiées ${m.libelle} - ${m1.libelle}`} triInitial={{ colonne: "deltaDuree", sens: "desc" }} essai="table-durees" />,
    contraintes: () => <TableEcarts libelle="Date contrainte modifiée" lignes={listes.contraintes} colonnes={COLONNES_CONTRAINTES} nomExport={`Contraintes modifiées ${m.libelle} - ${m1.libelle}`} essai="table-contraintes" />,
    decalages: () => <Decalages comparaison={comparaison} resultat={resultatDecalages} />,
  };
  return (
    <Page titre="Écarts" sousTitre={`${m.libelle} comparé à ${m1.libelle} · ${pluriel(c.glissees, "activité glissée", "activités glissées")}, ${pluriel(c.avancees, "avancée")}, ${pluriel(c.nouvelles, "nouvelle")}, ${pluriel(c.supprimees, "supprimée")}`} essai="ecarts" pleine>
      <div className="an-onglets">
        <Onglets libelle="Écarts" valeur={onglet} onChange={(id) => setOnglet(id as Onglet)} onglets={[
          { id: "registre", libelle: "Registre", icone: "tableau", compte: listes.registre.length },
          { id: "nouvelles", libelle: "Nouvelles activités", icone: "ligneAjoutee", compte: listes.nouvelles.length },
          { id: "durees", libelle: "Durée modifiée", icone: "horloge", compte: listes.durees.length },
          { id: "contraintes", libelle: "Date contrainte modifiée", icone: "calendrier", compte: listes.contraintes.length },
          { id: "decalages", libelle: "Décalages", icone: "graphiqueBarres", compte: resultatDecalages.classes.decalees },
        ]} />
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={onglet} className={`an-onglet ea-onglet${onglet === "decalages" ? "" : " pleine"}`} variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai={`onglet-${onglet}`}>
          {contenu[onglet]()}
        </motion.div>
      </AnimatePresence>
    </Page>
  );
}

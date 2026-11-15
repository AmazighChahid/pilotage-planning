// Écran Qualité (A16 à A21) : indicateurs par famille avec M-1, M, seuil, statut, référence et commentaire ; détail de l'indicateur choisi (paramètres du seuil, aide de lecture, tâches en défaut) ; contrôles des liens de M. Demandes reçues (`aller("qualite", demande)`) : la clé d'un indicateur, ou « liens ».
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { pluriel } from "../../ecrans/communs";
import { apparition, Onglets } from "../../ui";
import { type CleIndicateur } from "../calcul";
import { useCommandesEcran, useSession } from "../etat";
import { EcranVide, Page } from "./communs";
import { ControlesLiensDeM } from "./qualite/ControlesLiens";
import { DetailIndicateur } from "./qualite/DetailIndicateur";
import { ListeIndicateurs } from "./qualite/ListeIndicateurs";
import "./qualite/qualite.css";
import { useControlesLiens, useQualite } from "./resultats";

type Onglet = "indicateurs" | "liens";

export function Qualite() {
  const { m, m1, demande } = useSession();
  const qualite = useQualite();
  const controles = useControlesLiens();
  const connue = (cle: string | null): cle is CleIndicateur => !!cle && !!qualite?.indicateurs.some((i) => i.cle === cle);
  const [onglet, setOnglet] = useState<Onglet>(demande === "liens" ? "liens" : "indicateurs");
  // Indicateur montré : celui demandé, sinon le premier hors seuil, sinon le premier.
  const [choisi, setChoisi] = useState<CleIndicateur | null>(connue(demande) ? demande : (qualite?.indicateurs.find((i) => i.statut === "alerte" || i.statut === "vigilance")?.cle ?? qualite?.indicateurs[0]?.cle ?? null));
  useEffect(() => {
    if (demande === "liens") setOnglet("liens");
    else if (connue(demande)) {
      setOnglet("indicateurs");
      setChoisi(demande);
    }
  }, [demande]);

  const horsSeuil = qualite?.indicateurs.filter((i) => i.horsSeuil) ?? [];
  useCommandesEcran(qualite ? [
    { id: "indicateurs", libelle: "Voir les indicateurs de qualité", cles: "DCMA AACE", icone: "indicateur", executer: () => setOnglet("indicateurs") },
    { id: "liens", libelle: "Contrôler les liens de M", cles: "prédécesseur successeur récapitulative", icone: "lien", executer: () => setOnglet("liens") },
    ...horsSeuil.slice(0, 6).map((i) => ({ id: `ind-${i.cle}`, libelle: `Ouvrir l'indicateur « ${i.libelle} »`, detail: "hors seuil", cles: i.reference, icone: "avertissement" as const, executer: () => { setOnglet("indicateurs"); setChoisi(i.cle); } })),
  ] : []);

  if (!m || !qualite || !controles || !choisi) return <Page titre="Qualité" essai="qualite"><EcranVide besoin="m" illustration="widgets" titre="Aucun indicateur" texte="Les indicateurs se mesurent dès qu'une version M est choisie." /></Page>;
  const indicateur = qualite.indicateurs.find((i) => i.cle === choisi)!;
  const enDefaut = controles.reduce((n, c) => n + c.taches.length, 0);
  return (
    <Page titre="Qualité" sousTitre={`${m.libelle}${m1 ? ` comparé à ${m1.libelle}` : ", sans version de comparaison"} · ${horsSeuil.length ? pluriel(horsSeuil.length, "indicateur hors seuil", "indicateurs hors seuil") : "tous les indicateurs mesurés dans leur seuil"} · score ${qualite.score.texte}`} essai="qualite" pleine>
      <div className="an-onglets">
        <Onglets libelle="Qualité" valeur={onglet} onChange={(id) => setOnglet(id as Onglet)} onglets={[
          { id: "indicateurs", libelle: "Indicateurs", icone: "indicateur", compte: horsSeuil.length || undefined },
          { id: "liens", libelle: "Contrôles des liens", icone: "lien", compte: enDefaut || undefined },
        ]} />
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={onglet} className="an-onglet ql-onglet" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai={`onglet-${onglet}`}>
          {onglet === "indicateurs" ? (
            <div className="ql-indicateurs">
              <ListeIndicateurs indicateurs={qualite.indicateurs} choisi={choisi} onChoisir={setChoisi} />
              <DetailIndicateur indicateur={indicateur} />
            </div>
          ) : <ControlesLiensDeM controles={controles} />}
        </motion.div>
      </AnimatePresence>
    </Page>
  );
}

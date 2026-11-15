// Panneau des propriétés du graphique (F18, F19, F22, F25, F28, F29, F31, F35, F36, F39) : la voie globale de l'édition, en neuf onglets ; chaque réglage modifie le document aussitôt et part dans les gabarits.
import { motion } from "motion/react";
import { useEffect, useState, type ComponentType } from "react";
import { useSession } from "../../etat";
import { apparition, Onglets, Vide, type Onglet } from "../../ui";
import { OngletAffichage, OngletFiltre, OngletLegende } from "./affichage";
import { OngletAxe } from "./axe";
import { OngletCouleurs } from "./couleurs";
import { OngletPage } from "./page";
import { OngletStructure } from "./structure";
import { OngletBarres, OngletJalons } from "./styles";

import { fondDePage } from "./controles";

export { ApercuBarre, ApercuSymbole, champsDuDocument, ChoixCouleur } from "./controles";

const ONGLETS: Onglet[] = [
  { id: "page", libelle: "Page", icone: "fichier" },
  { id: "axe", libelle: "Axe", icone: "calendrier" },
  { id: "structure", libelle: "Structure", icone: "lignes" },
  { id: "barres", libelle: "Barres", icone: "graphiqueBarres" },
  { id: "jalons", libelle: "Jalons", icone: "drapeau" },
  { id: "couleurs", libelle: "Couleurs", icone: "cellule" },
  { id: "affichage", libelle: "Affichage", icone: "oeil" },
  { id: "legende", libelle: "Légende", icone: "classement" },
  { id: "filtre", libelle: "Filtre", icone: "filtre" },
];
const CONTENUS: Record<string, ComponentType> = { page: OngletPage, axe: OngletAxe, structure: OngletStructure, barres: OngletBarres, jalons: OngletJalons, couleurs: OngletCouleurs, affichage: OngletAffichage, legende: OngletLegende, filtre: OngletFiltre };

export function Proprietes() {
  const { doc, onglet: demande } = useSession();
  const [onglet, setOnglet] = useState(demande && demande in CONTENUS ? demande : "page");
  // Un lien d'un autre panneau peut demander un onglet (le filtre d'affichage, depuis les éléments masqués).
  useEffect(() => { if (demande && demande in CONTENUS) setOnglet(demande); }, [demande]);
  if (!doc) return <Vide compact titre="Propriétés du graphique" texte="Ouvrez un document pour régler son graphique." />;
  const Contenu = CONTENUS[onglet];
  // Le filtre actif se signale par le nombre de ses conditions.
  const onglets = ONGLETS.map((o) => (o.id === "filtre" && doc.graphique.filtre ? { ...o, compte: doc.graphique.filtre.conditions.length } : o));
  return (
    <div className="pp-panneau pp" data-essai="proprietes" style={fondDePage(doc.graphique.page.fond)}>
      <div className="pp-onglets">
        <Onglets libelle="Propriétés du graphique" forme="pastille" onglets={onglets} valeur={onglet} onChange={setOnglet} />
      </div>
      <motion.div key={onglet} className="pp-corps" role="tabpanel" aria-label={ONGLETS.find((o) => o.id === onglet)?.libelle} data-essai={`onglet-${onglet}`} variants={apparition} initial="cache" animate="visible">
        <Contenu />
      </motion.div>
    </div>
  );
}

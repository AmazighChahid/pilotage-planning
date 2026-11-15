// Onglet Structure (F17, F18, F19) : disposition ; couloirs sur trois niveaux (par source, par ancêtre, par champ), tri et libellé ; ligne par champ ; tri des éléments ; hauteur de ligne ; colonnes de texte.
import { AnimatePresence, motion } from "motion/react";
import { titreDe } from "../../modele";
import type { Graphique, Regroupement } from "../../types";
import { apparition, Bascule, Bouton, BoutonIcone, Champ, ChampNombre, ListeRecherche, Segmente, transitionFerme } from "../../ui";
import { Note, optionsChamps, Rang, Section, useChamps, useGraphique } from "./controles";

const TRIS_COULOIR: { valeur: Regroupement["tri"]; libelle: string }[] = [{ valeur: "source", libelle: "Planning" }, { valeur: "croissant", libelle: "A → Z" }, { valeur: "decroissant", libelle: "Z → A" }];
// Valeur d'une liste qui veut dire « aucun champ ».
const AUCUN = "∅";

export function OngletStructure() {
  const { doc, regler } = useGraphique();
  const champs = useChamps();
  const g = doc!.graphique;
  const options = optionsChamps(champs);
  const couloir = (k: number, correctif: Partial<Regroupement>) => regler((x) => ({ couloirs: x.couloirs.map((c, i) => (i === k ? { ...c, ...correctif } : c)) }));
  const colonne = (k: number, correctif: Partial<Graphique["colonnes"][number]>, geste?: string) => regler((x) => ({ colonnes: x.colonnes.map((c, i) => (i === k ? { ...c, ...correctif } : c)) }), geste);
  const ajouterCouloir = () => regler((x) => ({ couloirs: [...x.couloirs, { champ: x.couloirs.some((c) => c.champ === "source") ? "ancetre1" : "source", tri: "source", afficherLibelle: true }] }));
  const ajouterColonne = () => regler((x) => ({ colonnes: [...x.colonnes, { champ: "nom", titre: "Nom", largeur: 160 }] }));
  return (
    <>
      <Section titre="Disposition">
        <Rang libelle="Disposition" essai="structure-disposition">
          <Segmente libelle="Disposition" taille="petit" valeur={g.disposition} options={[{ valeur: "frise", libelle: "Frise" }, { valeur: "gantt", libelle: "Gantt" }]} onChange={(disposition) => regler(() => ({ disposition }))} />
        </Rang>
        <Note>{g.disposition === "frise" ? "Plusieurs phases par ligne tant que barres et libellés ne se touchent pas." : "Une phase par ligne, colonnes de texte à gauche."}</Note>
      </Section>
      <Section titre="Couloirs" action={<Bouton taille="petit" variante="discret" icone="plus" disabled={g.couloirs.length >= 3} onClick={ajouterCouloir}>Niveau</Bouton>}>
        {g.couloirs.length === 0 && <Note>Aucun couloir : toutes les lignes se suivent.</Note>}
        <AnimatePresence initial={false}>
          {g.couloirs.map((c, k) => (
            <motion.div key={k} className="pp-carte" data-essai={`couloir-${k + 1}`} variants={apparition} initial="cache" animate="visible" exit="sortie" layout="position" transition={transitionFerme}>
              <div className="pp-carte-tete">
                <span>Niveau {k + 1}</span>
                <BoutonIcone icone="fermer" libelle={`Retirer le niveau ${k + 1}`} taille="petit" onClick={() => regler((x) => ({ couloirs: x.couloirs.filter((_, i) => i !== k) }))} />
              </div>
              <Rang libelle="Par">
                <ListeRecherche libelle={`Regroupement du niveau ${k + 1}`} libelleMasque valeur={c.champ} options={options} onChange={(champ) => couloir(k, { champ })} />
              </Rang>
              <Rang libelle="Ordre">
                <Segmente libelle={`Ordre des couloirs du niveau ${k + 1}`} taille="petit" valeur={c.tri} options={TRIS_COULOIR} onChange={(tri) => couloir(k, { tri })} />
              </Rang>
              <Bascule libelle="Libellé affiché" active={c.afficherLibelle} onChange={(afficherLibelle) => couloir(k, { afficherLibelle })} />
            </motion.div>
          ))}
        </AnimatePresence>
      </Section>
      <Section titre="Lignes">
        <Rang libelle="Ligne par" essai="structure-ligne">
          <ListeRecherche libelle="Ligne par champ" libelleMasque valeur={g.lignePar ?? AUCUN} options={[{ valeur: AUCUN, libelle: "Rangement automatique" }, ...options]} onChange={(v) => regler(() => ({ lignePar: v === AUCUN ? null : v }))} />
        </Rang>
        <Rang libelle="Tri" essai="structure-tri">
          <div className="pp-duo large">
            <ListeRecherche libelle="Trier les phases et jalons par" libelleMasque valeur={g.tri?.champ ?? AUCUN} options={[{ valeur: AUCUN, libelle: "Ordre du planning" }, ...options]} onChange={(v) => regler((x) => ({ tri: v === AUCUN ? null : { champ: v, sens: x.tri?.sens ?? "croissant" } }))} />
            {g.tri && <Segmente libelle="Sens du tri" taille="petit" valeur={g.tri.sens} options={[{ valeur: "croissant", libelle: "↑" }, { valeur: "decroissant", libelle: "↓" }]} onChange={(sens) => regler((x) => ({ tri: x.tri && { ...x.tri, sens } }))} />}
          </div>
        </Rang>
        <Rang libelle="Hauteur de ligne" essai="structure-hauteur">
          <ChampNombre libelle="Hauteur de ligne" libelleMasque valeur={g.hauteurLigne} min={10} max={80} unite="px" onChange={(n) => n !== null && regler(() => ({ hauteurLigne: n }), "structure:hauteurLigne")} />
        </Rang>
      </Section>
      <Section titre="Colonnes de texte" action={<Bouton taille="petit" variante="discret" icone="plus" disabled={g.colonnes.length >= 5} onClick={ajouterColonne}>Colonne</Bouton>}>
        {g.disposition === "frise" && <Note>Les colonnes s'affichent en disposition Gantt.</Note>}
        {g.colonnes.length === 0 && <Note>Aucune colonne : cinq au plus, à gauche des barres.</Note>}
        <AnimatePresence initial={false}>
          {g.colonnes.map((c, k) => (
            <motion.div key={k} className="pp-colonne" data-essai={`colonne-${k + 1}`} variants={apparition} initial="cache" animate="visible" exit="sortie" layout="position" transition={transitionFerme}>
              <ListeRecherche libelle={`Champ de la colonne ${k + 1}`} libelleMasque valeur={c.champ} options={options} onChange={(champ) => colonne(k, { champ, titre: c.titre === titreDe(c.champ, champs) ? titreDe(champ, champs) : c.titre })} />
              <BoutonIcone icone="fermer" libelle={`Retirer la colonne ${k + 1}`} taille="petit" onClick={() => regler((x) => ({ colonnes: x.colonnes.filter((_, i) => i !== k) }))} />
              <Champ libelle={`Titre de la colonne ${k + 1}`} libelleMasque valeur={c.titre} placeholder="Titre" onChange={(titre) => colonne(k, { titre }, `colonne:${k}:titre`)} />
              <ChampNombre libelle={`Largeur de la colonne ${k + 1}`} libelleMasque valeur={c.largeur} min={20} max={600} pas={4} unite="px" onChange={(n) => n !== null && colonne(k, { largeur: n }, `colonne:${k}:largeur`)} />
            </motion.div>
          ))}
        </AnimatePresence>
      </Section>
    </>
  );
}

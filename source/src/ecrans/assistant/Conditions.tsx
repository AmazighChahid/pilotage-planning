// Constructeur de conditions d'un filtre : champ, opérateur selon le type du champ, valeur ; toutes les conditions ou au moins une.
import { AnimatePresence, motion } from "motion/react";
import { typeDe } from "../../modele";
import type { ChampSource, Condition, Filtre, Operateur, TypeChamp, Valeur } from "../../types";
import { apparition, Bouton, BoutonIcone, Champ, ChampNombre, Liste, ListeRecherche, Segmente } from "../../ui";
import { ChampDate } from "../communs";

/** Opérateurs proposés par type de champ, avec leur libellé. */
const OPERATEURS: Record<TypeChamp, [Operateur, string][]> = {
  texte: [["egal", "est"], ["different", "n'est pas"], ["contient", "contient"], ["commence", "commence par"], ["vide", "est vide"], ["nonVide", "n'est pas vide"]],
  nombre: [["egal", "="], ["different", "≠"], ["sup", ">"], ["supEgal", "≥"], ["inf", "<"], ["infEgal", "≤"], ["vide", "est vide"], ["nonVide", "n'est pas vide"]],
  duree: [["egal", "="], ["sup", ">"], ["supEgal", "≥"], ["inf", "<"], ["infEgal", "≤"]],
  date: [["avant", "avant le"], ["apres", "après le"], ["egal", "le"], ["vide", "est vide"], ["nonVide", "n'est pas vide"]],
  indicateur: [["vrai", "oui"], ["faux", "non"]],
};
const SANS_VALEUR: Operateur[] = ["vide", "nonVide", "vrai", "faux"];

/** Valeur de départ d'une condition sur un champ de ce type. */
const valeurDepart = (type: TypeChamp): Valeur => (type === "texte" ? "" : type === "indicateur" ? null : type === "date" ? null : 0);

function Ligne({ condition, champs, onChange, onRetirer }: { condition: Condition; champs: ChampSource[]; onChange: (c: Condition) => void; onRetirer: () => void }) {
  const type = typeDe(condition.champ, champs);
  const operateurs = OPERATEURS[type];
  const valeur = Array.isArray(condition.valeur) ? condition.valeur[0] ?? null : condition.valeur;
  return (
    <motion.li layout className="as-condition" variants={apparition} initial="cache" animate="visible" exit="sortie">
      <ListeRecherche libelle="Champ" libelleMasque valeur={condition.champ} options={champs.map((c) => ({ valeur: c.id, libelle: c.titre, detail: c.id === c.titre ? undefined : c.id }))} onChange={(champ) => {
        const t = typeDe(champ, champs);
        onChange({ champ, op: OPERATEURS[t][0][0], valeur: valeurDepart(t) });
      }} />
      <Liste libelle="Opérateur" libelleMasque valeur={condition.op} options={operateurs.map(([op, libelle]) => ({ valeur: op, libelle }))} onChange={(op) => onChange({ ...condition, op })} />
      <div className="as-condition-valeur">
        {SANS_VALEUR.includes(condition.op) ? null
          : type === "texte" ? <Champ libelle="Valeur" libelleMasque valeur={String(valeur ?? "")} onChange={(v) => onChange({ ...condition, valeur: v })} placeholder="Valeur" />
          : type === "date" ? <ChampDate libelle="Date" valeur={typeof valeur === "number" ? valeur : null} onChange={(v) => onChange({ ...condition, valeur: v, relatif: false })} />
          : <ChampNombre libelle="Valeur" libelleMasque valeur={typeof valeur === "number" ? valeur : null} onChange={(v) => onChange({ ...condition, valeur: v })} unite={type === "duree" ? "j" : undefined} />}
      </div>
      <BoutonIcone icone="fermer" taille="petit" libelle="Retirer la condition" onClick={onRetirer} />
    </motion.li>
  );
}

export function Conditions({ filtre, champs, onChange }: { filtre: Filtre; champs: ChampSource[]; onChange: (f: Filtre) => void }) {
  const ajouter = () => onChange({ ...filtre, conditions: [...filtre.conditions, { champ: "nom", op: "contient", valeur: "" }] });
  return (
    <div className="as-conditions" data-essai="conditions">
      <div className="as-conditions-tete">
        <span>Retenir les tâches qui répondent à</span>
        <Segmente taille="petit" libelle="Combinaison des conditions" valeur={filtre.tous ? "tous" : "un"} options={[{ valeur: "tous", libelle: "toutes les conditions" }, { valeur: "un", libelle: "au moins une" }]} onChange={(v) => onChange({ ...filtre, tous: v === "tous" })} />
      </div>
      <ul>
        <AnimatePresence initial={false}>
          {filtre.conditions.map((c, i) => <Ligne key={i} condition={c} champs={champs} onChange={(n) => onChange({ ...filtre, conditions: filtre.conditions.map((x, j) => (j === i ? n : x)) })} onRetirer={() => onChange({ ...filtre, conditions: filtre.conditions.filter((_, j) => j !== i) })} />)}
        </AnimatePresence>
      </ul>
      <Bouton variante="discret" taille="petit" icone="plus" onClick={ajouter} data-essai="ajouter-condition">Ajouter une condition</Bouton>
    </div>
  );
}

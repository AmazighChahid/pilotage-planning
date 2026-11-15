// Constructeur de conditions (F30, F31) : toutes ou au moins une ; par condition, champ des plannings, opérateur selon son type, valeur (valeurs présentes d'un champ texte, date fixe ou relative à la date d'état). Sert aux règles, au filtre d'affichage et à la sélection de l'assistant.
import { AnimatePresence, motion } from "motion/react";
import { afficherValeur, debutJour, depuisDate, typeDe, type Fiche } from "../../modele";
import type { ChampSource, Condition, Filtre, TypeChamp, Valeur } from "../../types";
import { apparition, Bouton, BoutonIcone, Champ, ChampNombre, Liste, ListeRecherche, Segmente, transitionFerme } from "../../ui";
import { ChampDate, optionsChamps } from "../proprietes/controles";
import { ajuster, conditionNeuve, operateursPour, optionDe, valeursPresentes } from "./operateurs";
import "./regles.css";

export interface ProprietesConstructeurFiltre {
  /** Filtre édité. */
  filtre: Filtre;
  /** Rend le filtre changé. `geste` n'est donné que pendant une saisie au clavier (une clé par champ saisi) : le passer à `actions.modifier` pour qu'une saisie ne fasse qu'un pas d'annulation. */
  onChange: (filtre: Filtre, geste?: string) => void;
  /** Champs proposés, dans l'ordre : `champsDisponibles(champs des plannings)`, ou `champsDuDocument(doc)` de `panneaux/proprietes/controles`. */
  champs: ChampSource[];
  /** Fiches où lire les valeurs présentes d'un champ texte : `vue.items.map((i) => i.champs)`, ou les `fiche(tache, contexte)` des tâches d'un planning (modele). */
  fiches: Fiche[];
  /** Phrase affichée sans condition ; par défaut « Aucune condition : tous les éléments répondent. ». */
  vide?: string;
  /** Champ d'une condition neuve ; « nom » par défaut. */
  champNeuf?: string;
}

/** Constructeur de conditions, sans état propre : le filtre vient des propriétés et repart par `onChange`. */
export function ConstructeurFiltre({ filtre, onChange, champs, fiches, vide = "Aucune condition : toutes les phases et tous les jalons répondent.", champNeuf = "nom" }: ProprietesConstructeurFiltre) {
  const changer = (i: number, condition: Condition, geste?: string) => onChange({ ...filtre, conditions: filtre.conditions.map((c, k) => (k === i ? condition : c)) }, geste);
  const retirer = (i: number) => onChange({ ...filtre, conditions: filtre.conditions.filter((_, k) => k !== i) });
  const ajouter = () => onChange({ ...filtre, conditions: [...filtre.conditions, conditionNeuve(champNeuf, champs)] });
  return (
    <div className="cf">
      {filtre.conditions.length > 1 && (
        <div className="cf-tous">
          <span>Répondre à</span>
          <Segmente libelle="Conditions à remplir" taille="petit" valeur={filtre.tous ? "tous" : "une"} onChange={(v) => onChange({ ...filtre, tous: v === "tous" })} options={[{ valeur: "tous", libelle: "toutes" }, { valeur: "une", libelle: "au moins une" }]} />
        </div>
      )}
      {filtre.conditions.length === 0 && <p className="cf-vide">{vide}</p>}
      <AnimatePresence initial={false}>
        {filtre.conditions.map((c, i) => (
          <motion.div key={i} className="cf-condition" data-essai={`condition-${i}`} variants={apparition} initial="cache" animate="visible" exit="sortie" layout="position" transition={transitionFerme}>
            <LigneCondition condition={c} lien={i === 0 ? "Si" : filtre.tous ? "et" : "ou"} champs={champs} fiches={fiches} onChange={(condition, geste) => changer(i, condition, geste && `${geste}:${i}`)} onRetirer={() => retirer(i)} />
          </motion.div>
        ))}
      </AnimatePresence>
      <Bouton taille="petit" variante="discret" icone="plus" className="cf-ajouter" data-essai="ajouter-condition" onClick={ajouter}>Ajouter une condition</Bouton>
    </div>
  );
}

/** Une condition : lien (si, et, ou), champ, opérateur, valeur. */
function LigneCondition({ condition, lien, champs, fiches, onChange, onRetirer }: { condition: Condition; lien: string; champs: ChampSource[]; fiches: Fiche[]; onChange: (c: Condition, geste?: string) => void; onRetirer: () => void }) {
  const type = typeDe(condition.champ, champs);
  const option = optionDe(type, condition.op);
  return (
    <>
      <div className="cf-ligne">
        <span className="cf-lien">{lien}</span>
        <div className="cf-champ" data-essai="champ">
          <ListeRecherche libelle="Champ" libelleMasque valeur={condition.champ} options={optionsChamps(champs)} onChange={(champ) => onChange(typeDe(champ, champs) === type ? { ...condition, champ } : conditionNeuve(champ, champs))} />
        </div>
        <BoutonIcone icone="fermer" libelle="Retirer la condition" taille="petit" onClick={onRetirer} />
      </div>
      <div className={`cf-ligne cf-suite${option.attend === "une" ? "" : " seule"}`}>
        <div className="cf-op" data-essai="operateur">
          <Liste libelle="Opérateur" libelleMasque valeur={condition.op} options={operateursPour(type).map((o) => ({ valeur: o.op, libelle: o.libelle }))} onChange={(op) => onChange(ajuster({ ...condition, op }, type))} />
        </div>
        {option.attend === "une" && type !== "date" && <ValeurUne condition={condition} type={type} fiches={fiches} onChange={onChange} />}
      </div>
      {option.attend === "une" && type === "date" && <ValeurDate condition={condition} onChange={onChange} />}
      {option.attend === "liste" && <ValeursListe condition={condition} type={type} fiches={fiches} onChange={onChange} />}
    </>
  );
}

/** Valeur unique d'un texte, d'un nombre ou d'une durée. */
function ValeurUne({ condition, type, fiches, onChange }: { condition: Condition; type: TypeChamp; fiches: Fiche[]; onChange: (c: Condition, geste?: string) => void }) {
  const v = condition.valeur as Valeur;
  if (type === "nombre" || type === "duree") {
    return (
      <div className="cf-valeur" data-essai="valeur">
        <ChampNombre libelle="Valeur" libelleMasque valeur={typeof v === "number" ? v : null} decimales={typeof v === "number" && !Number.isInteger(v) ? 2 : 0} unite={type === "duree" ? "j" : condition.champ === "avancement" ? "%" : undefined} onChange={(n) => onChange({ ...condition, valeur: n ?? 0 }, "valeur")} />
      </div>
    );
  }
  // Est, n'est pas : une des valeurs présentes ; contient, commence par : un texte libre.
  if (condition.op === "egal" || condition.op === "different") {
    const presentes = valeursPresentes(fiches, condition.champ).map(String);
    const liste = v !== null && v !== "" && !presentes.includes(String(v)) ? [String(v), ...presentes] : presentes;
    return (
      <div className="cf-valeur" data-essai="valeur">
        <ListeRecherche libelle="Valeur" libelleMasque valeur={v === null || v === "" ? null : String(v)} placeholder={liste.length ? "Choisir une valeur" : "Aucune valeur"} vide="Aucune valeur" options={liste.map((x) => ({ valeur: x, libelle: x }))} onChange={(x) => onChange({ ...condition, valeur: x })} />
      </div>
    );
  }
  return (
    <div className="cf-valeur" data-essai="valeur">
      <Champ libelle="Valeur" libelleMasque valeur={v === null ? "" : String(v)} placeholder="Texte" onChange={(texte) => onChange({ ...condition, valeur: texte }, "valeur")} />
    </div>
  );
}

/** Valeur d'une date : un jour fixe, ou un écart en jours à la date d'état. */
function ValeurDate({ condition, onChange }: { condition: Condition; onChange: (c: Condition, geste?: string) => void }) {
  const v = typeof condition.valeur === "number" ? condition.valeur : null;
  const relatif = condition.relatif === true;
  return (
    <div className="cf-ligne cf-suite" data-essai="valeur">
      <Segmente libelle="Sorte de date" taille="petit" valeur={relatif ? "etat" : "fixe"} onChange={(sorte) => onChange(sorte === "etat" ? { champ: condition.champ, op: condition.op, valeur: 0, relatif: true } : { champ: condition.champ, op: condition.op, valeur: debutJour(depuisDate(new Date())) })} options={[{ valeur: "etat", libelle: "État ±" }, { valeur: "fixe", libelle: "Date" }]} />
      <div className="cf-valeur">
        {relatif ? <ChampNombre libelle="Jours depuis la date d'état" libelleMasque valeur={v} min={-3650} max={3650} unite="j" onChange={(n) => onChange({ ...condition, valeur: n ?? 0 }, "valeur")} /> : <ChampDate libelle="Date" valeur={v} onChange={(d) => onChange({ ...condition, valeur: d })} />}
      </div>
    </div>
  );
}

/** Valeurs cochées parmi celles présentes (« est parmi »). */
function ValeursListe({ condition, type, fiches, onChange }: { condition: Condition; type: TypeChamp; fiches: Fiche[]; onChange: (c: Condition) => void }) {
  const choisies = Array.isArray(condition.valeur) ? condition.valeur.map(String) : [];
  const presentes = valeursPresentes(fiches, condition.champ);
  const basculer = (x: string) => onChange({ ...condition, valeur: choisies.includes(x) ? choisies.filter((c) => c !== x) : [...choisies, x] });
  return (
    <div className="cf-puces" role="group" aria-label="Valeurs retenues" data-essai="valeur">
      {presentes.length === 0 && <span className="cf-vide">Aucune valeur dans les plannings</span>}
      {presentes.map((x) => (
        <button key={String(x)} type="button" className="cf-puce" aria-pressed={choisies.includes(String(x))} onClick={() => basculer(String(x))}>{afficherValeur(x, type)}</button>
      ))}
    </div>
  );
}

// Choix d'une tâche d'un planning par son n° unique ou son nom (A28) : la saisie propose les tâches qui répondent (n° exact d'abord, puis n° qui commence par la saisie, puis nom), avec leur fin ; ↑ ↓ pour parcourir, Entrée pour choisir, Échap pour fermer. Rapide sur 15 000 tâches : trente propositions au plus.
//
//   <ChoixTache planning={m.planning} libelle="Cible" onChoix={(cle) => choisir(cle)} essai="choix-cible" />
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, type KeyboardEvent } from "react";
import { datePlanning } from "../../../ecrans/communs";
import type { PlanningLu, TacheLue } from "../../../types";
import { Champ, Icone, naissance } from "../../../ui";
import { aplatir } from "../communs/logiqueGrille";

const MAXIMUM = 30;

export interface ProprietesChoixTache {
  planning: PlanningLu;
  libelle: string;
  onChoix: (cle: string) => void;
  placeholder?: string;
  /** Clés à ne pas proposer (déjà choisies). */
  exclues?: string[];
  essai?: string;
}

/** Tâches qui répondent à la saisie, par pertinence. */
export function chercherTaches(taches: TacheLue[], saisie: string, exclues: string[] = []): TacheLue[] {
  const cherche = aplatir(saisie.trim());
  if (!cherche) return [];
  const rang = (t: TacheLue): number => {
    const cle = aplatir(t.cle);
    const nom = aplatir(t.nom);
    return cle === cherche ? 0 : cle.startsWith(cherche) ? 1 : nom.startsWith(cherche) ? 2 : nom.includes(cherche) ? 3 : 9;
  };
  const retenues: { t: TacheLue; r: number }[] = [];
  for (const t of taches) {
    const r = rang(t);
    if (r < 9 && !exclues.includes(t.cle)) retenues.push({ t, r });
  }
  return retenues.sort((a, b) => a.r - b.r || a.t.rang - b.t.rang).slice(0, MAXIMUM).map((x) => x.t);
}

export function ChoixTache({ planning, libelle, onChoix, placeholder = "N° unique ou nom de l'activité…", exclues, essai }: ProprietesChoixTache) {
  const [saisie, setSaisie] = useState("");
  const [active, setActive] = useState(0);
  const [ouverte, setOuverte] = useState(false);
  const proposees = useMemo(() => chercherTaches(planning.taches, saisie, exclues), [planning, saisie, exclues]);
  const choisir = (t: TacheLue) => {
    onChoix(t.cle);
    setSaisie("");
    setOuverte(false);
  };
  const toucher = (evenement: KeyboardEvent<HTMLElement>) => {
    const gestes: Record<string, () => void> = {
      ArrowDown: () => setActive((a) => Math.min(proposees.length - 1, a + 1)),
      ArrowUp: () => setActive((a) => Math.max(0, a - 1)),
      Enter: () => { if (proposees[active]) choisir(proposees[active]); },
      Escape: () => { setOuverte(false); setSaisie(""); },
    };
    const geste = gestes[evenement.key];
    if (!geste) return;
    evenement.preventDefault();
    evenement.stopPropagation();
    geste();
  };
  const montree = ouverte && saisie.trim() !== "";
  return (
    <div className="ch-choix" data-essai={essai}>
      <Champ libelle={libelle} libelleMasque type="recherche" icone="recherche" placeholder={placeholder} valeur={saisie} onChange={(v) => { setSaisie(v); setActive(0); setOuverte(true); }} onKeyDown={toucher} onBlur={() => setTimeout(() => setOuverte(false), 150)} />
      <AnimatePresence>
        {montree && (
          <motion.ul className="ch-choix-liste" role="listbox" aria-label={libelle} variants={naissance} initial="cache" animate="visible" exit="sortie" data-essai={essai && `${essai}-liste`}>
            {proposees.map((t, i) => (
              <li key={t.cle} role="option" aria-selected={i === active} className={i === active ? "active" : undefined} onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); choisir(t); }} data-essai="choix-tache-option" data-cle={t.cle}>
                <span className="ch-choix-cle chiffres">{t.cle}</span>
                <span className="ch-choix-nom">{t.recap && <Icone nom="lignes" taille={12} />}{t.nom}</span>
                <span className="ch-choix-fin chiffres">{datePlanning(t.fin)}</span>
              </li>
            ))}
            {proposees.length === 0 && <li className="ch-choix-aucune">Aucune activité pour « {saisie} »</li>}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

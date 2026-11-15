// Vues de l'étude sur toutes ses séances : Pareto des causes avec la jauge (A59), suivi des taux d'une séance à l'autre (A61), liste des causes modifiable (ajouter, renommer, retirer, liste par défaut).
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { datePlanning, pluriel } from "../../../ecrans/communs";
import { formater } from "../../../modele";
import { apparition, Bouton, BoutonIcone, Champ, ChampNombre, formaterNombre, Pastille, useDire, Vide } from "../../../ui";
import { pareto, suiviTaux, valeur } from "../../calcul";
import { useActions, useSession } from "../../etat";
import { ajouterCause, modifierCause, modifierJauge, rendreCausesParDefaut, retirerCause, usagesCause } from "../../modele";
import type { Cause } from "../../types";
import { Barres, Courbe, PoigneeColonne } from "../communs";
import { libelleCause } from "./textes";

const texteErreur = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function ParetoEtSuivi() {
  const { etude } = useSession();
  const actions = useActions();
  const nombre = etude ? valeur(etude.parametres, "2mla.seances") : 10;
  const p = useMemo(() => (etude ? pareto(etude.seances, etude.jauge, nombre) : null), [etude?.seances, etude?.jauge, nombre]);
  const suivi = useMemo(() => (etude ? suiviTaux(etude.seances) : []), [etude?.seances]);
  if (!etude || !p) return null;
  const libelleSeance = (date: number) => formater(date, "JJ/MM/AA");
  return (
    <div className="dm-suivi" data-essai="pareto">
      <section className="an-bloc">
        <header className="an-bloc-tete">
          <h2>Pareto des causes</h2>
          <span>{pluriel(p.seances.length, "séance")} les plus récentes cumulées ({nombre} au plus, réglable dans les paramètres) · {pluriel(p.total, "occurrence")}</span>
          <div className="dm-jauge" data-essai="jauge"><ChampNombre libelle="Jauge" valeur={etude.jauge} min={1} unite="occ." onChange={(v) => { if (v !== null && v >= 1) actions.modifier((e) => modifierJauge(e, v), "jauge"); }} /></div>
        </header>
        {p.causes.length ? (
          <>
            <Barres libelle="Occurrences des causes sur les séances" categories={p.causes.map((c) => libelleCause(c.cause, etude.causes))} series={[{ nom: "Occurrences", valeurs: p.causes.map((c) => c.occurrence), couleur: 1 }]} seuil={{ valeur: p.jauge, libelle: `Jauge ${p.jauge}` }} hauteur={260} essai="barres-pareto" />
            <div className="dm-tableau">
              <table>
                <thead><tr><th scope="col">Cause<PoigneeColonne /></th>{p.seances.map((s) => <th key={s.id} scope="col" className="chiffres">{libelleSeance(s.date)}<PoigneeColonne /></th>)}<th scope="col">Total<PoigneeColonne /></th><th scope="col">Cumul<PoigneeColonne /></th><th scope="col">Jauge<PoigneeColonne /></th></tr></thead>
                <tbody>
                  {p.causes.map((c) => (
                    <tr key={c.cause} className={c.depasse ? "depasse" : undefined}>
                      <th scope="row">{libelleCause(c.cause, etude.causes)}</th>
                      {c.parSeance.map((n, i) => <td key={i} className="chiffres">{n || ""}</td>)}
                      <td className="chiffres"><b>{c.occurrence}</b></td>
                      <td className="chiffres">{formaterNombre(c.cumul * 100, { unite: "%" })}</td>
                      <td>{c.depasse ? <Pastille ton="defavorable">Dépasse : signaux faibles à analyser</Pastille> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : <Vide compact illustration="tableau" titre="Aucune cause donnée" texte="Le Pareto cumule les causes des « non » de chaque séance." />}
      </section>
      <section className="an-bloc">
        <header className="an-bloc-tete"><h2>Suivi des taux</h2><span>une valeur par séance, dans l'ordre des réunions</span></header>
        {suivi.length ? (
          <Courbe libelle="Taux d'adhérence et de robustesse par séance" categories={suivi.map((s) => datePlanning(s.date))} series={[{ nom: "Adhérence", valeurs: suivi.map((s) => (s.adherence.taux === null ? null : Math.round(s.adherence.taux * 1000) / 10)), couleur: 1 }, { nom: "Robustesse", valeurs: suivi.map((s) => (s.robustesse.taux === null ? null : Math.round(s.robustesse.taux * 1000) / 10)), couleur: 2 }]} unite="%" min={0} max={100} decimales={1} hauteur={240} essai="courbe-suivi" />
        ) : <Vide compact illustration="tableau" titre="Aucune séance" />}
      </section>
    </div>
  );
}

/** Une cause de la liste, modifiable sur place : code et description validés en quittant le champ. */
function LigneCause({ cause, usages, onModifier, onRetirer }: { cause: Cause; usages: number; onModifier: (c: Cause) => string | null; onRetirer: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const valider = () => {
    if (code === null && description === null) return;
    const refus = onModifier({ code: code ?? cause.code, description: description ?? cause.description });
    setErreur(refus);
    if (!refus) {
      setCode(null);
      setDescription(null);
    }
  };
  return (
    <motion.li layout variants={apparition} initial="cache" animate="visible" exit="sortie" className="dm-cause-ligne" data-essai="cause" data-code={cause.code}>
      <Champ libelle="Code" libelleMasque valeur={code ?? cause.code} onChange={setCode} onBlur={valider} onKeyDown={(e) => { if (e.key === "Enter") valider(); }} erreur={erreur} />
      <Champ libelle="Description" libelleMasque placeholder="Description" valeur={description ?? cause.description} onChange={setDescription} onBlur={valider} onKeyDown={(e) => { if (e.key === "Enter") valider(); }} />
      <span className="dm-usages chiffres">{usages ? pluriel(usages, "ligne") : ""}</span>
      <BoutonIcone icone="supprimer" taille="petit" libelle={`Retirer « ${cause.code} »`} onClick={onRetirer} data-essai="retirer-cause" />
    </motion.li>
  );
}

export function Causes() {
  const { etude } = useSession();
  const actions = useActions();
  const dire = useDire();
  const [nouvelle, setNouvelle] = useState({ code: "", description: "" });
  const [erreur, setErreur] = useState<string | null>(null);
  if (!etude) return null;
  const essayer = (maj: Parameters<typeof actions.modifier>[0]): string | null => {
    try {
      maj(etude);
      actions.modifier(maj);
      return null;
    } catch (e) {
      return texteErreur(e);
    }
  };
  const ajouter = () => {
    const refus = essayer((e) => ajouterCause(e, nouvelle));
    setErreur(refus);
    if (!refus) {
      dire(`Cause « ${nouvelle.code.trim()} » ajoutée.`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
      setNouvelle({ code: "", description: "" });
    }
  };
  const retirer = (c: Cause) => {
    const usages = usagesCause(etude, c.code);
    actions.modifier((e) => retirerCause(e, c.code));
    dire(`Cause « ${c.code} » retirée de la liste${usages ? ` ; ${pluriel(usages, "ligne la garde", "lignes la gardent")}` : ""}.`, { ton: "info", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  return (
    <div className="dm-causes" data-essai="causes">
      <section className="an-bloc">
        <header className="an-bloc-tete">
          <h2>Causes de retard</h2>
          <span>{pluriel(etude.causes.length, "cause")} · un code renommé suit dans toutes les séances ; une cause retirée reste sur les lignes qui la portent</span>
          <Bouton variante="discret" taille="petit" icone="actualiser" onClick={() => { actions.modifier(rendreCausesParDefaut); dire("Liste des causes par défaut rétablie.", { ton: "info", action: { libelle: "Annuler", executer: actions.annuler } }); }}>Liste par défaut</Bouton>
        </header>
        <ul className="dm-causes-liste">
          <AnimatePresence initial={false}>
            {etude.causes.map((c) => <LigneCause key={c.code} cause={c} usages={usagesCause(etude, c.code)} onModifier={(cause) => essayer((e) => modifierCause(e, c.code, cause))} onRetirer={() => retirer(c)} />)}
          </AnimatePresence>
        </ul>
        <div className="dm-cause-ligne nouvelle">
          <Champ libelle="Code de la nouvelle cause" libelleMasque placeholder="Nouvelle cause" valeur={nouvelle.code} onChange={(code) => setNouvelle((n) => ({ ...n, code }))} onKeyDown={(e) => { if (e.key === "Enter") ajouter(); }} erreur={erreur} />
          <Champ libelle="Description de la nouvelle cause" libelleMasque placeholder="Description" valeur={nouvelle.description} onChange={(description) => setNouvelle((n) => ({ ...n, description }))} onKeyDown={(e) => { if (e.key === "Enter") ajouter(); }} />
          <span />
          <Bouton variante="secondaire" taille="petit" icone="plus" disabled={!nouvelle.code.trim()} onClick={ajouter} data-essai="ajouter-cause">Ajouter</Bouton>
        </div>
      </section>
    </div>
  );
}

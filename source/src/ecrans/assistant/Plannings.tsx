// Étape « Plannings » de l'assistant : fichiers reçus, format reconnu, tâches, avertissements, nom de la source ; pour un tableau, correspondance des colonnes avec l'aperçu des premières lignes.
import { AnimatePresence, motion } from "motion/react";
import { useRef, type ReactNode } from "react";
import { depuisFichier, EXTENSIONS_PLANNING, type Recu } from "../../fichiers";
import { devinerCorrespondance } from "../../lecture";
import type { CorrespondanceTableau, PlanningLu } from "../../types";
import { Bascule, Bouton, BoutonIcone, Champ, Erreur, Icone, Liste, Pastille, Squelette, apparition, type OptionListe } from "../../ui";
import { datePlanning, FORMATS, pluriel } from "../communs";
import { ROLES, type EntreePlanning } from "./lecture";

const AUCUNE = "\u0000aucune";

/** Formats lus, pour l'encart de l'étape. */
const FORMATS_LUS: [string, string, string][] = [
  [".mpp", "MS Project", "Project 2010 à 365"],
  [".xml", "XML MS Project", "Enregistré depuis Project"],
  [".xer", "Primavera P6", "Export XER"],
  [".xlsx", "Excel", "Colonnes à vérifier"],
  [".csv", "CSV", "Séparateur deviné"],
];

/** Chiffres d'un planning lu, en une ligne. */
function Chiffres({ planning }: { planning: PlanningLu }) {
  const recap = planning.taches.filter((t) => t.recap).length;
  const jalons = planning.taches.filter((t) => t.jalon).length;
  return (
    <p className="as-chiffres">
      <span><b className="chiffres">{planning.taches.length}</b> tâches</span>
      <span><b className="chiffres">{recap}</b> récapitulatives</span>
      <span><b className="chiffres">{jalons}</b> jalons</span>
      <span>état au <b>{datePlanning(planning.dateEtat)}</b></span>
      <span>du {datePlanning(planning.debut)} au {datePlanning(planning.fin)}</span>
    </p>
  );
}

/** Correspondance des colonnes d'un tableau : feuille, rôle de chaque colonne, aperçu des premières lignes avec les colonnes retenues marquées. */
function Correspondance({ entree, onChange }: { entree: EntreePlanning; onChange: (correspondance: CorrespondanceTableau) => void }) {
  const corr = entree.correspondance;
  const feuilles = entree.tableau?.feuilles ?? [];
  const feuille = feuilles.find((f) => f.nom === corr?.feuille) ?? feuilles.find((f) => f.entetes.length);
  if (!corr || !feuille) return null;
  const colonnes: OptionListe<string>[] = [{ valeur: AUCUNE, libelle: "Aucune" }, ...feuille.entetes.map((e) => ({ valeur: e, libelle: e }))];
  const roleDe = new Map(ROLES.flatMap((r) => (corr[r.cle] ? [[corr[r.cle] as string, r.libelle] as const] : [])));
  return (
    <div className="as-corr" data-essai="correspondance">
      <div className="as-corr-tete">
        <h4>Correspondance des colonnes</h4>
        <span className="as-note">Proposée d'après les titres ; corrigez un rôle, la lecture se refait aussitôt.</span>
        {feuilles.length > 1 && (
          <div className="as-corr-feuille">
            <Liste libelle="Feuille" valeur={feuille.nom} options={feuilles.map((f) => ({ valeur: f.nom, libelle: f.nom, detail: pluriel(f.lignes, "ligne"), desactive: !f.entetes.length }))} onChange={(nom) => onChange(devinerCorrespondance(feuilles.find((f) => f.nom === nom)?.entetes ?? [], nom))} />
          </div>
        )}
      </div>
      <div className="as-corr-roles">
        {ROLES.map((r) => (
          <Liste key={r.cle} libelle={r.requis ? `${r.libelle} *` : r.libelle} valeur={corr[r.cle] ?? AUCUNE} options={r.cle === "cle" ? colonnes.map((c) => (c.valeur === AUCUNE ? { ...c, libelle: "N° de ligne" } : c)) : colonnes} onChange={(v) => onChange({ ...corr, [r.cle]: v === AUCUNE ? null : v })} />
        ))}
        <div className="as-corr-bascule">
          <Bascule active={corr.avancementSur1} onChange={(avancementSur1) => onChange({ ...corr, avancementSur1 })} libelle="Avancement entre 0 et 1" aide="Les valeurs sont multipliées par 100." desactive={!corr.avancement} />
        </div>
      </div>
      <div className="as-table-defile">
        <table className="as-table">
          <thead>
            <tr>
              {feuille.entetes.map((e) => (
                <th key={e} className={roleDe.has(e) ? "retenue" : undefined}>
                  <span>{e}</span>
                  {roleDe.has(e) && <small>{roleDe.get(e)}</small>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {feuille.apercu.map((ligne, i) => (
              <tr key={i}>{feuille.entetes.map((e, j) => <td key={e} className={roleDe.has(e) ? "retenue" : undefined}>{ligne[j] ?? ""}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="as-note">{feuille.apercu.length < feuille.lignes ? `${pluriel(feuille.apercu.length, "première ligne", "premières lignes")} sur ${pluriel(feuille.lignes, "ligne")}` : pluriel(feuille.lignes, "ligne")} · feuille « {feuille.nom} »</p>
    </div>
  );
}

/** Carte d'un planning reçu, à chaque état de sa lecture ; `children` : ce que l'appelant ajoute sous elle (sélection proposée). */
export function CartePlanning({ entree, onSource, onCorrespondance, onRetirer, children }: { entree: EntreePlanning; onSource: (nom: string) => void; onCorrespondance: (c: CorrespondanceTableau) => void; onRetirer: () => void; children?: ReactNode }) {
  const p = entree.planning;
  return (
    <motion.li layout className={`as-carte ${entree.etat}`} variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="planning-recu" data-etat={entree.etat}>
      <div className="as-carte-tete">
        <span className="as-carte-icone">{entree.etat === "lecture" ? <span className="rond" /> : <Icone nom={entree.tableau ? "classeur" : "fichier"} taille={18} />}</span>
        <div className="as-carte-nom">
          <b title={entree.nom}>{entree.nom}</b>
          {entree.etat === "lecture" && <small>Lecture en cours…</small>}
          {p && <small>{FORMATS[p.format]}{p.titre && p.titre !== entree.source ? ` · projet «\u00a0${p.titre}\u00a0»` : ""}</small>}
        </div>
        {p && <Pastille ton="favorable" icone="coche">Lu</Pastille>}
        {entree.etat === "refuse" && <Pastille ton="defavorable" icone="erreur">Refusé</Pastille>}
        <BoutonIcone icone="fermer" taille="petit" libelle={`Retirer «\u00a0${entree.nom}\u00a0»`} onClick={onRetirer} />
      </div>
      {entree.etat === "lecture" && <Squelette lignes={2} />}
      {entree.etat === "refuse" && <Erreur titre="Lecture refusée" message={entree.erreur ?? ""} action={{ libelle: "Retirer ce fichier", executer: onRetirer }} />}
      {p && (
        <div className="as-carte-corps">
          <div className="as-carte-source">
            <Champ libelle="Nom du sous-projet" valeur={entree.source} onChange={onSource} aide="Nom du sous-projet sur la page." />
          </div>
          <Chiffres planning={p} />
        </div>
      )}
      {p && p.avertissements.length > 0 && (
        <details className="as-avertissements">
          <summary><Icone nom="avertissement" taille={14} />{pluriel(p.avertissements.length, "avertissement")} de lecture</summary>
          <ul>{p.avertissements.map((a, i) => <li key={i}>{a}</li>)}</ul>
        </details>
      )}
      {entree.tableau && entree.etat !== "lecture" && <Correspondance entree={entree} onChange={onCorrespondance} />}
      {entree.etat === "lu" && children}
    </motion.li>
  );
}

export function EtapePlannings({ entrees, onAjouter, onSource, onCorrespondance, onRetirer }: { entrees: EntreePlanning[]; onAjouter: (recus: Recu[]) => void; onSource: (id: string, nom: string) => void; onCorrespondance: (id: string, c: CorrespondanceTableau) => void; onRetirer: (id: string) => void }) {
  const champ = useRef<HTMLInputElement>(null);
  return (
    <div className="as-plannings">
      <div className="as-plannings-liste">
        <header className="as-etape-tete">
          <h2>Plannings du document</h2>
          <p>Un sous-projet par planning. Le format se reconnaît seul ; un tableau Excel ou CSV demande de vérifier ses colonnes.</p>
        </header>
        {entrees.length === 0 && (
          <button type="button" className="as-depot-vide" onClick={() => champ.current?.click()}>
            <Icone nom="televerser" taille={28} />
            <b>Déposez un ou plusieurs plannings</b>
            <span>.mpp, .xml, .xer, .xlsx ou .csv — ou cliquez pour les choisir</span>
          </button>
        )}
        <ul className="as-cartes">
          <AnimatePresence initial={false}>
            {entrees.map((e) => <CartePlanning key={e.id} entree={e} onSource={(nom) => onSource(e.id, nom)} onCorrespondance={(c) => onCorrespondance(e.id, c)} onRetirer={() => onRetirer(e.id)} />)}
          </AnimatePresence>
        </ul>
        {entrees.length > 0 && <Bouton variante="discret" icone="plus" onClick={() => champ.current?.click()} data-essai="ajouter-plannings">Ajouter des plannings…</Bouton>}
        <input ref={champ} type="file" multiple accept={EXTENSIONS_PLANNING.join(",")} hidden data-essai="champ-assistant" onChange={(evenement) => {
          const fichiers = [...(evenement.target.files ?? [])];
          evenement.target.value = "";
          if (fichiers.length) onAjouter(fichiers.map(depuisFichier));
        }} />
      </div>
      <aside className="as-aside">
        <h3>Formats lus</h3>
        <ul className="as-formats">
          {FORMATS_LUS.map(([extension, libelle, note]) => (
            <li key={extension}><code>{extension}</code><span><b>{libelle}</b><small>{note}</small></span></li>
          ))}
        </ul>
        <h3>Bon à savoir</h3>
        <ul className="as-astuces">
          <li><Icone nom="cle" taille={14} />Chaque tâche se retrouve d'une mise à jour à l'autre par son N° unique (MS Project) ou son code d'activité (P6).</li>
          <li><Icone nom="versions" taille={14} />Un planning par sous-projet : le master les réunit sur une page, l'un sous l'autre.</li>
          <li><Icone nom="cadenas" taille={14} />Les fichiers sont lus dans le navigateur ; ils ne quittent pas le poste.</li>
        </ul>
      </aside>
    </div>
  );
}

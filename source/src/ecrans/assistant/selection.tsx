// Sélection des tâches d'un planning, partagée par l'assistant et la fenêtre des plannings du document : les cinq modes et leurs réglages, le repli sur « toutes les tâches » quand le mode n'en retient aucune, le tableau des tâches retenues par sous-projet.
import { motion } from "motion/react";
import { champsDisponibles, retenues } from "../../modele";
import type { ChampSource, Instant, PlanningFige, Selection, TacheLue } from "../../types";
import { Bascule, Bouton, ChampNombre, Icone, Liste, Segmente } from "../../ui";
import { Conditions } from "./Conditions";

export const MODES: { valeur: Selection["mode"]; libelle: string; texte: string }[] = [
  { valeur: "toutes", libelle: "Toutes", texte: "Toutes les tâches du planning deviennent des phases et des jalons." },
  { valeur: "niveau", libelle: "Niveau", texte: "Les récapitulatives d'un niveau du plan, par exemple les phases de premier niveau." },
  { valeur: "indicateur", libelle: "Indicateur", texte: "Les tâches dont un champ indicateur vaut « oui » dans le planning." },
  { valeur: "filtre", libelle: "Filtre", texte: "Les tâches qui répondent à des conditions sur leurs champs." },
  { valeur: "manuelle", libelle: "Manuelle", texte: "Aucune phase créée d'office : vous rattachez les tâches dans le panneau de rattachement." },
];

/** Nom d'un mode, pour les phrases (« Niveau »). */
export const nomMode = (mode: Selection["mode"]): string => MODES.find((m) => m.valeur === mode)!.libelle;

/** Sélection appliquée à un planning : celle demandée ; si elle ne retient aucune tâche (hors mode manuel) et que le repli n'est pas refusé, toutes les tâches. */
export function selectionPour(planning: PlanningFige, demandee: Selection, source: string, date: Instant | null, refus: boolean): { selection: Selection; repli: boolean; vide: boolean; gardees: TacheLue[] } {
  const gardees = retenues(planning, demandee, source, date);
  const vide = gardees.length === 0 && demandee.mode !== "manuelle" && planning.taches.length > 0;
  if (!vide || refus) return { selection: demandee, repli: false, vide, gardees };
  const toutes: Selection = { ...demandee, mode: "toutes" };
  return { selection: toutes, repli: true, vide, gardees: retenues(planning, toutes, source, date) };
}

/** Réglage d'une sélection : mode, puis le niveau, le champ indicateur ou les conditions du filtre ; jalons retenus ou non. */
export function ChoixSelection({ selection, onSelection, champs }: { selection: Selection; onSelection: (s: Selection) => void; champs: ChampSource[] }) {
  // Champs propres aux plannings (colonnes, indicateurs de MS Project) d'abord : ce sont eux qu'on choisit, pas « Jalon » ou « Récapitulative ».
  const fixes = new Set(champsDisponibles([]).map((c) => c.id));
  const indicateurs = champs.filter((c) => c.type === "indicateur" || c.type === "texte").sort((a, b) => Number(fixes.has(a.id)) - Number(fixes.has(b.id)));
  const mode = MODES.find((m) => m.valeur === selection.mode)!;
  return (
    <div className="as-choix-selection">
      <Segmente libelle="Mode de sélection" valeur={selection.mode} options={MODES.map((m) => ({ valeur: m.valeur, libelle: m.libelle }))} onChange={(m) => onSelection({ ...selection, mode: m, niveau: selection.niveau ?? 1, champ: selection.champ ?? indicateurs.find((c) => c.type === "indicateur")?.id ?? null, filtre: selection.filtre ?? { tous: true, conditions: [{ champ: "nom", op: "contient", valeur: "" }] } })} />
      <motion.p key={mode.valeur} className="as-note" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{mode.texte}</motion.p>
      {selection.mode === "niveau" && (
        <div className="as-etroit"><ChampNombre libelle="Niveau du plan" valeur={selection.niveau} min={1} max={9} onChange={(niveau) => onSelection({ ...selection, niveau })} aide="1 : les phases de premier niveau." /></div>
      )}
      {selection.mode === "indicateur" && (
        <div className="as-etroit"><Liste libelle="Champ indicateur" valeur={selection.champ} options={indicateurs.map((c) => ({ valeur: c.id, libelle: c.titre, detail: c.type === "texte" ? "texte : vaut « oui »" : undefined }))} onChange={(champ) => onSelection({ ...selection, champ })} placeholder="Choisir un champ" /></div>
      )}
      {selection.mode === "filtre" && selection.filtre && <Conditions filtre={selection.filtre} champs={champs} onChange={(filtre) => onSelection({ ...selection, filtre })} />}
      <Bascule active={selection.jalons} onChange={(jalons) => onSelection({ ...selection, jalons })} libelle="Les jalons retenus deviennent des jalons de la page" aide="Sinon, seules les phases sont créées." />
    </div>
  );
}

export interface LigneCompte { id: string; source: string; total: number; gardees: number; jalons: number; repli: boolean; vide: boolean; demande: Selection["mode"] }

/** Tâches retenues par sous-projet ; un repli sur « toutes les tâches » est dit sur sa ligne, et se refuse ou se reprend. */
export function Comptes({ lignes, onRefus }: { lignes: LigneCompte[]; onRefus: (id: string, refus: boolean) => void }) {
  return (

      <table className="as-comptes" data-essai="comptes">
        <thead><tr><th>Sous-projet</th><th className="n">Retenues</th><th aria-label="Part retenue" /><th className="n">dont jalons</th></tr></thead>
        <tbody>
          {lignes.map((c) => (
            <tr key={c.id} data-repli={c.repli || undefined}>
              <td>
                <span className="as-comptes-source">{c.source}</span>
                {c.repli && <span className="as-repli"><Icone nom="info" taille={13} />Aucune tâche avec « {nomMode(c.demande)} » : toutes les tâches retenues pour ce planning. <Bouton variante="discret" taille="petit" onClick={() => onRefus(c.id, true)}>Garder « {nomMode(c.demande)} »</Bouton></span>}
                {!c.repli && c.vide && <span className="as-repli alerte"><Icone nom="avertissement" taille={13} />Aucune tâche retenue : ce sous-projet sera vide. <Bouton variante="discret" taille="petit" onClick={() => onRefus(c.id, false)}>Retenir toutes les tâches</Bouton></span>}
              </td>
              <td className="n chiffres"><b>{c.gardees}</b> / {c.total}</td>
              <td className="as-jauge"><span><motion.i initial={false} animate={{ scaleX: c.total ? c.gardees / c.total : 0 }} /></span></td>
              <td className="n chiffres">{c.jalons}</td>
            </tr>
          ))}
        </tbody>
      </table>

  );
}

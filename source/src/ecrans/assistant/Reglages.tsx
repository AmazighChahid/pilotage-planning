// Étape « Réglages » de l'assistant : titre, date de l'instantané, sélection des tâches (cinq modes) avec le nombre de tâches retenues par source, et l'aperçu de la page qui sera créée.
import type { ReactNode } from "react";
import { champsDisponibles } from "../../modele";
import type { ChampSource, DocumentMP, Instant, Selection } from "../../types";
import { Champ } from "../../ui";
import { ChampDate, datePlanning, pluriel } from "../communs";
import { Apercu } from "./Apercu";
import type { EntreePlanning } from "./lecture";
import { ChoixSelection, Comptes, type LigneCompte } from "./selection";

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="as-bloc">
      <h3>{titre}</h3>
      {children}
    </section>
  );
}

export interface ProprietesReglages {
  entrees: EntreePlanning[];
  titre: string;
  onTitre: (t: string) => void;
  date: Instant;
  dateEtat: Instant | null;
  onDate: (d: Instant) => void;
  selection: Selection;
  onSelection: (s: Selection) => void;
  /** Tâches retenues par planning, repli sur « toutes » compris. */
  comptes: LigneCompte[];
  onRefus: (id: string, refus: boolean) => void;
  fabriquer: () => DocumentMP;
  cle: string;
}

export function EtapeReglages({ entrees, titre, onTitre, date, dateEtat, onDate, selection, onSelection, comptes, onRefus, fabriquer, cle }: ProprietesReglages) {
  const champs: ChampSource[] = champsDisponibles(entrees.flatMap((e) => e.planning?.champs ?? []).filter((c, i, liste) => liste.findIndex((d) => d.id === c.id) === i));
  return (
    <div className="as-reglages">
      <div className="as-reglages-form">
        <header className="as-etape-tete">
          <h2>Réglages du document</h2>
          <p>Le nombre de tâches retenues se recalcule à chaque changement ; l'aperçu montre la page qui sera créée.</p>
        </header>
        <Bloc titre="Document">
          <div className="as-deux">
            <Champ libelle="Titre de la page" valeur={titre} onChange={onTitre} placeholder="Planning directeur" />
            <ChampDate libelle="Date de la mise à jour" valeur={date} onChange={(d) => d !== null && onDate(d)} aide={dateEtat === null ? "Le planning ne porte pas de date d'état." : `Date d'état du planning : ${datePlanning(dateEtat)}.`} />
          </div>
        </Bloc>
        <Bloc titre="Sélection des tâches">
          <ChoixSelection selection={selection} onSelection={onSelection} champs={champs} />
          <Comptes lignes={comptes} onRefus={onRefus} />
        </Bloc>
      </div>
      <aside className="as-reglages-apercu">
        <div className="as-apercu-tete">
          <h3>Aperçu de la page</h3>
          <span className="as-note">{pluriel(comptes.reduce((n, c) => n + c.gardees, 0), "phase ou jalon", "phases et jalons")}</span>
        </div>
        <div className="as-apercu-feuille">
          <Apercu fabriquer={fabriquer} cle={cle} entiere />
        </div>
      </aside>
    </div>
  );
}

// Volet des provisions (A42) : les tâches du chemin, phase par phase, à marquer ou démarquer ; la liste est celle de l'étude, gardée d'un chemin à l'autre : ses provisions hors du chemin affiché sont nommées et retirables.
import { formater } from "../../../modele";
import { Bascule, Bouton, BoutonIcone, Compteur, Pastille, Vide } from "../../../ui";
import { enJours, provisionDe } from "../../calcul/phases";
import { analyser } from "../../calcul/taches";
import type { Gantt } from "./session";

export function VoletProvisions({ g }: { g: Gantt }) {
  const { p } = g;
  const duChemin = new Set(p.taches.map((t) => t.cle));
  const marquees = p.taches.filter((t) => p.provisions.includes(t.cle));
  // Provisions de l'étude posées sur d'autres chemins : nommées d'après le planning M, retirables.
  const index = analyser(p.m.planning).index;
  const ailleurs = p.provisions.filter((c) => !duChemin.has(c)).map((cle) => {
    const tache = index.get(cle);
    return { cle, nom: tache?.nom ?? cle, tache: tache ? { duree: tache.duree ?? 0 } : null };
  });
  if (!p.taches.length) return <Vide compact illustration="tableau" titre="Aucun chemin" texte="Les activités du chemin de la cible s'affichent ici, pour marquer celles qui sont des provisions." />;
  return (
    <div className="gt-volet" data-essai="volet-provisions">
      <div className="gt-resume">
        <p><b className="chiffres"><Compteur valeur={marquees.length} /></b> provision{marquees.length > 1 ? "s" : ""} sur ce chemin, <b className="chiffres"><Compteur valeur={marquees.reduce((s, t) => s + t.duree, 0)} /></b> jours ouvrés</p>
        <Bouton taille="petit" variante="discret" icone="fermer" disabled={!marquees.length} onClick={g.demarquerTout} data-essai="provisions-aucune">Tout démarquer</Bouton>
      </div>
      {g.fige && <Pastille ton="info" icone="cadenas">Gantt gardé : il ne suit plus les provisions. Revenir au Gantt de la cible pour les voir.</Pastille>}
      {ailleurs.length > 0 && (
        <section className="gt-phase" data-essai="provisions-ailleurs">
          <header>
            <h3>Hors de ce chemin</h3>
            <span className="chiffres">{`${ailleurs.length} provision${ailleurs.length > 1 ? "s" : ""} de l'étude`}</span>
          </header>
          <ul className="gt-liste">
            {ailleurs.map((a) => (
              <li key={a.cle} data-essai={`ailleurs-${a.cle}`}>
                <span className="gt-ligne">
                  <b>{a.nom}</b>
                  <small className="chiffres">{a.tache ? `n° ${a.cle} · ${enJours(a.tache.duree)}` : `n° ${a.cle} · absente du planning M`}</small>
                </span>
                <BoutonIcone icone="fermer" taille="petit" libelle={`Retirer « ${a.nom} » des provisions de l'étude`} onClick={() => g.retirerProvisions([a.cle], `« ${a.nom} »`)} data-essai="retirer-provision" />
              </li>
            ))}
          </ul>
        </section>
      )}
      {g.phasesChemin.map((phase) => (
        <section key={phase.cle} className="gt-phase">
          <header>
            <h3>{phase.nom}</h3>
            <span className="chiffres">{provisionDe(phase) ? `${enJours(provisionDe(phase))} de provision` : "sans provision"}</span>
          </header>
          {phase.taches.map((t) => (
            <div key={t.cle} className="gt-tache" data-essai={`provision-${t.cle}`} data-provision={p.provisions.includes(t.cle)}>
              <Bascule active={p.provisions.includes(t.cle)} onChange={() => g.basculerProvision(t)} libelle={t.nom} aide={t.jalon ? `Jalon · ${formater(t.fin, "JJ/MM/AAAA")}` : `${enJours(t.duree)} · ${formater(t.debut, "JJ/MM/AA")} → ${formater(t.fin, "JJ/MM/AA")}`} />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

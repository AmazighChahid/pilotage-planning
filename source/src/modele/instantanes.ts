// Instantanés (F12, F14) : changements d'un nouveau planning, mise à jour en nouvel instantané ou en remplacement (R-mise-a-jour, R-tache-disparue), liste tenue.
import { produce } from "immer";
import type { DocumentMP, Instant, PlanningLu } from "../types";
import { ecartJours } from "./dates";
import { appliquerSelection } from "./selection";
import { figer, indexer, nouvelId, planningDe, trouver } from "./outils";

/** Tâche nommée par sa clé. */
export interface TacheChangee { cle: string; nom: string }
/** Date avant et après, et l'écart en jours (0 si l'une manque). */
export interface DateChangee { avant: Instant | null; apres: Instant | null; ecart: number }
/** Ce que change un nouveau planning d'une source, par rapport à l'instantané courant. */
export interface ChangementsSource {
  nouvelles: TacheChangee[];
  disparues: TacheChangee[];
  renommees: { cle: string; avant: string; apres: string }[];
  /** Tâches dont le début ou la fin a changé. */
  datees: { cle: string; nom: string; debut: DateChangee; fin: DateChangee }[];
  /** Éléments dont toutes les tâches disparaissent (R-tache-disparue). */
  orphelins: { element: string; nom: string }[];
}
/** Par identifiant de source. */
export type Changements = Record<string, ChangementsSource>;

// Date avant et après, avec l'écart en jours.
function dateChangee(avant: Instant | null, apres: Instant | null): DateChangee {
  return { avant, apres, ecart: avant !== null && apres !== null ? ecartJours(avant, apres) : 0 };
}

/** Changements qu'apporteraient les nouveaux plannings, par source, avant validation (écran des changements). */
export function changements(doc: DocumentMP, plannings: Record<string, PlanningLu>): Changements {
  return Object.fromEntries(
    Object.entries(plannings).map(([source, planning]) => {
      const avant = indexer(planningDe(doc, source)?.taches ?? []);
      const apres = indexer(planning.taches);
      const communes = planning.taches.filter((t) => avant.has(t.cle));
      const elements = doc.graphique.elements.filter((e) => e.source === source);
      const resultat: ChangementsSource = {
        nouvelles: planning.taches.filter((t) => !avant.has(t.cle)).map((t) => ({ cle: t.cle, nom: t.nom })),
        disparues: [...avant.values()].filter((t) => !apres.has(t.cle)).map((t) => ({ cle: t.cle, nom: t.nom })),
        renommees: communes.filter((t) => avant.get(t.cle)!.nom !== t.nom).map((t) => ({ cle: t.cle, avant: avant.get(t.cle)!.nom, apres: t.nom })),
        datees: communes
          .filter((t) => avant.get(t.cle)!.debut !== t.debut || avant.get(t.cle)!.fin !== t.fin)
          .map((t) => ({ cle: t.cle, nom: t.nom, debut: dateChangee(avant.get(t.cle)!.debut, t.debut), fin: dateChangee(avant.get(t.cle)!.fin, t.fin) })),
        orphelins: elements
          .filter((e) => e.cles.some((c) => avant.has(c)) && !e.cles.some((c) => apres.has(c)))
          .map((e) => ({ element: e.id, nom: e.nom ?? avant.get(e.cles.find((c) => avant.has(c))!)!.nom })),
      };
      return [source, resultat];
    }),
  );
}

/** Valide une mise à jour : nouvel instantané (les sources non données gardent leur planning, les valeurs saisies sont reprises) ou remplacement du courant (il garde ses valeurs saisies) ; puis la sélection de chaque source mise à jour. Retouches et objets restent. */
export function mettreAJour(doc: DocumentMP, plannings: Record<string, PlanningLu>, options: { mode: "nouveau" | "remplacer"; date: Instant; libelle: string }): DocumentMP {
  const sources = Object.keys(plannings);
  const figes = Object.fromEntries(sources.map((s) => [s, figer(plannings[s])]));
  const affiche = doc.instantanes.find((i) => i.id === doc.courant);
  const precedents = affiche?.plannings ?? {};
  const suite = produce(doc, (d) => {
    for (const s of sources) Object.assign(trouver(d.sources, s, "Sous-projet"), { fichier: plannings[s].fichier, format: plannings[s].format });
    const courant = d.instantanes.find((i) => i.id === d.courant);
    if (options.mode === "remplacer" && courant) {
      Object.assign(courant.plannings, figes);
      Object.assign(courant, { date: options.date, libelle: options.libelle, importe: Date.now() });
    } else {
      const id = nouvelId("i", d.instantanes.map((i) => i.id));
      // Les valeurs saisies partent de celles de l'instantané affiché (R-saisie-par-mise-a-jour).
      d.instantanes.push({ id, libelle: options.libelle, date: options.date, importe: Date.now(), plannings: { ...precedents, ...figes }, saisies: affiche?.saisies });
      d.courant = id;
    }
    d.instantanes.sort((a, b) => a.date - b.date);
  });
  return sources.reduce(appliquerSelection, suite);
}

/** Supprime un instantané ; le dernier ne se supprime pas. Le courant passe au plus récent ; la comparaison et les objets qui lui tenaient tombent. */
export function supprimerInstantane(doc: DocumentMP, id: string): DocumentMP {
  trouver(doc.instantanes, id, "Mise à jour");
  if (doc.instantanes.length === 1) throw new Error(`La dernière mise à jour ne se supprime pas : ${id}`);
  return produce(doc, (d) => {
    d.instantanes = d.instantanes.filter((i) => i.id !== id);
    if (d.courant === id) d.courant = d.instantanes[d.instantanes.length - 1].id;
    if (d.graphique.comparerA === id) d.graphique.comparerA = null;
    d.graphique.objets = d.graphique.objets.filter((o) => o.instantane !== id);
  });
}

/** Renomme un instantané. */
export function renommerInstantane(doc: DocumentMP, id: string, libelle: string): DocumentMP {
  return produce(doc, (d) => {
    trouver(d.instantanes, id, "Mise à jour").libelle = libelle;
  });
}

/** Change la date d'un instantané ; la liste reste du plus ancien au plus récent. */
export function changerDateInstantane(doc: DocumentMP, id: string, date: Instant): DocumentMP {
  return produce(doc, (d) => {
    trouver(d.instantanes, id, "Mise à jour").date = date;
    d.instantanes.sort((a, b) => a.date - b.date);
  });
}

/** Affiche un instantané. */
export function afficherInstantane(doc: DocumentMP, id: string): DocumentMP {
  trouver(doc.instantanes, id, "Mise à jour");
  return produce(doc, (d) => {
    d.courant = id;
  });
}

// Mise à jour d'essai du lot 9, partagée par le banc et les essais : celle de l'exemple (trois phases du sous-projet A décalées de 30 jours), plus une tâche renommée, une retirée, une ajoutée, et une date d'état un mois plus tard.
import { dateEtatExemple, miseAJourExemple } from "../../exemple";
import { ajouterJours, lireIso } from "../../modele";
import type { PlanningLu, TacheLue } from "../../types";

/** Planning du sous-projet A à l'échéance suivante : 32 renommée, jalon 26 retiré, jalon 40 ajouté sous la réalisation. */
export function miseAJourEssai(): Record<string, PlanningLu> {
  const p = miseAJourExemple().s1;
  const date = lireIso("2027-02-15T18:00")!;
  const visite: TacheLue = { cle: "40", numero: 40, rang: 0, nom: "Visite du maître d'ouvrage", niveau: 2, parent: "27", recap: false, jalon: true, debut: date, fin: date, avancement: 0, champs: {}, liens: [] };
  const taches = p.taches.filter((t) => t.cle !== "26").map((t) => (t.cle === "32" ? { ...t, nom: "Essais et mise en service industrielle" } : t));
  // Le jalon ajouté se range après les raccordements (31), dernière sous-tâche de la réalisation.
  taches.splice(taches.findIndex((t) => t.cle === "31") + 1, 0, visite);
  return { s1: { ...p, dateEtat: ajouterJours(dateEtatExemple(), 31), taches: taches.map((t, i) => ({ ...t, rang: i + 1 })) } };
}

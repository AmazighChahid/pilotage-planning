// Logique de l'écran des changements et du panneau des instantanés, sans interface : bilan d'une mise à jour (tâches et éléments du graphique), lignes du détail, phrase de synthèse, libellé et date proposés, message de validation, glissements d'un instantané.
import { calculerVue } from "../../moteur";
import { changements, ecartJours, formater, indexer, mettreAJour, planningDe } from "../../modele";
import type { DocumentMP, Instant, Instantane, ItemVue, PlanningLu, TacheLue, Vue } from "../../types";
import { formaterNombre } from "../../ui/nombres";

export type ModeMiseAJour = "nouveau" | "remplacer";
export interface OptionsMiseAJour { mode: ModeMiseAJour; date: Instant; libelle: string }

/** Nature d'une ligne du détail : quatre pour les tâches des plannings, quatre pour les éléments du graphique. */
export type NatureChangement = "glisse" | "ajoute" | "retire" | "sansTache" | "datee" | "nouvelle" | "disparue" | "renommee";
/** Ordre des natures dans le détail : les éléments d'abord. */
export const NATURES: NatureChangement[] = ["glisse", "ajoute", "retire", "sansTache", "datee", "nouvelle", "disparue", "renommee"];
export const NATURES_ELEMENTS: NatureChangement[] = ["glisse", "ajoute", "retire", "sansTache"];

export interface Dates { debut: Instant | null; fin: Instant | null }

/** Une ligne du détail des changements. */
export interface LigneChangement {
  id: string;
  nature: NatureChangement;
  source: string;
  /** Clé de la tâche ; null pour un élément. */
  cle: string | null;
  /** N° affiché : N° unique de la tâche, ou de la première tâche de l'élément. */
  numero: string;
  /** Identifiant de l'élément ; null pour une tâche. */
  element: string | null;
  genre: "tache" | "jalon";
  nom: string;
  /** Nom d'avant, pour une tâche renommée. */
  ancienNom: string | null;
  avant: Dates | null;
  apres: Dates | null;
  /** Écart de la fin en jours (R-glissement) ; 0 si une date manque. */
  ecart: number;
}

/** Bilan d'une source mise à jour : comptes des tâches, éléments touchés (glissés : le plus fort écart d'abord). */
export interface BilanMiseAJour {
  source: string;
  nouvelles: number;
  disparues: number;
  renommees: number;
  datees: number;
  glisses: LigneChangement[];
  ajoutes: LigneChangement[];
  retires: LigneChangement[];
  sansTache: LigneChangement[];
}

export interface ResumeMiseAJour {
  /** Le document tel qu'il sera après validation. */
  apres: DocumentMP;
  bilans: BilanMiseAJour[];
  /** Toutes les lignes, triées : nature, écart le plus fort, sous-projet, nom. */
  lignes: LigneChangement[];
}

const datesDe = (t: { debut: Instant | null; fin: Instant | null }): Dates => ({ debut: t.debut, fin: t.fin });
const numeroDe = (t: TacheLue | undefined, cle: string): string => (t?.numero !== null && t?.numero !== undefined ? String(t.numero) : cle);
const ecartFin = (avant: Dates | null, apres: Dates | null): number => (avant?.fin != null && apres?.fin != null ? ecartJours(avant.fin, apres.fin) : 0);

/** Trie les lignes : nature, écart absolu décroissant, ordre des sources, nom. */
export function trierLignes(lignes: LigneChangement[], sources: string[]): LigneChangement[] {
  return [...lignes].sort((a, b) => NATURES.indexOf(a.nature) - NATURES.indexOf(b.nature) || Math.abs(b.ecart) - Math.abs(a.ecart) || sources.indexOf(a.source) - sources.indexOf(b.source) || a.nom.localeCompare(b.nom, "fr"));
}

/** Bilan d'une mise à jour avant validation : `mettreAJour` appliqué à une copie, tâches comparées par `changements`, éléments comparés entre la vue de l'instantané affiché et celle d'après. */
export function resumerMiseAJour(doc: DocumentMP, plannings: Record<string, PlanningLu>, options: OptionsMiseAJour): ResumeMiseAJour {
  const apres = mettreAJour(doc, plannings, options);
  const vueAvant = calculerVue(doc);
  const vueApres = calculerVue(apres);
  const taches = changements(doc, plannings);
  const ordre = doc.sources.map((s) => s.id);
  const sources = ordre.filter((s) => plannings[s]);
  const lignes: LigneChangement[] = [];
  const bilans = sources.map((source): BilanMiseAJour => {
    const ancien = indexer(planningDe(doc, source)?.taches ?? []);
    const nouveau = indexer(plannings[source].taches);
    const itemsAvant = new Map(vueAvant.items.filter((i) => i.source === source).map((i) => [i.id, i]));
    const itemsApres = new Map(vueApres.items.filter((i) => i.source === source).map((i) => [i.id, i]));
    const elementsAvant = new Map(doc.graphique.elements.filter((e) => e.source === source).map((e) => [e.id, e]));
    const elementsApres = new Map(apres.graphique.elements.filter((e) => e.source === source).map((e) => [e.id, e]));
    // Ligne d'un élément, d'après ses positions avant et après.
    const element = (nature: NatureChangement, id: string, avant: ItemVue | undefined, apres: ItemVue | undefined): LigneChangement => {
      const e = elementsApres.get(id) ?? elementsAvant.get(id)!;
      const cle = e.cles[0] ?? "";
      const a = avant ? datesDe(avant) : null, b = apres ? datesDe(apres) : null;
      return { id: `${nature}:${id}`, nature, source, cle: null, numero: numeroDe(nouveau.get(cle) ?? ancien.get(cle), cle), element: id, genre: e.genre, nom: (apres ?? avant)?.nom ?? e.nom ?? ancien.get(cle)?.nom ?? nouveau.get(cle)?.nom ?? id, ancienNom: null, avant: a, apres: b, ecart: ecartFin(a, b) };
    };
    const glisses = [...itemsApres.values()].filter((i) => itemsAvant.has(i.id) && itemsAvant.get(i.id)!.fin !== i.fin).map((i) => element("glisse", i.id, itemsAvant.get(i.id), i));
    const ajoutes = [...elementsApres.keys()].filter((id) => !elementsAvant.has(id)).map((id) => element("ajoute", id, undefined, itemsApres.get(id)));
    const retires = [...elementsAvant.keys()].filter((id) => !elementsApres.has(id)).map((id) => element("retire", id, itemsAvant.get(id), undefined));
    const sansTache = [...elementsApres.keys()].filter((id) => itemsAvant.has(id) && !itemsApres.has(id)).map((id) => element("sansTache", id, itemsAvant.get(id), undefined));
    // Ligne d'une tâche.
    const tache = (nature: NatureChangement, cle: string, nom: string, avant: Dates | null, apres: Dates | null, ancienNom: string | null = null): LigneChangement => {
      const t = nouveau.get(cle) ?? ancien.get(cle);
      return { id: `${nature}:${source}:${cle}`, nature, source, cle, numero: numeroDe(t, cle), element: null, genre: t?.jalon ? "jalon" : "tache", nom, ancienNom, avant, apres, ecart: ecartFin(avant, apres) };
    };
    const c = taches[source];
    lignes.push(
      ...glisses, ...ajoutes, ...retires, ...sansTache,
      ...c.datees.map((d) => tache("datee", d.cle, d.nom, { debut: d.debut.avant, fin: d.fin.avant }, { debut: d.debut.apres, fin: d.fin.apres })),
      ...c.nouvelles.map((t) => tache("nouvelle", t.cle, t.nom, null, datesDe(nouveau.get(t.cle)!))),
      ...c.disparues.map((t) => tache("disparue", t.cle, t.nom, datesDe(ancien.get(t.cle)!), null)),
      ...c.renommees.map((r) => tache("renommee", r.cle, r.apres, null, null, r.avant)),
    );
    return { source, nouvelles: c.nouvelles.length, disparues: c.disparues.length, renommees: c.renommees.length, datees: c.datees.length, glisses: trierLignes(glisses, ordre), ajoutes, retires, sansTache };
  });
  return { apres, bilans, lignes: trierLignes(lignes, ordre) };
}

/** Garde les lignes d'une nature (ou d'un groupe : "elements", "tout"), d'une source (null : toutes) et dont le nom ou le N° contient le texte. */
export function filtrerLignes(lignes: LigneChangement[], nature: NatureChangement | "elements" | "tout", source: string | null, texte: string): LigneChangement[] {
  const cherche = texte.trim().toLocaleLowerCase("fr");
  return lignes.filter((l) => (nature === "tout" || (nature === "elements" ? NATURES_ELEMENTS.includes(l.nature) : l.nature === nature)) && (source === null || l.source === source) && (!cherche || l.numero === cherche || l.nom.toLocaleLowerCase("fr").includes(cherche) || (l.ancienNom?.toLocaleLowerCase("fr").includes(cherche) ?? false)));
}

/** Date proposée pour l'instantané : la date d'état la plus tardive des plannings reçus, sinon `aDefaut`. */
export function dateProposee(plannings: PlanningLu[], aDefaut: Instant): Instant {
  const dates = plannings.flatMap((p) => (p.dateEtat === null ? [] : [p.dateEtat]));
  return dates.length ? Math.max(...dates) : aDefaut;
}

/** Libellé proposé d'après la date d'état : « Décembre 2026 », ou la date entière si ce mois est déjà pris par un autre instantané. */
export function libellePropose(date: Instant, existants: string[]): string {
  const mois = formater(date, "MMMM AAAA");
  const propose = mois.charAt(0).toLocaleUpperCase("fr") + mois.slice(1);
  return existants.includes(propose) ? formater(date, "JJ/MM/AAAA") : propose;
}

const jours = (n: number): string => `${formaterNombre(Math.abs(n))} jour${Math.abs(n) > 1 ? "s" : ""}${n < 0 ? " d'avance" : ""}`;

/** Message qui résume une mise à jour validée : « 3 phases ont glissé, la plus forte de 30 jours ». */
export function messageValidation(resume: ResumeMiseAJour): string {
  const glisses = resume.bilans.flatMap((b) => b.glisses).sort((a, b) => Math.abs(b.ecart) - Math.abs(a.ecart));
  if (glisses.length === 0) return "Mise à jour appliquée : aucune phase n'a glissé.";
  const phases = glisses.filter((l) => l.genre === "tache").length;
  const jalons = glisses.length - phases;
  const sujet = [phases ? `${formaterNombre(phases)} phase${phases > 1 ? "s" : ""}` : "", jalons ? `${formaterNombre(jalons)} jalon${jalons > 1 ? "s" : ""}` : ""].filter(Boolean).join(" et ");
  if (glisses.length === 1) return `${sujet} a glissé de ${jours(glisses[0].ecart)}.`;
  const plusFort = jalons === 0 ? "la plus forte de" : phases === 0 ? "le plus fort de" : "le plus fort écart :";
  return `${sujet} ont glissé, ${plusFort} ${jours(glisses[0].ecart)}.`;
}

const nombre = (n: number, un: string, plus: string): string => `${formaterNombre(n)} ${n > 1 ? plus : un}`;
/** « 3 phases et 2 jalons » d'après les lignes ; `participe` : ce qui suit, accordé (une phase, des phases, un jalon, des jalons, les deux). */
function phasesEtJalons(lignes: LigneChangement[], participe?: { phase: [string, string]; jalon: [string, string]; ensemble: string }): string {
  const phases = lignes.filter((l) => l.genre === "tache").length;
  const jalons = lignes.length - phases;
  const sujet = [phases ? nombre(phases, "phase", "phases") : "", jalons ? nombre(jalons, "jalon", "jalons") : ""].filter(Boolean).join(" et ");
  if (!participe) return sujet;
  const accord = phases && jalons ? participe.ensemble : phases ? participe.phase[phases > 1 ? 1 : 0] : participe.jalon[jalons > 1 ? 1 : 0];
  return `${sujet} ${accord}`;
}

/** Phrase de synthèse en tête de l'écran des changements : glissements (le plus fort), tâches nouvelles et leur rattachement, autres changements des tâches, disparitions. `depuis` : « la mise à jour du 19/11/2026 » ; `nonRattachees` : clés « source|tâche » non rattachées après validation. */
export function phraseChangements(resume: ResumeMiseAJour, depuis: string, nonRattachees: Set<string>, nomSource: (id: string) => string): string {
  if (resume.lignes.length === 0) return `Aucun changement depuis ${depuis}.`;
  const plusieurs = resume.bilans.length > 1;
  const de = (nature: NatureChangement) => resume.lignes.filter((l) => l.nature === nature);
  const parties: string[] = [];
  // Glissements : le plus fort écart d'abord, avec son sous-projet quand il y en a plusieurs.
  const glisses = [...de("glisse")].sort((a, b) => Math.abs(b.ecart) - Math.abs(a.ecart));
  if (glisses.length === 0) parties.push("aucune phase n'a glissé");
  else {
    const fort = glisses[0];
    const nom = `${fort.nom}${plusieurs ? ` du sous-projet « ${nomSource(fort.source)} »` : ""} (${texteEcart(fort.ecart)})`;
    const jalonsSeuls = glisses.every((l) => l.genre === "jalon");
    const phasesSeules = glisses.every((l) => l.genre === "tache");
    if (glisses.length === 1) parties.push(`${phasesEtJalons(glisses)} a glissé : ${nom}`);
    else parties.push(`${phasesEtJalons(glisses)} ont glissé, ${phasesSeules ? "la plus forte" : jalonsSeuls ? "le plus fort" : "le plus fort écart :"} ${nom}`);
  }
  // Tâches nouvelles : combien restent sans phase après validation.
  const nouvelles = de("nouvelle");
  const seules = nouvelles.filter((l) => nonRattachees.has(`${l.source}|${l.cle}`)).length;
  if (nouvelles.length === 0) parties.push("aucune tâche nouvelle");
  else if (seules === 0) parties.push(`${nombre(nouvelles.length, "tâche nouvelle", "tâches nouvelles")}, ${nouvelles.length > 1 ? "toutes rattachées" : "rattachée"}`);
  else if (seules === nouvelles.length) parties.push(`${nombre(seules, "tâche nouvelle n'est pas rattachée", "tâches nouvelles ne sont pas rattachées")}`);
  else parties.push(`${nombre(nouvelles.length, "tâche nouvelle", "tâches nouvelles")}, dont ${formaterNombre(seules)} non rattachée${seules > 1 ? "s" : ""}`);
  // Autres changements des tâches et de la page, dits seulement quand il y en a.
  const datees = de("datee").length;
  if (datees) parties.push(`${nombre(datees, "tâche a changé de dates", "tâches ont changé de dates")}`);
  const renommees = de("renommee").length;
  if (renommees) parties.push(`${nombre(renommees, "tâche renommée", "tâches renommées")}`);
  const ajoutes = de("ajoute");
  if (ajoutes.length) parties.push(phasesEtJalons(ajoutes, { phase: ["nouvelle sur la page", "nouvelles sur la page"], jalon: ["nouveau sur la page", "nouveaux sur la page"], ensemble: "nouveaux sur la page" }));
  // Disparitions : tâches disparues, phases et jalons retirés ou sans tâche.
  const disparues = de("disparue").length;
  const retires = [...de("retire"), ...de("sansTache")];
  const disparus = [disparues ? nombre(disparues, "tâche a disparu", "tâches ont disparu") : "", retires.length ? phasesEtJalons(retires, { phase: ["retirée de la page", "retirées de la page"], jalon: ["retiré de la page", "retirés de la page"], ensemble: "retirés de la page" }) : ""].filter(Boolean);
  parties.push(disparus.length ? disparus.join(", ") : "rien n'a disparu");
  return `Depuis ${depuis} : ${parties.join(" ; ")}.`;
}

/** Instantané de comparaison de l'instantané affiché (R-glissement) : celui de `comparerA`, sinon le précédent ; null s'il n'y en a pas. */
export function instantaneDeComparaison(doc: DocumentMP): Instantane | null {
  const rang = doc.instantanes.findIndex((i) => i.id === doc.courant);
  if (doc.graphique.comparerA !== null) return doc.instantanes.find((i) => i.id === doc.graphique.comparerA && i.id !== doc.courant) ?? null;
  return doc.instantanes[rang - 1] ?? null;
}

/** Éléments visibles dont la fin a bougé depuis l'instantané de comparaison, le plus fort écart d'abord. */
export function glissementsDe(vue: Vue): ItemVue[] {
  return vue.items.filter((i) => !i.masque && i.precedent && i.precedent.glissement !== 0).sort((a, b) => Math.abs(b.precedent!.glissement) - Math.abs(a.precedent!.glissement) || a.nom.localeCompare(b.nom, "fr"));
}

/** Écart en jours, signé : « +30 j », « −12 j », « 0 j ». */
export const texteEcart = (n: number): string => `${n > 0 ? "+" : n < 0 ? "−" : ""}${formaterNombre(Math.abs(n))} j`;

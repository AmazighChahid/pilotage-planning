// Lecteur du XML de MS Project (MSPDI) : projet, tâches, référence 0, champs personnalisés et leurs alias, codes hiérarchiques, liens, ressources affectées.
import type { LienLu, PlanningLu, TacheLue, TypeLien, Valeur } from "../types";
import { CONTRAINTES, DEFINITIONS_MS_PROJECT, champPerso, decalagePourcent, hierarchie, instant, listerChamps, margeParDates, sansExtension, type Calendrier, type Journee } from "./commun";
import { FIELDS } from "./mpp/field-tables.js";
import { blocs, decoder, valeurs } from "./xml";

// Codes de type de lien MSPDI (0 à 3) → types de l'app.
const LIENS: TypeLien[] = ["FF", "FD", "DF", "DD"];
// Formats de durée écoulée (jours calendaires), estimés compris ; pourcentages.
const ECOULES = new Set([4, 6, 8, 10, 12, 36, 38, 40, 42, 44]);
const POURCENTS = new Set([19, 20, 51, 52]);

/** Heures d'une durée XML « PT35H0M0S » (signe accepté) ; null si vide. */
function heures(texte: string | undefined): number | null {
  const m = /^(-)?PT(\d+(?:\.\d+)?)H(\d+(?:\.\d+)?)M(\d+(?:\.\d+)?)S$/.exec(texte ?? "");
  if (!m) return null;
  const h = Number(m[2]) + Number(m[3]) / 60 + Number(m[4]) / 3600;
  return m[1] ? -h : h;
}

/** Minutes d'une durée XML « PT35H0M0S » ; null si vide. */
function minutes(texte: string | undefined): number | null {
  const m = /^(-)?PT(\d+(?:\.\d+)?)H(\d+(?:\.\d+)?)M(\d+(?:\.\d+)?)S$/.exec(texte ?? "");
  if (!m) return null;
  const total = Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 60;
  return m[1] ? -total : total;
}

/** Minutes depuis minuit d'une heure écrite « HH:MM:SS » ; 0 si vide. */
function minutesDuJour(texte: string | undefined): number {
  const m = /^(\d{2}):(\d{2})/.exec(texte ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}

/** Nom interne d'un champ de tâche (« TEXT1 ») par son identifiant MSPDI (0x0B400000 + index MPP). */
const NOMS_PAR_ID = new Map<number, string>();
for (const [nom, { indexes }] of Object.entries(FIELDS.task)) for (const i of indexes) NOMS_PAR_ID.set(0x0b400000 + i, nom);

/** Valeur d'un champ personnalisé écrite en texte, selon son type ; un coût s'écrit en centimes. */
function valeurPerso(type: string, texte: string, interne: string, cal: Calendrier): Valeur {
  switch (type) {
    case "date": return instant(texte);
    case "indicateur": return texte === "1" || texte.toLowerCase() === "true";
    case "duree": return ((heures(texte) ?? 0) * 60) / (cal.minutesParJour || 480);
    case "nombre": return interne.startsWith("COST") ? Number(texte) / 100 : Number(texte);
    default: return texte;
  }
}

/** Lit un XML MS Project. */
export function lireMspdi(nom: string, texte: string): PlanningLu {
  if (!/<Project\b[^>]*schemas\.microsoft\.com\/project/.test(texte.slice(0, 2000))) throw new Error("Ce fichier XML n'est pas un planning MS Project : enregistrez le planning depuis Project au format « Fichier XML » (Enregistrer sous).");
  const projet = valeurs(texte, ["ExtendedAttributes", "Calendars", "Tasks", "Resources", "Assignments", "OutlineCodes", "WBSMasks"]);
  const cal: Calendrier = { minutesParJour: Number(projet.MinutesPerDay ?? 480), minutesParSemaine: Number(projet.MinutesPerWeek ?? 2400), joursParMois: Number(projet.DaysPerMonth ?? 20) };
  const minutesJour = cal.minutesParJour || 480;
  // Journée de travail du projet ; sans ses heures, la journée entière.
  const journee: Journee = { debut: minutesDuJour(projet.DefaultStartTime), fin: minutesDuJour(projet.DefaultFinishTime) || 1440 };

  // Alias des champs personnalisés, par identifiant de champ de l'app.
  const alias: Record<string, string> = {};
  // Table de choix d'un champ (Ltuid) → identifiant MSPDI du champ.
  const champParTable = new Map<string, string>();
  for (const bloc of blocs(blocs(texte, "ExtendedAttributes")[0] ?? "", "ExtendedAttribute")) {
    const v = valeurs(bloc);
    const p = champPerso(NOMS_PAR_ID.get(Number(v.FieldID)) ?? "");
    if (p && v.Alias) alias[p.id] = v.Alias;
    if (v.Ltuid) champParTable.set(v.Ltuid, v.FieldID);
  }

  // Codes hiérarchiques (MSPDIReader.readOutlineCodeDefinition) : entrées par champ et par n° de valeur, alias à défaut de celui des champs.
  const codes = new Map<string, Map<string, { valeur: string; parent: string }>>();
  for (const bloc of blocs(blocs(texte, "OutlineCodes")[0] ?? "", "OutlineCode")) {
    const v = valeurs(bloc, ["Values", "Masks"]);
    const champ = v.FieldID ?? champParTable.get(v.Guid) ?? "";
    const p = champPerso(NOMS_PAR_ID.get(Number(champ)) ?? "");
    if (p && v.Alias && !alias[p.id]) alias[p.id] = v.Alias;
    // Une entrée : son n°, son parent, puis sa valeur (élément « Value » dans le bloc « Value », d'où l'expression dédiée).
    const entrees = [...(blocs(bloc, "Values")[0] ?? "").matchAll(/<ValueID>(\d+)<\/ValueID>[\s\S]*?<ParentValueID>(\d+)<\/ParentValueID>\s*<Value>([^<]*)<\/Value>/g)];
    codes.set(champ, new Map(entrees.map((m) => [m[1], { valeur: decoder(m[3]), parent: m[2] }])));
  }
  /** Code d'une entrée et de ses parents joints par un point (MSPDIReader.getOutlineCodeValue). */
  const code = (entrees: Map<string, { valeur: string; parent: string }> | undefined, id: string): string | null => {
    const e = entrees?.get(id);
    if (!e) return null;
    const parent = code(entrees, e.parent);
    return parent === null ? e.valeur : `${parent}.${e.valeur}`;
  };

  // Nom de chaque calendrier, pour le calendrier propre à une tâche (CalendarUID ; -1 : celui du projet).
  const calendriers = new Map(blocs(blocs(texte, "Calendars")[0] ?? "", "Calendar").map((b) => valeurs(b, ["WeekDays", "Exceptions", "WorkWeeks"])).map((v) => [v.UID, v.Name]));
  const noms = new Map<string, string>();
  for (const bloc of blocs(blocs(texte, "Resources")[0] ?? "", "Resource")) {
    const v = valeurs(bloc, ["ExtendedAttribute", "Baseline", "Rates", "AvailabilityPeriods", "TimephasedData"]);
    if (v.Name) noms.set(v.UID, v.Name);
  }
  const ressources = new Map<string, string[]>();
  for (const bloc of blocs(blocs(texte, "Assignments")[0] ?? "", "Assignment")) {
    const v = valeurs(bloc, ["ExtendedAttribute", "Baseline", "TimephasedData"]);
    const n = noms.get(v.ResourceUID);
    if (n && !ressources.get(v.TaskUID)?.includes(n)) ressources.set(v.TaskUID, [...(ressources.get(v.TaskUID) ?? []), n]);
  }

  const taches: TacheLue[] = [];
  // Liens à décalage en pourcentage (LinkLag = le pourcentage, comme le lit MPXJ) : comptés sur la durée du prédécesseur, une fois toutes les tâches lues.
  const enPourcent: { lien: LienLu; pourcent: number }[] = [];
  for (const bloc of blocs(blocs(texte, "Tasks")[0] ?? "", "Task")) {
    const v = valeurs(bloc, ["PredecessorLink", "ExtendedAttribute", "Baseline", "TimephasedData"]);
    // La tâche projet (N° unique 0) et les lignes vides n'y figurent pas.
    if (v.UID === "0" || v.IsNull === "1") continue;
    const reference = blocs(bloc, "Baseline").map((b) => valeurs(b, ["TimephasedData"])).find((b) => b.Number === "0");
    const travail = heures(v.Work);
    const duree = minutes(v.Duration);
    // Marges en dixièmes de minute ; un XML qui tait la marge totale (MPXJ n'écrit pas une marge nulle) la laisse déduire des dates au plus tôt et au plus tard, la marge libre valant alors 0.
    const margeTotale = v.TotalSlack === undefined ? margeParDates({ debutTot: instant(v.EarlyStart), finTot: instant(v.EarlyFinish), debutTard: instant(v.LateStart), finTard: instant(v.LateFinish) }, v.ActualStart !== undefined, v.ConstraintType === "1", journee) : Number(v.TotalSlack) / (10 * minutesJour);
    const champs: Record<string, Valeur> = {
      debutRef: instant(reference?.Start),
      finRef: instant(reference?.Finish),
      debutReel: instant(v.ActualStart),
      finReel: instant(v.ActualFinish),
      echeance: instant(v.Deadline),
      critique: v.Critical === undefined ? null : v.Critical === "1",
      wbs: v.WBS || null,
      notes: v.Notes?.trim() || null,
      ressources: ressources.get(v.UID)?.join("; ") ?? null,
      contrainte: CONTRAINTES[Number(v.ConstraintType ?? 0)] ?? null,
      travail: travail || null,
      cout: Number(v.Cost ?? 0) / 100 || null,
      dureePrevue: duree === null ? null : duree / (ECOULES.has(Number(v.DurationFormat ?? 7)) ? 1440 : minutesJour),
      margeTotale,
      margeLibre: v.FreeSlack === undefined ? (margeTotale === null ? null : 0) : Number(v.FreeSlack) / (10 * minutesJour),
      dateContrainte: instant(v.ConstraintDate),
      inactive: v.Active === "0" ? true : null,
      calendrier: v.CalendarUID && v.CalendarUID !== "-1" ? calendriers.get(v.CalendarUID) || null : null,
    };
    for (const e of blocs(bloc, "ExtendedAttribute").map((b) => valeurs(b))) {
      const interne = NOMS_PAR_ID.get(Number(e.FieldID)) ?? "";
      const p = champPerso(interne);
      if (p && e.Value !== undefined && e.Value !== "") champs[p.id] = valeurPerso(p.type, e.Value, interne, cal);
    }
    for (const e of blocs(bloc, "OutlineCode").map((b) => valeurs(b))) {
      const p = champPerso(NOMS_PAR_ID.get(Number(e.FieldID)) ?? "");
      if (p) champs[p.id] = code(codes.get(e.FieldID), e.ValueID) || null;
    }
    for (const id of Object.keys(champs)) if (champs[id] === null) delete champs[id];
    const liens: LienLu[] = blocs(bloc, "PredecessorLink").map((b) => valeurs(b)).map((l) => {
      const format = Number(l.LagFormat ?? 7);
      const minutes = Number(l.LinkLag ?? 0) / 10;
      const lien: LienLu = { de: l.PredecessorUID, type: LIENS[Number(l.Type ?? 1)] ?? "FD", decalage: POURCENTS.has(format) ? 0 : minutes / (ECOULES.has(format) ? 1440 : cal.minutesParJour || 480) };
      if (POURCENTS.has(format)) enPourcent.push({ lien, pourcent: Number(l.LinkLag ?? 0) });
      return lien;
    });
    taches.push({
      cle: v.UID,
      numero: Number(v.UID),
      rang: taches.length + 1,
      nom: v.Name ?? "",
      niveau: Number(v.OutlineLevel ?? 1),
      parent: null,
      recap: false,
      jalon: v.Milestone === "1",
      debut: instant(v.Start),
      fin: instant(v.Finish),
      avancement: v.PercentComplete === undefined ? null : Number(v.PercentComplete),
      champs,
      liens,
    });
  }
  const durees = new Map(taches.map((t) => [t.cle, typeof t.champs.dureePrevue === "number" ? t.champs.dureePrevue : null]));
  for (const { lien, pourcent } of enPourcent) lien.decalage = decalagePourcent(pourcent, durees.get(lien.de) ?? null);
  hierarchie(taches);
  return {
    format: "mspdi",
    fichier: nom,
    titre: projet.Title || sansExtension(nom),
    dateEtat: instant(projet.StatusDate),
    debut: instant(projet.StartDate),
    fin: instant(projet.FinishDate),
    taches,
    champs: listerChamps(taches, DEFINITIONS_MS_PROJECT, alias),
    avertissements: [],
  };
}

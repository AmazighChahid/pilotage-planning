// Outils des essais de lecture : jeu d'essai par MPLAN_PROJET, valeurs de référence de MPXJ (JSON) et comparaison tâche par tâche.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PlanningLu, TacheLue, Valeur } from "../types";
import { instant } from "./commun";

/** Dossier du jeu d'essai. */
export const JEU = join(process.env.MPLAN_PROJET ?? "", "essais", "jeu-essai");

/** Fichier du jeu d'essai, prêt pour lirePlanning. */
export const fichier = (chemin: string) => ({ nom: chemin.split(/[\\/]/).pop()!, octets: new Uint8Array(readFileSync(join(JEU, chemin))) });

/** Tâche telle que MPXJ l'écrit en JSON (champs utiles aux essais). */
export type TacheMpxj = Record<string, unknown> & { unique_id: number; id?: number; activity_id?: string; name?: string; null?: boolean; outline_level?: number; parent_task_unique_id?: number };
export interface Mpxj { property_values: Record<string, unknown>; tasks: TacheMpxj[]; resources?: { unique_id: number; name?: string }[]; assignments?: { task_unique_id: number; resource_unique_id?: number }[] }

export const lireMpxj = (chemin: string): Mpxj => JSON.parse(readFileSync(join(JEU, chemin), "utf8"));

/** Minute d'une date : la comparaison se fait à la minute. */
const minute = (v: number | null | undefined) => (v === null || v === undefined ? null : Math.floor(v / 60000));
const dateMpxj = (v: unknown) => minute(instant(v as string | undefined));

// Types de lien de MPXJ → types de l'app.
const LIENS: Record<string, string> = { FS: "FD", SS: "DD", FF: "FF", SF: "DF" };
// Champs personnalisés de MPXJ → préfixe de l'app.
const PERSO: Record<string, string> = { text: "texte", number: "nombre", flag: "indicateur", date: "date", start: "debut", finish: "fin", duration: "duree", cost: "cout", outline_code: "code" };

/** Valeur d'un champ de l'app ramenée à une forme comparable : date à la minute, nombre arrondi. */
const comparable = (v: Valeur | undefined, type: "date" | "autre"): unknown => (v === undefined || v === null ? null : type === "date" ? minute(v as number) : typeof v === "number" ? Math.round(v * 1000) / 1000 : v);

/** Écarts entre les tâches lues et celles de MPXJ, par clé : hiérarchie, dates à la minute, avancement, jalons, récapitulatives, liens, références, ressources, champs personnalisés (sauf ceux de `ignorer`). */
export function ecarts(lu: PlanningLu, mpxj: Mpxj, options: { cle: (t: TacheMpxj) => string; exclure: (t: TacheMpxj) => boolean; minutesParJour: number; references?: boolean; ressources?: boolean; perso?: boolean; ignorer?: string[] }): string[] {
  const resultat: string[] = [];
  const attendues = mpxj.tasks.filter((t) => !t.null && !options.exclure(t)).sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
  const cleParUid = new Map(mpxj.tasks.map((t) => [t.unique_id, options.cle(t)]));
  const lues = new Map<string, TacheLue>(lu.taches.map((t) => [t.cle, t]));
  if (lu.taches.length !== attendues.length) resultat.push(`nombre de tâches : ${lu.taches.length} lues, ${attendues.length} attendues`);
  const noms = new Map((mpxj.resources ?? []).map((r) => [r.unique_id, r.name]));
  attendues.forEach((a, i) => {
    const cle = options.cle(a);
    const t = lues.get(cle);
    if (!t) return void resultat.push(`${cle} : absente`);
    const parentUid = a.parent_task_unique_id;
    const parent = parentUid === undefined || options.exclure(mpxj.tasks.find((x) => x.unique_id === parentUid)!) ? null : cleParUid.get(parentUid) ?? null;
    const attendu: Record<string, unknown> = {
      rang: i + 1, nom: a.name ?? "", niveau: a.outline_level, parent, recap: a.summary === true, jalon: a.milestone === true,
      debut: dateMpxj(a.start), fin: dateMpxj(a.finish), avancement: Math.round(Number(a.percent_complete ?? 0) * 1000) / 1000,
      liens: JSON.stringify(((a.predecessors ?? []) as Record<string, unknown>[]).map((p) => [cleParUid.get(p.predecessor_task_unique_id as number), LIENS[p.type as string], Math.round((Number(p.lag ?? 0) / 60 / options.minutesParJour) * 1000) / 1000]).sort()),
    };
    const obtenu: Record<string, unknown> = {
      rang: t.rang, nom: t.nom, niveau: t.niveau, parent: t.parent, recap: t.recap, jalon: t.jalon, debut: minute(t.debut), fin: minute(t.fin), avancement: Math.round((t.avancement ?? 0) * 1000) / 1000,
      liens: JSON.stringify(t.liens.map((l) => [l.de, l.type, Math.round(l.decalage * 1000) / 1000]).sort()),
    };
    if (options.references) {
      attendu.debutRef = dateMpxj(a.baseline_start);
      attendu.finRef = dateMpxj(a.baseline_finish);
      obtenu.debutRef = comparable(t.champs.debutRef, "date");
      obtenu.finRef = comparable(t.champs.finRef, "date");
    }
    if (options.ressources) {
      attendu.ressources = [...new Set((mpxj.assignments ?? []).filter((x) => x.task_unique_id === a.unique_id).map((x) => noms.get(x.resource_unique_id ?? -1)).filter(Boolean))].sort().join("; ") || null;
      obtenu.ressources = typeof t.champs.ressources === "string" ? t.champs.ressources.split("; ").sort().join("; ") : null;
    }
    if (options.perso) {
      // Champs personnalisés renseignés, échéance et notes.
      for (const [k, v] of Object.entries(a)) {
        const m = /^(text|number|flag|date|start|finish|duration|cost|outline_code)(\d+)$/.exec(k);
        if (!m) continue;
        const id = `${PERSO[m[1]]}${m[2]}`;
        if (options.ignorer?.includes(id)) continue;
        // Durée écoulée (unité « e… ») : MPXJ l'écrit en secondes de jours de 24 h.
        const ecoulee = String(a[`${k}_units`] ?? "").startsWith("e");
        attendu[id] = ["date", "start", "finish"].includes(m[1]) ? dateMpxj(v) : m[1] === "duration" ? Math.round((Number(v) / 60 / (ecoulee ? 1440 : options.minutesParJour)) * 1000) / 1000 : v;
        obtenu[id] = comparable(t.champs[id], ["date", "start", "finish"].includes(m[1]) ? "date" : "autre");
      }
      for (const id of Object.keys(t.champs)) if (/^(texte|nombre|indicateur|date|debut|fin|duree|cout|code)\d+$/.test(id) && !(id in attendu) && !options.ignorer?.includes(id)) { attendu[id] = null; obtenu[id] = t.champs[id]; }
      attendu.echeance = dateMpxj(a.deadline);
      obtenu.echeance = comparable(t.champs.echeance, "date");
      attendu.notes = a.notes ?? null;
      obtenu.notes = t.champs.notes ?? null;
    }
    for (const k of Object.keys(attendu)) if (JSON.stringify(attendu[k] ?? null) !== JSON.stringify(obtenu[k] ?? null)) resultat.push(`${cle} ${k} : lu ${JSON.stringify(obtenu[k])}, attendu ${JSON.stringify(attendu[k])}`);
  });
  return resultat;
}

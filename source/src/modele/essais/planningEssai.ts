// Planning d'essai tiré de Test.mpxj.json (jeu d'essai), sans le lot lecture ; copie modifiée pour une mise à jour.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { JOUR, type PlanningLu, type TacheLue, type TypeLien } from "../../types";
import { lireIso } from "../dates";

// Tâche telle que l'écrit MPXJ en JSON : les seules clés lues ici.
interface TacheMpxj {
  unique_id: number;
  id?: number;
  name?: string;
  outline_level?: number;
  parent_task_unique_id?: number;
  summary?: boolean;
  milestone?: boolean;
  start?: string;
  finish?: string;
  percent_complete?: number;
  baseline_start?: string;
  baseline_finish?: string;
  actual_start?: string;
  actual_finish?: string;
  deadline?: string;
  critical?: boolean;
  wbs?: string;
  predecessors?: { predecessor_task_unique_id: number; type: string }[];
}
// Types de lien de MPXJ.
const TYPES: Record<string, TypeLien> = { FS: "FD", SS: "DD", FF: "FF", SF: "DF" };
// Date de MPXJ, absente : null.
const date = (texte?: string) => (texte ? lireIso(texte) : null);

/** Test.mpp lu par MPXJ : 39 tâches, 8 récapitulatives de niveau 1, 8 jalons. */
export function planningEssai(): PlanningLu {
  const json = JSON.parse(readFileSync(join(process.env.MPLAN_PROJET ?? "", "essais", "jeu-essai", "Test.mpxj.json"), "utf8"));
  const taches = (json.tasks as TacheMpxj[])
    .filter((t) => t.unique_id !== 0)
    .map(
      (t, i): TacheLue => ({
        cle: String(t.unique_id),
        numero: t.unique_id,
        rang: i + 1,
        nom: t.name ?? "",
        niveau: t.outline_level ?? 1,
        parent: t.parent_task_unique_id ? String(t.parent_task_unique_id) : null,
        recap: t.summary === true,
        jalon: t.milestone === true,
        debut: date(t.start),
        fin: date(t.finish),
        avancement: t.percent_complete ?? 0,
        champs: { debutRef: date(t.baseline_start), finRef: date(t.baseline_finish), debutReel: date(t.actual_start), finReel: date(t.actual_finish), echeance: date(t.deadline), critique: t.critical === true, wbs: t.wbs ?? null },
        liens: (t.predecessors ?? []).map((p) => ({ de: String(p.predecessor_task_unique_id), type: TYPES[p.type] ?? "FD", decalage: 0 })),
      }),
    );
  return {
    format: "mpp",
    fichier: "Test.mpp",
    titre: json.property_values.project_title,
    dateEtat: date(json.property_values.status_date),
    debut: Math.min(...taches.map((t) => t.debut!)),
    fin: Math.max(...taches.map((t) => t.fin!)),
    taches,
    champs: [{ id: "wbs", titre: "WBS", type: "texte" }, { id: "critique", titre: "Critique", type: "indicateur" }],
    avertissements: [],
  };
}

/** Copie du planning : les tâches de clé numérique ≥ `depuis` glissent de `jours`, les clés `retirees` disparaissent. */
export function planningModifie(planning: PlanningLu, jours: number, depuis: number, retirees: string[] = []): PlanningLu {
  const decaler = (d: number | null) => (d === null ? null : d + jours * JOUR);
  return {
    ...planning,
    fichier: "Test-v2.mpp",
    taches: planning.taches.filter((t) => !retirees.includes(t.cle)).map((t) => (Number(t.cle) >= depuis ? { ...t, debut: decaler(t.debut), fin: decaler(t.fin) } : t)),
  };
}

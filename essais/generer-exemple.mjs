// Fabrique source/src/exemple/taches.ts à partir du jeu d'essai (Test.mpxj.json) : le planning d'exemple embarqué dans l'application.
// Usage : node generer-exemple.mjs   (depuis le dossier essais)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ici = import.meta.dirname;
const json = JSON.parse(readFileSync(join(ici, "jeu-essai", "Test.mpxj.json"), "utf8"));
const minute = (s) => (s ? s.slice(0, 16) : null);
const TYPES = { FS: "FD", SS: "DD", FF: "FF", SF: "DF" };

const taches = json.tasks.filter((t) => t.unique_id !== 0).map((t) => [
  t.unique_id,
  t.name ?? "",
  t.outline_level ?? 1,
  t.parent_task_unique_id || null,
  t.summary === true ? 1 : 0,
  t.milestone === true ? 1 : 0,
  minute(t.start),
  minute(t.finish),
  t.percent_complete ?? 0,
  t.actual_finish ? 1 : 0,
  (t.predecessors ?? []).map((p) => [p.predecessor_task_unique_id, TYPES[p.type] ?? "FD"]),
]);

const texte = `// Planning d'exemple embarqué : les tâches du jeu d'essai (Test.mpp lu par MPXJ). Fichier généré par essais/generer-exemple.mjs, ne pas le modifier à la main.
import type { TypeLien } from "../types";

/** N° unique, nom, niveau, parent, récapitulative, jalon, début, fin, avancement, finie, prédécesseurs. */
export type TacheExemple = [number, string, number, number | null, 0 | 1, 0 | 1, string, string, number, 0 | 1, [number, TypeLien][]];
export const TITRE_EXEMPLE = ${JSON.stringify(json.property_values.project_title)};
export const DATE_ETAT_EXEMPLE = ${JSON.stringify(minute(json.property_values.status_date))};
export const TACHES_EXEMPLE: TacheExemple[] = [
${taches.map((t) => `  ${JSON.stringify(t)},`).join("\n")}
];
`;
writeFileSync(join(ici, "..", "source", "src", "exemple", "taches.ts"), texte, "utf8");
console.log(`${taches.length} tâches écrites dans source/src/exemple/taches.ts`);

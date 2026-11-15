// Export CSV des données : une ligne par élément visible, séparateur « ; », dates JJ/MM/AAAA, BOM UTF-8 pour qu'Excel lise les accents.
import { formater } from "../modele/dates";
import type { DocumentMP, Instant, Vue } from "../types";

const entetes = ["Source", "Élément", "Nature", "N° uniques liés", "Début", "Fin", "Avancement (%)", "Couloirs", "Glissement (j)"];

// Date flottante (R-dates-flottantes), écrite par le seul module de dates.
const date = (instant: Instant) => formater(instant, "JJ/MM/AAAA");

/** Cellule CSV : entre guillemets quand elle contient le séparateur, un guillemet ou un saut de ligne. */
const cellule = (valeur: string | number) => {
  const texte = String(valeur);
  return /[;"\r\n]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte;
};

/** CSV des éléments visibles de la vue, dans l'ordre de la vue. */
export function vueEnCsv(vue: Vue, doc: DocumentMP): string {
  const sources = new Map(doc.sources.map((source) => [source.id, source.nom]));
  const lignes = vue.items.filter((item) => !item.masque).map((item) => [
    sources.get(item.source) ?? item.source,
    item.nom,
    item.genre === "jalon" ? "Jalon" : "Barre",
    item.segments.map((segment) => segment.cle).join(", "),
    date(item.debut),
    date(item.fin),
    Math.round(item.avancement),
    item.couloirs.map((cle) => vue.nomsCouloirs[cle] ?? cle).join(" / "),
    item.precedent ? item.precedent.glissement : "",
  ]);
  return "﻿" + [entetes, ...lignes].map((ligne) => ligne.map(cellule).join(";")).join("\r\n") + "\r\n";
}

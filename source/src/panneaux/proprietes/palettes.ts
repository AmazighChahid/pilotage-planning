// Palettes proposées (F28) : huit suites de couleurs originales, la classique d'abord ; formats de libellé de l'axe par unité (F22).
import { PALETTE } from "../../modele";
import type { UniteAxe } from "../../types";

/** Palettes proposées, dans l'ordre du choix. */
export const PALETTES: { nom: string; couleurs: string[] }[] = [
  { nom: "Classique", couleurs: [...PALETTE] },
  { nom: "Ardoise", couleurs: ["#1F3A5F", "#3D6A99", "#6FA0CF", "#A9C6E3", "#5B6770", "#9AA5AE"] },
  { nom: "Lagune", couleurs: ["#0B4F5C", "#0F7C8A", "#3FA7A3", "#8FD0C2", "#E3B23C", "#C46B3B"] },
  { nom: "Bocage", couleurs: ["#2F5D3A", "#4F8A5B", "#86B36F", "#C3D69B", "#8C6D3F", "#D2B48C"] },
  { nom: "Brique", couleurs: ["#7A2E1D", "#B5523B", "#E08A5E", "#F2C29B", "#6B5B4B", "#A89A8A"] },
  { nom: "Contraste", couleurs: ["#0B5CAD", "#E8871E", "#2A9D8F", "#C8553D", "#6C4AB6", "#8D99AE"] },
  { nom: "Pastel", couleurs: ["#9E8DD6", "#7CC6C0", "#F4C27A", "#EE9C8B", "#A9C98C", "#B9B6C6"] },
  { nom: "Camaïeu violet", couleurs: ["#2A164A", "#4B2882", "#7350B0", "#9E85CC", "#CDBBDC", "#8A8794"] },
];

/** Modèles de libellé proposés pour chaque unité de l'axe ; le premier est celui d'une unité choisie. */
export const FORMATS_AXE: Record<UniteAxe, string[]> = {
  annee: ["AAAA", "AA", "’AA", "Année AAAA"],
  semestre: ["S", "S AAAA", "S AA", "S/AA"],
  trimestre: ["T", "T AAAA", "T AA", "T/AA"],
  mois: ["MMM", "MMMM", "M", "MM", "MMM AA", "MMMM AAAA", "MM/AA"],
  semaine: ["SEM", "JJ/MM", "J MMM", "JJ"],
  jour: ["J", "JJ", "JJJ", "JJJ J", "JJ/MM"],
};

/** Nom de chaque unité de l'axe. */
export const UNITES: [UniteAxe, string][] = [["annee", "Année"], ["semestre", "Semestre"], ["trimestre", "Trimestre"], ["mois", "Mois"], ["semaine", "Semaine"], ["jour", "Jour"]];

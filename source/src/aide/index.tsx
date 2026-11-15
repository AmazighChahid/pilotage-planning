// Aide de Master plan : feuille des raccourcis (?), panneau d'aide (F1), préférences (Ctrl+,), à propos (version, mentions légales, licence, journal des versions), visite guidée du premier éditeur ; table unique des raccourcis ; boutons d'accès de la barre.
import { useEffect } from "react";
import { correspond, useRaccourci } from "../ui";
import "./aide.css";
import { APropos } from "./APropos";
import { ouvrirAide, rejouerVisite, useEtatAide } from "./etat";
import { Feuille } from "./Feuille";
import { Panneau } from "./Panneau";
import { Preferences } from "./Preferences";
import { useRepos } from "./repos";
import { Visite } from "./Visite";

export { BarreAide } from "./Barre";
export { ouvrirAide, rejouerVisite, type CoucheAide } from "./etat";
export { RACCOURCIS, TITRES_ECRANS, type EcranRaccourci, type Raccourci } from "./raccourcis";

/** Champ où « ? » s'écrit : seul lui retient la touche (un bouton, un choix, un onglet ne la retiennent pas). */
const saisieDeTexte = (cible: EventTarget | null): boolean => cible instanceof HTMLElement && (cible.isContentEditable || cible instanceof HTMLTextAreaElement || (cible instanceof HTMLInputElement && ["text", "search", "email", "url", "tel", "password", "number", ""].includes(cible.type)));

/** Feuille des raccourcis, panneau d'aide, fenêtre des préférences, à propos, visite guidée : montés une fois autour des écrans. Sans propriété. */
export function Aide() {
  const { couche } = useEtatAide();
  const repos = useRepos();
  const fermer = () => ouvrirAide(null);
  useEffect(() => {
    const ecouter = (e: KeyboardEvent) => {
      if (!correspond(e, "?") || saisieDeTexte(e.target)) return;
      e.preventDefault();
      ouvrirAide("raccourcis");
    };
    window.addEventListener("keydown", ecouter);
    return () => window.removeEventListener("keydown", ecouter);
  }, []);
  useRaccourci("F1", () => ouvrirAide(couche === "aide" ? null : "aide"), { dansLesChamps: true });
  useRaccourci("Ctrl+,", () => ouvrirAide("preferences"), { dansLesChamps: true });
  return (
    <>
      <Feuille ouverte={couche === "raccourcis"} fermer={fermer} />
      <Panneau ouvert={couche === "aide"} fermer={fermer} raccourcis={() => ouvrirAide("raccourcis")} visite={rejouerVisite} />
      <Preferences ouverte={couche === "preferences"} fermer={fermer} />
      <APropos ouverte={couche === "apropos"} fermer={fermer} />
      <Visite repos={repos} />
    </>
  );
}

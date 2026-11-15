// Anonymisation (F53) : les textes d'un document remplacés par des libellés neutres et stables, pour le partager lors d'un dépannage ; dates, structure, styles et liaisons gardés.
import type { Condition, DocumentMP, Filtre, Valeur } from "../types";

// Texte qui ne porte aucun mot d'origine : vide, nombre, date.
const sur = (texte: string) => /^[\d\s.,:T+-]*$/.test(texte);

/** Copie du document sans aucun texte d'origine : sources, tâches, éléments, natures, couloirs, objets, règles, titres, en-têtes et pieds renommés ; champs texte vidés ; logo et images retirés. */
export function anonymiser(doc: DocumentMP): DocumentMP {
  const copie = structuredClone(doc);
  const g = copie.graphique;

  // Nom de tâche → « Tâche <clé> » : un même nom donne partout le même libellé, d'un instantané à l'autre comme dans les ancêtres et les couloirs.
  const noms = new Map<string, string>();
  const pris = new Set<string>();
  const nomDeTache = (nom: string, cle: string): string => {
    if (!noms.has(nom)) {
      let libelle = `Tâche ${cle}`;
      for (let n = 2; pris.has(libelle); n++) libelle = `Tâche ${cle}-${n}`;
      noms.set(nom, libelle);
      pris.add(libelle);
    }
    return noms.get(nom)!;
  };
  copie.instantanes.forEach((instantane, i) => {
    instantane.libelle = `Mise à jour ${i + 1}`;
    for (const planning of Object.values(instantane.plannings)) {
      for (const tache of planning.taches) {
        tache.nom = nomDeTache(tache.nom, tache.cle);
        // Toute valeur texte (champs texte, notes, ressources, WBS, codes) est vidée ; dates, nombres et indicateurs restent.
        for (const [champ, valeur] of Object.entries(tache.champs)) if (typeof valeur === "string") tache.champs[champ] = null;
      }
    }
  });

  // Valeur de condition : le libellé neutre d'un nom de tâche, sinon « Texte » pour tout texte qui n'est ni nombre ni date.
  const valeurNeutre = (v: Valeur): Valeur => (typeof v === "string" ? (noms.get(v) ?? (sur(v) ? v : "Texte")) : v);
  const condition = (c: Condition) => (c.valeur = Array.isArray(c.valeur) ? c.valeur.map(valeurNeutre) : valeurNeutre(c.valeur));
  const filtre = (f: Filtre | null) => f?.conditions.forEach(condition);
  // Clé « champ=valeur/… » (couloir, ligne) avec ses valeurs rendues neutres ; null si une valeur garde un texte d'origine.
  const cleNeutre = (cle: string): string | null => {
    const morceaux = cle.split("/").map((morceau) => {
      const egal = morceau.indexOf("=");
      const [champ, valeur] = [morceau.slice(0, egal), morceau.slice(egal + 1)];
      const neutre = champ === "source" ? valeur : (noms.get(valeur) ?? (sur(valeur) ? valeur : null));
      return neutre === null ? null : `${champ}=${neutre}`;
    });
    return morceaux.includes(null) ? null : morceaux.join("/");
  };
  // Clé de légende : « couleur:<valeur> » rendue neutre, les autres (règle, symbole, nature) gardées.
  const cleLegende = (cle: string): string | null => {
    if (!cle.startsWith("couleur:")) return cle;
    const valeur = cle.slice(8);
    const neutre = noms.get(valeur) ?? (sur(valeur) ? valeur : null);
    return neutre === null ? null : `couleur:${neutre}`;
  };

  copie.titre = "Document anonymisé";
  copie.sources.forEach((source, i) => {
    source.nom = `Sous-projet n° ${i + 1}`;
    source.fichier = `Sous-projet n° ${i + 1}${/\.[^.]+$/.exec(source.fichier)?.[0] ?? ""}`;
    filtre(source.selection.filtre);
  });
  g.elements.forEach((element, i) => {
    if (element.nom !== null) element.nom = `${element.genre === "jalon" ? "Jalon" : "Phase"} ${i + 1}`;
    element.court = null;
  });
  g.titre.texte &&= "Titre";
  g.titre.sousTitre &&= "Sous-titre";
  for (const bord of [g.entete, g.pied]) for (const cote of ["gauche", "centre", "droite"] as const) bord[cote] &&= "Texte";
  g.logo = null;
  g.natures.forEach((nature, i) => (nature.nom = `Nature ${i + 1}`));
  g.regles.forEach((regle, i) => {
    regle.nom = `Règle ${i + 1}`;
    regle.legende = null;
    filtre(regle.filtre);
  });
  filtre(g.filtre);
  g.objets.forEach((objet, i) => {
    objet.texte &&= `Texte ${i + 1}`;
    objet.image = null;
  });
  for (const retouche of Object.values(g.retouches)) {
    if (retouche.ligne === undefined) continue;
    const ligne = cleNeutre(retouche.ligne);
    if (ligne === null) delete retouche.ligne;
    else retouche.ligne = ligne;
  }
  g.nomsCouloirs = Object.fromEntries(Object.keys(g.nomsCouloirs).flatMap((cle, i) => { const neutre = cleNeutre(cle); return neutre === null ? [] : [[neutre, `Couloir ${i + 1}`] as const]; }));
  g.legende.titre = "Légende";
  g.legende.textes = Object.fromEntries(Object.keys(g.legende.textes).flatMap((cle, i) => { const neutre = cleLegende(cle); return neutre === null ? [] : [[neutre, `Entrée ${i + 1}`] as const]; }));
  g.legende.masquees = g.legende.masquees.flatMap((cle) => cleLegende(cle) ?? []);
  return copie;
}

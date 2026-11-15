// Pièces partagées par le panneau d'affectation et le format d'un élément : pastille de couleur d'un élément, choix de la nature (R-nature), téléchargement d'un texte.
import type { Nature } from "../../types";
import "./communs.css";

/** Pastille d'un élément : carré arrondi pour une barre, losange pour un jalon ; contour seul quand il n'a pas de couleur. */
export function Teinte({ couleur, jalon = false }: { couleur: string | null; jalon?: boolean }) {
  return <span className={`mp-teinte${jalon ? " jalon" : ""}${couleur ? "" : " sans"}`} style={couleur ? { background: couleur } : undefined} aria-hidden="true" />;
}

export interface ProprietesChoixNature {
  natures: Nature[];
  /** Nature choisie ; null = sans nature ; undefined = valeurs mixtes (plusieurs éléments). */
  valeur: string | null | undefined;
  onChange: (nature: string | null) => void;
}

/** Natures du graphique en puces à pastille, plus « Sans nature » : un clic pose la nature. */
export function ChoixNature({ natures, valeur, onChange }: ProprietesChoixNature) {
  const options: { id: string | null; nom: string; couleur: string | null }[] = [...natures, { id: null, nom: "Sans nature", couleur: null }];
  return (
    <div className="mp-natures" role="radiogroup" aria-label="Nature">
      {options.map((n) => (
        <button key={n.id ?? "aucune"} type="button" role="radio" aria-checked={valeur === n.id} className="mp-nature" onClick={() => onChange(n.id)}>
          <Teinte couleur={n.couleur} />
          {n.nom}
        </button>
      ))}
    </div>
  );
}

/** Fait télécharger un texte sous le nom donné. */
export function telecharger(nom: string, texte: string, type: string) {
  const url = URL.createObjectURL(new Blob([texte], { type }));
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nom;
  lien.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Contrôles des panneaux de format : rangée d'une propriété (libellé, provenance, « rendre aux réglages »), pastilles de couleur avec couleur libre, choix par pictogrammes, section, champ de date.
import { useId, type ReactNode } from "react";
import { COULEURS, enIso, lireIso } from "../../modele";
import type { Instant } from "../../types";
import { BoutonIcone, CadreChamp, Icone } from "../../ui";
import type { Commun } from "./logique";

/** Section du panneau : un titre discret, puis ses rangées. */
export function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="fmt-section">
      <h3>{titre}</h3>
      {children}
    </section>
  );
}

export interface ProprietesPropriete {
  libelle: string;
  /** Provenance affichée sous le libellé ; absente pour un objet. */
  origine?: string;
  /** La valeur vient d'une retouche : le bouton « rendre aux réglages » paraît. */
  retouche?: boolean;
  onRendre?: () => void;
  /** Contrôle sur toute la largeur, sous le libellé. */
  large?: boolean;
  essai?: string;
  children: ReactNode;
}

/** Rangée d'une propriété : libellé et provenance à gauche, contrôle, puis « rendre aux réglages » quand la valeur est retouchée. */
export function Propriete({ libelle, origine, retouche, onRendre, large, essai, children }: ProprietesPropriete) {
  return (
    <div className={`fmt-propriete${large ? " large" : ""}`} data-essai={essai}>
      <div className="fmt-libelle">
        <span>{libelle}</span>
        {origine && <small className={`fmt-origine${retouche ? " retouche" : ""}`} data-essai={essai ? `${essai}-origine` : undefined}>{origine}</small>}
      </div>
      <div className="fmt-controle">{children}</div>
      <div className="fmt-rendre">{retouche && onRendre && <BoutonIcone icone="annuler" libelle="Rendre aux réglages" taille="petit" onClick={onRendre} data-essai={essai ? `${essai}-rendre` : undefined} />}</div>
    </div>
  );
}

export interface ProprietesTeintes {
  couleurs: string[];
  valeur: Commun<string | null>;
  onChange: (couleur: string | null) => void;
  /** Libellé de l'option sans couleur (« Aucune », « Automatique ») ; absent : pas d'option sans couleur. */
  sansCouleur?: string;
  libelle: string;
}

/** Pastilles des couleurs du graphique, option sans couleur, puis couleur libre (sélecteur du système) qui montre la couleur courante quand elle n'est pas dans la liste. */
export function Teintes({ couleurs, valeur, onChange, sansCouleur, libelle }: ProprietesTeintes) {
  const courante = valeur.mixte ? undefined : valeur.valeur;
  const normale = (c: string | null | undefined) => c?.toUpperCase() ?? c;
  const libre = courante && !couleurs.some((c) => normale(c) === normale(courante)) ? courante : null;
  return (
    <div className="fmt-teintes" role="radiogroup" aria-label={libelle}>
      {sansCouleur && (
        <button type="button" role="radio" aria-checked={courante === null} className="fmt-teinte sans" title={sansCouleur} aria-label={sansCouleur} onClick={() => onChange(null)} />
      )}
      {couleurs.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={normale(courante) === normale(c)} className="fmt-teinte" style={{ background: c }} title={c} aria-label={c} onClick={() => onChange(c)} />
      ))}
      <label className={`fmt-teinte libre${libre ? " posee" : ""}`} title="Couleur libre" style={libre ? { background: libre } : undefined} aria-checked={libre !== null} role="radio">
        {!libre && <Icone nom="plus" taille={12} />}
        <input type="color" aria-label="Couleur libre" value={courante && courante.startsWith("#") && courante.length === 7 ? courante : COULEURS.violet} onChange={(ev) => onChange(ev.target.value.toUpperCase())} />
      </label>
      {valeur.mixte && <span className="fmt-mixte">mixte</span>}
    </div>
  );
}

export interface Picto<T extends string> {
  valeur: T;
  libelle: string;
  dessin: ReactNode;
}

/** Choix exclusif par pictogrammes (forme, motif, symbole, alignement) ; mixte : aucun n'est enfoncé. */
export function Pictos<T extends string>({ options, valeur, onChange, libelle }: { options: Picto<T>[]; valeur: Commun<T>; onChange: (v: T) => void; libelle: string }) {
  return (
    <div className="fmt-pictos" role="radiogroup" aria-label={libelle}>
      {options.map((o) => (
        <button key={o.valeur} type="button" role="radio" aria-checked={!valeur.mixte && valeur.valeur === o.valeur} className="fmt-picto" title={o.libelle} aria-label={o.libelle} onClick={() => onChange(o.valeur)}>
          {o.dessin}
        </button>
      ))}
    </div>
  );
}

/** Bouton bascule à pictogramme (gras, italique, tirets) ; mixte : à moitié enfoncé. */
export function BasculePicto({ valeur, onChange, libelle, dessin }: { valeur: Commun<boolean>; onChange: (v: boolean) => void; libelle: string; dessin: ReactNode }) {
  return (
    <button type="button" className={`fmt-picto${valeur.mixte ? " mixte" : ""}`} aria-pressed={valeur.mixte ? "mixed" : valeur.valeur} title={libelle} aria-label={libelle} onClick={() => onChange(valeur.mixte ? true : !valeur.valeur)}>
      {dessin}
    </button>
  );
}

/** Champ de date du système, au jour près ; la date se lit comme une date flottante (R-dates-flottantes). */
export function ChampDate({ libelle, valeur, onChange }: { libelle: string; valeur: Instant; onChange: (date: Instant) => void }) {
  const id = useId();
  return (
    <CadreChamp id={id} libelle={libelle}>
      <input id={id} type="date" className="fmt-date chiffres" value={enIso(valeur)} onChange={(ev) => { const lu = lireIso(ev.target.value); if (lu !== null) onChange(lu); }} />
    </CadreChamp>
  );
}

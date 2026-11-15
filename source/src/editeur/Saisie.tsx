// Édition sur place d'un texte de la page (objet, libellé court, couloir, titre, entrée de légende) : un champ posé dans la scène, à la police et à la taille de la page, qui suit le zoom.
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { famille } from "../rendu/dessin";
import type { Boite, StyleTexte } from "../types";

/** Texte en cours d'édition : ce qu'il désigne, où il s'écrit, son apparence. */
export interface Edition {
  sorte: "objet" | "court" | "couloir" | "titre" | "sousTitre" | "legende";
  id: string;
  boite: Boite;
  valeur: string;
  /** Apparence du texte, couleur comprise ; `fond` : le fond de la page sous le champ. */
  style: StyleTexte;
  fond: string;
  /** Texte sur plusieurs lignes : Entrée passe à la ligne, Ctrl+Entrée valide. */
  multiligne: boolean;
}

/** Champ d'édition posé dans le repère de la page ; Entrée (Ctrl+Entrée sur plusieurs lignes) ou un clic ailleurs valide, Échap annule. */
export function Saisie({ edition, onValider, onAnnuler }: { edition: Edition; onValider: (valeur: string) => void; onAnnuler: () => void }) {
  const [valeur, setValeur] = useState(edition.valeur);
  const champ = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  // Un seul envoi : Entrée valide, puis la perte du focus ne revalide pas.
  const fini = useRef(false);
  useLayoutEffect(() => {
    champ.current?.focus({ preventScroll: true });
    champ.current?.select();
  }, []);
  const finir = (garder: boolean) => {
    if (fini.current) return;
    fini.current = true;
    if (garder) onValider(valeur);
    else onAnnuler();
  };
  const touche = (e: KeyboardEvent) => {
    // Les touches de l'éditeur (Suppr, flèches, Ctrl+A) restent au champ.
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); finir(false); }
    else if (e.key === "Enter" && (!edition.multiligne || e.ctrlKey || e.metaKey)) { e.preventDefault(); finir(true); }
  };
  const s = edition.style, lignes = valeur.split("\n").length;
  const h = Math.max(edition.boite.h, edition.multiligne ? lignes * s.taille * 1.3 + 10 : s.taille * 1.5);
  const style = { color: s.couleur, background: edition.fond, fontFamily: famille(s.police), fontSize: s.taille, fontWeight: s.gras ? 600 : 400, fontStyle: s.italique ? "italic" : "normal", textAlign: s.alignement === "centre" ? "center" : s.alignement === "droite" ? "right" : "left" } as const;
  return (
    <foreignObject x={edition.boite.x} y={edition.boite.y} width={Math.max(edition.boite.l, 40)} height={h} className="ed-saisie" data-essai="saisie">
      {edition.multiligne
        ? <textarea ref={champ} className="ed-saisie-champ multiligne" style={style} value={valeur} aria-label="Texte" onChange={(e) => setValeur(e.target.value)} onKeyDown={touche} onBlur={() => finir(true)} />
        : <input ref={champ} className="ed-saisie-champ" style={style} value={valeur} aria-label="Texte" onChange={(e) => setValeur(e.target.value)} onKeyDown={touche} onBlur={() => finir(true)} />}
    </foreignObject>
  );
}

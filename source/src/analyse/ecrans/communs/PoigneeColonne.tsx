// Poignée de colonne : posée au bord droit d'un titre de colonne, on la tire pour élargir ou rétrécir la colonne ; double-clic, la colonne reprend sa largeur d'origine.
//
//   Grille : <PoigneeColonne onLargeur={(px) => setLargeur(c.id, px)} onOrigine={() => oublierLargeur(c.id)} /> — la largeur est tenue par l'appelant.
//   Tableau HTML : <th>Titre<PoigneeColonne /></th> dans la première ligne — au premier geste, le tableau passe en disposition fixe, à ses largeurs du moment.
import { useRef, type PointerEvent } from "react";

const MINIMUM = 40;

export interface ProprietesPoigneeColonne {
  /** Nouvelle largeur de la colonne, en pixels ; sans lui, la poignée règle le `<th>` qui la porte. */
  onLargeur?: (largeur: number) => void;
  /** Double-clic ; sans lui, le `<th>` reprend la largeur qu'il avait au premier geste. */
  onOrigine?: () => void;
}

/** Titres de la première ligne d'un tableau ; au premier appel, chacun garde sa largeur affichée (et la note comme origine) et le tableau passe en disposition fixe. */
function figer(table: HTMLTableElement): HTMLTableCellElement[] {
  const titres = [...table.rows[0].cells];
  if (table.dataset.ajustee !== undefined) return titres;
  const largeurs = titres.map((t) => t.getBoundingClientRect().width);
  titres.forEach((t, rang) => {
    t.dataset.origine = String(largeurs[rang]);
    t.style.width = `${largeurs[rang]}px`;
  });
  table.dataset.ajustee = "";
  return titres;
}

/** Largeur d'un titre ; le tableau prend la somme de ses colonnes. */
function poser(titre: HTMLTableCellElement, largeur: number) {
  const table = titre.closest("table")!;
  const titres = figer(table);
  titre.style.width = `${largeur}px`;
  table.style.width = `${titres.reduce((somme, t) => somme + parseFloat(t.style.width), 0)}px`;
}

export function PoigneeColonne({ onLargeur, onOrigine }: ProprietesPoigneeColonne) {
  const depart = useRef<{ x: number; largeur: number } | null>(null);
  const regler = (cellule: HTMLElement, largeur: number) => (onLargeur ? onLargeur(largeur) : poser(cellule as HTMLTableCellElement, largeur));
  const saisir = (evenement: PointerEvent<HTMLSpanElement>) => {
    if (evenement.button !== 0) return;
    evenement.preventDefault();
    evenement.currentTarget.setPointerCapture(evenement.pointerId);
    depart.current = { x: evenement.clientX, largeur: evenement.currentTarget.parentElement!.getBoundingClientRect().width };
  };
  const tirer = (evenement: PointerEvent<HTMLSpanElement>) => {
    if (!depart.current) return;
    regler(evenement.currentTarget.parentElement!, Math.max(MINIMUM, Math.round(depart.current.largeur + evenement.clientX - depart.current.x)));
  };
  const lacher = () => {
    depart.current = null;
  };
  const rendre = (cellule: HTMLElement) => {
    if (onOrigine) onOrigine();
    else if (cellule.dataset.origine) poser(cellule as HTMLTableCellElement, Number(cellule.dataset.origine));
  };
  return <span className="poignee-colonne" aria-hidden="true" title="Tirer pour régler la largeur ; double-clic : largeur d'origine" onPointerDown={saisir} onPointerMove={tirer} onPointerUp={lacher} onPointerCancel={lacher} onDoubleClick={(evenement) => rendre(evenement.currentTarget.parentElement!)} data-essai="poignee-colonne" />;
}

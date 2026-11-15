// Statut d'un indicateur : conforme, vigilance, alerte ou non mesuré ; la forme de la marque et le libellé disent l'état, jamais la couleur seule.
//
//   <Statut etat="vigilance" />
//   <Statut etat="alerte" libelle="Hors seuil" />
//   <Statut etat="nonMesure" compact />     la marque seule, son libellé au survol
import { Infobulle, MarqueTon, Pastille, type Ton } from "../../../ui";

export type EtatStatut = "conforme" | "vigilance" | "alerte" | "nonMesure";

export const LIBELLES_STATUT: Record<EtatStatut, string> = { conforme: "Conforme", vigilance: "Vigilance", alerte: "Alerte", nonMesure: "Non mesuré" };
/** Ton de chaque état, pour colorer autre chose qu'une pastille (une ligne de grille, une tuile). */
export const TONS_STATUT: Record<EtatStatut, Ton> = { conforme: "favorable", vigilance: "avertissement", alerte: "defavorable", nonMesure: "discret" };

export interface ProprietesStatut {
  etat: EtatStatut;
  /** Libellé à la place de celui de l'état. */
  libelle?: string;
  /** La marque seule : le libellé passe en infobulle. */
  compact?: boolean;
}

export function Statut({ etat, libelle = LIBELLES_STATUT[etat], compact = false }: ProprietesStatut) {
  if (!compact) return <Pastille ton={TONS_STATUT[etat]}>{libelle}</Pastille>;
  return (
    <Infobulle contenu={libelle}>
      <span className="st-compact" role="img" aria-label={libelle} data-etat={etat}><MarqueTon ton={TONS_STATUT[etat]} taille={14} /></span>
    </Infobulle>
  );
}

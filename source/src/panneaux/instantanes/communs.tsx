// Pièces communes à l'écran des changements et au panneau des instantanés : saisie d'une date flottante, date courte, sens d'un écart.
import { useId } from "react";
import { enIso, formater, lireIso } from "../../modele";
import type { Instant } from "../../types";
import { CadreChamp, Tendance } from "../../ui";
import { texteEcart } from "./logique";

/** Saisie d'une date par le sélecteur du navigateur ; une saisie incomplète n'est pas transmise. */
export function ChampDate({ libelle, valeur, onChange }: { libelle: string; valeur: Instant; onChange: (date: Instant) => void }) {
  const id = useId();
  return (
    <CadreChamp id={id} libelle={libelle}>
      <input id={id} type="date" className="ins-date chiffres" value={enIso(valeur)} onChange={(ev) => { const lu = lireIso(ev.target.value); if (lu !== null) onChange(lu); }} />
    </CadreChamp>
  );
}

/** Date courte des tableaux : JJ/MM/AA ; tiret quand elle manque. */
export const dateCourte = (instant: Instant | null | undefined): string => (instant === null || instant === undefined ? "—" : formater(instant, "JJ/MM/AA"));

/** Écart en jours lu comme une tendance : plus tard (défavorable), plus tôt (favorable), égal. */
export function Ecart({ jours, forme = "texte" }: { jours: number; forme?: "texte" | "pastille" }) {
  return <Tendance sens={jours > 0 ? "plusTard" : jours < 0 ? "plusTot" : "egal"} lecture={jours > 0 ? "defavorable" : jours < 0 ? "favorable" : "neutre"} valeur={texteEcart(jours)} forme={forme} />;
}

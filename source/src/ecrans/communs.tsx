// Briques communes des écrans : marque, bascule d'habillage, dépôt de fichiers sur toute la page, formats lus, textes (pluriel, date, taille, erreur).
import { AnimatePresence, motion } from "motion/react";
import { useId, useRef, useState, type DragEvent, type MouseEvent, type ReactNode } from "react";
import { recusDuDepot, type Recu } from "../fichiers";
import icone from "../icone.svg";
import { enIso, formater, lireIso } from "../modele";
import type { FormatSource, Instant } from "../types";
import { basculerHabillage, BoutonIcone, CadreChamp, formaterNombre, Icone, naissance, useDire, useHabillage } from "../ui";

export const texteErreur = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export const pluriel = (n: number, mot: string, forme = `${mot}s`): string => `${formaterNombre(n)} ${n > 1 ? forme : mot}`;

/** Date d'un planning (instant flottant), en JJ/MM/AAAA. */
export const datePlanning = (instant: Instant | null): string => (instant === null ? "—" : formater(instant, "JJ/MM/AAAA"));

const FORMAT_HORODATE = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const FORMAT_HEURE = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** Heure réelle (ouverture, enregistrement) : « à 14:32 » aujourd'hui, « hier à 09:10 », sinon la date. */
export function horodate(ms: number): string {
  const jour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const ecart = Math.round((jour(new Date()) - jour(new Date(ms))) / 86_400_000);
  if (ecart === 0) return `aujourd'hui à ${FORMAT_HEURE.format(ms)}`;
  if (ecart === 1) return `hier à ${FORMAT_HEURE.format(ms)}`;
  return `le ${FORMAT_HORODATE.format(ms).replace(" ", " à ")}`;
}

export function tailleLisible(octets: number): string {
  if (octets < 1024) return formaterNombre(octets, { unite: "o" });
  if (octets < 1024 * 1024) return formaterNombre(octets / 1024, { decimales: 0, unite: "Ko" });
  return formaterNombre(octets / 1024 / 1024, { decimales: 1, unite: "Mo" });
}

/** Libellé court de chaque format lu. */
export const FORMATS: Record<FormatSource, string> = { mpp: "MS Project", mspdi: "XML MS Project", xer: "Primavera P6", excel: "Excel", csv: "CSV" };

/** Saisie d'une date flottante par le sélecteur de date du navigateur. */
export function ChampDate({ libelle, valeur, onChange, aide }: { libelle: string; valeur: Instant | null; onChange: (v: Instant | null) => void; aide?: ReactNode }) {
  const id = useId();
  return (
    <CadreChamp id={id} libelle={libelle} aide={aide}>
      <input id={id} type="date" className="ec-date" value={valeur === null ? "" : enIso(valeur)} onChange={(e) => onChange(lireIso(e.target.value))} />
    </CadreChamp>
  );
}

/** Marque de l'application en tête des écrans ; `seule` : le logo sans le nom. */
export function Marque({ seule = false }: { seule?: boolean }) {
  return (
    <div className="ec-marque">
      <img className="ec-logo" src={icone} alt="" width={28} height={28} />
      {!seule && <b>Master <span>plan</span></b>}
    </div>
  );
}

/** Bascule d'habillage sombre / clair, partie du centre du bouton ; un échec est dit. */
export function BoutonHabillage() {
  const dire = useDire();
  const habillage = useHabillage();
  const basculer = (evenement: MouseEvent<HTMLButtonElement>) => {
    const cadre = evenement.currentTarget.getBoundingClientRect();
    basculerHabillage({ x: cadre.left + cadre.width / 2, y: cadre.top + cadre.height / 2 }).catch((e: unknown) => dire(`Bascule d'habillage impossible : ${texteErreur(e)}`, { ton: "erreur" }));
  };
  return <BoutonIcone icone={habillage === "sombre" ? "soleil" : "lune"} libelle={habillage === "sombre" ? "Habillage clair" : "Habillage sombre"} placementInfobulle="bottom" onClick={basculer} data-essai="habillage" />;
}

/** Dépôt de fichiers sur toute la zone qui reçoit les gestionnaires ; le voile annonce ce que le dépôt va faire. */
export function useDepotPage(recevoir: (recus: Recu[]) => void, annonce: { titre: string; texte: ReactNode }) {
  const dire = useDire();
  const [survol, setSurvol] = useState(false);
  const profondeur = useRef(0);
  const avecFichiers = (evenement: DragEvent) => evenement.dataTransfer.types.includes("Files");
  const gestionnaires = {
    onDragEnter: (evenement: DragEvent<HTMLElement>) => {
      if (!avecFichiers(evenement)) return;
      profondeur.current++;
      setSurvol(true);
    },
    onDragOver: (evenement: DragEvent<HTMLElement>) => {
      if (!avecFichiers(evenement)) return;
      evenement.preventDefault();
      evenement.dataTransfer.dropEffect = "copy";
    },
    onDragLeave: () => {
      profondeur.current = Math.max(0, profondeur.current - 1);
      if (!profondeur.current) setSurvol(false);
    },
    onDrop: (evenement: DragEvent<HTMLElement>) => {
      if (!avecFichiers(evenement)) return;
      evenement.preventDefault();
      profondeur.current = 0;
      setSurvol(false);
      recusDuDepot(evenement.dataTransfer).then((recus) => { if (recus.length) recevoir(recus); }, (e: unknown) => dire(`Dépôt refusé : ${texteErreur(e)}`, { ton: "erreur" }));
    },
  };
  const voile = (
    <AnimatePresence>
      {survol && (
        <motion.div key="voile" className="ec-voile" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-essai="voile-depot">
          <motion.div className="ec-voile-cadre" variants={naissance} initial="cache" animate="visible" exit="sortie">
            <Icone nom="televerser" taille={36} />
            <strong>{annonce.titre}</strong>
            <span>{annonce.texte}</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
  return { gestionnaires, voile };
}

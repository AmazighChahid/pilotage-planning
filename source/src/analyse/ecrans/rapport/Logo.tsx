// Emplacement d'un logo dans l'en-tête du rapport (SA-137) : on y dépose ou on y choisit une image PNG, JPG ou SVG, gardée dans l'étude en URL de données (poids borné, refus dit en clair) ; elle se change, elle se retire ; vide, l'emplacement ne s'imprime pas.
import { useRef, useState, type DragEvent } from "react";
import { texteErreur } from "../../../ecrans/communs";
import { BoutonIcone, Icone, useDire } from "../../../ui";
import { useActions } from "../../etat";
import { logoDe, poserLogo, refusLogo, TYPES_LOGO, type CoteLogo } from "../../modele";
import type { SaisiesRapport } from "../../types";

const NOMS: Record<CoteLogo, string> = { gauche: "Logo de gauche", droite: "Logo de droite" };

/** Contenu d'un fichier en URL de données. */
const lireUrl = (fichier: File): Promise<string> =>
  new Promise((resoudre, rejeter) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resoudre(String(lecteur.result));
    lecteur.onerror = () => rejeter(lecteur.error ?? new Error(`lecture de « ${fichier.name} » impossible`));
    lecteur.readAsDataURL(fichier);
  });

export function Logo({ cote, saisies }: { cote: CoteLogo; saisies: SaisiesRapport }) {
  const actions = useActions();
  const dire = useDire();
  const champ = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  const url = logoDe(saisies, cote);

  const recevoir = async (fichier: File | undefined) => {
    if (!fichier) return;
    const refus = refusLogo(fichier.name, fichier.type, fichier.size);
    if (refus) {
      dire(`${NOMS[cote]} refusé : ${refus}`, { ton: "erreur" });
      return;
    }
    try {
      const lue = await lireUrl(fichier);
      actions.modifier((e) => poserLogo(e, cote, lue));
      dire(`${NOMS[cote]} : « ${fichier.name} » posé dans l'en-tête.`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
    } catch (e) {
      dire(`${NOMS[cote]} : « ${fichier.name} » illisible : ${texteErreur(e)}`, { ton: "erreur" });
    }
  };
  const retirer = () => {
    actions.modifier((e) => poserLogo(e, cote, null));
    dire(`${NOMS[cote]} retiré.`, { ton: "info", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  // Le dépôt d'un fichier sur l'emplacement ne remonte pas au cadre, qui l'ajouterait comme planning.
  const arreter = (evenement: DragEvent) => {
    evenement.preventDefault();
    evenement.stopPropagation();
  };

  return (
    <div className={`rp-logo ${cote}${url ? "" : " vide"}${survol ? " survol" : ""}`} data-essai={`logo-${cote}`} data-pose={!!url}
      onDragEnter={(e) => { arreter(e); setSurvol(true); }} onDragOver={(e) => { arreter(e); e.dataTransfer.dropEffect = "copy"; }} onDragLeave={() => setSurvol(false)}
      onDrop={(e) => { arreter(e); setSurvol(false); void recevoir(e.dataTransfer.files[0]); }}>
      <button type="button" className="rp-logo-choisir" onClick={() => champ.current?.click()} title={url ? "Changer le logo" : "Choisir une image, ou la déposer ici"}>
        {url ? <img src={url} alt={NOMS[cote]} /> : <span><Icone nom="image" taille={16} />Logo</span>}
      </button>
      {url && <span className="rp-logo-retirer"><BoutonIcone icone="fermer" taille="petit" libelle={`Retirer le ${NOMS[cote].toLowerCase()}`} onClick={retirer} data-essai={`retirer-logo-${cote}`} /></span>}
      <input ref={champ} type="file" hidden accept={Object.keys(TYPES_LOGO).join(",")} onChange={(e) => { void recevoir(e.target.files?.[0]); e.target.value = ""; }} data-essai={`champ-logo-${cote}`} />
    </div>
  );
}

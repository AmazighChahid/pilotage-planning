// Aperçu réel d'un document en petit : sa vue et sa scène calculées comme dans l'éditeur, la page réduite à la largeur de la zone.
import { useEffect, useMemo, useRef, useState } from "react";
import { mesureCanevas } from "../../etat";
import { mettreEnPage } from "../../miseEnPage";
import { calculerVue } from "../../moteur";
import { SceneSvg } from "../../rendu";
import type { DocumentMP } from "../../types";
import { Icone } from "../../ui";
import { texteErreur } from "../communs";

/** Largeur d'un élément, suivie à chaque redimensionnement. */
function useLargeur() {
  const zone = useRef<HTMLDivElement>(null);
  const [largeur, setLargeur] = useState(0);
  useEffect(() => {
    if (!zone.current) return;
    const observateur = new ResizeObserver(([entree]) => setLargeur(entree.contentRect.width));
    observateur.observe(zone.current);
    return () => observateur.disconnect();
  }, []);
  return [zone, largeur] as const;
}

/** `fabriquer` rend le document à montrer ; une erreur de calcul s'affiche à la place de la page. */
export function Apercu({ fabriquer, cle, entiere = false }: { fabriquer: () => DocumentMP; cle: string; entiere?: boolean }) {
  const [zone, largeur] = useLargeur();
  const calcul = useMemo(() => {
    try {
      const doc = fabriquer();
      return { scene: mettreEnPage(doc, calculerVue(doc), mesureCanevas), erreur: null };
    } catch (e) {
      return { scene: null, erreur: texteErreur(e) };
    }
  }, [cle]);
  return (
    <div ref={zone} className={`as-apercu${entiere ? " entiere" : ""}`} aria-hidden="true">
      {calcul.erreur !== null && <p className="as-apercu-erreur"><Icone nom="avertissement" taille={16} />{calcul.erreur}</p>}
      {calcul.scene && largeur > 0 && <SceneSvg scene={calcul.scene} echelle={largeur / calcul.scene.largeur} />}
    </div>
  );
}

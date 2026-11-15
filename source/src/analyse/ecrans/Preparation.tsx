// Premier calcul d'un écran (SA-39) : au premier affichage d'un écran depuis le dernier changement de M, M-1 ou des paramètres, un indicateur se pose et se peint avant le calcul, qui occupe ensuite le fil ; il ne devient visible (fondu retardé d'une demi-seconde, joué par le compositeur) que si le calcul dure plus longtemps.
import { useEffect, useRef, useState, type ReactNode } from "react";

// Laisse le navigateur peindre l'indicateur avant le calcul.
const peindre = (suite: () => void): (() => void) => {
  let minuterie = 0;
  const image = requestAnimationFrame(() => { minuterie = window.setTimeout(suite, 0); });
  return () => {
    cancelAnimationFrame(image);
    clearTimeout(minuterie);
  };
};

/** `premier` : l'écran n'a pas encore été calculé dans ce contexte ; `onPret` : son premier affichage est fait. */
export function Preparation({ premier, onPret, children }: { premier: boolean; onPret: () => void; children: ReactNode }) {
  const [etape, setEtape] = useState<"attente" | "calcul" | "fait">(premier ? "attente" : "fait");
  // Le rappel du cadre change à chaque affichage : seul le changement d'étape relance l'effet.
  const pret = useRef(onPret);
  pret.current = onPret;
  useEffect(() => {
    if (etape === "attente") return peindre(() => setEtape("calcul"));
    if (etape === "calcul") {
      pret.current();
      setEtape("fait");
    }
  }, [etape]);
  return (
    <>
      {etape !== "attente" && children}
      {etape !== "fait" && (
        <div className="an-calcul" role="status" data-essai="calcul-en-cours">
          <span className="rond" />
          <span>Calcul de l'analyse…</span>
        </div>
      )}
    </>
  );
}

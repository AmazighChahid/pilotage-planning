// Page d'un écran de l'analyse : tête (titre, sous-titre, actions) puis contenu ; tous les écrans s'y posent pour partager la même tête et les mêmes marges. `EcranVide` est l'état vide d'un écran : il mène aux plannings quand il manque une version.
//
//   <Page titre="Écarts" sousTitre="Octobre 2026 comparé à Septembre 2026" actions={<Bouton icone="telecharger">Exporter</Bouton>}>…</Page>
//   <Page titre="Qualité" pleine>…</Page>     contenu sans marge ni défilement : une grille qui remplit l'écran
//   <EcranVide besoin="m1" illustration="comparaison" titre="Les écarts arrivent ici" texte="Le registre de comparaison se lit dès que deux versions sont choisies." />
import type { ReactNode } from "react";
import { Bouton, Vide, type Illustration } from "../../../ui";
import { useActions, useSession } from "../../etat";

export interface ProprietesPage {
  titre: string;
  sousTitre?: ReactNode;
  /** Boutons de la tête, à droite. */
  actions?: ReactNode;
  /** Le contenu remplit l'écran, sans marge ni défilement : il gère le sien (grille, canevas). */
  pleine?: boolean;
  essai?: string;
  children: ReactNode;
}

export function Page({ titre, sousTitre, actions, pleine = false, essai, children }: ProprietesPage) {
  return (
    <section className="pg" aria-label={titre} data-essai={essai}>
      <header className="pg-tete">
        <div className="pg-titres">
          <h1>{titre}</h1>
          {sousTitre && <p>{sousTitre}</p>}
        </div>
        {actions && <div className="pg-actions">{actions}</div>}
      </header>
      <div className={pleine ? "pg-corps pleine" : "pg-corps"}>{children}</div>
    </section>
  );
}

export interface ProprietesEcranVide {
  /** Ce qu'il faut à l'écran : une version M, ou M et M-1 ; s'il manque, l'état vide le dit et mène aux plannings. */
  besoin?: "m" | "m1";
  illustration?: Illustration;
  titre: string;
  texte: ReactNode;
  /** Action proposée quand rien ne manque. */
  action?: ReactNode;
}

export function EcranVide({ besoin, illustration = "tableau", titre, texte, action }: ProprietesEcranVide) {
  const { m, m1 } = useSession();
  const actions = useActions();
  const versPlannings = <Bouton variante="principal" icone="versions" onClick={() => actions.aller("plannings")} data-essai="vers-plannings">Aller aux plannings</Bouton>;
  if (besoin && !m) return <div className="pg-vide" data-essai="ecran-vide" data-manque="m"><Vide illustration="dossier" titre="Aucun planning à analyser" texte="Cet écran se remplit dès qu'une version du planning est choisie comme version M." action={versPlannings} /></div>;
  if (besoin === "m1" && !m1) return <div className="pg-vide" data-essai="ecran-vide" data-manque="m1"><Vide illustration="comparaison" titre="Il manque la version de comparaison" texte="Cet écran compare deux versions : ajoutez le planning précédent, ou choisissez la version M-1." action={versPlannings} /></div>;
  return <div className="pg-vide" data-essai="ecran-vide" data-manque=""><Vide illustration={illustration} titre={titre} texte={texte} action={action} /></div>;
}

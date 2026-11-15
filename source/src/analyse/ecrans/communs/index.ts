// Composants communs des écrans de l'analyse : page, grille, tuiles, statut, fiche d'une tâche, graphiques ; chaque fichier porte un exemple d'appel en tête, le banc (banc.tsx) les montre tous.
import "./communs.css";

export { Barres, type ProprietesBarres } from "./Barres";
export { Courbe, type ProprietesCourbe } from "./Courbe";
export { FicheTache, type ProprietesFicheTache } from "./FicheTache";
export type { ProprietesGraphique, SerieGraphique, SeuilGraphique } from "./graphique";
export { Grille, type ColonneGrille, type FiltreGrille, type ProprietesGrille, type TonLigne, type Tri } from "./Grille";
export { EcranVide, Page, type ProprietesEcranVide, type ProprietesPage } from "./Page";
export { PoigneeColonne, type ProprietesPoigneeColonne } from "./PoigneeColonne";
export { LIBELLES_STATUT, Statut, TONS_STATUT, type EtatStatut, type ProprietesStatut } from "./Statut";
export { Tuile, Tuiles, type ProprietesTuile } from "./Tuile";

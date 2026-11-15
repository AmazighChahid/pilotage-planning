// Menu « Exporter » de l'éditeur : images, PDF, PowerPoint, Excel sur trame de Gantt, CSV, presse-papiers, impression, copie anonymisée ; chaque export dit ce qu'il a fait ; la palette de commandes lance les mêmes par `useExports`.
import { useSyncExternalStore } from "react";
import { useSession } from "../../etat";
import { copierImage, imprimer, sceneEnJpg, sceneEnPdf, sceneEnPng, sceneEnPptx, sceneEnSvg, vueEnCsv, vueEnExcel } from "../../exports";
import { nomDeFichier, telecharger } from "../../fichiers";
import { Bouton, formaterNombre, Menu, useDire, type ElementMenu, type NomIcone } from "../../ui";
import { pluriel, tailleLisible, texteErreur } from "../communs";
import { useParcours } from "../parcours";

// Échelle des images : deux pixels par px de page.
const ECHELLE = 2;

// Export en cours, partagé par le menu et la palette : le bouton dit le chargement d'où que vienne l'export.
let enCours: string | null = null;
const abonnes = new Set<() => void>();
const changerEnCours = (format: string | null) => { enCours = format; abonnes.forEach((rappel) => rappel()); };
const suivre = (rappel: () => void) => { abonnes.add(rappel); return () => { abonnes.delete(rappel); }; };

/** Un export : son groupe dans le menu, son libellé, son icône, et le lancement qui dit ce qu'il a fait. */
export interface ActionExport { id: string; groupe: "Image" | "Document" | "Données" | "Autres"; libelle: string; icone: NomIcone; lancer(): void }

/** Exports du document ouvert, dans l'ordre du menu ; vide sans document. */
export function useExports(): { actions: ActionExport[]; enCours: string | null } {
  const { doc, vue, scene } = useSession();
  const parcours = useParcours();
  const dire = useDire();
  const courant = useSyncExternalStore(suivre, () => enCours);
  if (!doc || !vue || !scene) return { actions: [], enCours: courant };
  const base = nomDeFichier(doc.titre).replace(/\.masterplan$/, "");
  const pixels = `${formaterNombre(Math.round(scene.largeur * ECHELLE))} × ${formaterNombre(Math.round(scene.hauteur * ECHELLE))} px`;

  /** Remet le fichier et rend le message qui le dit. */
  const remettre = (extension: string, blob: Blob, precision = "") => {
    const nom = `${base}.${extension}`;
    telecharger(nom, blob);
    return `« ${nom} » exporté${precision ? ` : ${precision}` : ""} (${tailleLisible(blob.size)}).`;
  };
  const lancer = async (format: string, faire: () => Promise<string>) => {
    changerEnCours(format);
    try {
      dire(await faire(), { ton: "succes" });
    } catch (e) {
      dire(`Export ${format} impossible : ${texteErreur(e)}`, { ton: "erreur" });
    } finally {
      changerEnCours(null);
    }
  };
  const pages = pluriel(scene.pages.length, "page");
  const visibles = vue.items.filter((i) => !i.masque).length;

  const action = (id: string, groupe: ActionExport["groupe"], libelle: string, format: string, icone: NomIcone, faire: () => Promise<string>): ActionExport => ({ id, groupe, libelle, icone, lancer: () => void lancer(format, faire) });
  const actions: ActionExport[] = [
    action("png", "Image", "PNG", "PNG", "image", async () => remettre("png", await sceneEnPng(scene, ECHELLE), pixels)),
    action("jpg", "Image", "JPG", "JPG", "image", async () => remettre("jpg", await sceneEnJpg(scene, ECHELLE), pixels)),
    action("svg", "Image", "SVG", "SVG", "image", async () => remettre("svg", new Blob([sceneEnSvg(scene)], { type: "image/svg+xml" }), "image vectorielle")),
    action("pdf", "Document", "PDF vectoriel", "PDF", "fichier", async () => remettre("pdf", await sceneEnPdf(scene), pages)),
    action("pptx", "Document", "PowerPoint, formes modifiables", "PowerPoint", "presenter", async () => remettre("pptx", await sceneEnPptx(scene, doc.titre), pluriel(scene.pages.length, "diapositive"))),
    action("xlsx", "Données", "Excel sur trame de Gantt", "Excel", "classeur", async () => remettre("xlsx", await vueEnExcel(doc, vue), pluriel(visibles, "phase ou jalon", "phases et jalons"))),
    action("csv", "Données", "CSV des phases et jalons", "CSV", "tableau", async () => remettre("csv", new Blob([vueEnCsv(vue, doc)], { type: "text/csv;charset=utf-8" }), pluriel(visibles, "ligne"))),
    action("presse-papiers", "Autres", "Copier l'image", "presse-papiers", "copier", async () => {
      await copierImage(scene);
      return `Image de la page copiée dans le presse-papiers (${pixels}).`;
    }),
    action("impression", "Autres", "Imprimer…", "impression", "fichier", async () => {
      imprimer(scene);
      return `Impression ouverte : ${pages}, chacune à son format.`;
    }),
    { id: "anonyme", groupe: "Autres", libelle: "Copie anonymisée du document…", icone: "oeilBarre", lancer: () => void parcours.copieAnonymisee() },
  ];
  return { actions, enCours: courant };
}

export function Exporter() {
  const { actions, enCours: courant } = useExports();
  if (!actions.length) return null;
  const elements: ElementMenu[] = [];
  let groupe: ActionExport["groupe"] | null = null;
  for (const a of actions) {
    // Les groupes nommés ont leur titre ; les autres exports viennent après un séparateur, l'anonymisation après un second.
    if (a.groupe !== groupe) elements.push(a.groupe === "Autres" ? { type: "separateur" } : { type: "titre", libelle: a.groupe });
    if (a.id === "anonyme") elements.push({ type: "separateur" });
    elements.push({ libelle: a.libelle, icone: a.icone, desactive: courant !== null, action: a.lancer });
    groupe = a.groupe;
  }
  return (
    <Menu elements={elements} placement="bottom-end">
      <Bouton variante="secondaire" icone="exporter" iconeFin="chevronBas" etat={courant ? "chargement" : "repos"} data-essai="exporter">Exporter</Bouton>
    </Menu>
  );
}

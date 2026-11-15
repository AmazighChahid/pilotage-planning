// Banc d'essai du lot 10 dans le navigateur : classeur Excel du document d'exemple, impression d'une scène d'une ou de deux pages, document anonymisé.
import { anonymiser, imprimer, vueEnExcel } from "..";
import { documentExemple } from "../../exemple";
import { calculerVue } from "../../moteur";
import { sceneCouverture, sceneDecoupee } from "../../rendu/essai-scene";
import { Bouton, useDire } from "../../ui";

/** Enregistre un fichier par le téléchargement du navigateur. */
function telecharger(contenu: Blob, nom: string) {
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(contenu);
  lien.download = nom;
  lien.click();
  setTimeout(() => URL.revokeObjectURL(lien.href), 10_000);
}

export default function Banc() {
  const dire = useDire();

  /** Lance une action ; son résultat ou son erreur est dit. */
  const lancer = (libelle: string, action: () => Promise<void> | void) => () => {
    Promise.resolve().then(action).then(() => dire(`${libelle} : fait`, { ton: "succes" }), (erreur: unknown) => dire(`${libelle} : ${erreur instanceof Error ? erreur.message : String(erreur)}`, { ton: "erreur" }));
  };

  return (
    <main style={{ display: "flex", flexWrap: "wrap", gap: "var(--e-3)", padding: "var(--e-6)" }}>
      <Bouton data-essai="excel" onClick={lancer("Excel", async () => { const doc = documentExemple(); telecharger(await vueEnExcel(doc, calculerVue(doc)), "master-plan.xlsx"); })}>Excel</Bouton>
      <Bouton data-essai="anonyme" onClick={lancer("Anonyme", async () => { const doc = anonymiser(documentExemple()); telecharger(await vueEnExcel(doc, calculerVue(doc)), "anonyme.xlsx"); })}>Excel anonymisé</Bouton>
      <Bouton data-essai="imprimer-une" onClick={lancer("Imprimer", () => imprimer(sceneCouverture()))}>Imprimer une page</Bouton>
      <Bouton data-essai="imprimer-deux" onClick={lancer("Imprimer", () => imprimer(sceneDecoupee()))}>Imprimer deux pages</Bouton>
    </main>
  );
}

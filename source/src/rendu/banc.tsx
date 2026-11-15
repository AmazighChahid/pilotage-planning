// Banc d'essai du rendu : scènes d'essai à l'écran (zoom, sélection au clic, infobulles) et un bouton par export.
import { useMemo, useState } from "react";
import { copierImage, sceneEnJpg, sceneEnPdf, sceneEnPng, sceneEnPptx, sceneEnSvg, vueEnCsv } from "../exports";
import { Bouton, Segmente, useDire } from "../ui";
import { documentEssai, sceneCouverture, sceneDecoupee, sceneDense, sceneSymboles, vueEssai } from "./essai-scene";
import { SceneSvg } from "./SceneSvg";

type NomScene = "couverture" | "decoupee" | "symboles" | "dense";
const fabriques: Record<NomScene, () => ReturnType<typeof sceneCouverture>> = { couverture: sceneCouverture, decoupee: sceneDecoupee, symboles: sceneSymboles, dense: () => sceneDense(2000) };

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
  const [nom, setNom] = useState<NomScene>("couverture");
  const [zoom, setZoom] = useState("1");
  const [selection, setSelection] = useState<string[]>([]);
  const scene = useMemo(() => fabriques[nom](), [nom]);

  /** Lance un export ; son résultat ou son erreur est dit. */
  const exporter = (libelle: string, action: () => Promise<void>) => () => {
    action().then(() => dire(`${libelle} : fait`, { ton: "succes" }), (erreur: unknown) => dire(`${libelle} : ${erreur instanceof Error ? erreur.message : String(erreur)}`, { ton: "erreur" }));
  };

  return (
    <main style={{ display: "grid", gap: "var(--e-4)", padding: "var(--e-6)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--e-3)", alignItems: "center" }}>
        <Segmente libelle="Scène" valeur={nom} onChange={(valeur) => { setNom(valeur); setSelection([]); }} options={[{ valeur: "couverture", libelle: "Couverture" }, { valeur: "decoupee", libelle: "Deux pages" }, { valeur: "symboles", libelle: "Symboles" }, { valeur: "dense", libelle: "Dense (2 000)" }]} />
        <Segmente libelle="Zoom" valeur={zoom} onChange={setZoom} options={[{ valeur: "0.5", libelle: "50 %" }, { valeur: "1", libelle: "100 %" }, { valeur: "1.5", libelle: "150 %" }]} />
        <Bouton data-export="svg" onClick={exporter("SVG", async () => telecharger(new Blob([sceneEnSvg(scene)], { type: "image/svg+xml" }), "scene.svg"))}>SVG</Bouton>
        <Bouton data-export="png" onClick={exporter("PNG", async () => telecharger(await sceneEnPng(scene), "scene.png"))}>PNG</Bouton>
        <Bouton data-export="jpg" onClick={exporter("JPG", async () => telecharger(await sceneEnJpg(scene), "scene.jpg"))}>JPG</Bouton>
        <Bouton data-export="pdf" onClick={exporter("PDF", async () => telecharger(await sceneEnPdf(scene), "scene.pdf"))}>PDF</Bouton>
        <Bouton data-export="pptx" onClick={exporter("PowerPoint", async () => telecharger(await sceneEnPptx(scene, "Scène d'essai"), "scene.pptx"))}>PowerPoint</Bouton>
        <Bouton data-export="csv" onClick={exporter("CSV", async () => telecharger(new Blob([vueEnCsv(vueEssai(), documentEssai())], { type: "text/csv" }), "vue.csv"))}>CSV</Bouton>
        <Bouton data-export="copier" onClick={exporter("Presse-papiers", () => copierImage(scene))}>Copier</Bouton>
      </div>
      <div data-banc-scene style={{ overflow: "auto", maxHeight: "80vh", border: "1px solid var(--filet)", borderRadius: "var(--rayon-3)" }}>
        <SceneSvg scene={scene} echelle={Number(zoom)} selection={selection} onPointer={(cible, _point, evenement) => {
          if (evenement.type === "pointerdown" && cible) setSelection((avant) => (avant.includes(cible.id) ? avant.filter((id) => id !== cible.id) : [...avant, cible.id]));
        }} />
      </div>
    </main>
  );
}

// Exports du Gantt (A50, A51) par les exports de Master plan : un Gantt en PNG, SVG, PDF, PowerPoint, Excel ou document .masterplan ; plusieurs Gantt en un PowerPoint (une diapositive chacun) ou un PDF (une page chacun).
import { mesureCanevas } from "../../../etat";
import { sceneEnPdf, sceneEnPng, sceneEnPptx, sceneEnSvg, vueEnExcel } from "../../../exports";
import { svgDeCadre } from "../../../exports/svg";
import { ecrireDocument, nomDeFichier } from "../../../fichiers";
import { mettreEnPage } from "../../../miseEnPage";
import { calculerVue } from "../../../moteur";
import type { DocumentMP, Scene, Vue } from "../../../types";
import { empiler } from "./pages";

export type FormatExport = "png" | "svg" | "pdf" | "pptx" | "xlsx" | "masterplan";
/** Formats d'export d'un Gantt, dans l'ordre du menu. */
export const FORMATS: { format: FormatExport; libelle: string }[] = [
  { format: "png", libelle: "PNG" },
  { format: "svg", libelle: "SVG" },
  { format: "pdf", libelle: "PDF vectoriel" },
  { format: "pptx", libelle: "PowerPoint, formes modifiables" },
  { format: "xlsx", libelle: "Excel sur trame de Gantt" },
  { format: "masterplan", libelle: "Ouvrir dans Master plan (.masterplan)" },
];

// Échelle des images : deux pixels par px de page.
const ECHELLE = 2;
// Points PDF par px de page.
const POINT = 0.75;

/** Nom de fichier d'un Gantt : son titre sans les caractères que Windows refuse, puis l'extension. */
export const nomExport = (titre: string, extension: string): string => nomDeFichier(titre).replace(/\.masterplan$/, `.${extension}`);

/** Fichier d'un Gantt au format demandé. */
export async function exporter(format: FormatExport, doc: DocumentMP, vue: Vue, scene: Scene): Promise<Blob> {
  switch (format) {
    case "png": return sceneEnPng(scene, ECHELLE);
    case "svg": return new Blob([sceneEnSvg(scene)], { type: "image/svg+xml" });
    case "pdf": return sceneEnPdf(scene);
    case "pptx": return sceneEnPptx(scene, doc.titre);
    case "xlsx": return vueEnExcel(doc, vue);
    case "masterplan": return new Blob([new Uint8Array(ecrireDocument(doc))], { type: "application/octet-stream" });
  }
}

/** Scène d'un document, comme le canevas la dessine. */
export function sceneDe(doc: DocumentMP): Scene {
  return mettreEnPage(doc, calculerVue(doc), mesureCanevas);
}

/** PowerPoint de plusieurs Gantt : une diapositive par Gantt (par page, pour un Gantt qui en a plusieurs). */
export function ganttEnPptx(scenes: Scene[], titre: string): Promise<Blob> {
  return sceneEnPptx(empiler(scenes), titre);
}

/** PDF de plusieurs Gantt : une page par Gantt, chacune à la taille du sien. */
export async function ganttEnPdf(scenes: Scene[]): Promise<Blob> {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import("jspdf"), import("svg2pdf.js")]);
  let pdf: InstanceType<typeof jsPDF> | null = null;
  for (const scene of scenes) for (const page of scene.pages) {
    const format = [page.l * POINT, page.h * POINT];
    const orientation = page.l >= page.h ? "landscape" : "portrait";
    if (pdf) pdf.addPage(format, orientation);
    else pdf = new jsPDF({ unit: "pt", format, orientation, compress: true });
    const svg = new DOMParser().parseFromString(svgDeCadre(scene, page, true), "image/svg+xml").documentElement;
    await svg2pdf(svg, pdf, { x: 0, y: 0, width: format[0], height: format[1] });
  }
  if (!pdf) throw new Error("Export PDF groupé : aucun Gantt à exporter.");
  return pdf.output("blob");
}

// Export PDF vectoriel (jsPDF + svg2pdf.js) : une page par entrée de `scene.pages`, au format de la page, texte sélectionnable.
import type { Scene } from "../types";
import { svgDeCadre } from "./svg";

// Points PDF par px de page (96 px au pouce, 72 points au pouce).
const pt = 0.75;

/** PDF de la scène ; les polices absentes de jsPDF se lisent Helvetica (repli Arial du SVG), Aptos n'étant pas incorporée. */
export async function sceneEnPdf(scene: Scene): Promise<Blob> {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import("jspdf"), import("svg2pdf.js")]);
  let pdf: InstanceType<typeof jsPDF> | null = null;
  for (const page of scene.pages) {
    const format = [page.l * pt, page.h * pt];
    const orientation = page.l >= page.h ? "landscape" : "portrait";
    if (pdf) pdf.addPage(format, orientation);
    else pdf = new jsPDF({ unit: "pt", format, orientation, compress: true });
    const svg = new DOMParser().parseFromString(svgDeCadre(scene, page, true), "image/svg+xml").documentElement;
    await svg2pdf(svg, pdf, { x: 0, y: 0, width: format[0], height: format[1] });
  }
  return pdf!.output("blob");
}

// Exports en image : le SVG de la scène dessiné sur un canevas à l'échelle demandée (PNG, JPG), et copie dans le presse-papiers.
import type { Scene } from "../types";
import { sceneEnSvg } from "./svg";

/** Canevas de la scène à l'échelle ; `fondPlein` peint d'abord le fond de page (le JPG n'a pas de transparence). */
async function canevas(scene: Scene, echelle: number, fondPlein: boolean): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(sceneEnSvg(scene));
  await image.decode();
  const toile = document.createElement("canvas");
  toile.width = Math.round(scene.largeur * echelle);
  toile.height = Math.round(scene.hauteur * echelle);
  const contexte = toile.getContext("2d")!;
  if (fondPlein) {
    contexte.fillStyle = scene.fond;
    contexte.fillRect(0, 0, toile.width, toile.height);
  }
  contexte.drawImage(image, 0, 0, toile.width, toile.height);
  return toile;
}

/** Contenu du canevas au format demandé ; le navigateur rend null quand l'image dépasse sa taille maximale. */
const enBlob = (toile: HTMLCanvasElement, type: string, qualite?: number) =>
  new Promise<Blob>((resoudre, rejeter) => toile.toBlob((blob) => (blob ? resoudre(blob) : rejeter(new Error(`Image de ${toile.width} × ${toile.height} px trop grande pour le navigateur : réduire l'échelle.`))), type, qualite));

/** PNG de la scène, à l'échelle 2 par défaut. */
export const sceneEnPng = async (scene: Scene, echelle = 2): Promise<Blob> => enBlob(await canevas(scene, echelle, false), "image/png");

/** JPG de la scène sur son fond de page, à l'échelle 2 et en qualité 0,92 par défaut. */
export const sceneEnJpg = async (scene: Scene, echelle = 2, qualite = 0.92): Promise<Blob> => enBlob(await canevas(scene, echelle, true), "image/jpeg", qualite);

/** Copie le PNG de la scène dans le presse-papiers ; une erreur explicite si le navigateur refuse. */
export async function copierImage(scene: Scene): Promise<void> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": sceneEnPng(scene) })]);
  } catch (erreur) {
    throw new Error(`Le navigateur a refusé la copie dans le presse-papiers (${erreur instanceof Error ? erreur.message : String(erreur)}) : utiliser l'export PNG.`);
  }
}

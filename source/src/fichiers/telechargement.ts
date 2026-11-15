// Fichier remis par le téléchargement du navigateur : le nom proposé est gardé.

export function telecharger(nom: string, contenu: Blob | Uint8Array | string, type = "application/octet-stream"): void {
  const donnees = contenu instanceof Blob ? contenu : new Blob([typeof contenu === "string" ? contenu : new Uint8Array(contenu)], { type });
  const url = URL.createObjectURL(donnees);
  const lien = Object.assign(document.createElement("a"), { href: url, download: nom });
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  // Révoquée tout de suite, l'URL ne serait plus lisible quand le téléchargement démarre.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

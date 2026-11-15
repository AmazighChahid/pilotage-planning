// Impression du rapport (A65) : la feuille affichée, ses zones de saisie écrites en texte, dans un document à part au format A4 portrait, imprimé depuis un cadre caché retiré après l'impression (même voie que l'impression de Master plan).

/** Texte sûr dans du HTML. */
const echapper = (texte: string): string => texte.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Document à imprimer : les styles de la page (jetons et feuille compris), puis une copie de la feuille dont chaque zone de saisie devient son texte. */
export function documentRapport(feuille: HTMLElement, titre: string): string {
  const copie = feuille.cloneNode(true) as HTMLElement;
  const saisies = [...feuille.querySelectorAll("textarea")];
  copie.querySelectorAll("textarea").forEach((zone, i) => {
    const texte = document.createElement("div");
    texte.className = zone.className;
    texte.textContent = saisies[i].value;
    zone.replaceWith(texte);
  });
  // Un emplacement de logo vide ne s'imprime pas ; d'un logo posé ne reste que l'image.
  copie.querySelectorAll(".rp-logo.vide, .rp-logo-retirer, .rp-logo input").forEach((element) => element.remove());
  copie.querySelectorAll(".rp-logo-choisir").forEach((bouton) => bouton.replaceWith(...bouton.childNodes));
  const styles = [...document.querySelectorAll("style")].map((s) => s.outerHTML).join("\n");
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>${echapper(titre)}</title>
${styles}
<style>
@page { size: A4 portrait; margin: 0 }
html, body { height: auto; margin: 0; padding: 0; background: var(--feuille-fond); }
body .rp-feuille { margin: 0; box-shadow: none; }
</style></head><body>
${copie.outerHTML}
</body></html>`;
}

/** Ouvre l'impression du navigateur sur la feuille. */
export function imprimerRapport(feuille: HTMLElement, titre: string): void {
  // Un cadre dont la fin d'impression n'est jamais venue part au plus tard à l'impression suivante.
  document.querySelectorAll("iframe[data-impression]").forEach((ancien) => ancien.remove());
  const cadre = document.createElement("iframe");
  cadre.dataset.impression = "rapport";
  cadre.style.cssText = "position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0;";
  cadre.srcdoc = documentRapport(feuille, titre);
  cadre.onload = () => {
    const fenetre = cadre.contentWindow!;
    fenetre.addEventListener("afterprint", () => cadre.remove());
    fenetre.focus();
    fenetre.print();
  };
  document.body.append(cadre);
}

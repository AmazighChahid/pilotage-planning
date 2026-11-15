// Essai de l'impression (F48) : les documents d'impression écrits par les essais unitaires (exports\excel\essais.test.ts) sont imprimés en PDF par Edge piloté, au format de leurs règles @page ; nombre de pages et format de chacune.
//   node impression.mjs <atelier>      (l'atelier où « construire.ps1 -Essais . » vient de tourner : il porte essai\impression-*.html)
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { launch } from "./cdp.mjs";

const [atelier] = process.argv.slice(2);
const essai = join(atelier, "essai");
// Pages attendues de chaque document : une page, deux pages de même format, deux pages de formats différents.
const ATTENDU = { "impression-une": 1, "impression-deux": 2, "impression-mixte": 2 };
const edge = await launch({ port: 9360, profile: join(atelier, "profil-edge-impression") });
const constats = [];
const constater = (nom, ok, detail = "") => { constats.push({ nom, ok }); console.log(`${ok ? "OK    " : "ECHEC "} ${nom}${detail ? " : " + detail : ""}`); };
try {
  for (const [nom, attendu] of Object.entries(ATTENDU)) {
    await edge.goto(pathToFileURL(join(essai, `${nom}.html`)).href);
    const { data } = await edge.send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true });
    const pdf = Buffer.from(data, "base64");
    await writeFile(join(essai, `${nom}.pdf`), pdf);
    const texte = pdf.toString("latin1");
    const pages = [...texte.matchAll(/\/Type\s*\/Page[^s]/g)].length;
    const formats = [...texte.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map((m) => m[1].trim());
    constater(`${nom} : ${attendu} page(s), texte vectoriel`, pages === attendu && /\/Font/.test(texte), `${pages} page(s), formats ${formats.join(" | ")}`);
  }
  constater("aucune erreur dans la page", edge.errors.length === 0, edge.errors.join(" | "));
} finally {
  await edge.close();
}
const echecs = constats.filter((c) => !c.ok).length;
console.log(`${constats.length - echecs} constats sur ${constats.length}`);
process.exit(echecs ? 1 : 0);

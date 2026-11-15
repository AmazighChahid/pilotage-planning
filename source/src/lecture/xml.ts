// Petit analyseur XML par expressions, sans DOMParser (absent sous Node) : blocs d'un nom, valeurs des éléments simples, entités.
const ENTITES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" };

/** Texte XML décodé : entités nommées et numériques, sections CDATA. */
export const decoder = (texte: string): string => texte.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (tout, e: string) => (e[0] !== "#" ? ENTITES[e] ?? tout : String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)))));

/** Contenu de chaque bloc `<nom>…</nom>`, dans l'ordre du document ; le nom ne doit pas s'imbriquer en lui-même. */
export const blocs = (xml: string, nom: string): string[] => [...xml.matchAll(new RegExp(`<${nom}(?:\\s[^>]*)?>([\\s\\S]*?)</${nom}>`, "g"))].map((m) => m[1]);

/** Valeurs des éléments simples `<Nom>texte</Nom>` d'un bloc, une fois retirés les blocs imbriqués nommés ; la première occurrence l'emporte. */
export function valeurs(contenu: string, imbriques: string[] = []): Record<string, string> {
  let plat = contenu;
  for (const nom of imbriques) plat = plat.replace(new RegExp(`<${nom}(?:\\s[^>]*)?>[\\s\\S]*?</${nom}>`, "g"), "");
  const resultat: Record<string, string> = {};
  for (const m of plat.matchAll(/<(\w+)(?:\s[^>]*)?>([^<]*(?:<!\[CDATA\[[\s\S]*?\]\]>[^<]*)*)<\/\1>/g)) if (!(m[1] in resultat)) resultat[m[1]] = decoder(m[2]);
  return resultat;
}

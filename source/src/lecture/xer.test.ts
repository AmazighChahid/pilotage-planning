// Essais du lecteur XER contre MPXJ : activités, nœuds WBS en récapitulatives, dates, liens, critique ; plusieurs projets ; encodages.
import { describe, expect, it } from "vitest";
import { ecarts, fichier, lireMpxj } from "./essais";
import { lirePlanning } from "./index";

const nomFichier = "Test.xer";
const texteTest = () => new TextDecoder("windows-1252").decode(fichier(nomFichier).octets);
// Codage Windows-1252 : table inverse du décodeur.
const CP1252 = new Map([...new TextDecoder("windows-1252").decode(Uint8Array.from({ length: 256 }, (_, i) => i))].map((c, i) => [c, i]));
const encoder1252 = (texte: string) => Uint8Array.from(texte, (c) => CP1252.get(c) ?? 0x3f);

describe("Test.xer", () => {
  it("rend ce que MPXJ lit du XER : tâches, dates, hiérarchie WBS, liens, avancement ; le nœud projet est le projet", async () => {
    const lu = await lirePlanning(fichier(nomFichier));
    const mpxj = lireMpxj("Test.xer.mpxj.json");
    // MPXJ rend le nœud WBS du projet comme une tâche (activity_id « 0 ») : ici, c'est le projet lui-même.
    const projet = mpxj.tasks.find((t) => t.parent_task_unique_id === undefined)!;
    expect(lu.taches).toHaveLength(39);
    const sansProjet = { ...mpxj, tasks: mpxj.tasks.map((t) => (t.parent_task_unique_id === projet.unique_id ? { ...t, parent_task_unique_id: undefined, outline_level: 1 } : t.outline_level ? { ...t, outline_level: t.outline_level - 1 } : t)) };
    const ecartsWbs = ecarts(lu, sansProjet, { cle: (t) => t.activity_id!, exclure: (t) => t.unique_id === projet.unique_id, minutesParJour: 420, ressources: true });
    // MPXJ ne donne pas d'avancement aux nœuds WBS ; l'app le pondère par les durées.
    expect(ecartsWbs.filter((e) => !/^0\.\d+ avancement/.test(e))).toEqual([]);
    expect(lu.titre).toBe("Planning test — projet type");
    expect(lu.dateEtat).toBe(Date.UTC(2026, 10, 19, 17));
    const critiques = mpxj.tasks.filter((t) => t.critical === true && t !== projet).map((t) => t.activity_id);
    expect(lu.taches.filter((t) => t.champs.critique === true).map((t) => t.cle)).toEqual(critiques);
  });
  it("pondère l'avancement d'un nœud WBS par la durée prévue de ses activités", async () => {
    const lu = await lirePlanning(fichier(nomFichier));
    const noeud = lu.taches.find((t) => t.cle === "0.6")!;
    // 6.1 : 70 h à 100 %, 6.2 : 350 h à 31 %, 6.3 : 280 h et 6.4 : 140 h à 0 %.
    expect(noeud.avancement).toBeCloseTo((70 * 100 + 350 * 31) / (70 + 350 + 280 + 140), 6);
  });
});

describe("variantes du fichier", () => {
  it("UTF-8 avec marque : accents rendus", async () => {
    const octets = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(texteTest())]);
    const lu = await lirePlanning({ nom: nomFichier, octets });
    expect(lu.taches.find((t) => t.cle === "1.3")?.nom).toBe("Études APS");
  });
  it("plusieurs projets : le premier est lu, un avertissement nomme les autres", async () => {
    const lignes = texteTest().split("\n");
    const i = lignes.findIndex((l) => l.startsWith("%T\tPROJECT"));
    const colonnes = lignes[i + 1].split("\t");
    const projet = lignes[i + 2].split("\t");
    const autre = projet.map((v, j) => (colonnes[j] === "proj_id" ? "99" : colonnes[j] === "proj_short_name" ? "AUTRE" : v));
    lignes.splice(i + 3, 0, autre.join("\t"));
    const lu = await lirePlanning({ nom: nomFichier, octets: encoder1252(lignes.join("\n")) });
    expect(lu.taches).toHaveLength(39);
    expect(lu.avertissements).toEqual(["Le fichier contient 2 projets : seul « PROJECT » est lu ; ignorés : « AUTRE »."]);
  });
  it("R-identite-tache : deux activités de même code refusent la lecture, avec la liste", async () => {
    const texte = texteTest().replace("\t1.3\tÉtudes APS", "\t1.2\tÉtudes APS");
    await expect(lirePlanning({ nom: nomFichier, octets: encoder1252(texte) })).rejects.toThrow("Plusieurs tâches portent la même clé : « 1.2 » (rangs 3, 4)");
  });
});

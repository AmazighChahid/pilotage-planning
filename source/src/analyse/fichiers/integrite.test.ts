// Essais de l'intégrité des fichiers lus (GA-03, SA-46) : la lecture d'un planning ne modifie ni les octets reçus ni le fichier d'origine, dont l'empreinte est la même avant et après.
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lireEntree } from "../../ecrans/assistant/lecture";
import { lirePlanning } from "../../lecture";
import { JEU } from "../../lecture/essais";

const empreinte = (octets: Uint8Array): string => createHash("sha256").update(octets).digest("hex");

describe("intégrité des fichiers lus", () => {
  it.each(["Test.mpp", "Test.xer", "Test.xml", join("analyse", "M.xer"), join("analyse", "M-1.xml")])("GA-03 : %s lu sans être modifié, ni sur le disque ni en mémoire", async (chemin) => {
    const disque = join(JEU, chemin);
    const avant = empreinte(readFileSync(disque));
    const date = statSync(disque).mtimeMs;
    const octets = new Uint8Array(readFileSync(disque));
    const planning = await lirePlanning({ nom: chemin, octets });
    expect(planning.taches.length).toBeGreaterThan(0);
    expect(empreinte(octets)).toBe(avant);
    expect(empreinte(readFileSync(disque))).toBe(avant);
    expect(statSync(disque).mtimeMs).toBe(date);
  });

  it("SA-46 : un tableau CSV lu par la correspondance des colonnes garde ses octets", async () => {
    const octets = new TextEncoder().encode("Ref;Libellé;Date début;Date fin\nA1;Études;05/01/2026;27/02/2026\nA2;Travaux;02/03/2026;30/04/2026\n");
    const avant = empreinte(octets);
    const lu = await lireEntree("Essai.csv", octets, null);
    expect(lu.planning?.taches).toHaveLength(2);
    expect(empreinte(octets)).toBe(avant);
  });
});

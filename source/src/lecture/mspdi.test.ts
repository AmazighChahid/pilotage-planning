// Essais du lecteur XML MS Project : même planning que le .mpp, mêmes valeurs que MPXJ, champs personnalisés, XML étranger refusé.
import { describe, expect, it } from "vitest";
import type { PlanningLu } from "../types";
import { ecarts, fichier, lireMpxj } from "./essais";
import { lirePlanning } from "./index";

/** Tâches sans « critique », que le .mpp ne donne pas. */
const sansCritique = (p: PlanningLu) => p.taches.map((t) => ({ ...t, champs: Object.fromEntries(Object.entries(t.champs).filter(([k]) => k !== "critique")) }));

describe("Test.xml", () => {
  it("rend le même planning que Test.mpp : mêmes tâches, mêmes valeurs, mêmes champs", async () => {
    const xml = await lirePlanning(fichier("Test.xml"));
    const mpp = await lirePlanning(fichier("Test.mpp"));
    expect(xml.taches).toHaveLength(39);
    expect(sansCritique(xml)).toEqual(sansCritique(mpp));
    expect(xml.champs.filter((c) => c.id !== "critique")).toEqual(mpp.champs);
    expect({ titre: xml.titre, dateEtat: xml.dateEtat, debut: xml.debut, fin: xml.fin }).toEqual({ titre: mpp.titre, dateEtat: mpp.dateEtat, debut: mpp.debut, fin: mpp.fin });
  });
  it("rend les valeurs de MPXJ, et « critique » tel que le XML le donne", async () => {
    const xml = await lirePlanning(fichier("Test.xml"));
    const mpxj = lireMpxj("Test.mpxj.json");
    expect(ecarts(xml, mpxj, { cle: (t) => String(t.unique_id), exclure: (t) => t.unique_id === 0, minutesParJour: 420, references: true, ressources: true })).toEqual([]);
    const critiques = mpxj.tasks.filter((t) => t.unique_id !== 0 && t.critical === true).map((t) => String(t.unique_id));
    expect(xml.taches.filter((t) => t.champs.critique === true).map((t) => t.cle)).toEqual(critiques);
  });
});

describe("champs personnalisés", () => {
  it("mpp14task.xml (écrit par MPXJ) rend les mêmes champs que mpp14task.mpp : textes, nombres, indicateurs, dates, durées, coûts, notes, échéance", async () => {
    const xml = await lirePlanning(fichier("mpxj/mpp14task.xml"));
    const mpp = await lirePlanning(fichier("mpxj/mpp14task.mpp"));
    expect(Object.keys(xml.taches[0].champs).length).toBeGreaterThan(100);
    expect(sansCritique(xml)).toEqual(sansCritique(mpp));
  });
});

describe("XML étranger", () => {
  it("un XML qui n'est pas un planning est refusé en français", async () => {
    await expect(lirePlanning({ nom: "autre.xml", octets: new TextEncoder().encode("<?xml version=\"1.0\"?><racine><a>1</a></racine>") })).rejects.toThrow("Ce fichier XML n'est pas un planning MS Project");
  });
});

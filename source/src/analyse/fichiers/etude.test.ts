// Essais du fichier de l'étude : aller-retour fidèle, fichier étranger ou d'une autre version refusé avec un message clair.
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { etudeExemple } from "../exemple";
import { ecrireEtude, estEtude, lireEtude, nomDeFichier } from "./etude";

describe("étude .analyse", () => {
  it("aller-retour : l'étude relue est identique, plannings compris", () => {
    const etude = etudeExemple();
    const octets = ecrireEtude(etude);
    // Archive zip : signature « PK ».
    expect([octets[0], octets[1]]).toEqual([0x50, 0x4b]);
    expect(lireEtude(octets)).toEqual(etude);
  });

  it("fichier étranger refusé : octets quelconques", () => {
    expect(() => lireEtude(new TextEncoder().encode("Nom;Début;Fin\nA;01/01/2026;02/01/2026"))).toThrow(/pas une étude Analyse planning/);
  });

  it("fichier étranger refusé : archive sans etude.json (document Master plan)", () => {
    expect(() => lireEtude(zipSync({ "document.json": strToU8("{}") }))).toThrow(/ne contient pas etude.json/);
  });

  it("etude.json illisible, sans version ou incomplet refusé", () => {
    expect(() => lireEtude(zipSync({ "etude.json": strToU8("{ abîmé") }))).toThrow(/illisible/);
    expect(() => lireEtude(zipSync({ "etude.json": strToU8("[1, 2]") }))).toThrow(/ne porte pas de version/);
    expect(() => lireEtude(zipSync({ "etude.json": strToU8('{"version":1,"titre":"Sans versions"}') }))).toThrow(/versions, paramètres ou journal manquent/);
  });

  it("étude enregistrée avec l'ancien champ « historique » : rouverte sans erreur, le champ écarté", () => {
    const etude = etudeExemple();
    const ancienne = { ...etude, historique: [{ m: "a", m1: null, periode: "", calculee: 0, valeurs: {} }] };
    const relue = lireEtude(zipSync({ "etude.json": strToU8(JSON.stringify(ancienne)) }));
    expect(relue).toEqual(etude);
    expect("historique" in relue).toBe(false);
  });

  it("SA-47 : la date du fichier source d'une version fait l'aller-retour ; une étude sans elle se rouvre", () => {
    const etude = etudeExemple();
    const datee = { ...etude, versions: etude.versions.map((v, i) => (i === 0 ? { ...v, fichierModifie: 1_790_000_000_000 } : v)) };
    expect(lireEtude(ecrireEtude(datee)).versions[0].fichierModifie).toBe(1_790_000_000_000);
    expect(etude.versions.every((v) => !("fichierModifie" in v))).toBe(true);
    expect(lireEtude(ecrireEtude(etude))).toEqual(etude);
  });

  it("version plus récente refusée, avec la version dite", () => {
    const etude = { ...etudeExemple(), version: 2 };
    expect(() => lireEtude(zipSync({ "etude.json": strToU8(JSON.stringify(etude)) }))).toThrow(/version plus récente.*version 2/);
  });

  it("nom de fichier proposé : caractères interdits remplacés ; extension reconnue sans égard à la casse", () => {
    expect(nomDeFichier("Extension de l'atelier")).toBe("Extension de l'atelier.analyse");
    expect(nomDeFichier('Lot 3/4 : "suivi"')).toBe("Lot 3-4 - -suivi-.analyse");
    expect(nomDeFichier("  ")).toBe("Analyse planning.analyse");
    expect(estEtude("Atelier.ANALYSE")).toBe(true);
    expect(estEtude("Atelier.masterplan")).toBe(false);
  });
});

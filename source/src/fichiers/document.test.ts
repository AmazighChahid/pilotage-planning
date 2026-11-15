// Essais du fichier du document : aller-retour fidèle, fichier étranger ou d'une autre version refusé avec un message clair.
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { documentExemple } from "../exemple";
import { ecrireDocument, lireDocument, nomDeFichier } from "./document";

describe("document .masterplan", () => {
  it("aller-retour : le document relu est identique", () => {
    const doc = documentExemple();
    const octets = ecrireDocument(doc);
    // Archive zip : signature « PK ».
    expect([octets[0], octets[1]]).toEqual([0x50, 0x4b]);
    expect(lireDocument(octets)).toEqual(doc);
  });

  it("fichier étranger refusé : octets quelconques", () => {
    expect(() => lireDocument(new TextEncoder().encode("Nom;Début;Fin\nA;01/01/2026;02/01/2026"))).toThrow(/pas un document Master plan/);
  });

  it("fichier étranger refusé : archive sans document.json (classeur Excel)", () => {
    expect(() => lireDocument(zipSync({ "xl/workbook.xml": strToU8("<workbook/>") }))).toThrow(/ne contient pas document.json/);
  });

  it("document.json illisible ou sans version refusé", () => {
    expect(() => lireDocument(zipSync({ "document.json": strToU8("{ abîmé") }))).toThrow(/illisible/);
    expect(() => lireDocument(zipSync({ "document.json": strToU8("[1, 2]") }))).toThrow(/ne porte pas de version/);
  });

  it("version plus récente refusée, avec la version dite", () => {
    const doc = { ...documentExemple(), version: 2 };
    expect(() => lireDocument(zipSync({ "document.json": strToU8(JSON.stringify(doc)) }))).toThrow(/version plus récente.*version 2/);
  });

  it("nom de fichier proposé : caractères interdits remplacés", () => {
    expect(nomDeFichier("Planning directeur — rang 0")).toBe("Planning directeur — rang 0.masterplan");
    expect(nomDeFichier('Lot 3/4 : "suivi"', " (anonymisé)")).toBe("Lot 3-4 - -suivi- (anonymisé).masterplan");
    expect(nomDeFichier("  ")).toBe("Master plan.masterplan");
  });
});

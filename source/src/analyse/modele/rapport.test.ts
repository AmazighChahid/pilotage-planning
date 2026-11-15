// Essais des saisies du rapport A4 : écriture d'une zone, décisions, étude rendue telle quelle sans changement, vidage, logos, nom du PDF horodaté.
import { describe, expect, it } from "vitest";
import { creerEtude } from "./etude";
import { LOGO_OCTETS_MAX, logoDe, nomRapport, poserLogo, refusLogo, saisirRapport, texteZone, viderRapport, ZONES_RAPPORT, zonesRemplies } from "./rapport";

describe("saisies du rapport", () => {
  it("A64 : une zone écrite se relit, l'étude d'avant ne change pas", () => {
    const avant = creerEtude("Essai");
    const apres = saisirRapport(avant, "risques", "Approvisionnement des pièces longues");
    expect(texteZone(apres.rapport, "risques")).toBe("Approvisionnement des pièces longues");
    expect(texteZone(avant.rapport, "risques")).toBe("");
    expect(apres.rapport.actionsCorrectives).toBe("");
  });

  it("A64 : les trois décisions sont trois zones distinctes", () => {
    let etude = saisirRapport(creerEtude(), "decision2", "Valider le report du jalon J3");
    etude = saisirRapport(etude, "decision3", "Arbitrer la ressource essais");
    expect(etude.rapport.decisions).toEqual(["", "Valider le report du jalon J3", "Arbitrer la ressource essais"]);
    expect(zonesRemplies(etude.rapport)).toBe(2);
  });

  it("A64 : un texte inchangé rend la même étude (aucun pas d'annulation)", () => {
    const etude = saisirRapport(creerEtude(), "prochaineRevue", "15/12/2026");
    expect(saisirRapport(etude, "prochaineRevue", "15/12/2026")).toBe(etude);
    expect(saisirRapport(etude, "decision1", "")).toBe(etude);
  });

  it("A64 : vider rend les sept zones vides ; déjà vides, la même étude", () => {
    let etude = creerEtude();
    for (const { zone } of ZONES_RAPPORT) etude = saisirRapport(etude, zone, `Texte ${zone}`);
    expect(zonesRemplies(etude.rapport)).toBe(7);
    const vide = viderRapport(etude);
    expect(zonesRemplies(vide.rapport)).toBe(0);
    expect(viderRapport(vide)).toBe(vide);
  });

  it("SA-137 : un logo se pose, se retire, et survit au vidage des zones", () => {
    const url = "data:image/png;base64,iVBORw0KGgo=";
    const avec = poserLogo(saisirRapport(creerEtude(), "risques", "Texte"), "gauche", url);
    expect(logoDe(avec.rapport, "gauche")).toBe(url);
    expect(logoDe(avec.rapport, "droite")).toBe(null);
    expect(poserLogo(avec, "gauche", url)).toBe(avec);
    expect(logoDe(viderRapport(avec).rapport, "gauche")).toBe(url);
    const sans = poserLogo(avec, "gauche", null);
    expect("logoGauche" in sans.rapport).toBe(false);
    expect(poserLogo(sans, "droite", null)).toBe(sans);
  });

  it("SA-137 : une image refusée l'est en clair : format, poids", () => {
    expect(refusLogo("logo.png", "image/png", 2000)).toBe(null);
    expect(refusLogo("logo.svg", "image/svg+xml", LOGO_OCTETS_MAX)).toBe(null);
    expect(refusLogo("logo.gif", "image/gif", 2000)).toMatch(/n'est pas une image PNG, JPG ou SVG \(type lu : image\/gif\)/);
    expect(refusLogo("photo.jpg", "image/jpeg", 1_200_000)).toMatch(/trop lourde pour un logo : 1172 Ko, 400 Ko au plus/);
  });

  it("A65 : le nom du PDF porte le titre de l'étude et l'horodatage de l'export", () => {
    expect(nomRapport("Extension / atelier", Date.UTC(2026, 10, 21, 14, 30, 5))).toBe("Rapport - Extension - atelier - 20261121-143005.pdf");
    expect(nomRapport("  ", Date.UTC(2026, 0, 2, 3, 4, 5))).toBe("Rapport - Étude - 20260102-030405.pdf");
  });
});

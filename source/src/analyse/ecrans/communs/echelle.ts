// Échelle d'un axe de valeurs : graduations rondes qui couvrent les données ; fonctions pures, éprouvées sous Node.

/** Pas rond (1, 2, 2,5 ou 5 fois une puissance de dix) qui découpe l'étendue en `nombre` intervalles au plus ; `entier` : jamais moins de 1, jamais 2,5. */
export function pasRond(etendue: number, nombre: number, entier = false): number {
  const brut = etendue / nombre;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const facteur = (entier ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]).find((f) => f * puissance >= brut * (1 - 1e-9)) ?? 10;
  return entier ? Math.max(1, facteur * puissance) : facteur * puissance;
}

/** Graduations rondes qui couvrent [min, max] : la première au plus à `min`, la dernière au moins à `max` ; une étendue nulle s'ouvre d'une unité. */
export function graduations(min: number, max: number, nombre = 5, entier = false): number[] {
  const haut = max > min ? max : min + 1;
  const pas = pasRond(haut - min, nombre, entier);
  const debut = Math.floor(min / pas + 1e-9);
  const fin = Math.ceil(haut / pas - 1e-9);
  // Chaque graduation est arrondie à douze chiffres : 0,1 + 0,2 ne donne pas 0,30000000000000004.
  return Array.from({ length: fin - debut + 1 }, (_, i) => Number(((debut + i) * pas).toPrecision(12)));
}

/** Décimales qu'il faut pour écrire un pas sans le déformer (0,25 : deux). */
export function decimalesDuPas(pas: number): number {
  const texte = String(Number(pas.toPrecision(12)));
  const virgule = texte.indexOf(".");
  return virgule < 0 ? 0 : texte.length - virgule - 1;
}

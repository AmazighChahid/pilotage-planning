import { defineConfig } from "vitest/config";

// Essais des modules sans interface (lecture, modele, moteur, miseEnPage, exports), sous Node ; le jeu d'essai se lit par MPLAN_PROJET.
export default defineConfig({
  test: { environment: "node", include: ["src/**/*.test.ts"], testTimeout: 30000 },
});

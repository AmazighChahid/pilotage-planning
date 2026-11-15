// Essais des contrôles des liens : les quatre listes, sur les tâches actives, la dernière comprise.
import { describe, expect, it } from "vitest";
import { controlesLiens } from "./controles";
import { planning } from "./planningEssai";

describe("controles", () => {
  it("A20 : récapitulative avec prédécesseur, tâche sans prédécesseur, tâche sans successeur, récapitulative avec successeur", () => {
    const p = planning([
      { cle: "R1", niveau: 1 },
      { cle: "T1", niveau: 2, debut: "2026-01-05", fin: "2026-01-09" },
      { cle: "T2", niveau: 2, debut: "2026-01-12", fin: "2026-01-16", liens: ["T1"] },
      { cle: "R2", niveau: 1, liens: ["R1"] },
      { cle: "T3", niveau: 2, debut: "2026-01-19", fin: "2026-01-23", liens: ["T2"] },
      // Niveau d'effort : ni unitaire ni récapitulative pour ces contrôles.
      { cle: "LOE", niveau: 2, debut: "2026-01-05", fin: "2026-01-23", champs: { typeActivite: "loe" } },
      { cle: "INACTIVE", niveau: 2, debut: "2026-01-05", fin: "2026-01-09", champs: { inactive: true } },
      { cle: "DERNIERE", niveau: 1, debut: "2026-01-26", fin: "2026-01-30" },
    ]);
    const controles = controlesLiens(p);
    expect(controles.map((c) => [c.cle, c.taches.map((t) => t.cle)])).toEqual([
      ["recapAvecPredecesseur", ["R2"]],
      ["sansPredecesseur", ["T1", "DERNIERE"]],
      ["sansSuccesseur", ["T3", "DERNIERE"]],
      ["recapAvecSuccesseur", ["R1"]],
    ]);
    expect(controles.map((c) => c.libelle)).toEqual(["Activités récapitulatives avec prédécesseurs", "Activités unitaires sans prédécesseur", "Activités unitaires sans successeur", "Activités récapitulatives avec successeur"]);
    // La récapitulative en défaut porte ses liens ; chaque tâche son niveau.
    expect(controles[0].taches[0]).toEqual({ cle: "R2", nom: "R2", niveau: 1, liens: [{ de: "R1", type: "FD", decalage: 0 }], successeurs: [] });
    expect(controles[3].taches[0].successeurs).toEqual([{ vers: "R2", type: "FD", decalage: 0 }]);
  });
});

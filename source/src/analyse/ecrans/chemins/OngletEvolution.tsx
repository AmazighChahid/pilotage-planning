// Onglet « Évolution » (A34) : verdict en bandeau, point de divergence, bilan chiffré rapproché du glissement de la fin de la cible, comparaison de chaque tâche du chemin de M (type d'écart principal coloré, tous les deltas, lien pilotant ajouté ou supprimé), suivi de l'ancien chemin dans M.
import { motion } from "motion/react";
import { useState } from "react";
import { datePlanning } from "../../../ecrans/communs";
import { apparition, Icone, MarqueTon, Pastille, Segmente, Tendance } from "../../../ui";
import type { EvolutionChemin, LigneEvolution, TacheAncienChemin, TypeEcart } from "../../calcul";
import { useActions, useSession } from "../../etat";
import { Grille, Tuile, Tuiles, type ColonneGrille } from "../communs";
import { jours, libelleEcart, TYPES_ECART, VERDICTS } from "./textes";

type LigneVue = LigneEvolution & { rang: number; comptee: boolean };

/** Écart de jours lu comme un recul (défavorable) ou une avance (favorable) ; rien pour zéro ou null. */
function Delta({ n }: { n: number | null }) {
  if (n === null || n === 0) return <span className="ch-zero chiffres">{n === 0 ? "0" : ""}</span>;
  return <Tendance sens={n > 0 ? "plusTard" : "plusTot"} lecture={n > 0 ? "defavorable" : "favorable"} valeur={jours(n, true)} />;
}

const delta = (id: string, titre: string, lire: (l: LigneVue) => number | null, aide: string): ColonneGrille<LigneVue> => ({ id, titre, largeur: 96, alignement: "droite", valeur: lire, texte: (l) => jours(lire(l), true), rendu: (l) => <Delta n={lire(l)} />, aide });

const COLONNES: ColonneGrille<LigneVue>[] = [
  { id: "rang", titre: "#", largeur: 48, alignement: "droite", valeur: (l) => l.rang },
  { id: "cle", titre: "N°", largeur: 70, valeur: (l) => l.cle },
  { id: "nom", titre: "Activité du chemin de M", largeur: 220, souple: true, valeur: (l) => l.nom },
  { id: "type", titre: "Résumé évolution M / M-1", largeur: 230, valeur: (l) => libelleEcart(l), rendu: (l) => <span title={TYPES_ECART[l.type].aide}><Pastille ton={TYPES_ECART[l.type].ton}>{libelleEcart(l)}</Pastille></span> },
  { id: "debutM", titre: "Début M", largeur: 98, valeur: (l) => l.debutM, texte: (l) => datePlanning(l.debutM) },
  { id: "finM", titre: "Fin M", largeur: 98, valeur: (l) => l.finM, texte: (l) => datePlanning(l.finM) },
  { id: "debutM1", titre: "Début M-1", largeur: 98, valeur: (l) => l.debutM1, texte: (l) => (l.nouvelle ? "" : datePlanning(l.debutM1)) },
  { id: "finM1", titre: "Fin M-1", largeur: 98, valeur: (l) => l.finM1, texte: (l) => (l.nouvelle ? "" : datePlanning(l.finM1)) },
  { id: "dureeM", titre: "Durée M", largeur: 80, alignement: "droite", valeur: (l) => l.dureeM, texte: (l) => jours(l.dureeM) },
  { id: "pilotantM", titre: "Pilotant M", largeur: 170, valeur: (l) => l.pilotantM?.nom ?? null },
  { id: "pilotantM1", titre: "Pilotant M-1", largeur: 170, valeur: (l) => l.pilotantM1?.nom ?? null, rendu: (l) => <span className={l.pilotantChange ? "ch-change" : undefined}>{l.pilotantM1?.nom ?? ""}</span> },
  delta("dDuree", "Δ durée", (l) => l.deltaDuree, "Variation de la durée ; pour une activité nouvelle, sa durée"),
  delta("dDecalage", "Δ décalage", (l) => l.deltaDecalage, "Variation du décalage du lien pilotant"),
  delta("dCalendrier", "Δ calendrier", (l) => l.deltaCalendrier, "Ce que ni la durée ni le décalage n'expliquent, au-delà de la tolérance"),
  { ...delta("dContrainte", "Δ date contrainte", (l) => l.deltaContrainte, "Recul de la date de contrainte"), largeur: 128, texte: (l) => (l.contrainte === "nouvelle" ? "Nouvelle date contrainte" : l.contrainte === "supprimee" ? "Plus de date contrainte" : jours(l.deltaContrainte, true)), rendu: (l) => (l.contrainte === "nouvelle" ? <Pastille ton="info">Nouvelle</Pastille> : l.contrainte === "supprimee" ? <Pastille ton="neutre">Supprimée</Pastille> : <Delta n={l.deltaContrainte} />) },
  delta("dPilotant", "Δ début (pilotant)", (l) => l.deltaDebutPilotant, "Déplacement du début de l'activité qui change de pilotant"),
  delta("dDebut", "Δ début", (l) => l.deltaDebut, "Jours ouvrés de M-1 à M"),
  delta("dFin", "Δ fin", (l) => l.deltaFin, "Jours ouvrés de M-1 à M"),
];

const COLONNES_ANCIEN: ColonneGrille<TacheAncienChemin>[] = [
  { id: "cle", titre: "N°", largeur: 70, valeur: (t) => t.cle },
  { id: "nom", titre: "Activité de l'ancien chemin (M-1)", largeur: 240, souple: true, valeur: (t) => t.nom },
  { id: "debutM1", titre: "Début M-1", largeur: 98, valeur: (t) => t.debutM1, texte: (t) => datePlanning(t.debutM1) },
  { id: "finM1", titre: "Fin M-1", largeur: 98, valeur: (t) => t.finM1, texte: (t) => datePlanning(t.finM1) },
  { id: "dureeM1", titre: "Durée M-1", largeur: 86, alignement: "droite", valeur: (t) => t.dureeM1, texte: (t) => jours(t.dureeM1) },
  { id: "pilotantM", titre: "Son pilotant dans M", largeur: 220, valeur: (t) => (t.presenteM ? t.pilotantM?.nom ?? "Origine" : "L'activité n'existe plus dans M"), rendu: (t) => (t.presenteM ? t.pilotantM?.nom ?? "Origine" : <Pastille ton="defavorable">N'existe plus dans M</Pastille>) },
  { id: "debutM", titre: "Début M", largeur: 98, valeur: (t) => t.debutM, texte: (t) => (t.presenteM ? datePlanning(t.debutM) : "") },
  { id: "finM", titre: "Fin M", largeur: 98, valeur: (t) => t.finM, texte: (t) => (t.presenteM ? datePlanning(t.finM) : "") },
  { id: "dFin", titre: "Δ fin", largeur: 96, alignement: "droite", valeur: (t) => t.deltaFin, texte: (t) => jours(t.deltaFin, true), rendu: (t) => <Delta n={t.deltaFin} /> },
];

const ORDRE_TYPES = Object.keys(TYPES_ECART) as TypeEcart[];

export function OngletEvolution({ evolution }: { evolution: EvolutionChemin }) {
  const actions = useActions();
  const { tache } = useSession();
  const [partie, setPartie] = useState<"taches" | "ancien">("taches");
  const verdict = VERDICTS[evolution.verdict];
  const d = evolution.divergence;
  const lignes: LigneVue[] = evolution.lignes.map((l, rang) => ({ ...l, rang, comptee: d === null || rang < d.rang }));
  const bilan = evolution.bilan;
  const presents = ORDRE_TYPES.filter((t) => lignes.some((l) => l.type === t));
  return (
    <div className="ch-onglet-evolution">
      <motion.div className={`ch-verdict ${verdict.ton}`} variants={apparition} initial="cache" animate="visible" data-essai="verdict" data-verdict={evolution.verdict}>
        <MarqueTon ton={verdict.ton} taille={16} />
        <div>
          <h3>{verdict.titre}</h3>
          <p>{d ? <>Divergence au rang {d.rang} : <b>{d.tache.nom}</b> suit <b>{d.pilotantM?.nom ?? "aucun pilotant"}</b> en M, <b>{d.pilotantM1?.nom ?? "aucun pilotant"}</b> en M-1. Le bilan compte les activités de la cible jusqu'à elle.</> : verdict.texte}</p>
        </div>
      </motion.div>
      {bilan && (
        <Tuiles>
          <Tuile rang={0} libelle="Δ durée" valeur={bilan.duree} signe unite="j" ton={bilan.duree > 0 ? "defavorable" : "discret"} />
          <Tuile rang={1} libelle="Δ décalage" valeur={bilan.decalage} signe unite="j" ton={bilan.decalage > 0 ? "defavorable" : "discret"} />
          <Tuile rang={2} libelle="Δ calendrier" valeur={bilan.calendrier} signe unite="j" ton={bilan.calendrier > 0 ? "defavorable" : "discret"} />
          <Tuile rang={3} libelle="Δ date contrainte" valeur={bilan.contrainte} signe unite="j" ton={bilan.contrainte > 0 ? "defavorable" : "discret"} />
          <Tuile rang={4} libelle="Δ début au pilotant" valeur={bilan.debutPilotant} signe unite="j" ton={bilan.debutPilotant > 0 ? "defavorable" : "discret"} />
          <Tuile rang={5} libelle="Écart expliqué" valeur={bilan.total} signe unite="j" ton="accent" detail={`sur ${bilan.taches} activité${bilan.taches > 1 ? "s" : ""}`} essai="ecart-explique" />
          <Tuile rang={6} libelle="Glissement de la fin de la cible" valeur={bilan.glissementFin} signe unite="j" ton={bilan.glissementFin !== null && bilan.glissementFin > 0 ? "defavorable" : "favorable"} detail={bilan.glissementFin !== null && bilan.glissementFin !== bilan.total ? `${jours(bilan.glissementFin - bilan.total, true)} non expliqués` : "entièrement expliqué"} essai="glissement-fin" />
        </Tuiles>
      )}
      {lignes.length > 0 && (
        <>
          {evolution.ancienChemin.length > 0 && <Segmente libelle="Partie montrée" taille="petit" valeur={partie} onChange={setPartie} options={[{ valeur: "taches", libelle: "Activités du chemin de M", compte: lignes.length }, { valeur: "ancien", libelle: "Ancien chemin suivi dans M", compte: evolution.ancienChemin.length }]} />}
          <div className="ch-grille ch-grille-evolution">
            {partie === "taches" || evolution.ancienChemin.length === 0 ? (
              <Grille libelle="Évolution de chaque activité du chemin" lignes={lignes} colonnes={COLONNES} cle={(l) => l.cle} onLigne={(l) => actions.ouvrirTache(l.cle)} choisie={tache} ton={(l) => (d && l.rang === d.rang - 1 ? "avertissement" : l.comptee ? null : "neutre")}
                filtres={presents.map((t) => ({ id: t, libelle: TYPES_ECART[t].libelle, ton: TYPES_ECART[t].ton, garde: (l: LigneVue) => l.type === t }))} exportCsv="Évolution du chemin" essai="evolution" />
            ) : (
              <Grille libelle="Ancien chemin suivi dans M" lignes={evolution.ancienChemin} colonnes={COLONNES_ANCIEN} cle={(t) => t.cle} onLigne={(t) => actions.ouvrirTache(t.cle)} choisie={tache} ton={(t) => (t.presenteM ? null : "supprimee")} exportCsv="Ancien chemin" essai="ancien-chemin" />
            )}
          </div>
          {d && partie === "taches" && <p className="ch-note"><Icone nom="info" taille={14} />Les lignes grisées, après la divergence, ne comptent pas dans le bilan ; la ligne marquée est l'activité qui change de pilotant.</p>}
        </>
      )}
    </div>
  );
}

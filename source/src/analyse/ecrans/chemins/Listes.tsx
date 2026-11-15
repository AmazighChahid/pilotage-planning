// Onglets en liste de l'écran Chemins : chemins sous-critiques classés par marge et leur chaîne amont (A32), dates contraintes (A33), jalons M / M-1 et leurs écarts (A37).
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { datePlanning } from "../../../ecrans/communs";
import { apparition, Bouton, Pastille, Tendance } from "../../../ui";
import { jalonsChemin, type Chemin, type DateContrainte, type JalonChemin, type SousCritique } from "../../calcul";
import { useActions, useSession } from "../../etat";
import { Grille, type ColonneGrille } from "../communs";
import { jours, texteLien } from "./textes";

// ─────────────────────────────────────────────────────────────── Sous-critiques

type LigneSousCritique = SousCritique & { id: string };

const COLONNES_SC: ColonneGrille<LigneSousCritique>[] = [
  { id: "marge", titre: "Marge libre", largeur: 104, alignement: "droite", valeur: (s) => s.margeLibre, texte: (s) => jours(s.margeLibre) },
  { id: "cle", titre: "N°", largeur: 70, valeur: (s) => s.tete.cle },
  { id: "tete", titre: "Tête du chemin sous-critique", largeur: 240, souple: true, valeur: (s) => s.tete.nom, rendu: (s) => <span className="ch-nom">{s.tete.nom}{s.tete.enDateContrainte && <Pastille ton="avertissement">Date contrainte</Pastille>}</span> },
  { id: "debut", titre: "Début", largeur: 98, valeur: (s) => s.tete.debut, texte: (s) => datePlanning(s.tete.debut) },
  { id: "fin", titre: "Fin", largeur: 98, valeur: (s) => s.tete.fin, texte: (s) => datePlanning(s.tete.fin) },
  { id: "lien", titre: "Lien", largeur: 90, valeur: (s) => `${s.type}${s.decalage}`, texte: (s) => texteLien(s) },
  { id: "successeur", titre: "Prédécesseur de", largeur: 220, valeur: (s) => s.successeur.nom },
  { id: "longueur", titre: "Chaîne", largeur: 80, alignement: "droite", valeur: (s) => s.chaine.length, texte: (s) => `${s.chaine.length} act.`, aide: "Activités de la chaîne pilotante amont, la tête comprise" },
];

export function OngletSousCritiques({ chemin }: { chemin: Chemin }) {
  const actions = useActions();
  const lignes = useMemo(() => chemin.sousCritiques.map((s) => ({ ...s, id: `${s.tete.cle}>${s.successeur.cle}` })), [chemin]);
  const [choisi, setChoisi] = useState<string | null>(null);
  const sc = lignes.find((s) => s.id === choisi) ?? null;
  return (
    <div className="ch-maitre">
      <div className="ch-grille">
        <Grille libelle="Chemins sous-critiques" lignes={lignes} colonnes={COLONNES_SC} cle={(s) => s.id} onLigne={(s) => setChoisi(choisi === s.id ? null : s.id)} choisie={choisi} ton={(s) => (s.margeLibre <= 0 ? "defavorable" : s.tete.enDateContrainte ? "avertissement" : null)}
          filtres={[{ id: "nulle", libelle: "Marge nulle", ton: "defavorable", garde: (s) => s.margeLibre <= 0 }, { id: "cinq", libelle: "Marge de 5 j au plus", ton: "avertissement", garde: (s) => s.margeLibre <= 5 }]} exportCsv={`Sous-critiques - ${chemin.cible}`} essai="sous-critiques" />
      </div>
      <AnimatePresence mode="wait">
        {sc && (
          <motion.section key={sc.id} className="ch-detail" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="chaine-sous-critique">
            <header className="ch-preds-tete">
              <h3>Chaîne amont de <b>{sc.tete.nom}</b></h3>
              <span>{jours(sc.margeLibre)} de marge libre · prédécesseur de {sc.successeur.nom}</span>
              <Bouton variante="discret" taille="petit" icone="fermer" onClick={() => setChoisi(null)}>Fermer</Bouton>
            </header>
            <ol className="ch-chaine ouverte">
              {sc.chaine.map((m) => (
                <li key={m.cle}>
                  <button type="button" className="an-lien" onClick={() => actions.ouvrirTache(m.cle)}><span className="chiffres">{m.cle}</span> {m.nom}</button>
                  <span className="chiffres">{datePlanning(m.debut)} → {datePlanning(m.fin)}</span>
                  {m.enDateContrainte && <Pastille ton="avertissement" icone="avertissement">Date contrainte</Pastille>}
                </li>
              ))}
            </ol>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────── Dates contraintes

const COLONNES_DC: ColonneGrille<DateContrainte>[] = [
  { id: "origine", titre: "Chemin", largeur: 130, valeur: (d) => d.origine, texte: (d) => (d.origine === "chemin" ? "Chemin de la cible" : "Sous-critique"), rendu: (d) => <Pastille ton={d.origine === "chemin" ? "accent" : "neutre"}>{d.origine === "chemin" ? "Chemin de la cible" : "Sous-critique"}</Pastille> },
  { id: "cle", titre: "N°", largeur: 70, valeur: (d) => d.cle },
  { id: "nom", titre: "Activité", largeur: 260, souple: true, valeur: (d) => d.nom },
  { id: "debut", titre: "Début", largeur: 98, valeur: (d) => d.debut, texte: (d) => datePlanning(d.debut) },
  { id: "fin", titre: "Fin", largeur: 98, valeur: (d) => d.fin, texte: (d) => datePlanning(d.fin) },
  { id: "contrainte", titre: "Date contrainte", largeur: 120, valeur: (d) => d.dateContrainte, texte: (d) => datePlanning(d.dateContrainte) },
];

export function OngletContraintes({ chemin }: { chemin: Chemin }) {
  const actions = useActions();
  const { tache } = useSession();
  return (
    <div className="ch-grille">
      <Grille libelle="Dates contraintes du chemin et des sous-critiques" lignes={chemin.datesContraintes} colonnes={COLONNES_DC} cle={(d) => d.cle} onLigne={(d) => actions.ouvrirTache(d.cle)} choisie={tache}
        filtres={[{ id: "chemin", libelle: "Chemin de la cible", ton: "accent", garde: (d) => d.origine === "chemin" }, { id: "sc", libelle: "Sous-critiques", ton: "neutre", garde: (d) => d.origine === "sous-critique" }]} exportCsv={`Dates contraintes - ${chemin.cible}`} essai="dates-contraintes"
        vide={<p className="ch-rien">Aucune activité du chemin ni des chemins sous-critiques ne commence à sa date de contrainte.</p>} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────── Jalons M / M-1

function Ecart({ n }: { n: number | null }) {
  if (n === null) return null;
  if (n === 0) return <span className="ch-zero chiffres">0</span>;
  return <Tendance sens={n > 0 ? "plusTard" : "plusTot"} lecture={n > 0 ? "defavorable" : "favorable"} valeur={jours(n, true)} />;
}

const COLONNES_JALONS: ColonneGrille<JalonChemin>[] = [
  { id: "cle", titre: "N°", largeur: 70, valeur: (j) => j.cle },
  { id: "nom", titre: "Jalon", largeur: 240, souple: true, valeur: (j) => j.nom },
  { id: "chemin", titre: "Sur le chemin", largeur: 128, valeur: (j) => (j.surCheminM ? (j.surCheminM1 ? "M et M-1" : "M") : "M-1"), rendu: (j) => <Pastille ton={j.surCheminM && j.surCheminM1 ? "accent" : j.surCheminM ? "info" : "neutre"}>{j.surCheminM ? (j.surCheminM1 ? "M et M-1" : "M seul") : "M-1 seul"}</Pastille> },
  { id: "debutM", titre: "Début M", largeur: 98, valeur: (j) => j.debutM, texte: (j) => (j.presentM ? datePlanning(j.debutM) : "absent") },
  { id: "finM", titre: "Fin M", largeur: 98, valeur: (j) => j.finM, texte: (j) => (j.presentM ? datePlanning(j.finM) : "absent") },
  { id: "debutM1", titre: "Début M-1", largeur: 98, valeur: (j) => j.debutM1, texte: (j) => (j.presentM1 ? datePlanning(j.debutM1) : "absent") },
  { id: "finM1", titre: "Fin M-1", largeur: 98, valeur: (j) => j.finM1, texte: (j) => (j.presentM1 ? datePlanning(j.finM1) : "absent") },
  { id: "eDebut", titre: "Δ début", largeur: 96, alignement: "droite", valeur: (j) => j.ecartDebut, texte: (j) => jours(j.ecartDebut, true), rendu: (j) => <Ecart n={j.ecartDebut} />, aide: "Jours ouvrés de M-1 à M, positif pour un recul" },
  { id: "eFin", titre: "Δ fin", largeur: 96, alignement: "droite", valeur: (j) => j.ecartFin, texte: (j) => jours(j.ecartFin, true), rendu: (j) => <Ecart n={j.ecartFin} /> },
];

export function OngletJalons({ m, m1 }: { m: Chemin; m1: Chemin | null }) {
  const actions = useActions();
  const { tache } = useSession();
  const jalons = useMemo(() => jalonsChemin(m, m1), [m, m1]);
  return (
    <div className="ch-grille">
      <Grille libelle="Jalons du chemin en M et en M-1" lignes={jalons} colonnes={COLONNES_JALONS} cle={(j) => j.cle} onLigne={(j) => actions.ouvrirTache(j.cle)} choisie={tache} ton={(j) => (j.ecartFin !== null && j.ecartFin > 0 ? "defavorable" : j.ecartFin !== null && j.ecartFin < 0 ? "favorable" : null)}
        filtres={[{ id: "recul", libelle: "Reculés", ton: "defavorable", garde: (j) => (j.ecartFin ?? 0) > 0 }, { id: "avance", libelle: "Avancés", ton: "favorable", garde: (j) => (j.ecartFin ?? 0) < 0 }]} exportCsv={`Jalons du chemin - ${m.cible}`} essai="jalons"
        vide={<p className="ch-rien">Aucun jalon sur le chemin de la cible, ni en M ni en M-1.</p>} />
    </div>
  );
}

// Fenêtre de création d'une séance 2MLA (A52, A63) : date de réunion, réunion précédente proposée (séance précédente, sinon réunion − 15 jours), horizon (réunion + 2 mois), version revue (M), version précédente (M-1), périmètre facultatif (branche du WBS ou valeur d'un champ) ; aperçu des tâches retenues par période avant de créer.
import { useMemo, useState } from "react";
import { ChampDate, pluriel } from "../../../ecrans/communs";
import { debutJour, depuisDate } from "../../../modele";
import { Bouton, Champ, Liste, ListeRecherche, Pastille, Segmente } from "../../../ui";
import type { Etude } from "../../types";
import { lignesSeance, seanceProposee, trierVersions, type DefinitionSeance } from "../../modele";
import { PERIODES } from "./textes";

type GenrePerimetre = "tout" | "branche" | "champ";
const AUCUNE = "\u0000aucune";
const texteErreur = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function NouvelleSeance({ etude, onCreer, onAnnuler }: { etude: Etude; onCreer: (d: DefinitionSeance) => void; onAnnuler: () => void }) {
  const [d, setD] = useState<DefinitionSeance>(() => seanceProposee(etude, debutJour(depuisDate(new Date()))));
  // Tant que l'utilisateur ne les touche pas, réunion précédente et horizon suivent la date de réunion.
  const [touchees, setTouchees] = useState({ precedente: false, horizon: false });
  const [genre, setGenre] = useState<GenrePerimetre>("tout");
  const [champ, setChamp] = useState("");
  const versions = trierVersions(etude.versions);
  const revue = versions.find((v) => v.id === d.version);
  const branches = useMemo(() => (revue ? revue.planning.taches.filter((t) => t.recap) : []), [revue]);

  const changerDate = (date: number | null) => {
    if (date === null) return;
    const proposee = seanceProposee(etude, date);
    setD((x) => ({ ...x, date, precedente: touchees.precedente ? x.precedente : proposee.precedente, horizon: touchees.horizon ? x.horizon : proposee.horizon }));
  };
  const perimetre = genre === "tout" ? null : genre === "champ" ? (champ.trim() || null) : d.perimetre;
  const definition: DefinitionSeance = { ...d, perimetre };
  // Aperçu : les lignes que la séance aurait ; une définition refusée dit pourquoi.
  const apercu = useMemo(() => {
    try {
      return { lignes: lignesSeance(etude, definition), erreur: null };
    } catch (e) {
      return { lignes: null, erreur: texteErreur(e) };
    }
  }, [etude, definition.date, definition.precedente, definition.horizon, definition.version, definition.versionPrecedente, definition.perimetre]);
  const champEnAttente = genre === "champ" && !champ.includes("=");

  return (
    <div className="dm-nouvelle" data-essai="nouvelle-seance">
      <div className="dm-nouvelle-grille">
        <div data-essai="champ-reunion"><ChampDate libelle="Date de la réunion" valeur={d.date} onChange={changerDate} /></div>
        <div data-essai="champ-precedente"><ChampDate libelle="Réunion précédente" aide={touchees.precedente ? "Saisie" : "Séance précédente, sinon réunion − 15 jours"} valeur={d.precedente} onChange={(precedente) => { if (precedente !== null) { setD((x) => ({ ...x, precedente })); setTouchees((t) => ({ ...t, precedente: true })); } }} /></div>
        <ChampDate libelle="Horizon" aide={touchees.horizon ? "Saisi" : "Réunion + 2 mois"} valeur={d.horizon} onChange={(horizon) => { if (horizon !== null) { setD((x) => ({ ...x, horizon })); setTouchees((t) => ({ ...t, horizon: true })); } }} />
        <Liste libelle="Version revue" valeur={d.version} options={versions.map((v) => ({ valeur: v.id, libelle: v.libelle, detail: v.id === etude.m ? "M" : v.id === etude.m1 ? "M-1" : undefined }))} onChange={(version) => setD((x) => ({ ...x, version, perimetre: null }))} />
        <Liste libelle="Version précédente" aide="Base des réponses proposées" valeur={d.versionPrecedente ?? AUCUNE} options={[{ valeur: AUCUNE, libelle: "Aucune : rien n'est proposé" }, ...versions.filter((v) => v.id !== d.version).map((v) => ({ valeur: v.id, libelle: v.libelle, detail: v.id === etude.m1 ? "M-1" : undefined }))]} onChange={(v) => setD((x) => ({ ...x, versionPrecedente: v === AUCUNE ? null : v }))} />
      </div>
      <div className="dm-perimetre">
        <Segmente libelle="Périmètre de la revue" taille="petit" valeur={genre} onChange={setGenre} options={[{ valeur: "tout", libelle: "Tout le planning" }, { valeur: "branche", libelle: "Branche du WBS" }, { valeur: "champ", libelle: "Valeur d'un champ" }]} />
        {genre === "branche" && <ListeRecherche libelle="Branche" libelleMasque valeur={d.perimetre} placeholder="Chercher une récapitulative…" options={branches.map((t) => ({ valeur: t.cle, libelle: t.nom, detail: t.cle }))} onChange={(p) => setD((x) => ({ ...x, perimetre: p }))} />}
        {genre === "champ" && <Champ libelle="Champ" libelleMasque placeholder="champ=valeur, par exemple ressources=Bureau d'études" valeur={champ} onChange={setChamp} erreur={champ && champEnAttente ? "Écrire « champ=valeur »." : null} />}
      </div>
      <div className="dm-apercu" data-essai="apercu-seance">
        {apercu.lignes ? (
          <>
            <b className="chiffres">{pluriel(apercu.lignes.length, "activité")}</b> dans la fenêtre
            {(["1", "1,2", "2"] as const).map((p) => <Pastille key={p} ton={PERIODES[p].marque}>{PERIODES[p].court} · {apercu.lignes!.filter((l) => l.periode === p).length}</Pastille>)}
            {d.versionPrecedente === null && <span>sans version précédente, aucune réponse n'est proposée</span>}
          </>
        ) : <span className="dm-erreur" role="alert">{apercu.erreur}</span>}
      </div>
      <footer className="dm-nouvelle-pied">
        <Bouton variante="discret" onClick={onAnnuler}>Annuler</Bouton>
        <Bouton variante="principal" icone="plus" disabled={!apercu.lignes || (genre === "branche" && d.perimetre === null) || champEnAttente} onClick={() => onCreer(definition)} data-essai="creer-seance">Créer la séance</Bouton>
      </footer>
    </div>
  );
}

// Mettre à jour : nouveaux plannings choisis ou déposés, rapprochés des sous-projets par leur nom de fichier (choix à la main sinon), puis l'écran des changements prend la suite.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useActions, useSession } from "../../etat";
import { depuisFichier, EXTENSIONS_PLANNING, estDocument, octetsDe, type Recu } from "../../fichiers";
import { lirePlanning } from "../../lecture";
import type { DocumentMP, PlanningLu, Source } from "../../types";
import { apparition, Bouton, BoutonIcone, Fenetre, Icone, Liste, Pastille, transitionDeVue } from "../../ui";
import { estTableau, nomDeSource } from "../assistant/lecture";
import { datePlanning, FORMATS, pluriel, texteErreur } from "../communs";
import { useParcours } from "../parcours";

const AUCUNE = "\u0000aucune";

interface Ligne { id: string; nom: string; octets: Uint8Array | null; etat: "lecture" | "lu" | "refuse"; planning: PlanningLu | null; erreur: string | null; source: string | null }

const sansCasse = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Source d'un fichier : même nom de fichier, sinon même nom que le sous-projet ; null s'il faut choisir. */
function rapprocher(nom: string, sources: Source[]): string | null {
  return (sources.find((s) => sansCasse(s.fichier) === sansCasse(nom)) ?? sources.find((s) => sansCasse(s.nom) === sansCasse(nomDeSource(nom))))?.id ?? null;
}

/** Lecture avec la correspondance des colonnes de la source quand c'est un tableau. */
const lire = (nom: string, octets: Uint8Array, source: string | null, doc: DocumentMP) => lirePlanning({ nom, octets }, (estTableau(nom) && doc.sources.find((s) => s.id === source)?.correspondance) || undefined);

// Numéro des plannings reçus, pour leur identifiant.
let suivant = 0;

export function MiseAJour() {
  const parcours = useParcours();
  const { doc } = useSession();
  const actions = useActions();
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const champ = useRef<HTMLInputElement>(null);
  const ouverte = parcours.miseAJour !== null && doc !== null;

  const modifier = (id: string, maj: Partial<Ligne>) => setLignes((liste) => liste.map((l) => (l.id === id ? { ...l, ...maj } : l)));
  const ajouter = (recus: Recu[]) => {
    if (!doc) return;
    const neuves = recus.filter((r) => !estDocument(r.nom)).map((recu): [Recu, Ligne] => [recu, { id: `m${++suivant}`, nom: recu.nom, octets: null, etat: "lecture", planning: null, erreur: null, source: rapprocher(recu.nom, doc.sources) }]);
    setLignes((liste) => [...liste, ...neuves.map(([, l]) => l)]);
    for (const [recu, l] of neuves) {
      octetsDe(recu)
        .then(async (octets) => modifier(l.id, { octets, etat: "lu", planning: await lire(l.nom, octets, l.source, doc) }))
        .catch((e: unknown) => modifier(l.id, { etat: "refuse", erreur: texteErreur(e) }));
    }
  };

  // Les plannings déposés sur l'éditeur ou sur la fenêtre s'ajoutent ; à la fermeture, la liste se vide.
  const recue = useRef<Recu[] | null>(null);
  useEffect(() => {
    // Le mode strict de React rejoue l'effet : une même remise ne s'ajoute qu'une fois.
    if (parcours.miseAJour === recue.current) return;
    recue.current = parcours.miseAJour;
    if (parcours.miseAJour === null) setLignes([]);
    else if (parcours.miseAJour.length) ajouter(parcours.miseAJour);
  }, [parcours.miseAJour]);

  if (!doc) return null;
  const choisirSource = (l: Ligne, source: string | null) => {
    modifier(l.id, { source });
    // Un tableau se relit avec la correspondance des colonnes de sa nouvelle source.
    if (l.octets && estTableau(l.nom)) {
      const octets = l.octets;
      modifier(l.id, { etat: "lecture" });
      lire(l.nom, octets, source, doc).then((planning) => modifier(l.id, { etat: "lu", planning, erreur: null }), (e: unknown) => modifier(l.id, { etat: "refuse", planning: null, erreur: texteErreur(e) }));
    }
  };
  const retenues = lignes.filter((l) => l.etat === "lu" && l.planning && l.source);
  const doubles = doc.sources.filter((s) => retenues.filter((l) => l.source === s.id).length > 1);
  const inchangees = doc.sources.filter((s) => !retenues.some((l) => l.source === s.id));
  const pret = retenues.length > 0 && !doubles.length && !lignes.some((l) => l.etat === "lecture");
  const comparer = () => {
    const plannings = retenues.map((l) => ({ fichier: l.nom, planning: l.planning!, source: l.source }));
    parcours.fermerMiseAJour();
    void transitionDeVue(() => actions.attendre({ mode: "miseAJour", plannings }));
  };

  return (
    <Fenetre ouverte={ouverte} onFermer={parcours.fermerMiseAJour} titre="Mettre à jour le document" description="Déposez les plannings de la nouvelle échéance : chacun est rapproché de son sous-projet par son nom de fichier. Rien ne change avant la validation de l'écran des changements." largeur={780} pied={
      <>
        <span className="mj-pied-note">{retenues.length ? `${pluriel(retenues.length, "sous-projet mis à jour", "sous-projets mis à jour")}${inchangees.length ? ` · ${pluriel(inchangees.length, "inchangé", "inchangés")}` : ""}` : "Aucun planning rapproché."}</span>
        <Bouton variante="discret" onClick={parcours.fermerMiseAJour}>Annuler</Bouton>
        <Bouton variante="principal" iconeFin="suivant" disabled={!pret} onClick={comparer} data-essai="voir-changements">Voir les changements</Bouton>
      </>
    }>
      <div className="mj" data-essai="mise-a-jour">
        {lignes.length === 0 ? (
          <button type="button" className="as-depot-vide compact" onClick={() => champ.current?.click()}>
            <Icone nom="televerser" taille={24} />
            <b>Déposez les nouveaux plannings</b>
            <span>Ou cliquez pour les choisir · {doc.sources.map((s) => s.fichier).join(", ")}</span>
          </button>
        ) : (
          <ul className="mj-lignes">
            <AnimatePresence initial={false}>
              {lignes.map((l) => (
                <motion.li key={l.id} layout className={`mj-ligne ${l.etat}`} variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="ligne-mise-a-jour">
                  <span className="mj-icone">{l.etat === "lecture" ? <span className="rond" /> : <Icone nom={l.etat === "refuse" ? "erreur" : "fichier"} taille={18} />}</span>
                  <span className="mj-fichier">
                    <b title={l.nom}>{l.nom}</b>
                    <small>{l.planning ? `${FORMATS[l.planning.format]} · ${pluriel(l.planning.taches.length, "tâche")} · état au ${datePlanning(l.planning.dateEtat)}` : l.erreur ?? "Lecture en cours…"}</small>
                  </span>
                  <Icone nom="suivant" taille={16} />
                  <span className="mj-source">
                    <Liste libelle="Sous-projet mis à jour" libelleMasque valeur={l.source ?? AUCUNE} options={[...doc.sources.map((s) => ({ valeur: s.id, libelle: s.nom, detail: s.fichier })), { valeur: AUCUNE, libelle: "Ne pas utiliser" }]} onChange={(v) => choisirSource(l, v === AUCUNE ? null : v)} desactive={l.etat === "refuse"} />
                  </span>
                  {l.source && l.etat === "lu" && rapprocher(l.nom, doc.sources) === l.source ? <Pastille ton="favorable" icone="coche">Rapproché</Pastille> : <Pastille ton={l.source ? "info" : "discret"}>{l.source ? "Choisi" : "À choisir"}</Pastille>}
                  <BoutonIcone icone="fermer" taille="petit" libelle={`Retirer «\u00a0${l.nom}\u00a0»`} onClick={() => setLignes((liste) => liste.filter((x) => x.id !== l.id))} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        {doubles.length > 0 && <p className="as-alerte"><Icone nom="avertissement" taille={14} />Deux plannings pour {doubles.map((s) => `«\u00a0${s.nom}\u00a0»`).join(", ")} : n'en gardez qu'un par sous-projet.</p>}
        {lignes.length > 0 && <Bouton variante="discret" taille="petit" icone="plus" onClick={() => champ.current?.click()}>Ajouter des plannings…</Bouton>}
        <input ref={champ} type="file" multiple accept={EXTENSIONS_PLANNING.join(",")} hidden data-essai="champ-mise-a-jour" onChange={(evenement) => {
          const fichiers = [...(evenement.target.files ?? [])];
          evenement.target.value = "";
          if (fichiers.length) ajouter(fichiers.map(depuisFichier));
        }} />
      </div>
    </Fenetre>
  );
}

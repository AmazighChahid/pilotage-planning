// Écran Paramètres (A08, A10, A22) : les seuils par groupe, construits sur DEFINITIONS (libellé, valeur, unité, note d'usage, retour à la valeur par défaut, d'un seuil ou d'un groupe) ; les limites de l'outil ; le journal des lectures et des analyses ; ses commandes dans la palette (onglets, tout rendre par défaut). L'écran s'accommode de toute liste de paramètres, vide comprise.
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { horodate, pluriel } from "../../ecrans/communs";
import { apparition, Bouton, BoutonIcone, ChampNombre, formaterNombre, Onglets, Pastille, useDire, Vide } from "../../ui";
import { DEFINITIONS } from "../calcul";
import { useActions, useCommandesEcran, useSession } from "../etat";
import { modifierParametre, rendreParDefaut } from "../modele";
import type { DefinitionParametre, GroupeParametre, LigneJournal } from "../types";
import { Grille, Page, type ColonneGrille } from "./communs";
import { decimalesDuPas } from "./communs/echelle";
import { LIMITES } from "./limites";

/** Groupes de paramètres, dans l'ordre de l'écran, avec ce qu'ils règlent. */
const GROUPES: { groupe: GroupeParametre; titre: string; texte: string }[] = [
  { groupe: "dcma", titre: "Qualité de structure", texte: "Seuils des indicateurs DCMA : logique, contraintes, marges, durées, dates, ressources." },
  { groupe: "aace", titre: "Exécution et évolution", texte: "Seuils des indicateurs AACE : tenue des dates, nouvelles activités, variation du planning." },
  { groupe: "ecarts", titre: "Écarts", texte: "Seuils du registre de comparaison entre M-1 et M." },
  { groupe: "chemins", titre: "Chemins et Gantt", texte: "Tolérances du chemin de la cible et de son évolution." },
  { groupe: "2mla", titre: "2MLA", texte: "Tolérance, périodes et jauge de la revue 2MLA." },
];

const ecrire = (valeur: number, unite: string): string => formaterNombre(valeur, { decimales: decimalesDuPas(valeur), unite });

/** Un paramètre : sa valeur, son unité, sa note d'usage ; modifié, il le dit et se rend à sa valeur par défaut. */
function Parametre({ definition }: { definition: DefinitionParametre }) {
  const { etude } = useSession();
  const actions = useActions();
  if (!etude) return null;
  const regle = etude.parametres[definition.cle];
  const modifie = regle !== undefined;
  const courante = regle ?? definition.defaut;
  return (
    <li className={`an-parametre${modifie ? " modifie" : ""}`} data-essai="parametre" data-cle={definition.cle} data-valeur={courante} data-modifie={modifie}>
      <div className="an-parametre-champ">
        <ChampNombre libelle={definition.libelle} valeur={courante} unite={definition.unite} min={definition.min} max={definition.max} decimales={Math.max(decimalesDuPas(definition.defaut), decimalesDuPas(courante))} onChange={(valeur) => actions.modifier((e) => modifierParametre(e, definition.cle, valeur), `parametre:${definition.cle}`)} />
      </div>
      <p className="an-parametre-note">{definition.note}</p>
      <div className="an-parametre-defaut">
        {modifie ? (
          <>
            <Pastille ton="avertissement">Modifié</Pastille>
            <span>par défaut : {ecrire(definition.defaut, definition.unite)}</span>
            <BoutonIcone icone="actualiser" taille="petit" libelle="Rendre à la valeur par défaut" onClick={() => actions.modifier((e) => modifierParametre(e, definition.cle, null))} data-essai="rendre-parametre" />
          </>
        ) : <span>valeur par défaut</span>}
      </div>
    </li>
  );
}

function Seuils() {
  const { etude } = useSession();
  const actions = useActions();
  const dire = useDire();
  if (!etude) return null;
  if (DEFINITIONS.length === 0) return <Vide illustration="widgets" titre="Aucun paramètre réglable" texte="Les seuils de l'analyse s'afficheront ici, groupe par groupe, avec leur note d'usage." />;
  const rendre = (groupe: GroupeParametre, titre: string) => {
    actions.modifier((e) => rendreParDefaut(e, groupe));
    dire(`« ${titre} » : paramètres rendus à leurs valeurs par défaut.`, { ton: "info", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  return (
    <div className="an-groupes">
      {GROUPES.map(({ groupe, titre, texte }) => {
        const definitions = DEFINITIONS.filter((d) => d.groupe === groupe);
        if (!definitions.length) return null;
        const modifies = definitions.filter((d) => etude.parametres[d.cle] !== undefined).length;
        return (
          <section key={groupe} className="an-bloc" aria-label={titre} data-essai="groupe-parametres" data-groupe={groupe}>
            <header className="an-bloc-tete">
              <h2>{titre}</h2>
              <span>{texte}</span>
              <Bouton variante="discret" taille="petit" icone="actualiser" disabled={modifies === 0} onClick={() => rendre(groupe, titre)} data-essai="rendre-groupe">{modifies ? `Rendre ${pluriel(modifies, "valeur")} par défaut` : "Valeurs par défaut"}</Bouton>
            </header>
            <ul className="an-parametres">{definitions.map((d) => <Parametre key={d.cle} definition={d} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}

function Limites() {
  return (
    <div className="an-onglet-limites" data-essai="limites">
      <section className="an-bloc">
        <header className="an-bloc-tete"><h2>Limites</h2><span>ce que l'outil ne fait pas, par construction</span></header>
        <ul className="an-limites">{LIMITES.map((l) => <li key={l}>{l}</li>)}</ul>
      </section>
    </div>
  );
}

const duree = (ms: number): string => (ms < 1000 ? formaterNombre(ms, { unite: "ms" }) : formaterNombre(ms / 1000, { decimales: 1, unite: "s" }));
const COLONNES_JOURNAL: ColonneGrille<LigneJournal>[] = [
  { id: "quand", titre: "Quand", largeur: 190, valeur: (l) => l.quand, texte: (l) => horodate(l.quand) },
  { id: "phase", titre: "Phase", largeur: 320, souple: true, valeur: (l) => l.phase },
  { id: "duree", titre: "Durée", largeur: 110, alignement: "droite", valeur: (l) => l.millisecondes, texte: (l) => duree(l.millisecondes) },
  { id: "lignes", titre: "Activités", largeur: 110, alignement: "droite", valeur: (l) => l.lignes, texte: (l) => (l.lignes === null ? "" : formaterNombre(l.lignes)) },
];

function Journal() {
  const { etude } = useSession();
  if (!etude) return null;
  return (
    <div className="an-journal" data-essai="journal">
      <Grille libelle="Journal" lignes={etude.journal} colonnes={COLONNES_JOURNAL} cle={(l) => `${l.quand}:${l.phase}:${l.millisecondes}`} triInitial={{ colonne: "quand", sens: "desc" }} exportCsv={`Journal - ${etude.titre}`} vide={<Vide compact illustration="tableau" titre="Journal vide" texte="Chaque lecture de planning et chaque analyse y laisse une ligne : sa durée et le nombre d'activités traitées." />} />
    </div>
  );
}

export function Parametres() {
  const { etude, demande } = useSession();
  const actions = useActions();
  const dire = useDire();
  // Onglet montré : « seuils », « limites » ou « journal » ; l'écran d'où l'on vient peut le demander (`aller("parametres", "journal")`).
  const [onglet, setOnglet] = useState(demande === "limites" || demande === "journal" ? demande : "seuils");
  const modifies = etude ? Object.keys(etude.parametres).length : 0;
  const toutRendre = () => {
    actions.modifier((e) => rendreParDefaut(e));
    dire("Tous les paramètres sont rendus à leurs valeurs par défaut.", { ton: "info", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  useCommandesEcran([
    { id: "seuils", libelle: "Voir les seuils", cles: "paramètres réglages", icone: "reglages", executer: () => setOnglet("seuils") },
    { id: "limites", libelle: "Voir les limites de l'outil", cles: "limites", icone: "info", executer: () => setOnglet("limites") },
    { id: "journal", libelle: "Voir le journal des lectures et des analyses", cles: "durées", icone: "historique", executer: () => setOnglet("journal") },
    ...(modifies ? [{ id: "tout-rendre", libelle: "Rendre tous les seuils à leurs valeurs par défaut", cles: "réinitialiser", icone: "actualiser", executer: toutRendre } as const] : []),
  ]);
  if (!etude) return null;
  return (
    <Page titre="Paramètres" sousTitre={modifies ? `${pluriel(modifies, "seuil modifié", "seuils modifiés")} sur ${DEFINITIONS.length}` : `${pluriel(DEFINITIONS.length, "seuil")}, tous à leur valeur par défaut`} essai="parametres" pleine>
      <div className="an-onglets">
        <Onglets libelle="Paramètres" forme="trait" valeur={onglet} onChange={setOnglet} onglets={[{ id: "seuils", libelle: "Seuils", icone: "reglages", compte: modifies || undefined }, { id: "limites", libelle: "Limites", icone: "info" }, { id: "journal", libelle: "Journal", icone: "historique", compte: etude.journal.length || undefined }]} />
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={onglet} className={`an-onglet${onglet === "journal" ? " pleine" : ""}`} variants={apparition} initial="cache" animate="visible" exit="sortie">
          {onglet === "seuils" ? <Seuils /> : onglet === "limites" ? <Limites /> : <Journal />}
        </motion.div>
      </AnimatePresence>
    </Page>
  );
}

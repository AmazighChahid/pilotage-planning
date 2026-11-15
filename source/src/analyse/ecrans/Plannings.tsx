// Écran Plannings (A03 à A07, A09) : lectures en cours avec leur progression, le nombre de tâches lues et la durée, leurs contrôles dits en clair, le remplacement d'une version de même nom (SA-47), la correspondance des colonnes d'un tableau et le choix du projet d'un XER ; versions de l'étude (fichier, format, date d'état corrigeable, tâches, avertissements), choix de M et de M-1, clés de M-1 sans correspondance dans M (SA-10), retrait avec annulation ; tâches lues d'une version (GP-03, GP-04) ; fiche du projet.
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, type KeyboardEvent } from "react";
import { ROLES } from "../../ecrans/assistant/lecture";
import { ChampDate, datePlanning, FORMATS, pluriel } from "../../ecrans/communs";
import { devinerCorrespondance } from "../../lecture";
import type { CorrespondanceTableau, PlanningLu, TypeLien } from "../../types";
import { apparition, Bascule, Bouton, BoutonIcone, Champ, Erreur, formaterNombre, Icone, Liste, Pastille, Progression, Segmente, useDire, type OptionListe } from "../../ui";
import { analyser, type TacheAnalyse } from "../calcul";
import { useActions, useSession } from "../etat";
import { alertesDeVersion, choisirVersions, dateEtatLue, controlerVersions, corrigerDateEtat, modifierProjet, renommerVersion, retirerVersion, trierVersions } from "../modele";
import type { VersionPlanning } from "../types";
import { Grille, Page, PoigneeColonne, type ColonneGrille } from "./communs";
import { ecrireDuree, ETAPES, useLectures, type Lecture } from "./lectures";
import { useParcours } from "./parcours";

const AUCUNE = "\u0000aucune";

const FORMAT_FICHIER = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });
/** Date d'un fichier source, à l'heure locale : « 20/11/2026 à 14:02 ». */
const dateFichier = (ms: number): string => FORMAT_FICHIER.format(ms).replace(" ", " à ");

/** Chiffres d'un planning lu, en une ligne. */
function Chiffres({ planning }: { planning: PlanningLu }) {
  const recap = planning.taches.filter((t) => t.recap).length;
  const jalons = planning.taches.filter((t) => t.jalon).length;
  return (
    <p className="an-chiffres">
      <span><b className="chiffres">{formaterNombre(planning.taches.length)}</b> activités</span>
      <span><b className="chiffres">{formaterNombre(recap)}</b> récapitulatives</span>
      <span><b className="chiffres">{formaterNombre(jalons)}</b> jalons</span>
      <span>du {datePlanning(planning.debut)} au {datePlanning(planning.fin)}</span>
    </p>
  );
}

/** Constats de lecture, dépliables : ceux du lecteur, puis ceux de l'analyse (nombres illisibles d'un tableau), puis ceux des contrôles. */
function Avertissements({ liste }: { liste: string[] }) {
  if (!liste.length) return null;
  return (
    <details className="as-avertissements" data-essai="avertissements">
      <summary><Icone nom="avertissement" taille={14} />{pluriel(liste.length, "avertissement")} de lecture</summary>
      <ul>{liste.map((a, i) => <li key={i}>{a}</li>)}</ul>
    </details>
  );
}

/** Correspondance des colonnes d'un tableau : feuille, rôle de chaque colonne, aperçu des premières lignes avec les colonnes retenues marquées (mise en page de l'assistant de Master plan). */
function Correspondance({ lecture, onChange }: { lecture: Lecture; onChange: (correspondance: CorrespondanceTableau) => void }) {
  const corr = lecture.correspondance;
  const feuilles = lecture.tableau?.feuilles ?? [];
  const feuille = feuilles.find((f) => f.nom === corr?.feuille) ?? feuilles.find((f) => f.entetes.length);
  if (!corr || !feuille) return null;
  const colonnes: OptionListe<string>[] = [{ valeur: AUCUNE, libelle: "Aucune" }, ...feuille.entetes.map((e) => ({ valeur: e, libelle: e }))];
  const roleDe = new Map(ROLES.flatMap((r) => (corr[r.cle] ? [[corr[r.cle] as string, r.libelle] as const] : [])));
  return (
    <div className="as-corr" data-essai="correspondance">
      <div className="as-corr-tete">
        <h4>Correspondance des colonnes</h4>
        <span className="as-note">Proposée d'après les titres ; corrigez un rôle, la lecture se refait aussitôt.</span>
        {feuilles.length > 1 && (
          <div className="as-corr-feuille">
            <Liste libelle="Feuille" valeur={feuille.nom} options={feuilles.map((f) => ({ valeur: f.nom, libelle: f.nom, detail: pluriel(f.lignes, "ligne"), desactive: !f.entetes.length }))} onChange={(nom) => onChange(devinerCorrespondance(feuilles.find((f) => f.nom === nom)?.entetes ?? [], nom))} />
          </div>
        )}
      </div>
      <div className="as-corr-roles">
        {ROLES.map((r) => (
          <Liste key={r.cle} libelle={r.requis ? `${r.libelle} *` : r.libelle} valeur={corr[r.cle] ?? AUCUNE} options={r.cle === "cle" ? colonnes.map((c) => (c.valeur === AUCUNE ? { ...c, libelle: "N° de ligne" } : c)) : colonnes} onChange={(v) => onChange({ ...corr, [r.cle]: v === AUCUNE ? null : v })} />
        ))}
        <div className="as-corr-bascule">
          <Bascule active={corr.avancementSur1} onChange={(avancementSur1) => onChange({ ...corr, avancementSur1 })} libelle="Avancement entre 0 et 1" aide="Les valeurs sont multipliées par 100." desactive={!corr.avancement} />
        </div>
      </div>
      <div className="as-table-defile">
        <table className="as-table">
          <thead>
            <tr>
              {feuille.entetes.map((e) => (
                <th key={e} className={roleDe.has(e) ? "retenue" : undefined}>
                  <span>{e}</span>
                  {roleDe.has(e) && <small>{roleDe.get(e)}</small>}
                  <PoigneeColonne />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {feuille.apercu.map((ligne, i) => (
              <tr key={i}>{feuille.entetes.map((e, j) => <td key={e} className={roleDe.has(e) ? "retenue" : undefined}>{ligne[j] ?? ""}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="as-note">{feuille.apercu.length < feuille.lignes ? `${pluriel(feuille.apercu.length, "première ligne", "premières lignes")} sur ${pluriel(feuille.lignes, "ligne")}` : pluriel(feuille.lignes, "ligne")} · feuille « {feuille.nom} »</p>
    </div>
  );
}

/** Carte d'un fichier reçu, à chaque étape de sa lecture. */
function CarteLecture({ lecture }: { lecture: Lecture }) {
  const lectures = useLectures();
  const { etude } = useSession();
  const homonyme = etude?.versions.find((v) => v.id === lecture.controles?.homonyme) ?? null;
  const roleHomonyme = homonyme && etude ? (etude.m === homonyme.id ? " (version M)" : etude.m1 === homonyme.id ? " (version M-1)" : "") : "";
  // SA-47 : le fichier déposé comparé, par sa date, à celui de la version.
  const anciennete = !homonyme || lecture.fichierModifie === null || homonyme.fichierModifie === undefined ? "" : ` Le fichier déposé (du ${dateFichier(lecture.fichierModifie)}) est ${lecture.fichierModifie > homonyme.fichierModifie ? "plus récent que" : lecture.fichierModifie < homonyme.fichierModifie ? "plus ancien que" : "de la même date que"} celui de la version (du ${dateFichier(homonyme.fichierModifie)}).`;
  const p = lecture.planning;
  const enCours = lecture.etape === "ouverture" || lecture.etape === "lecture" || lecture.etape === "controles";
  const retirer = () => lectures.retirer(lecture.id);
  return (
    <motion.li layout className={`as-carte an-lecture ${lecture.etape}`} variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="lecture" data-etape={lecture.etape}>
      <div className="as-carte-tete">
        <span className="as-carte-icone">{enCours ? <span className="rond" /> : <Icone nom={lecture.tableau ? "classeur" : "fichier"} taille={18} />}</span>
        <div className="as-carte-nom">
          <b title={lecture.nom}>{lecture.nom}</b>
          {p && <small>{FORMATS[p.format]}{p.titre ? ` · projet « ${p.titre} »` : ""} · état au {datePlanning(p.dateEtat)}</small>}
        </div>
        {lecture.etape === "attente" && <Pastille ton="avertissement" icone="oeil">À vérifier</Pastille>}
        {lecture.etape === "refuse" && <Pastille ton="defavorable" icone="erreur">Refusé</Pastille>}
        <BoutonIcone icone="fermer" taille="petit" libelle={`Écarter « ${lecture.nom} »`} onClick={retirer} data-essai="ecarter-lecture" />
      </div>
      {lecture.etape !== "attente" && lecture.etape !== "refuse" && <Progression valeur={ETAPES[lecture.etape].part} libelle={ETAPES[lecture.etape].libelle} />}
      {p && lecture.millisecondes !== null && <p className="an-duree" data-essai="duree-lecture"><Icone nom="horloge" taille={14} /><b className="chiffres">{formaterNombre(p.taches.length)}</b> activités lues en <b className="chiffres">{ecrireDuree(lecture.millisecondes)}</b></p>}
      {lecture.etape === "refuse" && <Erreur titre="Lecture refusée" message={lecture.erreur ?? ""} action={{ libelle: "Écarter ce fichier", executer: retirer }} />}
      {lecture.etape === "attente" && p && (
        <>
          <Chiffres planning={p} />
          {lecture.controles?.confirmation && <p className="as-alerte" data-essai="fichier-identique"><Icone nom="avertissement" taille={14} />{lecture.controles.confirmation}</p>}
          {homonyme && <p className="as-alerte" data-essai="homonyme"><Icone nom="actualiser" taille={14} />{`Ce fichier porte le nom de la version « ${homonyme.libelle} »${roleHomonyme}, avec un contenu différent : il peut la remplacer (elle garde son libellé, son rôle et tout ce qui s'y rattache) ou s'ajouter comme nouvelle version.${anciennete}`}</p>}
          {lecture.projets && (
            <div className="an-projets" data-essai="projets-xer">
              <Liste libelle="Projet à lire" aide={`Ce fichier XER exporte ${lecture.projets.length} projets : une version de l'étude en lit un seul.`} valeur={lecture.projetXer} options={lecture.projets.map((x) => ({ valeur: x.id, libelle: `${x.code} · ${x.nom}`, detail: pluriel(x.activites, "activité") }))} onChange={(projetXer) => lectures.relire(lecture.id, { projetXer })} />
            </div>
          )}
          <Avertissements liste={[...p.avertissements, ...analyser(p).avertissements, ...(lecture.controles?.alertes ?? [])]} />
        </>
      )}
      {lecture.tableau && !enCours && <Correspondance lecture={lecture} onChange={(correspondance) => lectures.relire(lecture.id, { correspondance })} />}
      {lecture.etape === "attente" && (
        <div className="an-lecture-pied">
          {homonyme && <Bouton variante="principal" icone="actualiser" onClick={() => lectures.remplacer(lecture.id)} data-essai="remplacer-version">Remplacer cette version</Bouton>}
          <Bouton variante={homonyme ? "secondaire" : "principal"} icone="plus" onClick={() => lectures.ajouter(lecture.id)} data-essai="ajouter-lecture">{homonyme ? "Ajouter comme nouvelle version" : lecture.controles?.confirmation ? "Ajouter quand même" : "Ajouter à l'étude"}</Bouton>
          <Bouton variante="discret" onClick={retirer}>Écarter</Bouton>
        </div>
      )}
    </motion.li>
  );
}

/** Libellé d'une version, modifiable sur place : Entrée ou la sortie du champ valide ; vidé, il reprend sa valeur. */
function LibelleVersion({ version }: { version: VersionPlanning }) {
  const actions = useActions();
  const [saisie, setSaisie] = useState<string | null>(null);
  const valider = () => {
    const propre = saisie?.trim();
    if (propre) actions.modifier((e) => renommerVersion(e, version.id, propre));
    setSaisie(null);
  };
  const toucher = (evenement: KeyboardEvent<HTMLElement>) => {
    if (evenement.key === "Enter") valider();
    else if (evenement.key === "Escape") setSaisie(null);
  };
  return <Champ libelle="Libellé" valeur={saisie ?? version.libelle} onChange={setSaisie} onBlur={valider} onKeyDown={toucher} />;
}

type Role = "m" | "m1" | "hors";
const ROLES_VERSION: { valeur: Role; libelle: string }[] = [{ valeur: "m", libelle: "M" }, { valeur: "m1", libelle: "M-1" }, { valeur: "hors", libelle: "Hors analyse" }];

/** Ligne de la vue des tâches lues : la tâche normalisée et ses prédécesseurs écrits en clair. */
interface LigneTache { tache: TacheAnalyse; predecesseurs: string }

const jours = (n: number | null): string => (n === null ? "" : `${formaterNombre(n, { decimales: Number.isInteger(n) ? 0 : 1 })} j`);
const decalage = (n: number): string => (n === 0 ? "" : ` ${n > 0 ? "+" : ""}${jours(n)}`);
const lienEnClair = (nom: string | undefined, de: string, type: TypeLien, ecart: number): string => `${nom ?? "activité absente"} (${de}) ${type}${decalage(ecart)}`;

/** Colonnes de la vue des tâches lues : les champs que la lecture donne à l'analyse (GP-03, GP-04). */
const COLONNES_TACHES: ColonneGrille<LigneTache>[] = [
  { id: "cle", titre: "Clé", largeur: 90, valeur: (l) => l.tache.cle },
  { id: "nom", titre: "Activité", largeur: 240, souple: true, valeur: (l) => l.tache.nom },
  { id: "niveau", titre: "Niv.", largeur: 56, alignement: "droite", valeur: (l) => l.tache.niveau, aide: "Niveau hiérarchique, 1 au premier niveau" },
  { id: "debut", titre: "Début", largeur: 100, valeur: (l) => l.tache.debut, texte: (l) => datePlanning(l.tache.debut) },
  { id: "fin", titre: "Fin", largeur: 100, valeur: (l) => l.tache.fin, texte: (l) => datePlanning(l.tache.fin) },
  { id: "duree", titre: "Durée", largeur: 76, alignement: "droite", valeur: (l) => l.tache.duree, texte: (l) => jours(l.tache.duree) },
  { id: "avancement", titre: "Avanc.", largeur: 72, alignement: "droite", valeur: (l) => l.tache.avancement, texte: (l) => (l.tache.avancement === null ? "" : `${formaterNombre(l.tache.avancement)} %`) },
  { id: "marge", titre: "Marge tot.", largeur: 86, alignement: "droite", valeur: (l) => l.tache.margeTotale, texte: (l) => jours(l.tache.margeTotale) },
  { id: "critique", titre: "Critique", largeur: 76, alignement: "centre", valeur: (l) => l.tache.critique },
  { id: "jalon", titre: "Jalon", largeur: 64, alignement: "centre", valeur: (l) => l.tache.jalon },
  { id: "recap", titre: "Récap.", largeur: 66, alignement: "centre", valeur: (l) => l.tache.recap, aide: "Activité récapitulative" },
  { id: "contrainte", titre: "Contrainte", largeur: 150, valeur: (l) => l.tache.contrainte, texte: (l) => (l.tache.contrainte === null ? "" : `${l.tache.contrainte}${l.tache.dateContrainte === null ? "" : ` · ${datePlanning(l.tache.dateContrainte)}`}`) },
  { id: "ressources", titre: "Ressources", largeur: 150, valeur: (l) => l.tache.ressources },
  { id: "predecesseurs", titre: "Prédécesseurs", largeur: 280, valeur: (l) => l.predecesseurs, triable: false },
];

/** Tâches lues d'une version, telles que l'analyse les reçoit : grille avec recherche, tri, export CSV ; une ligne ouvre la fiche de la tâche. */
function TachesLues({ version, onFermer }: { version: VersionPlanning; onFermer: () => void }) {
  const { tache } = useSession();
  const actions = useActions();
  const lignes = useMemo(() => {
    const pa = analyser(version.planning);
    return pa.taches.map((t): LigneTache => ({ tache: t, predecesseurs: t.liens.map((l) => lienEnClair(pa.index.get(l.de)?.nom, l.de, l.type, l.decalage)).join(" ; ") }));
  }, [version.planning]);
  return (
    <motion.section className="an-bloc an-taches-lues" aria-labelledby="an-taches-titre" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="taches-lues" data-version={version.id}>
      <header className="an-bloc-tete">
        <h2 id="an-taches-titre">Activités lues · {version.libelle}</h2>
        <span>{version.planning.fichier} ; une ligne ouvre la fiche de l'activité</span>
        <BoutonIcone icone="fermer" taille="petit" libelle="Fermer la vue des activités lues" onClick={onFermer} data-essai="fermer-taches" />
      </header>
      <div className="an-taches-grille">
        <Grille libelle={`Activités lues de ${version.libelle}`} lignes={lignes} colonnes={COLONNES_TACHES} cle={(l) => l.tache.cle} onLigne={(l) => actions.ouvrirTache(l.tache.cle)} choisie={tache} ton={(l) => (l.tache.recap ? "neutre" : null)} filtres={[{ id: "critiques", libelle: "Critiques", ton: "defavorable", garde: (l) => l.tache.critique === true }, { id: "jalons", libelle: "Jalons", ton: "info", garde: (l) => l.tache.jalon }, { id: "contraintes", libelle: "Avec contrainte", ton: "avertissement", garde: (l) => l.tache.contrainte !== null }]} exportCsv={`Activités lues - ${version.libelle}`} essai="grille-taches" />
      </div>
    </motion.section>
  );
}

/** Ligne d'une version de l'étude ; `vue` : ses tâches lues sont montrées. */
function LigneVersion({ version, vue, onVue }: { version: VersionPlanning; vue: boolean; onVue: () => void }) {
  const { etude } = useSession();
  const actions = useActions();
  const dire = useDire();
  if (!etude) return null;
  const p = version.planning;
  const role: Role = etude.m === version.id ? "m" : etude.m1 === version.id ? "m1" : "hors";
  const changerRole = (voulu: Role) => {
    if (voulu === role) return;
    const { m, m1 } = etude;
    // Prendre le rôle de l'autre version les échange ; quitter l'analyse laisse M à l'ancienne M-1.
    const choix: [string | null, string | null] = voulu === "m" ? [version.id, role === "m1" ? m : m1] : voulu === "m1" ? [role === "m" ? m1 : m, version.id] : role === "m" ? [m1, null] : [m, null];
    const [suivantM, suivantM1] = choix;
    if (suivantM === null) return void dire(`« ${version.libelle} » est la seule version analysée : choisissez d'abord une autre version pour M.`, { ton: "avertissement" });
    actions.modifier((e) => choisirVersions(e, suivantM, suivantM1));
  };
  const retirer = () => {
    actions.modifier((e) => retirerVersion(e, version.id));
    dire(`Version « ${version.libelle} » retirée de l'étude.`, { ton: "info", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  const lue = dateEtatLue(p);
  const corrigee = version.dateEtat !== lue;
  return (
    <motion.li layout className={`an-version-ligne ${role}`} variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="version" data-id={version.id} data-role={role}>
      <div className="an-version-role">
        <Segmente libelle={`Rôle de la version ${version.libelle}`} taille="petit" valeur={role} options={ROLES_VERSION} onChange={changerRole} />
      </div>
      <div className="an-version-champs">
        <LibelleVersion version={version} />
        <ChampDate libelle="Date d'état" valeur={version.dateEtat} onChange={(date) => actions.modifier((e) => corrigerDateEtat(e, version.id, date), `date-etat:${version.id}`)} aide={corrigee ? <>Corrigée ; dans le fichier : {lue === null ? "aucune" : datePlanning(lue)}. <button type="button" className="an-lien" onClick={() => actions.modifier((e) => corrigerDateEtat(e, version.id, lue))}>Reprendre celle du fichier</button></> : "Lue dans le fichier."} />
      </div>
      <div className="an-version-fichier">
        <p className="an-version-nom"><Icone nom="fichier" taille={14} /><b title={p.fichier}>{p.fichier}</b><span>{FORMATS[p.format]}</span>{version.fichierModifie !== undefined && <span data-essai="date-fichier">fichier du {dateFichier(version.fichierModifie)}</span>}</p>
        <Chiffres planning={p} />
        <Avertissements liste={[...p.avertissements, ...analyser(p).avertissements, ...alertesDeVersion(version)]} />
      </div>
      <div className="an-version-actions">
        <BoutonIcone icone="tableau" libelle={vue ? "Masquer les activités lues" : "Voir les activités lues"} actif={vue} onClick={onVue} data-essai="voir-taches" />
        <BoutonIcone icone="supprimer" libelle={`Retirer la version ${version.libelle}`} onClick={retirer} data-essai="retirer-version" />
      </div>
    </motion.li>
  );
}

export function Plannings() {
  const { etude, m, m1 } = useSession();
  const actions = useActions();
  const parcours = useParcours();
  const lectures = useLectures();
  // Version dont les tâches lues sont montrées ; null : aucune.
  const [vue, setVue] = useState<string | null>(null);
  if (!etude) return null;
  const versions = trierVersions(etude.versions);
  const versionVue = versions.find((v) => v.id === vue) ?? null;
  const constats = controlerVersions(m, m1);
  const aLEnvers = m !== null && m1 !== null && m.dateEtat !== null && m1.dateEtat !== null && m1.dateEtat > m.dateEtat;
  const enCours = lectures.liste.filter((l) => l.etape !== "attente" && l.etape !== "refuse").length;
  const sousTitre = versions.length ? `${pluriel(versions.length, "version")} · M : ${m?.libelle ?? "à choisir"} · M-1 : ${m1?.libelle ?? "aucune"}` : "Aucune version : déposez le planning à analyser.";
  return (
    <Page titre="Plannings" sousTitre={sousTitre} essai="plannings" actions={<Bouton variante="principal" icone="plus" onClick={parcours.choisirPlannings} data-essai="ajouter-planning">Ajouter un planning…</Bouton>}>
      <div className="an-plannings">
        {lectures.liste.length > 0 && (
          <section className="an-bloc" aria-labelledby="an-lectures-titre" data-essai="lectures">
            <header className="an-bloc-tete"><h2 id="an-lectures-titre">Fichiers reçus</h2><span>{enCours ? `${pluriel(enCours, "lecture")} en cours` : "en attente de votre décision"}</span></header>
            <ul className="as-cartes">
              <AnimatePresence initial={false}>
                {lectures.liste.map((l) => <CarteLecture key={l.id} lecture={l} />)}
              </AnimatePresence>
            </ul>
          </section>
        )}

        <section className="an-bloc" aria-labelledby="an-versions-titre">
          <header className="an-bloc-tete"><h2 id="an-versions-titre">Versions de l'étude</h2><span>la plus récente d'abord ; M est analysée, M-1 lui est comparée</span></header>
          <AnimatePresence initial={false}>
            {constats.map((constat) => (
              <motion.p key={constat} className="as-alerte" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="constat-versions">
                <Icone nom="avertissement" taille={14} />
                <span>{constat}</span>
                {aLEnvers && m && m1 && <Bouton variante="secondaire" taille="petit" icone="comparer" onClick={() => actions.modifier((e) => choisirVersions(e, m1.id, m.id))} data-essai="echanger-versions">Échanger M et M-1</Bouton>}
              </motion.p>
            ))}
          </AnimatePresence>
          {versions.length === 0 && lectures.liste.length === 0 && (
            <button type="button" className="as-depot-vide" onClick={parcours.choisirPlannings} data-essai="depot-vide">
              <Icone nom="televerser" taille={28} />
              <b>Déposez le planning à analyser</b>
              <span>.mpp, .xml, .xer, .xlsx ou .csv, n'importe où sur la page ; ou cliquez pour le choisir. Le planning précédent s'ajoute de la même façon.</span>
            </button>
          )}
          <ul className="an-versions-liste">
            <AnimatePresence initial={false}>
              {versions.map((v) => <LigneVersion key={v.id} version={v} vue={v.id === vue} onVue={() => setVue(v.id === vue ? null : v.id)} />)}
            </AnimatePresence>
          </ul>
        </section>

        <AnimatePresence initial={false}>
          {versionVue && <TachesLues key={versionVue.id} version={versionVue} onFermer={() => setVue(null)} />}
        </AnimatePresence>

        <section className="an-bloc" aria-labelledby="an-projet-titre" data-essai="fiche-projet">
          <header className="an-bloc-tete"><h2 id="an-projet-titre">Fiche du projet</h2><span>reprise dans le rapport</span></header>
          <div className="an-projet">
            <Champ libelle="Nom du projet" valeur={etude.projet.nom} onChange={(nom) => actions.modifier((e) => modifierProjet(e, { nom }), "projet:nom")} />
            <Champ libelle="Responsable du planning" valeur={etude.projet.responsable} onChange={(responsable) => actions.modifier((e) => modifierProjet(e, { responsable }), "projet:responsable")} />
          </div>
        </section>
      </div>
    </Page>
  );
}

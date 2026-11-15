// cocher une ou plusieurs de ses valeurs, voir ce que le filtre garde, écarte et coupe dans chaque version, charger, exporter le rapport d'import. Page autonome : construire.ps1 -Banc analyse/importFiltre.
import { useEffect, useMemo, useState, type DragEvent } from "react";
import { BoutonHabillage, datePlanning, texteErreur } from "../../ecrans/communs";
import { lirePlanning, projetsDuXer, type ProjetXer } from "../../lecture";
import type { PlanningLu, TacheLue } from "../../types";
import { Bouton, Champ, formaterNombre, Liste, Onglets, useDire } from "../../ui";
import { Grille, Tuile, Tuiles, type ColonneGrille } from "../ecrans/communs";
import { TYPE_CLASSEUR } from "../exports/registre";
import { telecharger } from "../fichiers";
import { changementsPerimetre, filtrer, inventaire, valeurBrute, valeursDuChamp, valeurTexte, type ChangementPerimetre, type ChampInventaire, type LienCoupe, type LigneInventaire } from "./filtre";
import "./importFiltre.css";
import { classeurRapport, type VersionFiltree } from "./rapport";

type NomVersion = "M" | "M-1";
const VERSIONS: NomVersion[] = ["M", "M-1"];

/** Un fichier déposé pour une version : ses octets, les projets d'un XER, le planning lu ou la cause du refus. */
interface Depot { nom: string; octets: Uint8Array; projets: ProjetXer[] | null; projetXer: string | null; planning: PlanningLu | null; erreur: string | null; millisecondes: number | null }

/** Ce que « Charger » a figé : le filtre et son résultat dans chaque version. */
interface Charge { champ: ChampInventaire; retenues: string[]; versions: VersionFiltree[]; changements: ChangementPerimetre[] | null }

const FORMATS: Record<string, string> = { mpp: "MS Project (.mpp)", mspdi: "XML MS Project", xer: "Primavera P6 (.xer)", excel: "Excel", csv: "CSV" };

/** Lit un dépôt ; un XER à plusieurs projets se lit sur le projet choisi, le premier à défaut. */
async function lire(nom: string, octets: Uint8Array, projetXer: string | null): Promise<Depot> {
  const projets = /\.xer$/i.test(nom) ? projetsDuXer({ nom, octets }) : null;
  const projet = projetXer ?? (projets && projets.length > 1 ? projets[0].id : null);
  const debut = performance.now();
  try {
    const planning = await lirePlanning({ nom, octets }, undefined, projet ? { projetXer: projet } : undefined);
    return { nom, octets, projets, projetXer: projet, planning, erreur: null, millisecondes: performance.now() - debut };
  } catch (e) {
    return { nom, octets, projets, projetXer: projet, planning: null, erreur: texteErreur(e), millisecondes: null };
  }
}

const COLONNES_CHAMPS: ColonneGrille<LigneInventaire>[] = [
  { id: "titre", titre: "Champ", largeur: 220, souple: true, valeur: (c) => c.titre, texte: (c) => (c.titreM1 ? `${c.titre} (M-1 : ${c.titreM1})` : c.titre) },
  { id: "id", titre: "Identifiant", largeur: 150, valeur: (c) => c.id },
  { id: "origine", titre: "Origine", largeur: 220, valeur: (c) => c.origine },
  { id: "type", titre: "Type", largeur: 96, valeur: (c) => c.type },
  { id: "renseigneesM", titre: "Renseignées M", largeur: 124, alignement: "droite", aide: "Activités et récapitulatives où le champ a une valeur", valeur: (c) => c.renseigneesM },
  { id: "valeursM", titre: "Valeurs M", largeur: 96, alignement: "droite", aide: "Valeurs distinctes", valeur: (c) => c.valeursM },
  { id: "renseigneesM1", titre: "Renseignées M-1", largeur: 136, alignement: "droite", valeur: (c) => c.renseigneesM1, texte: (c) => (c.renseigneesM1 === null ? "" : String(c.renseigneesM1)) },
  { id: "valeursM1", titre: "Valeurs M-1", largeur: 104, alignement: "droite", valeur: (c) => c.valeursM1, texte: (c) => (c.valeursM1 === null ? "" : String(c.valeursM1)) },
];

const colonnesActivites = (champ: ChampInventaire): ColonneGrille<TacheLue>[] => [
  { id: "cle", titre: "Clé", largeur: 90, valeur: (t) => t.cle },
  { id: "nom", titre: "Activité", largeur: 280, souple: true, valeur: (t) => t.nom, rendu: (t) => <span className={t.recap ? "if-recap" : undefined} style={{ paddingLeft: `${(t.niveau - 1) * 14}px` }}>{t.nom}</span> },
  { id: "debut", titre: "Début", largeur: 104, valeur: (t) => t.debut, texte: (t) => datePlanning(t.debut) },
  { id: "fin", titre: "Fin", largeur: 104, valeur: (t) => t.fin, texte: (t) => datePlanning(t.fin) },
  { id: "liens", titre: "Prédécesseurs", largeur: 120, valeur: (t) => t.liens.map((l) => l.de).join(", ") },
  { id: "champ", titre: champ.titre, largeur: 150, valeur: (t) => (t.recap ? "" : valeurTexte(valeurBrute(t, champ.id), champ.type)) },
];

const COLONNES_LIENS: ColonneGrille<LienCoupe & { version: string }>[] = [
  { id: "version", titre: "Version", largeur: 84, valeur: (l) => l.version },
  { id: "de", titre: "Prédécesseur", largeur: 120, valeur: (l) => l.de },
  { id: "vers", titre: "Successeur", largeur: 120, valeur: (l) => l.vers },
  { id: "type", titre: "Type", largeur: 72, valeur: (l) => l.type },
  { id: "decalage", titre: "Décalage", largeur: 96, alignement: "droite", valeur: (l) => l.decalage, texte: (l) => `${formaterNombre(l.decalage)} j` },
  { id: "ecartee", titre: "Activité écartée", largeur: 150, souple: true, valeur: (l) => l.ecartee },
];

const COLONNES_CHANGEMENTS: ColonneGrille<ChangementPerimetre>[] = [
  { id: "cle", titre: "Clé", largeur: 90, valeur: (c) => c.cle },
  { id: "nom", titre: "Activité", largeur: 260, souple: true, valeur: (c) => c.nom },
  { id: "valeurM1", titre: "Valeur M-1", largeur: 140, valeur: (c) => c.valeurM1 },
  { id: "valeurM", titre: "Valeur M", largeur: 140, valeur: (c) => c.valeurM },
  { id: "sens", titre: "Périmètre", largeur: 200, valeur: (c) => (c.gardeeM ? "entre dans M" : "sort de M") },
];

export default function ImportFiltre() {
  const dire = useDire();
  const [depots, setDepots] = useState<Record<NomVersion, Depot | null>>({ M: null, "M-1": null });
  const [champId, setChampId] = useState<string | null>(null);
  const [retenues, setRetenues] = useState<ReadonlySet<string>>(new Set());
  const [recherche, setRecherche] = useState("");
  const [charge, setCharge] = useState<Charge | null>(null);
  const [onglet, setOnglet] = useState("chargees-M");

  useEffect(() => { document.title = "Test d'import filtré"; }, []);

  const m = depots.M?.planning ?? null;
  const m1 = depots["M-1"]?.planning ?? null;
  const champs = useMemo(() => (m ? inventaire(m, m1) : []), [m, m1]);
  const champ = champs.find((c) => c.id === champId) ?? null;
  const valeurs = useMemo(() => (m && champ ? valeursDuChamp(m, m1, champ) : []), [m, m1, champ]);
  const apercu = useMemo(() => {
    if (!m || !champ || !retenues.size) return null;
    const versions: VersionFiltree[] = [{ nom: "M", lu: m, filtrage: filtrer(m, champ, retenues) }];
    if (m1) versions.push({ nom: "M-1", lu: m1, filtrage: filtrer(m1, champ, retenues) });
    return { champ, versions, changements: m1 ? changementsPerimetre(m, m1, champ, retenues) : null };
  }, [m, m1, champ, retenues]);

  const recevoir = async (version: NomVersion, fichier: File) => {
    const depot = await lire(fichier.name, new Uint8Array(await fichier.arrayBuffer()), null);
    setDepots((d) => ({ ...d, [version]: depot }));
    setCharge(null);
    if (depot.erreur) dire(`${fichier.name} : lecture refusée. ${depot.erreur}`, { ton: "erreur" });
  };
  const choisirProjet = async (version: NomVersion, id: string) => {
    const avant = depots[version];
    if (!avant) return;
    const depot = await lire(avant.nom, avant.octets, id);
    setDepots((d) => ({ ...d, [version]: depot }));
    setCharge(null);
  };
  const choisirChamp = (id: string) => {
    setChampId(id);
    setRetenues(new Set());
    setRecherche("");
    setCharge(null);
  };
  const basculer = (valeur: string) => {
    setRetenues((r) => {
      const n = new Set(r);
      if (n.has(valeur)) n.delete(valeur);
      else n.add(valeur);
      return n;
    });
    setCharge(null);
  };
  const charger = () => {
    if (!apercu) return;
    setCharge({ champ: apercu.champ, retenues: valeurs.filter((v) => retenues.has(v.valeur)).map((v) => v.valeur), versions: apercu.versions, changements: apercu.changements });
    setOnglet("chargees-M");
  };
  const exporter = async () => {
    if (!charge) return;
    try {
      const octets = await classeurRapport({ ...charge, inventaire: champs });
      telecharger(`Rapport d'import filtré - ${charge.champ.titre}.xlsx`.replace(/[\\/:*?"<>|]/g, "-"), octets, TYPE_CLASSEUR);
    } catch (e) {
      dire(`Export du rapport impossible : ${texteErreur(e)}`, { ton: "erreur" });
    }
  };

  const valeursVues = recherche ? valeurs.filter((v) => v.valeur.toLowerCase().includes(recherche.toLowerCase())) : valeurs;
  const liensCoupes = charge ? charge.versions.flatMap((v) => v.filtrage.liensCoupes.map((l) => ({ ...l, version: v.nom }))) : [];
  const ecartees = charge ? charge.versions.flatMap((v) => v.filtrage.ecartees.map((t) => ({ ...t, cle: `${v.nom} · ${t.cle}` }))) : [];

  return (
    <main className="if">
      <header className="if-tete">
        <div>
          <h1>Test d'import filtré</h1>
          <p>Lire un planning MS Project ou Primavera P6, voir tous ses champs, n'en charger que les activités dont un champ prend les valeurs cochées ; le même filtre vaut pour M et M-1.</p>
        </div>
        <BoutonHabillage />
      </header>

      <section className="if-etape" aria-labelledby="if-1">
        <h2 id="if-1"><span>1</span> Plannings</h2>
        <div className="if-depots">
          {VERSIONS.map((version) => (
            <Depose key={version} version={version} depot={depots[version]} onFichier={(f) => void recevoir(version, f)} onProjet={(id) => void choisirProjet(version, id)} />
          ))}
        </div>
      </section>

      {m && (
        <section className="if-etape" aria-labelledby="if-2">
          <h2 id="if-2"><span>2</span> Champs lus <small>{champs.length} champs ; cliquer une ligne pour filtrer sur ce champ</small></h2>
          <div className="if-grille">
            <Grille libelle="Champs des plannings" lignes={champs} colonnes={COLONNES_CHAMPS} cle={(c) => c.id} onLigne={(c) => choisirChamp(c.id)} choisie={champId} exportCsv="Champs des plannings" />
          </div>
        </section>
      )}

      {champ && (
        <section className="if-etape" aria-labelledby="if-3">
          <h2 id="if-3"><span>3</span> Valeurs de « {champ.titre} » <small>{valeurs.length} valeurs, comptées sur les activités non récapitulatives</small></h2>
          <div className="if-barre">
            <Champ libelle="Chercher une valeur" libelleMasque type="recherche" icone="recherche" valeur={recherche} onChange={setRecherche} placeholder="Chercher une valeur…" />
            <Bouton taille="petit" onClick={() => { setRetenues(new Set(valeursVues.map((v) => v.valeur))); setCharge(null); }}>Tout cocher</Bouton>
            <Bouton taille="petit" variante="discret" onClick={() => { setRetenues(new Set()); setCharge(null); }}>Tout décocher</Bouton>
            <span className="if-compte">{retenues.size} cochée(s)</span>
          </div>
          <table className="if-valeurs">
            <thead><tr><th scope="col" aria-label="Retenue" /><th scope="col">Valeur</th><th scope="col">Activités M</th>{m1 && <th scope="col">Activités M-1</th>}</tr></thead>
            <tbody>
              {valeursVues.map((v) => (
                <tr key={v.valeur} className={retenues.has(v.valeur) ? "retenue" : undefined} onClick={() => basculer(v.valeur)}>
                  <td><input type="checkbox" checked={retenues.has(v.valeur)} onChange={() => basculer(v.valeur)} onClick={(e) => e.stopPropagation()} aria-label={`Retenir ${v.valeur}`} /></td>
                  <td>{v.valeur}</td>
                  <td>{v.m}</td>
                  {m1 && <td>{v.m1}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {champ && m1 && champs.find((c) => c.id === champ.id)?.titreM1 && <p className="if-alerte">Ce champ ne porte pas le même titre dans M-1 : le filtre suit son identifiant ({champ.id}).</p>}
        </section>
      )}

      {apercu && (
        <section className="if-etape" aria-labelledby="if-4">
          <h2 id="if-4"><span>4</span> Aperçu du filtre</h2>
          {apercu.versions.map(({ nom, filtrage: f, lu }) => (
            <div key={nom} className="if-apercu">
              <h3>{nom} · {lu.fichier}</h3>
              {f.champAbsent && <p className="if-alerte">Le champ « {apercu.champ.titre} » n'est renseigné sur aucune activité de {lu.fichier} : seules les valeurs « (vide) » peuvent y être gardées.</p>}
              <Tuiles>
                <Tuile libelle="Activités gardées" valeur={f.gardees} ton="favorable" detail={`sur ${lu.taches.filter((t) => !t.recap).length}`} rang={0} />
                <Tuile libelle="Récapitulatives gardées" valeur={f.recapsGardees} rang={1} />
                <Tuile libelle="Écartées" valeur={f.ecartees.length} ton="discret" detail="activités et récapitulatives" rang={2} />
                <Tuile libelle="Liens coupés" valeur={f.liensCoupes.length} ton={f.liensCoupes.length ? "avertissement" : "discret"} rang={3} />
                <Tuile libelle="Sans prédécesseur" valeur={f.devenuesSansPredecesseur.length} detail="devenues, après coupure" rang={4} />
                <Tuile libelle="Sans successeur" valeur={f.devenuesSansSuccesseur.length} detail="devenues, après coupure" rang={5} />
              </Tuiles>
            </div>
          ))}
          {apercu.changements && <p className="if-note">{apercu.changements.length} activité(s) présente(s) dans M et M-1 changent de périmètre : gardées dans une version, écartées dans l'autre.</p>}
          <div className="if-barre">
            <Bouton variante="principal" icone="suivant" onClick={charger} disabled={apercu.versions.every((v) => v.filtrage.gardees === 0)}>Charger</Bouton>
          </div>
        </section>
      )}

      {charge && (
        <section className="if-etape" aria-labelledby="if-5">
          <h2 id="if-5"><span>5</span> Chargé <small>« {charge.champ.titre} » = {charge.retenues.join(" ; ")}</small></h2>
          <div className="if-barre">
            <Onglets libelle="Résultat du chargement" valeur={onglet} onChange={setOnglet} onglets={[...charge.versions.map((v) => ({ id: `chargees-${v.nom}`, libelle: `Chargées ${v.nom}`, compte: v.filtrage.planning.taches.length })), { id: "ecartees", libelle: "Écartées", compte: ecartees.length }, { id: "liens", libelle: "Liens coupés", compte: liensCoupes.length }, ...(charge.changements ? [{ id: "changements", libelle: "Changements de périmètre", compte: charge.changements.length }] : [])]} />
            <Bouton icone="telecharger" onClick={() => void exporter()}>Exporter le rapport (Excel)</Bouton>
          </div>
          <div className="if-grille">
            {charge.versions.map((v) => onglet === `chargees-${v.nom}` && <Grille key={v.nom} libelle={`Activités chargées de ${v.nom}`} lignes={v.filtrage.planning.taches} colonnes={colonnesActivites(charge.champ)} cle={(t) => t.cle} exportCsv={`Activités chargées ${v.nom}`} />)}
            {onglet === "ecartees" && <Grille libelle="Activités écartées" lignes={ecartees} colonnes={colonnesActivites(charge.champ)} cle={(t) => t.cle} exportCsv="Activités écartées" />}
            {onglet === "liens" && <Grille libelle="Liens coupés" lignes={liensCoupes} colonnes={COLONNES_LIENS} cle={(l) => `${l.version}|${l.de}|${l.vers}|${l.type}`} exportCsv="Liens coupés" />}
            {onglet === "changements" && charge.changements && <Grille libelle="Changements de périmètre" lignes={charge.changements} colonnes={COLONNES_CHANGEMENTS} cle={(c) => c.cle} exportCsv="Changements de périmètre" />}
          </div>
        </section>
      )}
    </main>
  );
}

/** Zone de dépôt d'une version : choisir ou déposer un fichier ; ce qui a été lu, ou la cause du refus ; projet d'un XER qui en exporte plusieurs. */
function Depose({ version, depot, onFichier, onProjet }: { version: NomVersion; depot: Depot | null; onFichier: (f: File) => void; onProjet: (id: string) => void }) {
  const [survol, setSurvol] = useState(false);
  const deposer = (e: DragEvent) => {
    e.preventDefault();
    setSurvol(false);
    const f = e.dataTransfer.files[0];
    if (f) onFichier(f);
  };
  const p = depot?.planning;
  return (
    <div className={`if-depot${survol ? " survol" : ""}${depot?.erreur ? " refuse" : ""}`} onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)} onDrop={deposer} data-essai={`depot-${version}`}>
      <div className="if-depot-tete">
        <strong>{version}</strong>
        <span>{version === "M" ? "version analysée" : "version précédente, facultative"}</span>
      </div>
      <label className="if-choisir">
        <input type="file" accept=".mpp,.xml,.xer" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFichier(f); e.target.value = ""; }} />
        {depot ? "Choisir un autre fichier" : "Choisir ou déposer un .mpp, .xml ou .xer"}
      </label>
      {depot && (
        <dl className="if-lu">
          <dt>Fichier</dt><dd>{depot.nom}</dd>
          {p && <><dt>Format</dt><dd>{FORMATS[p.format] ?? p.format}</dd></>}
          {p && <><dt>Date d'état</dt><dd>{datePlanning(p.dateEtat)}</dd></>}
          {p && <><dt>Activités</dt><dd>{p.taches.filter((t) => !t.recap).length} et {p.taches.filter((t) => t.recap).length} récapitulatives, lues en {formaterNombre(depot.millisecondes ?? 0, { decimales: 0 })} ms</dd></>}
          {p && <><dt>Champs</dt><dd>{p.champs.length} champs lus en plus des propriétés de l'activité</dd></>}
          {depot.erreur && <><dt>Refus</dt><dd className="if-erreur">{depot.erreur}</dd></>}
        </dl>
      )}
      {depot?.projets && depot.projets.length > 1 && (
        <Liste libelle="Projet du XER" valeur={depot.projetXer} onChange={onProjet} options={depot.projets.map((pr) => ({ valeur: pr.id, libelle: `${pr.code} — ${pr.nom}`, detail: `${pr.activites} activités` }))} />
      )}
      {p && p.avertissements.length > 0 && <ul className="if-avertissements">{p.avertissements.map((a) => <li key={a}>{a}</li>)}</ul>}
    </div>
  );
}

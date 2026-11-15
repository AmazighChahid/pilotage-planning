// Revue d'une séance 2MLA (A53 à A56, A68 à A70, A72) : une ligne par tâche de la fenêtre, colonnes et ordre de la trame (période, ID, WBS, activité, début, fin, adhérence, robustesse), puis « Fait », les colonnes ajoutées choisies pour l'étude, l'évolution depuis la version précédente, cause, re-prévisions, commentaire, commentaire précédent, criticité et la case « revue » ; tâches nouvelles signalées, leurs réponses hors des taux ; dates précédentes au survol du début et de la fin ; couleurs de période ; filtre par période, par réponse et par évolution ; tâches supprimées de la fenêtre en lecture seule ; édition sur place au clavier comme à la souris.
import { useMemo, useState } from "react";
import { datePlanning } from "../../../ecrans/communs";
import type { Valeur } from "../../../types";
import { Bascule, Bouton, Carte, Pastille, Segmente } from "../../../ui";
import { COLONNES_DEFAUT_2MLA, etatAvancement, LIBELLES_COMPLEMENT, LIBELLES_STATUT, nombre, texteStatut, type ColonneRevue, type EvolutionSeance, type LigneComparaison, type SaisieRevue, type StatutEcart } from "../../calcul";
import type { Cause, DateJugee, LigneRevue, Periode } from "../../types";
import { Grille, type ColonneGrille, type FiltreGrille } from "../communs";
import { TONS_ECART } from "../ecarts/colonnes";
import { CelluleCause, CelluleCriticite, CelluleDate, CelluleDatePlanning, CelluleFait, CelluleReponse, CelluleRevue, CelluleTexte } from "./Cellules";
import { CRITICITES, ETATS_AVANCEMENT, FILTRES_EVOLUTION, infobulleDate, infobulleReponse, PERIODES, REPONSES, texteAvancement, texteColonne, type VersionsSeance } from "./textes";

export type FiltreRevue = "aRenseigner" | "non" | "sansCause" | "reprises" | "nonRevues";

const enP1 = (l: LigneRevue): boolean => l.periode !== "2";
const enP2 = (l: LigneRevue): boolean => l.periode !== "1";
// Une tâche nouvelle ne compte pas dans les taux (R-nouvelle-2mla) : ni ses « non » ni ses réponses à renseigner ne sont attendus.
const nonCompte = (l: LigneRevue): boolean => !l.nouvelle && ((enP1(l) && l.adherence === "non") || (enP2(l) && l.robustesse === "non"));
/** « Non » qui attend sa cause (R-taux-2mla : il compte, la cause reste à donner). */
export const nonSansCause = (l: LigneRevue): boolean => l.cause === null && nonCompte(l);
const aRenseigner = (l: LigneRevue): boolean => !l.nouvelle && ((enP1(l) && l.adherence === null) || (enP2(l) && l.robustesse === null));

export const FILTRES_REVUE: FiltreGrille<LigneRevue>[] = [
  { id: "aRenseigner", libelle: "À renseigner", ton: "avertissement", garde: aRenseigner },
  { id: "non", libelle: "Non", ton: "defavorable", garde: nonCompte },
  { id: "sansCause", libelle: "Non sans cause", ton: "defavorable", garde: nonSansCause },
  { id: "reprises", libelle: "Reprises de la séance précédente", ton: "info", garde: (l) => l.repris.length > 0 },
  { id: "nonRevues", libelle: "Non revues", ton: "neutre", garde: (l) => !l.revue },
];

// Statuts d'évolution qui ont toujours leur filtre, même sans ligne.
const TOUJOURS_FILTRES: StatutEcart[] = ["nouvelle", "glissee"];

/** Statut d'écart de la tâche en pastille, compléments à sa suite, comme l'écran Écarts. */
function Evolution({ ligne }: { ligne: LigneComparaison }) {
  return (
    <span className="dm-evolution" title={texteStatut(ligne)}>
      <Pastille ton={TONS_ECART[ligne.statut].pastille}>{LIBELLES_STATUT[ligne.statut]}</Pastille>
      {ligne.complements.map((c) => <small key={c}>{LIBELLES_COMPLEMENT[c]}</small>)}
    </span>
  );
}

/** Tâches de la version précédente supprimées depuis, qui tombaient dans la fenêtre : en lecture seule, hors des taux. */
function Supprimees({ supprimees, precedente }: { supprimees: EvolutionSeance["supprimees"]; precedente: string }) {
  return (
    <Carte libelle="Activités supprimées" classe="dm-supprimees" essai="supprimees" declencheur={<Bouton variante="discret" taille="petit" icone="supprimer" data-essai="supprimees-ouvrir">Supprimées <em className="chiffres">{supprimees.length}</em></Bouton>}>
      <p>Activités de {precedente} absentes de la version revue, dans la fenêtre par leurs dates d'avant ; elles ne comptent pas dans les taux.</p>
      <ul>
        {supprimees.map(({ ligne, periode }) => (
          <li key={ligne.cle} data-cle={ligne.cle}>
            <Pastille ton={PERIODES[periode].marque}>{PERIODES[periode].court}</Pastille>
            <span className="chiffres">{ligne.cle}</span>
            <span title={ligne.nom}>{ligne.nom}</span>
            <span className="chiffres">{datePlanning(ligne.debutM1)} → {datePlanning(ligne.finM1)}</span>
          </li>
        ))}
      </ul>
    </Carte>
  );
}

/** A70 : choix des colonnes ajoutées, une bascule par colonne offerte ; les choisies d'abord, dans leur ordre ; « Par défaut » rend Avancement et Terminée. */
function ReglageColonnes({ disponibles, choisies, onChoisir }: { disponibles: ColonneRevue[]; choisies: string[]; onChoisir: (colonnes: string[]) => void }) {
  const rangees = [...choisies.flatMap((id) => disponibles.filter((c) => c.id === id)), ...disponibles.filter((c) => !choisies.includes(c.id))];
  const basculer = (id: string, active: boolean) => onChoisir(active ? [...choisies, id] : choisies.filter((x) => x !== id));
  return (
    <Carte libelle="Colonnes ajoutées à la revue" classe="dm-reglage-colonnes" essai="reglage-colonnes" declencheur={<Bouton variante="discret" taille="petit" icone="colonnes" data-essai="reglage-colonnes-ouvrir">Colonnes <em className="chiffres">{choisies.length}</em></Bouton>}>
      <p>Champs de la version revue ajoutés à la revue et au fichier de préparation, en lecture seule ; choisis pour toute l'étude.</p>
      <ul>
        {rangees.map((c) => <li key={c.id} data-colonne={c.id}><Bascule active={choisies.includes(c.id)} onChange={(active) => basculer(c.id, active)} libelle={c.libelle} aide={c.id.startsWith("champ:") ? "Champ du planning" : "Calculé par l'outil"} /></li>)}
      </ul>
      <Bouton variante="secondaire" taille="petit" icone="actualiser" disabled={choisies.join("\n") === COLONNES_DEFAUT_2MLA.join("\n")} onClick={() => onChoisir(COLONNES_DEFAUT_2MLA)} data-essai="colonnes-defaut">Par défaut</Bouton>
    </Carte>
  );
}

// Largeur d'une colonne ajoutée, selon son type.
const LARGEURS_COLONNE: Record<ColonneRevue["type"], number> = { date: 100, nombre: 96, "oui-non": 90, texte: 150 };

/** Colonnes ajoutées à la revue (R-colonnes-2mla) : la colonne, ses valeurs par clé dans la version revue, le réglage. */
export interface ColonnesAjoutees { colonnes: ColonneRevue[]; valeurs: Map<string, Valeur[]>; disponibles: ColonneRevue[]; onChoisir: (colonnes: string[]) => void }

export function Revue({ lignes, causes, onSaisir, filtreInitial, versions, evolution, ajoutees }: { lignes: LigneRevue[]; causes: Cause[]; onSaisir: (cle: string, saisie: SaisieRevue) => void; filtreInitial?: FiltreRevue; versions: VersionsSeance; evolution: EvolutionSeance | null; ajoutees: ColonnesAjoutees }) {
  const [periode, setPeriode] = useState<"toutes" | Periode>("toutes");
  const montrees = useMemo(() => (periode === "toutes" ? lignes : lignes.filter((l) => l.periode === periode)), [lignes, periode]);
  const compte = (p: Periode) => lignes.filter((l) => l.periode === p).length;
  const statut = (l: LigneRevue): LigneComparaison | undefined => evolution?.parCle.get(l.cle);
  // Filtres d'évolution : nouvelles et glissées toujours, puis un par statut présent dans la revue.
  const filtres = useMemo<FiltreGrille<LigneRevue>[]>(() => {
    if (!evolution) return FILTRES_REVUE;
    const presents = new Set(lignes.map((l) => evolution.parCle.get(l.cle)?.statut));
    const statuts = (Object.keys(FILTRES_EVOLUTION) as (keyof typeof FILTRES_EVOLUTION)[]).filter((s) => TOUJOURS_FILTRES.includes(s) || presents.has(s));
    return [...FILTRES_REVUE, ...statuts.map((s) => ({ id: `evolution-${s}`, libelle: FILTRES_EVOLUTION[s], ton: TONS_ECART[s].pastille, garde: (l: LigneRevue) => evolution.parCle.get(l.cle)?.statut === s }))];
  }, [lignes, evolution]);
  // A69 : dates précédentes d'une tâche, au survol de son début ou de sa fin.
  const infobulleDe = (l: LigneRevue, quelle: DateJugee): string | null => infobulleDate(quelle, statut(l));
  // R-colonnes-2mla : une colonne par champ ajouté, en lecture seule ; Avancement garde sa pastille d'état.
  const ajout = (c: ColonneRevue, rang: number): ColonneGrille<LigneRevue> => {
    const v = (l: LigneRevue): Valeur => ajoutees.valeurs.get(l.cle)?.[rang] ?? null;
    if (c.id === "avancement") return { id: `ajout-${c.id}`, titre: c.libelle, largeur: 150, aide: `% achevé dans ${versions.revue} : terminée (100 % ou fin réelle), en cours, non commencée`, valeur: v, texte: (l) => (l.realise ? texteAvancement(l.realise) : texteColonne(v(l), c.type)), rendu: (l) => (l.realise ? <span className="dm-avancement" data-essai="cel-avancement" data-etat={etatAvancement(l.realise)}>{l.realise.avancement !== null && <span className="chiffres">{nombre(l.realise.avancement)}&nbsp;%</span>}<Pastille ton={ETATS_AVANCEMENT[etatAvancement(l.realise)].ton}>{ETATS_AVANCEMENT[etatAvancement(l.realise)].libelle}</Pastille></span> : <span className="chiffres">{texteColonne(v(l), c.type)}</span>) };
    return { id: `ajout-${c.id}`, titre: c.libelle, largeur: LARGEURS_COLONNE[c.type], alignement: c.type === "nombre" ? "droite" : c.type === "oui-non" ? "centre" : "gauche", aide: `${c.id.startsWith("champ:") ? "Champ du planning" : "Calculé par l'outil"}, lu dans ${versions.revue}`, valeur: v, texte: (l) => texteColonne(v(l), c.type), rendu: (l) => <span className={`dm-ajoutee ${c.type === "texte" ? "" : "chiffres"}`} title={texteColonne(v(l), c.type) || undefined} data-essai="cel-colonne" data-colonne={c.id}>{texteColonne(v(l), c.type)}</span> };
  };
  const colonnes = useMemo<ColonneGrille<LigneRevue>[]>(() => [
    { id: "periode", titre: "Période", largeur: 92, valeur: (l) => ["1", "1,2", "2"].indexOf(l.periode), texte: (l) => PERIODES[l.periode].libelle, rendu: (l) => <span title={PERIODES[l.periode].sens}><Pastille ton={PERIODES[l.periode].marque}>{PERIODES[l.periode].court}</Pastille></span> },
    { id: "cle", titre: "ID activité", largeur: 88, valeur: (l) => l.cle },
    { id: "wbs", titre: "Nom WBS", largeur: 150, valeur: (l) => l.wbs },
    { id: "nom", titre: "Nom de l'activité", largeur: 220, souple: true, valeur: (l) => l.nom, rendu: (l) => <span className="dm-nom">{l.nouvelle && <span title={`Activité nouvelle, absente de ${versions.precedente} : ses réponses ne comptent pas dans les taux`} data-essai="nouvelle"><Pastille ton="info">Nouvelle</Pastille></span>}<span title={l.nom}>{l.nom}</span></span> },
    { id: "debut", titre: "Début", largeur: 94, valeur: (l) => l.debut, texte: (l) => datePlanning(l.debut), rendu: (l) => <CelluleDatePlanning texte={datePlanning(l.debut)} infobulle={infobulleDe(l, "debut")} essai="cel-debut" /> },
    { id: "fin", titre: "Fin", largeur: 94, valeur: (l) => l.fin, texte: (l) => datePlanning(l.fin), rendu: (l) => <CelluleDatePlanning texte={datePlanning(l.fin)} infobulle={infobulleDe(l, "fin")} essai="cel-fin" /> },
    { id: "adherence", titre: "Adhérence", largeur: 96, alignement: "centre", aide: "Période précédente : la date est-elle tenue ? (O, N, A au clavier)", valeur: (l) => (enP1(l) ? l.adherence ?? "" : null), texte: (l) => (enP1(l) && l.adherence ? REPONSES[l.adherence].libelle : ""), rendu: (l) => (enP1(l) ? <CelluleReponse libelle="Adhérence" valeur={l.adherence} propose={l.propose.adherence} onChange={(adherence) => onSaisir(l.cle, { adherence })} essai="cel-adherence" infobulle={infobulleReponse(l, "adherence", versions)} horsTaux={l.nouvelle} /> : null) },
    { id: "robustesse", titre: "Robustesse", largeur: 96, alignement: "centre", aide: "2 mois à venir : la date est-elle maintenue ? (O, N, A au clavier)", valeur: (l) => (enP2(l) ? l.robustesse ?? "" : null), texte: (l) => (enP2(l) && l.robustesse ? REPONSES[l.robustesse].libelle : ""), rendu: (l) => (enP2(l) ? <CelluleReponse libelle="Robustesse" valeur={l.robustesse} propose={l.propose.robustesse} onChange={(robustesse) => onSaisir(l.cle, { robustesse })} essai="cel-robustesse" infobulle={infobulleReponse(l, "robustesse", versions)} horsTaux={l.nouvelle} /> : null) },
    { id: "fait", titre: "Fait", largeur: 90, alignement: "centre", aide: "Activité déclarée achevée par le titulaire (O, N au clavier, Suppr : non déclaré)", valeur: (l) => (l.fait === undefined ? null : l.fait), texte: (l) => (l.fait === undefined ? "" : l.fait ? "Oui" : "Non"), rendu: (l) => <CelluleFait valeur={l.fait} onChange={(fait) => onSaisir(l.cle, { fait })} /> },
    ...ajoutees.colonnes.map(ajout),
    { id: "evolution", titre: "Évolution", largeur: 170, aide: versions.precedente ? `Depuis ${versions.precedente} : statut de l'écran Écarts` : "Pas de version précédente", valeur: (l) => (statut(l) ? texteStatut(statut(l)!) : null), rendu: (l) => (statut(l) ? <Evolution ligne={statut(l)!} /> : null) },
    { id: "cause", titre: "Cause", largeur: 176, valeur: (l) => l.cause, rendu: (l) => <CelluleCause valeur={l.cause} causes={causes} aDonner={nonSansCause(l)} onChange={(cause) => onSaisir(l.cle, { cause })} /> },
    { id: "reprevisionDebut", titre: "Re-prév. début", largeur: 132, valeur: (l) => l.reprevisionDebut, texte: (l) => (l.reprevisionDebut === null ? "" : datePlanning(l.reprevisionDebut)), rendu: (l) => <CelluleDate libelle="Re-prévision du début" valeur={l.reprevisionDebut} reprise={l.repris.includes("reprevisionDebut")} onChange={(reprevisionDebut) => onSaisir(l.cle, { reprevisionDebut })} /> },
    { id: "reprevisionFin", titre: "Re-prév. fin", largeur: 132, valeur: (l) => l.reprevisionFin, texte: (l) => (l.reprevisionFin === null ? "" : datePlanning(l.reprevisionFin)), rendu: (l) => <CelluleDate libelle="Re-prévision de la fin" valeur={l.reprevisionFin} reprise={l.repris.includes("reprevisionFin")} onChange={(reprevisionFin) => onSaisir(l.cle, { reprevisionFin })} /> },
    { id: "commentaire", titre: "Commentaire", largeur: 220, valeur: (l) => l.commentaire, rendu: (l) => <CelluleTexte libelle="Commentaire" valeur={l.commentaire} onChange={(commentaire) => onSaisir(l.cle, { commentaire })} essai="cel-commentaire" /> },
    { id: "commentairePrecedent", titre: "Commentaire précédent", largeur: 200, valeur: (l) => l.commentairePrecedent, rendu: (l) => (l.commentairePrecedent ? <span className="dm-precedent" title={l.commentairePrecedent}>{l.commentairePrecedent}</span> : null), aide: "Commentaire de la séance précédente pour cette activité" },
    { id: "criticite", titre: "Criticité", largeur: 120, valeur: (l) => (l.criticite ? Object.keys(CRITICITES).indexOf(l.criticite) : null), texte: (l) => (l.criticite ? CRITICITES[l.criticite].libelle : ""), rendu: (l) => <CelluleCriticite valeur={l.criticite} onChange={(criticite) => onSaisir(l.cle, { criticite })} /> },
    { id: "revue", titre: "Revue", largeur: 70, alignement: "centre", valeur: (l) => l.revue, aide: "Activité passée en revue pendant la réunion (voyant « Revue de 100 % des activités »)", rendu: (l) => <CelluleRevue valeur={l.revue} onChange={(revue) => onSaisir(l.cle, { revue })} /> },
  ], [causes, onSaisir, versions.precedente, versions.revue, evolution, ajoutees]);
  const choixPeriode = (
    <>
      <Segmente libelle="Période" taille="petit" valeur={periode} onChange={setPeriode} options={[{ valeur: "toutes", libelle: "Toutes", compte: lignes.length }, { valeur: "1", libelle: "P1", compte: compte("1") }, { valeur: "1,2", libelle: "P1,2", compte: compte("1,2") }, { valeur: "2", libelle: "P2", compte: compte("2") }]} />
      {evolution && evolution.supprimees.length > 0 && <Supprimees supprimees={evolution.supprimees} precedente={versions.precedente!} />}
      <ReglageColonnes disponibles={ajoutees.disponibles} choisies={ajoutees.colonnes.map((c) => c.id)} onChoisir={ajoutees.onChoisir} />
    </>
  );
  return (
    <div className="dm-revue" data-essai="revue" data-periode={periode}>
      <Grille libelle="Revue de la séance" lignes={montrees} colonnes={colonnes} cle={(l) => l.cle} ton={(l) => PERIODES[l.periode].ton} filtres={filtres} filtresInitiaux={filtreInitial ? [filtreInitial] : []} actions={choixPeriode} hauteurLigne={38} exportCsv="Revue 2MLA" essai="grille-revue" />
    </div>
  );
}

// Table d'écarts : barre propre (recherche, pastilles de filtre avec leur nombre, compte, exports CSV et Excel des lignes affichées) posée sur la Grille commune. Recherche et pastilles se tiennent ici (une demande de la synthèse les règle) ; la Grille trie et rend les lignes affichées, dans leur ordre (onAffichees) : les exports portent exactement les lignes à l'écran, dans l'ordre du tri.
import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { texteErreur } from "../../../ecrans/communs";
import { telecharger } from "../../../fichiers";
import { Bouton, Champ, formaterNombre, MarqueTon, useDire, Vide, type Ton } from "../../../ui";
import type { LigneComparaison } from "../../calcul";
import { registreEnCsv, registreEnExcel, TYPE_CLASSEUR } from "../../exports/registre";
import { useActions, useSession } from "../../etat";
import { Grille, type TonLigne, type Tri } from "../communs";
import { filtrer, indexRecherche } from "../communs/logiqueGrille";
import { TONS_ECART, type ColonneEcart } from "./colonnes";

/** Pastille de filtre : les lignes gardées par au moins une pastille enfoncée restent affichées. */
export interface FiltreEcart {
  id: string;
  libelle: string;
  ton: Ton;
  garde: (ligne: LigneComparaison) => boolean;
}

export interface ProprietesTableEcarts {
  libelle: string;
  lignes: LigneComparaison[];
  colonnes: ColonneEcart[];
  /** Nom des fichiers exportés, sans extension, et de la feuille du classeur. */
  nomExport: string;
  filtres?: FiltreEcart[];
  /** Pastilles enfoncées : tenues par l'écran, qui les règle depuis une demande (un compteur de la synthèse). */
  enfoncees?: string[];
  onEnfoncees?: (ids: string[]) => void;
  recherche?: string;
  onRecherche?: (texte: string) => void;
  /** Réglage ajouté à la barre, avant le compte. */
  reglage?: ReactNode;
  triInitial?: Tri;
  vide?: ReactNode;
  essai?: string;
}

const pluriel = (n: number, mot: string): string => `${formaterNombre(n)} ${mot}${n > 1 ? "s" : ""}`;
const ton = (l: LigneComparaison): TonLigne | null => TONS_ECART[l.statut].ligne;

export function TableEcarts({ libelle, lignes, colonnes, nomExport, filtres = [], enfoncees: imposees, onEnfoncees, recherche: imposee, onRecherche, reglage, triInitial, vide, essai }: ProprietesTableEcarts) {
  const session = useSession();
  const actions = useActions();
  const dire = useDire();
  const [enfonceesLibres, setEnfonceesLibres] = useState<string[]>([]);
  const [rechercheLibre, setRechercheLibre] = useState("");
  const enfoncees = imposees ?? enfonceesLibres;
  const saisie = imposee ?? rechercheLibre;
  const cherche = useDeferredValue(saisie);
  // Lignes affichées par la Grille, dans l'ordre de son tri : celles qu'on exporte.
  const [exportees, setExportees] = useState<LigneComparaison[]>([]);
  const [excel, setExcel] = useState<"repos" | "chargement" | "succes">("repos");
  const index = useMemo(() => (cherche.trim() ? indexRecherche(lignes, colonnes) : null), [lignes, colonnes, cherche.trim() !== ""]);
  const comptes = useMemo(() => new Map(filtres.map((f) => [f.id, lignes.reduce((n, l) => n + (f.garde(l) ? 1 : 0), 0)])), [lignes, filtres]);
  const affichees = useMemo(() => filtrer(lignes, index, cherche, filtres.filter((f) => enfoncees.includes(f.id))).map((rang) => lignes[rang]), [lignes, index, cherche, enfoncees, filtres]);

  const changerEnfoncees = (ids: string[]) => (onEnfoncees ?? setEnfonceesLibres)(ids);
  const basculer = (id: string) => changerEnfoncees(enfoncees.includes(id) ? enfoncees.filter((f) => f !== id) : [...enfoncees, id]);
  const chercher = (texte: string) => (onRecherche ?? setRechercheLibre)(texte);
  const toutMontrer = () => {
    chercher("");
    changerEnfoncees([]);
  };
  const exporterCsv = () => {
    const nom = `${nomExport}.csv`;
    telecharger(nom, registreEnCsv(exportees, colonnes), "text/csv;charset=utf-8");
    dire(`${pluriel(exportees.length, "ligne")} dans « ${nom} ».`, { ton: "succes" });
  };
  const exporterExcel = async () => {
    const nom = `${nomExport}.xlsx`;
    setExcel("chargement");
    try {
      telecharger(nom, await registreEnExcel(exportees, colonnes, nomExport, (l) => TONS_ECART[l.statut].fond), TYPE_CLASSEUR);
      setExcel("succes");
      dire(`${pluriel(exportees.length, "ligne")} dans « ${nom} ».`, { ton: "succes" });
    } catch (e) {
      setExcel("repos");
      dire(`Export Excel impossible (${nom}, ${pluriel(exportees.length, "ligne")}) : ${texteErreur(e)}`, { ton: "erreur", duree: null });
      return;
    }
    setTimeout(() => setExcel("repos"), 1400);
  };

  const filtree = affichees.length < lignes.length;
  return (
    <div className="ea-table" data-essai={essai}>
      <div className="gr-barre ea-barre">
        <div className="gr-recherche"><Champ libelle={`Chercher dans ${libelle}`} libelleMasque type="recherche" icone="recherche" placeholder="Chercher…" valeur={saisie} onChange={chercher} /></div>
        {filtres.length > 0 && (
          <div className="gr-pastilles" role="group" aria-label="Filtres par statut">
            {/* Une pastille sans ligne ne filtre rien : elle ne paraît qu'enfoncée (une demande l'a posée). */}
            {filtres.filter((f) => comptes.get(f.id) || enfoncees.includes(f.id)).map((f) => (
              <button key={f.id} type="button" className={`gr-pastille ${f.ton}${enfoncees.includes(f.id) ? " enfoncee" : ""}`} aria-pressed={enfoncees.includes(f.id)} onClick={() => basculer(f.id)} data-essai={`filtre-${f.id}`} data-compte={comptes.get(f.id) ?? 0}>
                <MarqueTon ton={f.ton} />
                {f.libelle}
                <em className="chiffres">{formaterNombre(comptes.get(f.id) ?? 0)}</em>
              </button>
            ))}
          </div>
        )}
        {reglage}
        <span className="gr-compte chiffres" aria-live="polite" data-essai="ecarts-compte" data-affichees={affichees.length}>{filtree ? `${formaterNombre(affichees.length)} sur ${pluriel(lignes.length, "ligne")}` : pluriel(lignes.length, "ligne")}</span>
        {filtree && <Bouton variante="discret" taille="petit" onClick={toutMontrer}>Tout montrer</Bouton>}
        <Bouton variante="discret" taille="petit" icone="telecharger" disabled={exportees.length === 0} onClick={exporterCsv} data-essai="export-csv">CSV</Bouton>
        <Bouton variante="discret" taille="petit" icone="classeur" etat={excel} disabled={exportees.length === 0} onClick={() => void exporterExcel()} data-essai="export-excel">Excel</Bouton>
      </div>
      <div className="ea-grille">
        <Grille libelle={libelle} lignes={affichees} colonnes={colonnes} cle={(l) => l.cle} onLigne={(l) => actions.ouvrirTache(l.cle)} choisie={session.tache} ton={ton} recherche={false} triInitial={triInitial} onAffichees={setExportees} vide={filtree ? <Vide compact illustration="recherche" titre="Aucune ligne ne répond" texte="La recherche et les filtres enfoncés n'en gardent aucune." action={<Bouton variante="secondaire" taille="petit" onClick={toutMontrer}>Tout montrer</Bouton>} /> : vide} />
      </div>
    </div>
  );
}

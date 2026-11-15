// Grille : tableau virtualisé (TanStack Virtual) pour 15 000 lignes et plus ; colonnes déclarées, tri au clic sur un titre, largeur réglée à la poignée du titre, colonne déplacée en tirant son titre, recherche, filtre par pastilles, ligne cliquable, couleur de ligne par ton, en-tête collant, export des lignes affichées en CSV. Elle remplit la hauteur de son parent (ou `hauteur`).
//
//   const COLONNES: ColonneGrille<TacheAnalyse>[] = [
//     { id: "cle", titre: "N°", largeur: 72, valeur: (t) => t.cle },
//     { id: "nom", titre: "Tâche", largeur: 260, souple: true, valeur: (t) => t.nom },
//     { id: "fin", titre: "Fin", largeur: 104, valeur: (t) => t.fin, texte: (t) => datePlanning(t.fin) },
//     { id: "marge", titre: "Marge", largeur: 84, alignement: "droite", valeur: (t) => t.margeTotale, texte: (t) => (t.margeTotale === null ? "" : `${t.margeTotale} j`) },
//   ];
//   onAffichees={(affichees) => setAffichees(affichees)} reçoit les lignes affichées, dans l'ordre, à chaque recherche, filtre ou tri.
//   <Grille libelle="Tâches de M" lignes={taches} colonnes={COLONNES} cle={(t) => t.cle} onLigne={(t) => actions.ouvrirTache(t.cle)} choisie={session.tache}
//     ton={(t) => (t.critique ? "defavorable" : null)} filtres={[{ id: "critiques", libelle: "Critiques", ton: "defavorable", garde: (t) => t.critique === true }]} exportCsv="Tâches de M" />
//
// Les colonnes se déclarent hors du composant (ou par useMemo) : la recherche et le tri les relisent quand leur liste d'identifiants change.
import { useVirtualizer } from "@tanstack/react-virtual";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { telecharger } from "../../../fichiers";
import { Bouton, Champ, formaterNombre, Icone, MarqueTon, useDire, Vide } from "../../../ui";
import { enCsv, filtrer, indexRecherche, texteCellule, trier, type ColonneGrille, type FiltreGrille, type Tri } from "./logiqueGrille";
import { PoigneeColonne } from "./PoigneeColonne";

export type { ColonneGrille, FiltreGrille, Tri } from "./logiqueGrille";

/** Ton d'une ligne : il colore son fond et son bord gauche. */
export type TonLigne = "favorable" | "defavorable" | "avertissement" | "neutre" | "info" | "ajoutee" | "supprimee";

export interface ProprietesGrille<L> {
  /** Nom de la grille, lu par les lecteurs d'écran. */
  libelle: string;
  lignes: L[];
  colonnes: ColonneGrille<L>[];
  /** Identité stable d'une ligne. */
  cle: (ligne: L) => string;
  /** Clic, Entrée ou Espace sur une ligne. */
  onLigne?: (ligne: L) => void;
  /** Clé de la ligne mise en avant (la tâche ouverte dans le tiroir). */
  choisie?: string | null;
  ton?: (ligne: L) => TonLigne | null;
  filtres?: FiltreGrille<L>[];
  /** Pastilles enfoncées à l'ouverture, par identifiant. */
  filtresInitiaux?: string[];
  triInitial?: Tri;
  /** Faux : pas de champ de recherche. */
  recherche?: boolean;
  /** Nom du fichier CSV, sans extension ; sans lui, pas de bouton d'export. */
  exportCsv?: string;
  /** Lignes affichées, dans l'ordre affiché : appelé au montage puis à chaque changement de recherche, de pastilles, de tri ou de lignes (export propre à l'écran). */
  onAffichees?: (lignes: L[]) => void;
  /** Boutons ajoutés à la barre, avant l'export. */
  actions?: ReactNode;
  /** Ce qui s'affiche quand il n'y a aucune ligne. */
  vide?: ReactNode;
  hauteurLigne?: number;
  /** Hauteur de la grille ; par défaut celle de son parent. */
  hauteur?: number | string;
  essai?: string;
}

const HAUTEUR_ENTETE = 34;
const pluriel = (n: number, mot: string): string => `${formaterNombre(n)} ${mot}${n > 1 ? "s" : ""}`;

export function Grille<L>({ libelle, lignes, colonnes, cle, onLigne, choisie, ton, filtres = [], filtresInitiaux = [], triInitial, recherche = true, exportCsv, onAffichees, actions, vide, hauteurLigne = 34, hauteur = "100%", essai }: ProprietesGrille<L>) {
  const dire = useDire();
  const zone = useRef<HTMLDivElement>(null);
  const [saisie, setSaisie] = useState("");
  const cherche = useDeferredValue(saisie);
  const [enfoncees, setEnfoncees] = useState<string[]>(filtresInitiaux);
  const [tri, setTri] = useState<Tri | null>(triInitial ?? null);
  const identifiants = colonnes.map((c) => c.id).join("\n");
  // L'index de recherche ne se construit qu'à la première recherche.
  const index = useMemo(() => (cherche.trim() ? indexRecherche(lignes, colonnes) : null), [lignes, identifiants, cherche.trim() !== ""]);
  const comptes = useMemo(() => new Map(filtres.map((f) => [f.id, lignes.reduce((n, ligne) => n + (f.garde(ligne) ? 1 : 0), 0)])), [lignes, filtres.map((f) => f.id).join("\n")]);
  const rangs = useMemo(() => {
    const gardes = filtrer(lignes, index, cherche, filtres.filter((f) => enfoncees.includes(f.id)));
    const colonne = tri && colonnes.find((c) => c.id === tri.colonne);
    return tri && colonne ? trier(lignes, gardes, colonne, tri.sens) : gardes;
  }, [lignes, index, cherche, enfoncees, tri, identifiants]);
  // Le rappel peut changer à chaque affichage du parent : seul le changement des lignes affichées le déclenche.
  const rappel = useRef(onAffichees);
  rappel.current = onAffichees;
  useEffect(() => {
    rappel.current?.(rangs.map((rang) => lignes[rang]));
  }, [rangs, lignes]);
  const virtuel = useVirtualizer({ count: rangs.length, getScrollElement: () => zone.current, estimateSize: () => hauteurLigne, overscan: 12, scrollMargin: HAUTEUR_ENTETE });
  // Largeurs tirées à la poignée, par colonne : la colonne réglée devient fixe.
  const [reglees, setReglees] = useState<Record<string, number>>({});
  // Ordre des colonnes tiré à la main ; une colonne apparue depuis se range à la fin.
  const [ordre, setOrdre] = useState<string[] | null>(null);
  const placees = useMemo(() => (ordre ? [...ordre.flatMap((id) => colonnes.filter((c) => c.id === id)), ...colonnes.filter((c) => !ordre.includes(c.id))] : colonnes), [colonnes, ordre]);
  const entete = useRef<HTMLDivElement>(null);
  // Titre saisi : déplacé au-delà de 5 px ; `deplacement` marque la place visée (rang d'insertion parmi les titres).
  const prise = useRef<{ id: string; x: number; glisse: boolean } | null>(null);
  const vientDeGlisser = useRef(false);
  const [deplacement, setDeplacement] = useState<{ id: string; cible: number } | null>(null);

  const gabarit = placees.map((c) => (reglees[c.id] ? `${reglees[c.id]}px` : c.souple ? `minmax(${c.largeur}px, 1fr)` : `${c.largeur}px`)).join(" ");
  const largeur = placees.reduce((somme, c) => somme + (reglees[c.id] ?? c.largeur), 0);
  const oublier = (id: string) => setReglees(({ [id]: _, ...autres }) => autres);
  const cibleSous = (x: number): number => {
    const rang = [...entete.current!.children].findIndex((titre) => { const r = titre.getBoundingClientRect(); return x < r.left + r.width / 2; });
    return rang === -1 ? placees.length : rang;
  };
  const saisirTitre = (evenement: PointerEvent<HTMLDivElement>, id: string) => {
    vientDeGlisser.current = false;
    if (evenement.button !== 0 || (evenement.target as HTMLElement).closest(".poignee-colonne")) return;
    prise.current = { id, x: evenement.clientX, glisse: false };
  };
  const tirerTitre = (evenement: PointerEvent<HTMLDivElement>) => {
    const p = prise.current;
    if (!p) return;
    if (!(evenement.buttons & 1)) {
      prise.current = null;
      return;
    }
    if (!p.glisse) {
      if (Math.abs(evenement.clientX - p.x) < 5) return;
      p.glisse = true;
      evenement.currentTarget.setPointerCapture(evenement.pointerId);
    }
    setDeplacement({ id: p.id, cible: cibleSous(evenement.clientX) });
  };
  const lacherTitre = () => {
    const p = prise.current;
    prise.current = null;
    setDeplacement(null);
    if (!p?.glisse || !deplacement) return;
    vientDeGlisser.current = true;
    const ids = placees.map((c) => c.id);
    const depart = ids.indexOf(p.id);
    const arrivee = deplacement.cible > depart ? deplacement.cible - 1 : deplacement.cible;
    if (arrivee === depart) return;
    ids.splice(depart, 1);
    ids.splice(arrivee, 0, p.id);
    setOrdre(ids);
  };
  // Tri d'une colonne : croissant, décroissant, puis l'ordre d'origine.
  const trierPar = (id: string) => setTri(tri?.colonne !== id ? { colonne: id, sens: "asc" } : tri.sens === "asc" ? { colonne: id, sens: "desc" } : null);
  const basculer = (id: string) => {
    setEnfoncees(enfoncees.includes(id) ? enfoncees.filter((f) => f !== id) : [...enfoncees, id]);
    zone.current?.scrollTo({ top: 0 });
  };
  const toutMontrer = () => {
    setSaisie("");
    setEnfoncees([]);
  };
  const exporter = () => {
    const nom = `${exportCsv}.csv`;
    telecharger(nom, enCsv(rangs.map((rang) => lignes[rang]), colonnes), "text/csv;charset=utf-8");
    dire(`${pluriel(rangs.length, "ligne")} dans « ${nom} ».`, { ton: "succes" });
  };
  const allerA = (rang: number) => {
    if (rang < 0 || rang >= rangs.length) return;
    virtuel.scrollToIndex(rang, { align: "auto" });
    requestAnimationFrame(() => zone.current?.querySelector<HTMLElement>(`[data-rang="${rang}"]`)?.focus());
  };
  const toucher = (evenement: KeyboardEvent<HTMLDivElement>, rang: number, ligne: L) => {
    const gestes: Record<string, () => void> = { ArrowDown: () => allerA(rang + 1), ArrowUp: () => allerA(rang - 1), Home: () => allerA(0), End: () => allerA(rangs.length - 1), Enter: () => onLigne?.(ligne), " ": () => onLigne?.(ligne) };
    const geste = gestes[evenement.key];
    if (!geste) return;
    evenement.preventDefault();
    geste();
  };

  const filtree = rangs.length < lignes.length;
  return (
    <div className="gr" style={{ height: hauteur }} data-essai={essai}>
      <div className="gr-barre">
        {recherche && <div className="gr-recherche"><Champ libelle={`Chercher dans ${libelle}`} libelleMasque type="recherche" icone="recherche" placeholder="Chercher…" valeur={saisie} onChange={setSaisie} /></div>}
        {filtres.length > 0 && (
          <div className="gr-pastilles" role="group" aria-label="Filtres">
            {filtres.map((f) => (
              <button key={f.id} type="button" className={`gr-pastille ${f.ton ?? "discret"}${enfoncees.includes(f.id) ? " enfoncee" : ""}`} aria-pressed={enfoncees.includes(f.id)} onClick={() => basculer(f.id)} data-essai={`filtre-${f.id}`}>
                <MarqueTon ton={f.ton ?? "discret"} />
                {f.libelle}
                <em className="chiffres">{formaterNombre(comptes.get(f.id) ?? 0)}</em>
              </button>
            ))}
          </div>
        )}
        <span className="gr-compte chiffres" aria-live="polite" data-essai="grille-compte">{filtree ? `${formaterNombre(rangs.length)} sur ${pluriel(lignes.length, "ligne")}` : pluriel(lignes.length, "ligne")}</span>
        {actions}
        {exportCsv && <Bouton variante="discret" taille="petit" icone="telecharger" disabled={rangs.length === 0} onClick={exporter} data-essai="grille-export">CSV</Bouton>}
      </div>
      <div ref={zone} className="gr-defile" role="table" aria-label={libelle} aria-rowcount={rangs.length + 1}>
        <div ref={entete} className={`gr-entete${deplacement ? " deplacement" : ""}`} role="row" style={{ gridTemplateColumns: gabarit, minWidth: largeur, height: HAUTEUR_ENTETE }}>
          {placees.map((c, rang) => {
            const sens = tri?.colonne === c.id ? tri.sens : null;
            const titre = <span className="gr-titre" title={c.aide}>{c.titre}</span>;
            const marque = !deplacement ? "" : `${deplacement.id === c.id ? " deplacee" : ""}${deplacement.cible === rang ? " inserer-avant" : ""}${deplacement.cible === placees.length && rang === placees.length - 1 ? " inserer-apres" : ""}`;
            return (
              <div key={c.id} role="columnheader" className={`gr-cellule ${c.alignement ?? "gauche"}${marque}`} aria-sort={sens === "asc" ? "ascending" : sens === "desc" ? "descending" : undefined} onPointerDown={(evenement) => saisirTitre(evenement, c.id)} onPointerMove={tirerTitre} onPointerUp={lacherTitre} onPointerCancel={lacherTitre} onClickCapture={(evenement) => { if (vientDeGlisser.current) evenement.stopPropagation(); }} data-colonne={c.id}>
                {c.triable === false ? titre : (
                  <button type="button" className={`gr-trier${sens ? " actif" : ""}`} onClick={() => trierPar(c.id)} data-essai={`trier-${c.id}`}>
                    {titre}
                    <Icone nom={sens === "desc" ? "chevronBas" : sens === "asc" ? "chevronHaut" : "trier"} taille={12} />
                  </button>
                )}
                <PoigneeColonne onLargeur={(px) => setReglees((r) => ({ ...r, [c.id]: px }))} onOrigine={() => oublier(c.id)} />
              </div>
            );
          })}
        </div>
        {rangs.length > 0 ? (
          <div className="gr-piste" style={{ height: virtuel.getTotalSize(), minWidth: largeur }}>
            {virtuel.getVirtualItems().map((v) => {
              const ligne = lignes[rangs[v.index]];
              const id = cle(ligne);
              const teinte = ton?.(ligne) ?? null;
              return (
                <div key={id} role="row" aria-rowindex={v.index + 2} data-rang={v.index} data-cle={id} className={`gr-ligne${teinte ? ` ton-${teinte}` : ""}${onLigne ? " cliquable" : ""}${choisie === id ? " choisie" : ""}`} style={{ gridTemplateColumns: gabarit, height: v.size, transform: `translateY(${v.start - HAUTEUR_ENTETE}px)` }} tabIndex={onLigne ? 0 : undefined} onClick={onLigne ? () => onLigne(ligne) : undefined} onKeyDown={onLigne ? (evenement) => toucher(evenement, v.index, ligne) : undefined}>
                  {placees.map((c) => <div key={c.id} role="cell" className={`gr-cellule ${c.alignement ?? "gauche"}`}>{c.rendu ? c.rendu(ligne) : texteCellule(c, ligne)}</div>)}
                </div>
              );
            })}
          </div>
        ) : lignes.length > 0 ? (
          <div className="gr-vide"><Vide compact illustration="recherche" titre="Aucune ligne ne répond" texte="La recherche et les filtres enfoncés n'en gardent aucune." action={<Bouton variante="secondaire" taille="petit" onClick={toutMontrer}>Tout montrer</Bouton>} /></div>
        ) : (
          <div className="gr-vide">{vide ?? <Vide compact illustration="tableau" titre="Aucune ligne" />}</div>
        )}
      </div>
    </div>
  );
}

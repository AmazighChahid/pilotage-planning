// Contrôles communs des panneaux du graphique, des règles et des gabarits : rangée libellée, section, choix de couleur, champ de date, tuiles à aperçu, aperçus des formes, motifs et symboles, champs des plannings.
import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useActions, useSession } from "../../etat";
import { cheminSymbole, geometrieBarre } from "../../miseEnPage/formes";
import { champsDisponibles, COULEURS, enIso, lireIso, modifierGraphique } from "../../modele";
import type { ChampSource, DocumentMP, FormeBarre, Graphique, Instant, Motif, Symbole, TypeChamp } from "../../types";
import { Bouton, CadreChamp, Carte, Champ, Icone, Infobulle, type OptionListe } from "../../ui";
import "./proprietes.css";

// ─────────────────────────────────────────────────────────────── Session

/** Document ouvert et réglage du graphique : `regler` reçoit le graphique courant et rend le correctif ; `geste` regroupe une saisie en un seul pas d'annulation. */
export function useGraphique() {
  const { doc } = useSession();
  const actions = useActions();
  const regler = (correctif: (g: Graphique) => Partial<Graphique>, geste?: string) => actions.modifier((d) => modifierGraphique(d, correctif(d.graphique)), geste);
  return { doc, regler, modifier: actions.modifier };
}

/** Champs proposés au choix pour un document : ceux de l'app et ceux des plannings de l'instantané affiché, sans doublon. */
export function champsDuDocument(doc: DocumentMP): ChampSource[] {
  const inst = doc.instantanes.find((i) => i.id === doc.courant);
  const vus = new Map<string, ChampSource>();
  for (const c of champsDisponibles(Object.values(inst?.plannings ?? {}).flatMap((p) => p.champs))) if (!vus.has(c.id)) vus.set(c.id, c);
  return [...vus.values()];
}

/** Champs du document ouvert, recalculés quand ses instantanés changent. */
export function useChamps(): ChampSource[] {
  const { doc } = useSession();
  return useMemo(() => (doc ? champsDuDocument(doc) : []), [doc?.instantanes, doc?.courant]);
}

const TYPES: Record<TypeChamp, string> = { texte: "texte", nombre: "nombre", date: "date", duree: "durée", indicateur: "oui / non" };
/** Options d'une liste de champs : titre, et type en précision. */
export const optionsChamps = (champs: ChampSource[]): OptionListe<string>[] => champs.map((c) => ({ valeur: c.id, libelle: c.titre, detail: `${TYPES[c.type]} · ${c.id}` }));

// ─────────────────────────────────────────────────────────────── Mise en page

/** Rangée de réglage : libellé à gauche, contrôle à droite ; `pleine` : libellé au-dessus, contrôle sur toute la largeur. Le libellé visible double celui, masqué, du contrôle. */
export function Rang({ libelle, pleine, essai, children }: { libelle: string; pleine?: boolean; essai?: string; children: ReactNode }) {
  return (
    <div className={`pp-rang${pleine ? " pleine" : ""}`} data-essai={essai}>
      <span className="pp-libelle" aria-hidden="true">{libelle}</span>
      <div className="pp-valeur">{children}</div>
    </div>
  );
}

/** Groupe de réglages titré ; `action` à droite du titre. */
export function Section({ titre, action, children }: { titre: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="pp-section">
      <header>
        <h3>{titre}</h3>
        {action}
      </header>
      <div className="pp-section-corps">{children}</div>
    </section>
  );
}

/** Style d'un panneau qui pose `--pp-fond-page` : les aperçus (formes, symboles, règles) se dessinent sur le fond de la page. */
export const fondDePage = (fond: string): CSSProperties => ({ "--pp-fond-page": fond }) as CSSProperties;

/** Phrase d'aide discrète sous un réglage. */
export const Note = ({ children }: { children: ReactNode }) => <p className="pp-note">{children}</p>;

// ─────────────────────────────────────────────────────────────── Couleur

// Couleurs toujours proposées : la palette classique, puis des neutres.
const CLASSIQUE = Object.values(COULEURS);
const NEUTRES = ["#FFFFFF", "#F4F2F7", "#D9D6DE", "#8A8794", "#5B5866", "#1E1A26"];
const HEXA = /^#[0-9A-Fa-f]{6}$/;

export interface ProprietesChoixCouleur {
  libelle: string;
  valeur: string | null;
  onChange: (couleur: string | null) => void;
  /** Couleurs proposées en plus de la palette classique (palette du graphique). */
  nuancier?: string[];
  /** Texte du choix « sans couleur » (« Automatique », « Aucune ») ; absent, la couleur est obligatoire. */
  vide?: string;
  /** Ajoute « Retirer » à la carte (couleur d'une palette). */
  onRetirer?: () => void;
  /** Pastille seule, sans le code de la couleur. */
  compact?: boolean;
}

/** Pastille de couleur qui ouvre une carte : classique, palette, neutres, code hexadécimal, sélecteur du système. */
export function ChoixCouleur({ libelle, valeur, onChange, nuancier = [], vide, onRetirer, compact }: ProprietesChoixCouleur) {
  const [saisie, setSaisie] = useState<string | null>(null);
  const natif = useRef<HTMLInputElement>(null);
  const groupes: [string, string[]][] = [["Classique", CLASSIQUE], ...(nuancier.length ? [["Palette", [...new Set(nuancier)]] as [string, string[]]] : []), ["Neutres", NEUTRES]];
  const declencheur = (
    <button type="button" className={`pp-couleur${compact ? " compact" : ""}`} aria-label={`${libelle} : ${valeur ?? vide ?? ""}`}>
      <span className="pp-pastille" style={valeur ? { background: valeur } : undefined} data-vide={valeur === null || undefined} />
      {!compact && <span className="pp-couleur-texte">{valeur ?? vide}</span>}
    </button>
  );
  return (
    <Carte libelle={libelle} declencheur={declencheur} placement="bottom-start" classe="pp-carte-couleur" onOuverte={() => setSaisie(null)}>
      {(fermer) => (
        <div className="pp-nuancier">
          {groupes.map(([titre, couleurs]) => (
            <div key={titre}>
              <span className="pp-nuancier-titre">{titre}</span>
              <div className="pp-nuances">
                {couleurs.map((c) => (
                  <button key={c} type="button" className="pp-nuance" style={{ background: c }} aria-label={c} aria-pressed={valeur?.toUpperCase() === c.toUpperCase()} onClick={() => { onChange(c); fermer(); }} />
                ))}
              </div>
            </div>
          ))}
          <div className="pp-nuancier-pied">
            <Champ libelle="Code" libelleMasque valeur={saisie ?? valeur ?? ""} placeholder="#4B2882" erreur={saisie !== null && saisie !== "" && !HEXA.test(saisie) ? "Six chiffres hexadécimaux après #" : null} onChange={(texte) => { setSaisie(texte); if (HEXA.test(texte)) onChange(texte.toUpperCase()); }} />
            <Infobulle contenu="Autre couleur…">
              <button type="button" className="pp-natif" aria-label="Autre couleur" onClick={() => natif.current?.click()}>
                <Icone nom="plus" taille={14} />
              </button>
            </Infobulle>
            <input ref={natif} className="pp-natif-champ" type="color" tabIndex={-1} aria-hidden="true" value={valeur ?? "#4B2882"} onChange={(e) => onChange(e.target.value.toUpperCase())} />
          </div>
          {(vide || onRetirer) && (
            <div className="pp-nuancier-actions">
              {vide && <Bouton taille="petit" variante="discret" onClick={() => { onChange(null); fermer(); }}>{vide}</Bouton>}
              {onRetirer && <Bouton taille="petit" variante="discret" icone="supprimer" onClick={() => { onRetirer(); fermer(); }}>Retirer</Bouton>}
            </div>
          )}
        </div>
      )}
    </Carte>
  );
}

// ─────────────────────────────────────────────────────────────── Date

/** Champ de date du jour (sélecteur du navigateur) ; la valeur est un instant flottant. Pendant la frappe, seule une date complète d'une année à quatre chiffres est rendue : une année en cours de saisie (« 0002 ») ne réécrit pas le champ ; vidé, il rend null en le quittant. */
export function ChampDate({ libelle, valeur, onChange }: { libelle: string; valeur: Instant | null; onChange: (valeur: Instant | null) => void }) {
  const id = useId();
  // Texte du champ pendant la saisie ; null hors saisie : le champ montre alors la valeur.
  const [saisie, setSaisie] = useState<string | null>(null);
  const changer = (texte: string) => {
    setSaisie(texte);
    if (texte && Number(texte.slice(0, 4)) >= 1900) onChange(lireIso(texte));
  };
  const quitter = () => {
    if (saisie === "") onChange(null);
    setSaisie(null);
  };
  return (
    <CadreChamp id={id} libelle={libelle} libelleMasque>
      <input id={id} type="date" className="pp-date" value={saisie ?? (valeur === null ? "" : enIso(valeur))} onFocus={() => setSaisie(valeur === null ? "" : enIso(valeur))} onChange={(e) => changer(e.target.value)} onBlur={quitter} />
    </CadreChamp>
  );
}

// ─────────────────────────────────────────────────────────────── Tuiles

export interface Tuile<T extends string> { valeur: T; libelle: string; apercu: ReactNode }

/** Choix parmi des tuiles à aperçu (formes, symboles, motifs) ; flèches du clavier ; `legende` écrit le nom sous l'aperçu, sinon il paraît en infobulle. */
export function Tuiles<T extends string>({ libelle, options, valeur, onChange, legende, colonnes }: { libelle: string; options: Tuile<T>[]; valeur: T | null; onChange: (valeur: T) => void; legende?: boolean; colonnes: number }) {
  const boutons = useRef<Array<HTMLButtonElement | null>>([]);
  const rang = Math.max(0, options.findIndex((o) => o.valeur === valeur));
  const toucher = (evenement: KeyboardEvent<HTMLDivElement>) => {
    const cibles: Record<string, number> = { ArrowLeft: rang - 1, ArrowRight: rang + 1, ArrowUp: rang - colonnes, ArrowDown: rang + colonnes, Home: 0, End: options.length - 1 };
    if (!(evenement.key in cibles)) return;
    evenement.preventDefault();
    const suivant = (cibles[evenement.key] + options.length) % options.length;
    onChange(options[suivant].valeur);
    boutons.current[suivant]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={libelle} className={`pp-tuiles${legende ? " legendees" : ""}`} style={{ gridTemplateColumns: `repeat(${colonnes}, minmax(0, 1fr))` }} onKeyDown={toucher}>
      {options.map((o, i) => {
        const bouton = (
          <button key={o.valeur} ref={(noeud) => { boutons.current[i] = noeud; }} type="button" role="radio" aria-checked={o.valeur === valeur} aria-label={o.libelle} tabIndex={i === rang ? 0 : -1} className="pp-tuile" onClick={() => onChange(o.valeur)}>
            <span className="pp-tuile-apercu">{o.apercu}</span>
            {legende && <span className="pp-tuile-nom">{o.libelle}</span>}
          </button>
        );
        return legende ? bouton : <Infobulle key={o.valeur} contenu={o.libelle}>{bouton}</Infobulle>;
      })}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────── Aperçus

/** Motif de remplissage d'un aperçu, tracé comme sur la page : voile de la couleur, hachures ou points. */
function DefMotif({ id, motif, couleur }: { id: string; motif: Motif; couleur: string }) {
  if (motif !== "hachures" && motif !== "points") return null;
  const cote = motif === "hachures" ? 6 : 5;
  return (
    <defs>
      <pattern id={id} width={cote} height={cote} patternUnits="userSpaceOnUse">
        <rect width={cote} height={cote} fill={couleur} fillOpacity={0.22} />
        {motif === "hachures" ? <path d="M-1,1 l2,-2 M0,6 l6,-6 M5,7 l2,-2" stroke={couleur} strokeWidth={1.4} /> : <circle cx={2.5} cy={2.5} r={1.1} fill={couleur} />}
      </pattern>
    </defs>
  );
}

/** Aperçu d'une barre : sa forme, son motif, sa couleur et sa bordure, sur la géométrie de la page. */
export function ApercuBarre({ forme, motif = "plein", couleur, bordure = null, largeur = 44, hauteur = 14 }: { forme: FormeBarre; motif?: Motif; couleur: string; bordure?: string | null; largeur?: number; hauteur?: number }) {
  const id = useId().replace(/:/g, "");
  const geo = geometrieBarre(forme, 1, 1, largeur - 2, hauteur - 2);
  const fond = motif === "contour" ? "none" : motif === "plein" ? couleur : `url(#${id})`;
  const trait = motif === "contour" ? couleur : (bordure ?? undefined);
  const peinture = { fill: fond, stroke: trait, strokeWidth: motif === "contour" ? 1.5 : trait ? 1 : undefined };
  return (
    <svg className="pp-apercu" width={largeur} height={hauteur} viewBox={`0 0 ${largeur} ${hauteur}`} aria-hidden="true">
      <DefMotif id={id} motif={motif} couleur={couleur} />
      {geo.genre === "rect" ? <rect x={geo.x} y={geo.y} width={geo.l} height={geo.h} rx={geo.rx} {...peinture} /> : geo.polygones.map((p, i) => <polygon key={i} points={p.map(([x, y]) => `${x},${y}`).join(" ")} {...peinture} />)}
    </svg>
  );
}

/** Aperçu d'un symbole de jalon. */
export function ApercuSymbole({ symbole, couleur, taille = 16 }: { symbole: Symbole; couleur: string; taille?: number }) {
  return (
    <svg className="pp-apercu" width={taille} height={taille} viewBox="0 0 16 16" aria-hidden="true">
      <path d={cheminSymbole(symbole, 8, 8, 6.6)} fill={couleur} />
    </svg>
  );
}

/** Bande de couleurs (palette). */
export const Bande = ({ couleurs }: { couleurs: string[] }) => (
  <span className="pp-bande" aria-hidden="true">{couleurs.map((c, i) => <span key={i} style={{ background: c }} />)}</span>
);

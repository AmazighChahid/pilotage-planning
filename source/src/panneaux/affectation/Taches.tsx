// Arbre virtualisé des tâches d'un sous-projet : N° unique, numéro WBS, nom en retrait avec traits de niveau, repli par tâche ou par niveau, phase de rattachement (directe, héritée, aucune) ; rattacher ou détacher à la phase choisie (bouton grisé tant qu'aucune ne l'est), sélection de plusieurs lignes (Maj, Ctrl), « + Phase » au survol et menu d'une ligne (créer une phase d'une tâche).
import { useVirtualizer } from "@tanstack/react-virtual";
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import { useActions } from "../../etat";
import { delier, formater, lier } from "../../modele";
import type { DocumentMP, Element, ItemVue, TacheLue } from "../../types";
import { Bouton, BoutonIcone, Champ, Icone, Infobulle, Menu, MenuPoint, Segmente, formaterNombre, type ElementMenu } from "../../ui";
import { Teinte } from "./communs";
import { avecAncetres, courtElement, filtrerLignes, lignesVisibles, nomElement, nouvelElement, numeroTache, orphelinesDessous, phaseParSousTache, replisDuNiveau, type Arbre, type LigneTache } from "./logique";
import { couleurElement } from "./Phases";

const HAUTEUR_LIGNE = 28;
/** Niveau affiché à l'ouverture d'une source. */
const NIVEAU_DEPART = 3;
/** Niveaux proposés en boutons ; les suivants sont dans un menu. */
const NIVEAUX_EN_BOUTONS = 5;

/** Repli d'une source : tâches repliées, et niveau choisi (null = tout ; « perso » après un repli à la main). */
interface Repli { replis: Set<string>; niveau: number | null | "perso" }
// État d'affichage gardé par document et par source tant que la page est ouverte : il n'entre pas dans le document.
const replisGardes = new Map<string, Repli>();

interface ProprietesTaches {
  doc: DocumentMP;
  source: string;
  index: Map<string, TacheLue>;
  items: Map<string, ItemVue>;
  /** Toutes les lignes de la source, dans l'ordre du planning. */
  lignes: LigneTache[];
  arbre: Arbre;
  orphelines: number;
  filtre: string;
  setFiltre: (texte: string) => void;
  orphelinesSeules: boolean;
  setOrphelinesSeules: (seules: boolean) => void;
  choisi: Element | null;
  choisir: (id: string | null) => void;
  plein: boolean;
}

export function Taches({ doc, source, index, items, lignes, arbre, orphelines, filtre, setFiltre, orphelinesSeules, setOrphelinesSeules, choisi, choisir, plein }: ProprietesTaches) {
  const actions = useActions();
  const defilement = useRef<HTMLDivElement>(null);
  const cleRepli = `${doc.id}|${source}`;
  const [repli, setRepli] = useState<Repli>(() => replisGardes.get(cleRepli) ?? { replis: replisDuNiveau(arbre, NIVEAU_DEPART), niveau: NIVEAU_DEPART });
  const changerRepli = (suite: Repli) => {
    replisGardes.set(cleRepli, suite);
    setRepli(suite);
  };
  // Lignes choisies (clés), ligne d'ancrage d'une plage prise à la touche Maj, ligne qui a le focus, groupe dont le trait s'allume.
  const [choisies, setChoisies] = useState<Set<string>>(new Set());
  const [ancre, setAncre] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ point: { x: number; y: number }; tache: TacheLue } | null>(null);

  // Lignes affichées : sous un filtre, celles qui répondent et leurs ancêtres ; sinon l'arbre selon son repli. Recalculées au changement de filtre ou de repli, jamais au défilement.
  const filtreActif = filtre.trim() !== "" || orphelinesSeules;
  const repondent = useMemo(() => (filtreActif ? new Set(filtrerLignes(lignes, filtre, orphelinesSeules, arbre.wbs).map((l) => l.tache.cle)) : null), [filtreActif, lignes, filtre, orphelinesSeules, arbre]);
  const cles = useMemo(() => (repondent ? avecAncetres(arbre, repondent) : lignesVisibles(arbre, repli.replis)), [repondent, arbre, repli.replis]);
  const parCle = useMemo(() => new Map(lignes.map((l) => [l.tache.cle, l])), [lignes]);
  const cachees = useMemo(() => orphelinesDessous(arbre, lignes.filter((l) => l.orpheline).map((l) => l.tache.cle)), [arbre, lignes]);
  const virtuel = useVirtualizer({ count: cles.length, getScrollElement: () => defilement.current, estimateSize: () => HAUTEUR_LIGNE, overscan: 12 });
  const liees = new Set(choisi?.cles ?? []);
  const aLier = [...choisies].filter((c) => !liees.has(c));
  const arborescent = arbre.enfants.size > 0;
  // « Rattacher » grisé tant qu'aucune phase n'est choisie, et « + Phase » : montés sur la ligne survolée ou au focus seulement (le défilement de milliers de lignes reste fluide).
  const inactif = <button type="button" className="aff-lier" aria-disabled="true" data-essai="rattacher-inactif">Rattacher</button>;

  const couleur = (e: Element) => couleurElement(e, items.get(e.id), doc);
  const choisirLigne = (cle: string, ev: MouseEvent) => {
    if (ev.shiftKey && ancre) {
      const [a, b] = [cles.indexOf(ancre), cles.indexOf(cle)].sort((x, y) => x - y);
      setChoisies(new Set(a < 0 ? [cle] : cles.slice(a, b + 1)));
      return;
    }
    const suite = new Set(ev.ctrlKey || ev.metaKey ? choisies : []);
    if (suite.has(cle) && (ev.ctrlKey || ev.metaKey)) suite.delete(cle);
    else suite.add(cle);
    setChoisies(suite);
    setAncre(cle);
  };
  const basculer = (cle: string) => {
    if (!choisi) return;
    actions.modifier((d) => (liees.has(cle) ? delier(d, choisi.id, cle) : lier(d, choisi.id, cle)));
  };
  const lierSelection = () => {
    if (!choisi || aLier.length === 0) return;
    actions.modifier((d) => aLier.reduce((x, c) => lier(x, choisi.id, c), d));
    setChoisies(new Set());
  };
  const enPhase = (t: TacheLue) => {
    let id = "";
    actions.modifier((d) => {
      const r = nouvelElement(d, source, t.nom, t.jalon ? "jalon" : "tache", [t.cle]);
      id = r.id;
      return r.doc;
    });
    choisir(id);
  };

  // Repli d'une tâche, ou d'un niveau entier.
  const replier = (cle: string, replie: boolean) => {
    const replis = new Set(repli.replis);
    if (replie) replis.add(cle);
    else replis.delete(cle);
    changerRepli({ replis, niveau: "perso" });
  };
  const choisirNiveau = (niveau: number | null) => changerRepli({ replis: replisDuNiveau(arbre, niveau), niveau });
  const niveaux = Array.from({ length: arbre.profondeurMax }, (_, i) => i + 1);
  const toutAffiche = repli.niveau === null || (typeof repli.niveau === "number" && repli.niveau >= arbre.profondeurMax);

  // Clavier : flèches haut et bas d'une ligne à l'autre ; droite déplie ou descend au premier enfant ; gauche replie ou remonte au parent.
  const allerA = (cle: string) => {
    const i = cles.indexOf(cle);
    if (i < 0) return;
    setFocus(cle);
    virtuel.scrollToIndex(i, { align: "auto" });
    requestAnimationFrame(() => defilement.current?.querySelector<HTMLElement>(`[data-cle="${CSS.escape(cle)}"]`)?.focus());
  };
  const toucher = (ev: KeyboardEvent, cle: string) => {
    const i = cles.indexOf(cle);
    const aEnfants = arbre.enfants.has(cle);
    const replie = !repondent && repli.replis.has(cle);
    const parent = arbre.parent.get(cle) ?? null;
    const geste: Record<string, () => void> = {
      ArrowDown: () => i + 1 < cles.length && allerA(cles[i + 1]),
      ArrowUp: () => i > 0 && allerA(cles[i - 1]),
      ArrowRight: () => (aEnfants && replie ? replier(cle, false) : aEnfants && i + 1 < cles.length && allerA(cles[i + 1])),
      ArrowLeft: () => (aEnfants && !replie && !repondent ? replier(cle, true) : parent !== null && allerA(parent)),
    };
    if (!geste[ev.key]) return;
    ev.preventDefault();
    geste[ev.key]();
  };

  const elementsMenu = (t: TacheLue): ElementMenu[] => {
    const r = parCle.get(t.cle)?.rattachement;
    const rattache = !r || r.genre === "aucun" ? null : r.genre === "directe" ? r.elements[0] : r.element;
    // Phase de la tâche, quand ce n'est pas la phase choisie : le menu propose de la choisir.
    const autre = rattache && rattache.id !== choisi?.id ? rattache : null;
    const nomChoisi = choisi ? courtElement(choisi, index) : "";
    return [
      ...(choisi ? [liees.has(t.cle) ? { libelle: `Détacher de « ${nomChoisi} »`, icone: "moins" as const, action: () => basculer(t.cle) } : { libelle: `Rattacher à « ${nomChoisi} »`, icone: "lien" as const, action: () => basculer(t.cle) }] : []),
      ...(choisi && aLier.length > 1 ? [{ libelle: `Rattacher les ${aLier.length} lignes choisies`, icone: "lien" as const, action: lierSelection }] : []),
      ...(autre ? [{ libelle: `Choisir « ${courtElement(autre, index)} »`, icone: "suivant" as const, action: () => choisir(autre.id) }] : []),
      ...(choisi || autre ? [{ type: "separateur" as const }] : []),
      { libelle: t.jalon ? "En faire un jalon" : "En faire une phase", icone: "plus", action: () => enPhase(t) },
      ...(t.recap ? [{ libelle: "Une phase par sous-tâche", icone: "lignes" as const, action: () => actions.modifier((d) => phaseParSousTache(d, source, t.cle)) }] : []),
    ];
  };
  const ouvrirMenu = (t: TacheLue, x: number, y: number) => setMenu({ point: { x, y }, tache: t });

  const phase = (l: LigneTache) => {
    const r = l.rattachement;
    // Infobulle : le nom complet de la phase, quand la colonne étroite tronque son libellé court.
    if (r.genre === "directe") return (
      <span className="aff-rattache" title={r.elements.map((e) => nomElement(e, index)).join(" ; ")}>
        <Teinte couleur={couleur(r.elements[0])} />
        <span className="aff-rattache-nom">{courtElement(r.elements[0], index)}</span>
        {r.elements.length > 1 && <em className="chiffres">+{r.elements.length - 1}</em>}
      </span>
    );
    if (r.genre === "heritee") return <span className="aff-rattache heritee" title={`Par sa récapitulative : ${nomElement(r.element, index)}`}><span className="aff-rattache-nom">via {courtElement(r.element, index)}</span></span>;
    if (r.genre === "jalon") return <span className="aff-rattache heritee" title={nomElement(r.element, index)}><Teinte couleur={couleur(r.element)} jalon /><span className="aff-rattache-nom">jalon</span></span>;
    return l.tache.recap ? <span className="aff-rattache heritee">—</span> : <span className="aff-rattache orpheline">non rattachée</span>;
  };
  // Groupe dont le trait s'allume : celui de la ligne survolée, sinon de la ligne d'ancrage ; une tâche dépliée qui a des sous-tâches est son propre groupe.
  const groupeDe = (cle: string | null) => (cle === null ? null : arbre.enfants.has(cle) && (repondent || !repli.replis.has(cle)) ? cle : (arbre.parent.get(cle) ?? null));
  const allume = groupeDe(survol ?? ancre);

  return (
    <section className="aff-taches" aria-label="Tâches du planning">
      <div className="aff-section-tete">
        <h3>Tâches <em className="chiffres">{lignes.length}</em></h3>
        <div className="aff-filtre">
          <Champ type="recherche" libelle="Filtrer les tâches" libelleMasque icone="filtre" placeholder="N° unique, n° 1.2 ou nom" valeur={filtre} onChange={setFiltre} />
        </div>
        <Segmente taille="petit" libelle="Tâches montrées" valeur={orphelinesSeules ? "orphelines" : "toutes"} onChange={(v) => setOrphelinesSeules(v === "orphelines")} options={[{ valeur: "toutes", libelle: "Toutes" }, { valeur: "orphelines", libelle: "Non rattachées", compte: orphelines }]} />
      </div>
      <div className={`aff-consigne${choisi ? " active" : ""}`}>
        {choisi ? (
          <>
            <Teinte couleur={couleur(choisi)} jalon={choisi.genre === "jalon"} />
            <span className="aff-consigne-texte">Rattacher à <b>{courtElement(choisi, index)}</b> · {choisi.cles.length} rattachée{choisi.cles.length > 1 ? "s" : ""} · Maj+clic : plusieurs lignes</span>
            {aLier.length > 0 && <Bouton taille="petit" variante="principal" icone="lien" onClick={lierSelection} data-essai="lier-selection">Rattacher la sélection ({aLier.length})</Bouton>}
          </>
        ) : (
          <span className="aff-consigne-texte">Choisissez d'abord une phase dans la liste au-dessus : « Rattacher » reste grisé d'ici là. « + Phase », au survol d'une ligne, fait une phase de sa tâche.</span>
        )}
      </div>
      <div className={`aff-table${plein ? " plein" : ""}${arborescent ? "" : " plat"}`} role="treegrid" aria-label="Tâches du planning" aria-rowcount={cles.length} data-essai="arbre">
        <div className="aff-ligne aff-entete" role="row">
          <span role="columnheader" className="n" title="N° unique du planning : il rattache les tâches aux phases">N°</span>
          <span role="columnheader" className="aff-col-tache">
            <span className="aff-col-titre">Tâche</span>
            {arbre.profondeurMax > 1 && (
              <span className="aff-niveaux" role="group" aria-label="Afficher jusqu'au niveau" data-essai="niveaux">
                {niveaux.slice(0, NIVEAUX_EN_BOUTONS).map((n) => <button key={n} type="button" className="aff-niveau chiffres" aria-pressed={repli.niveau === n && !toutAffiche} title={`Afficher les niveaux 1 à ${n}`} onClick={() => choisirNiveau(n)}>{n}</button>)}
                {niveaux.length > NIVEAUX_EN_BOUTONS && (
                  <Menu elements={niveaux.slice(NIVEAUX_EN_BOUTONS).map((n) => ({ libelle: `Niveaux 1 à ${n}`, coche: repli.niveau === n, action: () => choisirNiveau(n) }))}>
                    <button type="button" className="aff-niveau" aria-pressed={typeof repli.niveau === "number" && repli.niveau > NIVEAUX_EN_BOUTONS && !toutAffiche} title="Niveaux plus profonds">…</button>
                  </Menu>
                )}
                <button type="button" className="aff-niveau tout" aria-pressed={toutAffiche} title="Tout déplier" onClick={() => choisirNiveau(null)}>Tout</button>
              </span>
            )}
          </span>
          {plein && <><span role="columnheader" className="n">Début</span><span role="columnheader" className="n">Fin</span><span role="columnheader" className="n">Avanc.</span></>}
          <span role="columnheader">Phase</span>
          <span role="columnheader" className="lecteur">Actions</span>
        </div>
        <div ref={defilement} className="aff-defile" data-essai="defile" onMouseLeave={() => setSurvol(null)}>
          <div style={{ height: virtuel.getTotalSize(), position: "relative" }}>
            {virtuel.getVirtualItems().map((v) => {
              const cle = cles[v.index];
              const l = parCle.get(cle)!;
              const t = l.tache;
              const lie = liees.has(cle);
              const profondeur = arbre.profondeur.get(cle) ?? 1;
              const aEnfants = arbre.enfants.has(cle);
              const replie = !repondent && repli.replis.has(cle);
              const ancetres: string[] = [];
              for (let k = arbre.parent.get(cle) ?? null; k !== null; k = arbre.parent.get(k) ?? null) ancetres.unshift(k);
              const cacheesIci = replie ? (cachees.get(cle) ?? 0) : 0;
              return (
                <div key={cle} role="row" aria-level={profondeur} aria-expanded={aEnfants ? !replie : undefined} tabIndex={cle === focus || (focus === null && v.index === 0) ? 0 : -1} data-cle={cle} className={`aff-ligne${t.recap ? " recap" : ""}${lie ? " liee" : ""}${choisies.has(cle) ? " choisie" : ""}${repondent && !repondent.has(cle) ? " contexte" : ""}`} style={{ transform: `translateY(${v.start}px)` }} onClick={(ev) => choisirLigne(cle, ev)} onFocus={() => setFocus(cle)} onKeyDown={(ev) => toucher(ev, cle)} onMouseEnter={() => setSurvol(cle)} onContextMenu={(ev) => { ev.preventDefault(); ouvrirMenu(t, ev.clientX, ev.clientY); }}>
                  <span className="n chiffres">{numeroTache(t)}</span>
                  <span className="aff-nom" style={{ "--retrait": profondeur - 1 } as CSSProperties}>
                    {ancetres.map((a, i) => <span key={a} className={`aff-guide${a === allume ? " allume" : ""}`} style={{ "--rang": i } as CSSProperties} aria-hidden="true" />)}
                    {arborescent && (aEnfants ? (
                      <button type="button" className="aff-chevron" tabIndex={-1} aria-label={replie ? `Déplier ${arbre.wbs.get(cle)}` : `Replier ${arbre.wbs.get(cle)}`} disabled={repondent !== null} onClick={(ev) => { ev.stopPropagation(); replier(cle, !replie); }}>
                        <Icone nom="chevronDroite" taille={12} />
                      </button>
                    ) : <span className="aff-chevron" aria-hidden="true" />)}
                    <span className="aff-wbs chiffres">{arbre.wbs.get(cle)}</span>
                    {t.jalon && <span className="aff-losange" aria-label="Jalon" />}
                    <span className="aff-nom-texte" title={t.nom}>{t.nom}</span>
                    {replie && <em className="aff-caches chiffres" title={`${arbre.descendants.get(cle)} tâches repliées`}>{arbre.descendants.get(cle)}</em>}
                    {cacheesIci > 0 && <span className="aff-alerte-cachee" title={`${cacheesIci} tâche${cacheesIci > 1 ? "s" : ""} non rattachée${cacheesIci > 1 ? "s" : ""} dans ce repli`} aria-label={`${cacheesIci} non rattachées repliées`} />}
                  </span>
                  {plein && (
                    <>
                      <span className="n chiffres">{t.jalon || t.debut === null ? "—" : formater(t.debut, "JJ/MM/AAAA")}</span>
                      <span className="n chiffres">{t.fin === null ? "—" : formater(t.fin, "JJ/MM/AAAA")}</span>
                      <span className="n chiffres">{t.jalon ? ((t.avancement ?? 0) >= 100 ? "Atteint" : "À venir") : t.avancement === null ? "—" : `${formaterNombre(t.avancement)} %`}</span>
                    </>
                  )}
                  {phase(l)}
                  <span className="aff-actions" onClick={(ev) => ev.stopPropagation()}>
                    {(cle === survol || cle === focus) && <button type="button" className="aff-en-phase" title={t.jalon ? "Créer un jalon de cette tâche" : "Créer une phase de cette tâche"} onClick={() => enPhase(t)} data-essai="en-phase"><Icone nom="plus" taille={11} />{t.jalon ? "Jalon" : "Phase"}</button>}
                    {choisi
                      ? <button type="button" className={`aff-lier${lie ? " delier" : ""}`} onClick={() => basculer(cle)}>{lie ? "Détacher" : "Rattacher"}</button>
                      : (cle === survol || cle === focus) && <Infobulle contenu="Choisissez d'abord une phase dans la liste au-dessus">{inactif}</Infobulle>}
                    <BoutonIcone icone="points" libelle="Actions de la tâche" taille="petit" className="aff-plus" onClick={(ev) => { const r = ev.currentTarget.getBoundingClientRect(); ouvrirMenu(t, r.left, r.bottom); }} />
                  </span>
                </div>
              );
            })}
          </div>
          {cles.length === 0 && <p className="aff-aide aff-vide">{orphelinesSeules && !filtre.trim() ? "Toutes les tâches sont rattachées à une phase." : `Aucune tâche ne répond à « ${filtre} ».`}</p>}
        </div>
      </div>
      <MenuPoint point={menu?.point ?? null} elements={menu ? elementsMenu(menu.tache) : []} onFermer={() => setMenu(null)} />
    </section>
  );
}

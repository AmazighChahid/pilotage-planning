// Écran des changements d'une mise à jour (F12, F13, R-mise-a-jour) : phrase de synthèse, plannings reçus, nouvel instantané ou remplacement ; s'il y a des changements, bilan par sous-projet, détail filtrable, aperçu de la page après validation ; rien n'est appliqué avant « Valider ».
import { useVirtualizer } from "@tanstack/react-virtual";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { mesureCanevas, useActions, useSession, type Attente } from "../../etat";
import { mettreEnPage } from "../../miseEnPage";
import { debutJour, depuisDate, formater, mettreAJour, modifierGraphique } from "../../modele";
import { calculerVue } from "../../moteur";
import { SceneSvg } from "../../rendu";
import type { DocumentMP, Scene } from "../../types";
import { Bascule, Bouton, Champ, formaterNombre, Icone, Pastille, Segmente, transitionDeVue, useDire, Vide, type Ton } from "../../ui";
import { Teinte } from "../affectation/communs";
import { ChampDate, dateCourte, Ecart } from "./communs";
import { dateProposee, filtrerLignes, instantaneDeComparaison, libellePropose, messageValidation, NATURES_ELEMENTS, phraseChangements, resumerMiseAJour, type BilanMiseAJour, type LigneChangement, type ModeMiseAJour, type NatureChangement } from "./logique";

const HAUTEUR_LIGNE = 28;
type Filtre = NatureChangement | "elements" | "tout";

/** Libellé et ton de chaque nature de changement. */
const NATURE: Record<NatureChangement, { libelle: string; ton: Ton }> = {
  glisse: { libelle: "Glissé", ton: "avertissement" },
  ajoute: { libelle: "Ajouté à la page", ton: "favorable" },
  retire: { libelle: "Retiré de la page", ton: "defavorable" },
  sansTache: { libelle: "Sans tâche", ton: "defavorable" },
  datee: { libelle: "Dates", ton: "info" },
  nouvelle: { libelle: "Nouvelle", ton: "favorable" },
  disparue: { libelle: "Disparue", ton: "defavorable" },
  renommee: { libelle: "Renommée", ton: "neutre" },
};

/** Documents avec le choix « glissements sur la page » appliqué. */
const avecGlissements = (d: DocumentMP, oui: boolean): DocumentMP => (oui && !d.graphique.afficher.glissements ? modifierGraphique(d, { afficher: { ...d.graphique.afficher, glissements: true } }) : d);

export function Changements() {
  const { doc, attente } = useSession();
  if (!doc || attente?.mode !== "miseAJour") return <Vide compact titre="Aucune mise à jour en attente" texte="Déposez les plannings de la nouvelle échéance sur l'éditeur pour voir ce qui a changé." />;
  return <Ecran doc={doc} attente={attente} />;
}

function Ecran({ doc, attente }: { doc: DocumentMP; attente: Attente }) {
  const actions = useActions();
  const dire = useDire();
  const recus = attente.plannings.filter((p) => doc.sources.some((s) => s.id === p.source));
  const plannings = useMemo(() => Object.fromEntries(recus.map((p) => [p.source!, p.planning])), [attente]);
  const courant = doc.instantanes.find((i) => i.id === doc.courant)!;
  const [mode, setMode] = useState<ModeMiseAJour>("nouveau");
  const [date, setDate] = useState(() => dateProposee(recus.map((r) => r.planning), debutJour(depuisDate(new Date()))));
  // Libellé saisi ; null = le libellé proposé d'après la date.
  const [saisi, setSaisi] = useState<string | null>(null);
  const autres = doc.instantanes.filter((i) => mode === "nouveau" || i.id !== doc.courant).map((i) => i.libelle);
  const libelle = saisi ?? libellePropose(date, autres);
  const [glissements, setGlissements] = useState(true);
  const [filtre, setFiltre] = useState<Filtre>("tout");
  const [source, setSource] = useState<string | null>(null);
  const [texte, setTexte] = useState("");
  const [choisie, setChoisie] = useState<string | null>(null);

  // Le libellé ne change ni le bilan ni la page : il n'entre pas dans le calcul.
  const resume = useMemo(() => resumerMiseAJour(doc, plannings, { mode, date, libelle: "" }), [doc, plannings, mode, date]);
  const apercu = useMemo(() => {
    const d = avecGlissements(resume.apres, glissements);
    const vue = calculerVue(d);
    return { doc: d, couleurs: new Map(vue.items.map((i) => [i.id, i.style.couleur])), scene: mettreEnPage(d, vue, mesureCanevas), orphelines: new Set(vue.nonRattachees.map((t) => `${t.source}|${t.cle}`)) };
  }, [resume, glissements]);
  const lignes = useMemo(() => filtrerLignes(resume.lignes, filtre, source, texte), [resume, filtre, source, texte]);
  const nomSource = (id: string) => doc.sources.find((s) => s.id === id)?.nom ?? id;
  const inchangees = doc.sources.filter((s) => !plannings[s.id]);
  const comparaison = instantaneDeComparaison(apercu.doc);
  const ligneChoisie = resume.lignes.find((l) => l.id === choisie);
  const rien = resume.lignes.length === 0;
  const synthese = phraseChangements(resume, `la mise à jour du ${formater(courant.date, "JJ/MM/AAAA")}`, apercu.orphelines, nomSource);
  const elementChoisi = ligneChoisie?.element ?? (ligneChoisie ? apercu.doc.graphique.elements.find((e) => e.source === ligneChoisie.source && e.cles.includes(ligneChoisie.cle!))?.id : undefined);

  const annuler = () => void transitionDeVue(() => actions.attendre(null), "arriere");
  const valider = () => {
    const options = { mode, date, libelle: libelle.trim() || formater(date, "JJ/MM/AAAA") };
    void transitionDeVue(() => {
      actions.modifier((d) => avecGlissements(mettreAJour(d, plannings, options), glissements));
      actions.attendre(null);
    }, "arriere");
    dire(messageValidation(resume), { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  const filtrer = (f: Filtre, s: string | null) => {
    setFiltre(f);
    setSource(s);
  };

  return (
    <div className="chg" data-essai="changements">
      <header className="chg-tete">
        <span className="chg-pictogramme"><Icone nom="comparer" taille={18} /></span>
        <div className="chg-titre">
          <h1>Changements de la mise à jour</h1>
          <p>Par rapport à la mise à jour affichée, <b>{courant.libelle}</b>{courant.libelle !== formater(courant.date, "JJ/MM/AAAA") && <> du {formater(courant.date, "JJ/MM/AAAA")}</>}. Rien ne change avant la validation.</p>
        </div>
        <Bouton variante="discret" onClick={annuler} data-essai="annuler-maj">Annuler</Bouton>
        <Bouton variante="principal" icone="coche" onClick={valider} data-essai="valider">{mode === "nouveau" ? "Valider en nouvelle mise à jour" : "Valider en remplacement"}</Bouton>
      </header>
      <p className={`chg-synthese${rien ? " rien" : ""}`} data-essai="synthese"><Icone nom={rien ? "coche" : "info"} taille={16} /><span>{synthese}</span></p>

      <div className="chg-bandeau">
        <section className="chg-bloc chg-recus" aria-label="Plannings reçus">
          <h2>Plannings reçus <em className="chiffres">{recus.length}</em></h2>
          <ul>
            {recus.map((r) => {
              const avant = doc.instantanes.find((i) => i.id === doc.courant)?.plannings[r.source!]?.dateEtat ?? null;
              return (
                <li key={r.source} className="chg-recu">
                  <Icone nom="fichier" taille={14} />
                  <span className="chg-recu-fichier" title={r.fichier}>{r.fichier}</span>
                  <Icone nom="suivant" taille={12} />
                  <b>{nomSource(r.source!)}</b>
                  <span className="chg-recu-etat chiffres" title="Date d'état du planning reçu, et celle du planning qu'il remplace">état {dateCourte(r.planning.dateEtat)}<small> · avant {dateCourte(avant)}</small></span>
                </li>
              );
            })}
          </ul>
          {inchangees.length > 0 && <p className="chg-note">Inchangés : {inchangees.map((s) => s.nom).join(", ")}</p>}
        </section>

        <section className="chg-bloc chg-reglages" aria-label="Mise à jour à enregistrer">
          <h2>Enregistrer en</h2>
          <Segmente taille="petit" libelle="Enregistrer la mise à jour en" valeur={mode} onChange={setMode} options={[{ valeur: "nouveau", libelle: "Nouvelle mise à jour" }, { valeur: "remplacer", libelle: `Remplacer « ${courant.libelle} »` }]} />
          <div className="chg-reglages-champs">
            <ChampDate libelle="Date" valeur={date} onChange={setDate} />
            <Champ libelle="Libellé" valeur={libelle} onChange={setSaisi} placeholder={formater(date, "JJ/MM/AAAA")} />
          </div>
        </section>

        <section className="chg-bloc chg-garanties" aria-label="Ce que la mise à jour garde">
          <h2>Garanti</h2>
          <ul>
            <li><Icone nom="coche" taille={14} />Retouches, règles et objets ajoutés sont gardés.</li>
            <li><Icone nom="lien" taille={14} />Un objet rattaché à une phase ou à un jalon le suit ; rattaché à une période, il garde ses dates.</li>
            <li><Icone nom="versions" taille={14} />{mode === "nouveau" ? <>« {courant.libelle} » reste consultable dans les mises à jour.</> : <>Les plannings de « {courant.libelle} » sont remplacés.</>}</li>
          </ul>
          <Bascule libelle="Montrer les glissements sur la page" active={glissements} onChange={setGlissements} />
        </section>
      </div>

      {/* Rien n'a changé : la phrase suffit, ni compteurs, ni détail, ni aperçu. */}
      {!rien && (
      <div className="chg-corps">
        <div className="chg-gauche">
          <div className="chg-bilans">
            {resume.bilans.map((b) => <CarteSource key={b.source} bilan={b} nom={nomSource(b.source)} filtre={filtre} source={source} filtrer={filtrer} plusieurs={resume.bilans.length > 1} couleur={(id) => apercu.couleurs.get(id) ?? null} choisir={(l) => setChoisie(l.id)} />)}
          </div>
          <Detail lignes={lignes} toutes={resume.lignes} filtre={filtre} source={source} texte={texte} setTexte={setTexte} filtrer={filtrer} nomSource={nomSource} plusieurs={resume.bilans.length > 1} choisie={choisie} setChoisie={setChoisie} />
        </div>
        <Apercu scene={apercu.scene} selection={elementChoisi ? [elementChoisi] : []} titre={mode === "nouveau" ? libelle : `${libelle} (remplace « ${courant.libelle} »)`} comparaison={glissements ? comparaison?.libelle ?? null : undefined} />
      </div>
      )}
    </div>
  );
}

interface ProprietesCarte {
  bilan: BilanMiseAJour;
  nom: string;
  filtre: Filtre;
  source: string | null;
  filtrer: (f: Filtre, s: string | null) => void;
  plusieurs: boolean;
  couleur: (id: string) => string | null;
  choisir: (l: LigneChangement) => void;
}

/** Bilan d'un sous-projet : comptes cliquables (ils filtrent le détail), puis les phases et jalons glissés, le plus fort écart d'abord. */
function CarteSource({ bilan: b, nom, filtre, source, filtrer, plusieurs, couleur, choisir }: ProprietesCarte) {
  const [tous, setTous] = useState(false);
  const max = Math.max(1, ...b.glisses.map((l) => Math.abs(l.ecart)));
  const glisses = tous ? b.glisses : b.glisses.slice(0, 6);
  const compte = (n: number, f: NatureChangement, un: string, plus: string) => (
    <button type="button" className={`chg-compte${n ? "" : " nul"}`} data-nature={f} aria-pressed={filtre === f && (source === b.source || !plusieurs)} onClick={() => filtrer(f, plusieurs ? b.source : null)} data-essai={`compte-${f}`}>
      <b className="chiffres">{formaterNombre(n)}</b> {n > 1 ? plus : un}
    </button>
  );
  return (
    <article className="chg-source" data-essai="bilan-source">
      <header>
        <h3>{nom}</h3>
        {b.glisses.length > 0 ? <Pastille ton="avertissement">{b.glisses.length} glissement{b.glisses.length > 1 ? "s" : ""}</Pastille> : <Pastille ton="favorable">Aucun glissement</Pastille>}
      </header>
      <div className="chg-comptes">
        <span className="chg-etiquette">Phases, jalons</span>
        {compte(b.glisses.length, "glisse", "glissé", "glissés")}
        {compte(b.ajoutes.length, "ajoute", "nouveau", "nouveaux")}
        {compte(b.retires.length, "retire", "retiré", "retirés")}
        {compte(b.sansTache.length, "sansTache", "sans tâche", "sans tâche")}
      </div>
      <div className="chg-comptes">
        <span className="chg-etiquette">Tâches</span>
        {compte(b.datees, "datee", "date changée", "dates changées")}
        {compte(b.nouvelles, "nouvelle", "nouvelle", "nouvelles")}
        {compte(b.disparues, "disparue", "disparue", "disparues")}
        {compte(b.renommees, "renommee", "renommée", "renommées")}
      </div>
      {b.glisses.length > 0 && (
        <ol className="chg-glisses" aria-label="Phases et jalons glissés">
          {glisses.map((l) => (
            <li key={l.id}>
              <button type="button" onClick={() => choisir(l)} data-essai="glisse">
                <Teinte couleur={couleur(l.element!)} jalon={l.genre === "jalon"} />
                <span className="chg-glisse-nom" title={l.nom}>{l.nom}</span>
                <span className="chg-glisse-dates chiffres">{dateCourte(l.avant?.fin)} → {dateCourte(l.apres?.fin)}</span>
                <span className="chg-glisse-piste" aria-hidden="true"><span className={l.ecart > 0 ? "tard" : "tot"} style={{ width: `${(Math.abs(l.ecart) / max) * 100}%` }} /></span>
                <Ecart jours={l.ecart} />
              </button>
            </li>
          ))}
          {b.glisses.length > 6 && <li><button type="button" className="chg-plus" onClick={() => setTous(!tous)}>{tous ? "Replier" : `Voir les ${b.glisses.length} glissements`}</button></li>}
        </ol>
      )}
    </article>
  );
}

interface ProprietesDetail {
  lignes: LigneChangement[];
  toutes: LigneChangement[];
  filtre: Filtre;
  source: string | null;
  texte: string;
  setTexte: (t: string) => void;
  filtrer: (f: Filtre, s: string | null) => void;
  nomSource: (id: string) => string;
  plusieurs: boolean;
  choisie: string | null;
  setChoisie: (id: string | null) => void;
}

/** Ce qu'une ligne montre avant et après : la fin, ou le début quand seule celle-là a bougé. */
function datesLigne(l: LigneChangement): [string, string] {
  if (l.nature === "renommee") return ["", ""];
  const debutSeul = l.avant && l.apres && l.avant.fin === l.apres.fin && l.avant.debut !== l.apres.debut;
  const champ = debutSeul ? "debut" : "fin";
  const prefixe = debutSeul ? "déb. " : "";
  return [l.avant ? prefixe + dateCourte(l.avant[champ]) : "—", l.apres ? prefixe + dateCourte(l.apres[champ]) : "—"];
}

/** Détail des changements : tableau virtualisé, filtré par nature, sous-projet et texte ; un clic montre la phase ou le jalon sur l'aperçu. */
function Detail({ lignes, toutes, filtre, source, texte, setTexte, filtrer, nomSource, plusieurs, choisie, setChoisie }: ProprietesDetail) {
  const defilement = useRef<HTMLDivElement>(null);
  const virtuel = useVirtualizer({ count: lignes.length, getScrollElement: () => defilement.current, estimateSize: () => HAUTEUR_LIGNE, overscan: 12 });
  const dansSource = source === null ? toutes : toutes.filter((l) => l.source === source);
  const nombre = (f: Filtre) => filtrerLignes(dansSource, f, null, "").length;
  const options: { valeur: Filtre; libelle: string; compte: number }[] = [
    { valeur: "tout", libelle: "Tout", compte: dansSource.length },
    { valeur: "elements", libelle: "Phases, jalons", compte: dansSource.filter((l) => NATURES_ELEMENTS.includes(l.nature)).length },
    { valeur: "datee", libelle: "Dates", compte: nombre("datee") },
    { valeur: "nouvelle", libelle: "Nouvelles", compte: nombre("nouvelle") },
    { valeur: "disparue", libelle: "Disparues", compte: nombre("disparue") },
    { valeur: "renommee", libelle: "Renommées", compte: nombre("renommee") },
  ];
  // Un filtre précis sur les phases et jalons (depuis le bilan) s'affiche sur « Phases, jalons ».
  const segment: Filtre = NATURES_ELEMENTS.includes(filtre as NatureChangement) ? "elements" : filtre;
  return (
    <section className="chg-detail" aria-label="Détail des changements">
      <div className="chg-detail-outils">
        <h3>Détail <em className="chiffres">{formaterNombre(lignes.length)}</em></h3>
        <Segmente taille="petit" libelle="Nature des changements" valeur={segment} onChange={(f) => filtrer(f, source)} options={options} />
      </div>
      <div className="chg-detail-outils">
        <div className="chg-recherche"><Champ type="recherche" libelle="Chercher un changement" libelleMasque icone="recherche" placeholder="N° unique ou nom" valeur={texte} onChange={setTexte} /></div>
        {filtre !== segment && <button type="button" className="chg-puce" onClick={() => filtrer("elements", source)}>{NATURE[filtre as NatureChangement].libelle}<Icone nom="fermer" taille={12} /></button>}
        {source !== null && <button type="button" className="chg-puce" onClick={() => filtrer(filtre, null)}>{nomSource(source)}<Icone nom="fermer" taille={12} /></button>}
      </div>
      <div className={`chg-table${plusieurs ? " sources" : ""}`} role="table" aria-label="Changements" aria-rowcount={lignes.length}>
        <div className="chg-ligne chg-entete" role="row">
          <span role="columnheader">Nature</span>
          <span role="columnheader" className="n">N°</span>
          <span role="columnheader">Nom</span>
          {plusieurs && <span role="columnheader">Sous-projet</span>}
          <span role="columnheader" className="n">Avant</span>
          <span role="columnheader" className="n">Après</span>
          <span role="columnheader" className="n">Écart</span>
        </div>
        <div ref={defilement} className="chg-defile" data-essai="detail">
          <div style={{ height: virtuel.getTotalSize(), position: "relative" }}>
            {virtuel.getVirtualItems().map((v) => {
              const l = lignes[v.index];
              const [avant, apres] = datesLigne(l);
              return (
                <div key={l.id} role="row" className={`chg-ligne${choisie === l.id ? " choisie" : ""}${l.element ? " element" : ""}`} style={{ transform: `translateY(${v.start}px)` }} onClick={() => setChoisie(choisie === l.id ? null : l.id)} data-essai="ligne-detail">
                  <span><Pastille ton={NATURE[l.nature].ton}>{NATURE[l.nature].libelle}</Pastille></span>
                  <span className="n chiffres">{l.numero}</span>
                  <span className="chg-nom" title={l.ancienNom ? `${l.ancienNom} → ${l.nom}` : l.nom}>
                    {l.genre === "jalon" && <span className="chg-losange" aria-label="Jalon" />}
                    {l.ancienNom ? <><s>{l.ancienNom}</s><Icone nom="suivant" taille={12} />{l.nom}</> : l.nom}
                  </span>
                  {plusieurs && <span className="chg-src">{nomSource(l.source)}</span>}
                  <span className="n chiffres chg-avant">{avant}</span>
                  <span className="n chiffres">{apres}</span>
                  <span className="n">{l.avant && l.apres && l.nature !== "renommee" ? <Ecart jours={l.ecart} /> : null}</span>
                </div>
              );
            })}
          </div>
          {lignes.length === 0 && <p className="chg-vide">{toutes.length === 0 ? "Aucun changement : les plannings reçus sont identiques aux précédents." : "Aucun changement ne répond à ce filtre."}</p>}
        </div>
      </div>
    </section>
  );
}

/** Aperçu de la page après validation, à la largeur de son cadre ; la phase ou le jalon de la ligne choisie y est entouré. */
function Apercu({ scene, selection, titre, comparaison }: { scene: Scene; selection: string[]; titre: string; comparaison: string | null | undefined }) {
  const cadre = useRef<HTMLDivElement>(null);
  const [largeur, setLargeur] = useState(0);
  useLayoutEffect(() => {
    const observateur = new ResizeObserver(([e]) => setLargeur(e.contentRect.width));
    observateur.observe(cadre.current!);
    return () => observateur.disconnect();
  }, []);
  return (
    <section className="chg-apercu" aria-label="Aperçu après validation">
      <header>
        <h3>Aperçu après validation</h3>
        <span className="chg-apercu-detail">{titre}{comparaison !== undefined && <> · {comparaison === null ? "aucune mise à jour de comparaison" : <>glissements par rapport à « {comparaison} »</>}</>}</span>
      </header>
      <div ref={cadre} className="chg-page" data-essai="apercu">
        {largeur > 0 && <SceneSvg scene={scene} echelle={largeur / scene.largeur} selection={selection} />}
      </div>
    </section>
  );
}

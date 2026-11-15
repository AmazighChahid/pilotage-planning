// Liste des éléments d'une source (phases, puis jalons repliables) ; l'élément choisi déplie ses tâches liées, son crayon ouvre l'édition : nom, libellé court, nature, valeurs d'un élément saisi, format, suppression ; création d'une phase ou d'un jalon par son nom, ou saisi avec ses valeurs (F54).
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useActions } from "../../etat";
import { ajouterJours, changerNature, debutJour, delier, renommerElement, saisirValeurs, supprimerElement } from "../../modele";
import type { DocumentMP, Element, ItemVue, TacheLue, ValeursSaisies } from "../../types";
import { Bascule, Bouton, BoutonIcone, Champ, ChampNombre, Icone, Infobulle, Segmente, transitionFerme } from "../../ui";
import { ChampDate } from "../format/controles";
import { ChoixNature, Teinte } from "./communs";
import { courtElement, nomElement, nouvelElement, numeroTache } from "./logique";

interface ProprietesPhases {
  doc: DocumentMP;
  source: string;
  /** Tâches du planning de la source à l'instantané affiché, par clé. */
  index: Map<string, TacheLue>;
  items: Map<string, ItemVue>;
  choisi: Element | null;
  choisir: (id: string | null) => void;
}

/** Couleur de la pastille d'un élément : celle de sa barre sur la page, sinon celle de sa nature. */
export function couleurElement(e: Element, item: ItemVue | undefined, doc: DocumentMP): string | null {
  return item?.style.couleur ?? doc.graphique.natures.find((n) => n.id === e.nature)?.couleur ?? null;
}

/** N° uniques liés, trois au plus, puis le nombre restant. */
function numeros(e: Element, index: Map<string, TacheLue>): string {
  const n = e.cles.map((c) => (index.has(c) ? numeroTache(index.get(c)!) : c));
  return n.length <= 3 ? n.join(", ") : `${n.slice(0, 3).join(", ")} +${n.length - 3}`;
}

export function Phases({ doc, source, index, items, choisi, choisir }: ProprietesPhases) {
  const actions = useActions();
  const [creation, setCreation] = useState<Element["genre"] | null>(null);
  const [nom, setNom] = useState("");
  // Valeurs de l'élément saisi en cours de création ; null = création d'une phase ou d'un jalon tiré de ses tâches.
  const [valeurs, setValeurs] = useState<ValeursSaisies | null>(null);
  const [jalonsOuverts, setJalonsOuverts] = useState(false);
  // Élément dont l'édition est ouverte par son crayon (ou à sa création) ; elle ne vaut que tant qu'il reste choisi.
  const [edite, setEdite] = useState<string | null>(null);
  const liste = useRef<HTMLDivElement>(null);
  // Ordre du planning : rang de la première tâche liée ; les éléments sans tâche à la fin, dans l'ordre de création.
  const rang = (e: Element) => Math.min(...e.cles.map((c) => index.get(c)?.rang ?? Infinity));
  const elements = doc.graphique.elements.filter((e) => e.source === source).sort((a, b) => rang(a) - rang(b));
  const phases = elements.filter((e) => e.genre === "tache");
  const jalons = elements.filter((e) => e.genre === "jalon");
  const jalonsVisibles = jalonsOuverts || choisi?.genre === "jalon";

  // L'élément choisi (ici ou sur la page) vient à l'écran dans la liste.
  // Un autre élément choisi, ou plus aucun : l'édition se referme.
  useEffect(() => {
    if (choisi) liste.current?.querySelector(`[data-element="${CSS.escape(choisi.id)}"]`)?.scrollIntoView({ block: "nearest" });
    if (choisi?.id !== edite) setEdite(null);
  }, [choisi?.id]);

  const fermerCreation = () => {
    setCreation(null);
    setNom("");
    setValeurs(null);
  };
  const creer = () => {
    const texte = nom.trim();
    if (!texte || !creation) return;
    let id = "";
    actions.modifier((d) => {
      // Un jalon saisi a une seule date : celle affichée, la fin.
      const r = nouvelElement(d, source, texte, creation, [], valeurs && creation === "jalon" ? { ...valeurs, debut: valeurs.fin } : (valeurs ?? undefined));
      id = r.id;
      return r.doc;
    });
    choisir(id);
    setEdite(id);
    fermerCreation();
  };
  // Saisie : début à la date de la mise à jour affichée, fin trente jours plus tard, rien de fait.
  const saisir = () => {
    const debut = debutJour(doc.instantanes.find((i) => i.id === doc.courant)?.date ?? Date.now());
    setCreation("tache");
    setValeurs({ debut, fin: ajouterJours(debut, 30), avancement: 0 });
  };

  const ligne = (e: Element) => {
    const item = items.get(e.id);
    const actif = choisi?.id === e.id;
    const enEdition = actif && edite === e.id;
    // Le bloc déplié, ou agrandi par l'édition, vient entier à l'écran.
    const montrer = () => liste.current?.querySelector(`[data-element="${CSS.escape(e.id)}"]`)?.closest(".aff-element-bloc")?.scrollIntoView({ block: "nearest" });
    return (
      <div key={e.id} className={`aff-element-bloc${actif ? " ouvert" : ""}`}>
        <div className="aff-element-ligne">
          <button type="button" className="aff-element" data-element={e.id} aria-expanded={actif} onClick={() => choisir(actif ? null : e.id)}>
            <motion.span className="aff-element-chevron" animate={{ rotate: actif ? 90 : 0 }} transition={transitionFerme}><Icone nom="chevronDroite" taille={14} /></motion.span>
            <Teinte couleur={couleurElement(e, item, doc)} jalon={e.genre === "jalon"} />
            <span className="aff-element-nom">{nomElement(e, index)}</span>
            {item?.masque && <Icone nom="oeilBarre" taille={14} />}
            {e.saisi ? <span className="aff-element-vide">{e.genre === "jalon" ? "saisi" : "saisie"}</span> : e.cles.length === 0 ? <span className="aff-element-vide">aucune tâche</span> : <span className="aff-element-n chiffres">n° {numeros(e, index)}</span>}
          </button>
          <BoutonIcone icone="modifier" libelle={e.genre === "jalon" ? "Modifier le jalon" : "Modifier la phase"} taille="petit" className="aff-crayon" actif={enEdition} onClick={() => { if (!actif) choisir(e.id); setEdite(enEdition ? null : e.id); }} data-essai="modifier-element" />
        </div>
        <AnimatePresence initial={false}>
          {actif && (
            <motion.div key="detail" className="aff-edition-cadre" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitionFerme} onAnimationComplete={montrer}>
              <AnimatePresence initial={false}>
                {enEdition && (
                  <motion.div key="edition" className="aff-edition-cadre" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitionFerme} onAnimationComplete={montrer}>
                    <Edition doc={doc} e={e} index={index} choisir={choisir} replier={() => setEdite(null)} />
                  </motion.div>
                )}
              </AnimatePresence>
              <Liees e={e} index={index} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <section className="aff-phases" aria-label="Phases et jalons du sous-projet">
      <div className="aff-section-tete">
        <h3>Phases <em className="chiffres">{phases.length}</em></h3>
        <Bouton taille="petit" variante="discret" icone="plus" onClick={() => { setCreation("tache"); setValeurs(null); }} data-essai="nouvelle-phase">Phase</Bouton>
        <Bouton taille="petit" variante="discret" icone="plus" onClick={() => { setCreation("jalon"); setValeurs(null); }} data-essai="nouveau-jalon">Jalon</Bouton>
        <Infobulle contenu="Phase ou jalon sans tâche : ses dates et son avancement se saisissent ici.">
          <Bouton taille="petit" variante="discret" icone="plus" onClick={saisir} data-essai="nouvelle-saisie">Saisie</Bouton>
        </Infobulle>
      </div>
      <div ref={liste} className="aff-liste">
        <AnimatePresence initial={false}>
          {creation && (
            <motion.div key="creation" className="aff-creation" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitionFerme}>
              {valeurs && <Segmente taille="petit" libelle="Phase ou jalon saisi" valeur={creation} onChange={setCreation} options={[{ valeur: "tache", libelle: "Phase saisie" }, { valeur: "jalon", libelle: "Jalon saisi" }]} />}
              <Champ libelle={creation === "jalon" ? "Nom du nouveau jalon" : "Nom de la nouvelle phase"} libelleMasque autoFocus valeur={nom} onChange={setNom} placeholder={creation === "jalon" ? "Nom du jalon, puis Entrée" : "Nom de la phase, puis Entrée"} onKeyDown={(ev) => { if (ev.key === "Enter") creer(); if (ev.key === "Escape") fermerCreation(); }} suffixe={<span className="aff-touche">Entrée</span>} />
              {valeurs && <ChampsValeurs genre={creation} valeurs={valeurs} onChange={setValeurs} />}
              <p className="aff-aide">{valeurs ? "La nature se propose d'après le nom ; elle se change ensuite, comme les valeurs." : "La nature se propose d'après le nom ; elle se change ensuite."}</p>
              {valeurs && (
                <div className="aff-creation-pied">
                  <Bouton taille="petit" variante="secondaire" onClick={fermerCreation}>Annuler</Bouton>
                  <Bouton taille="petit" variante="principal" icone="plus" disabled={!nom.trim()} onClick={creer} data-essai="creer-saisie">Créer</Bouton>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        {phases.map(ligne)}
        {phases.length === 0 && !creation && <p className="aff-aide aff-vide">Aucune phase : créez la première, ou faites-en une d'une tâche du tableau (« + Phase » sur sa ligne).</p>}
        {jalons.length > 0 && (
          <>
            <button type="button" className="aff-groupe" aria-expanded={jalonsVisibles} onClick={() => setJalonsOuverts(!jalonsVisibles)}>
              <motion.span animate={{ rotate: jalonsVisibles ? 90 : 0 }} transition={transitionFerme}><Icone nom="chevronDroite" taille={14} /></motion.span>
              Jalons <em className="chiffres">{jalons.length}</em>
            </button>
            {jalonsVisibles && jalons.map(ligne)}
          </>
        )}
      </div>
    </section>
  );
}

/** Tâches liées à l'élément choisi : N°, nom et bouton pour délier chacune ; un élément saisi n'en a pas (R-element-saisi). */
function Liees({ e, index }: { e: Element; index: Map<string, TacheLue> }) {
  const actions = useActions();
  if (e.saisi) return <p className="aff-aide aff-liees-vide">{`${e.genre === "jalon" ? "Jalon saisi" : "Phase saisie"} : aucune tâche ne s'y rattache ; ses valeurs se changent au crayon, pour la mise à jour affichée.`}</p>;
  if (e.cles.length === 0) return <p className="aff-aide aff-liees-vide">{`Aucune tâche : ${e.genre === "jalon" ? "le jalon" : "la phase"} ne se dessine pas. Rattachez ses tâches dans le tableau.`}</p>;
  return (
    <ul className="aff-liees" aria-label="Tâches rattachées" data-essai="taches-liees">
      {e.cles.map((c) => {
        const t = index.get(c);
        return (
          <li key={c} className="aff-liee">
            <b className="chiffres">{t ? numeroTache(t) : c}</b>
            <span title={t?.nom}>{t?.nom ?? "absente de cette mise à jour"}</span>
            <button type="button" aria-label={`Détacher la tâche ${t ? numeroTache(t) : c}`} onClick={() => actions.modifier((d) => delier(d, e.id, c))}><Icone nom="fermer" taille={12} /></button>
          </li>
        );
      })}
    </ul>
  );
}

/** Édition de l'élément choisi, ouverte par son crayon ; « Replier » la referme sans changer le choix. */
function Edition({ doc, e, index, choisir, replier }: { doc: DocumentMP; e: Element; index: Map<string, TacheLue>; choisir: (id: string | null) => void; replier: () => void }) {
  const actions = useActions();
  const nomTache = index.get(e.cles[0] ?? "")?.nom ?? "";
  // Valeurs d'un élément saisi à la mise à jour affichée (R-saisie-par-mise-a-jour).
  const affichee = doc.instantanes.find((i) => i.id === doc.courant);
  const valeurs = e.saisi ? affichee?.saisies?.[e.id] : undefined;
  return (
    <div className="aff-edition" data-essai="edition">
      <div className="aff-edition-noms">
        <Champ libelle="Nom" valeur={e.nom ?? ""} placeholder={nomTache || (e.genre === "jalon" ? "Nom du jalon" : "Nom de la phase")} onChange={(v) => actions.modifier((d) => renommerElement(d, e.id, v.trim() ? v : null), `nom:${e.id}`)} />
        <Champ libelle="Libellé court" valeur={e.court ?? ""} placeholder={courtElement({ ...e, court: null }, index)} onChange={(v) => actions.modifier((d) => renommerElement(d, e.id, e.nom, v.trim() ? v : null), `court:${e.id}`)} />
      </div>
      <div className="aff-edition-rang">
        <span className="aff-etiquette">Nature</span>
        <ChoixNature natures={doc.graphique.natures} valeur={e.nature} onChange={(n) => actions.modifier((d) => changerNature(d, e.id, n))} />
      </div>
      {valeurs && (
        <div className="aff-edition-rang">
          <span className="aff-etiquette">Valeurs de la mise à jour « {affichee?.libelle} »</span>
          <ChampsValeurs genre={e.genre} valeurs={valeurs} onChange={(v) => actions.modifier((d) => saisirValeurs(d, e.id, v), `valeurs:${e.id}`)} />
        </div>
      )}
      <div className="aff-edition-pied">
        <Bouton taille="petit" variante="secondaire" icone="reglages" onClick={() => actions.ouvrirPanneau("format")}>Format</Bouton>
        <Infobulle contenu={e.genre === "jalon" ? (e.auto ? "Né de la sélection automatique : supprimé, il ne revient pas à la mise à jour (rétablissement par les phases et jalons masqués)." : "Supprime le jalon, ses retouches et les objets qui le suivent.") : (e.auto ? "Née de la sélection automatique : supprimée, elle ne revient pas à la mise à jour (rétablissement par les phases et jalons masqués)." : "Supprime la phase, ses retouches et les objets qui la suivent.")}>
          <Bouton taille="petit" variante="danger" icone="supprimer" data-essai="supprimer" onClick={() => { choisir(null); actions.modifier((d) => supprimerElement(d, e.id)); }}>Supprimer</Bouton>
        </Infobulle>
        <BoutonIcone icone="chevronHaut" libelle="Replier" taille="petit" onClick={replier} data-essai="replier-edition" />
      </div>
    </div>
  );
}

/** Valeurs d'une phase ou d'un jalon saisi : début et fin, ou la date d'un jalon ; avancement, ou « Atteint » pour un jalon. */
function ChampsValeurs({ genre, valeurs, onChange }: { genre: Element["genre"]; valeurs: ValeursSaisies; onChange: (v: ValeursSaisies) => void }) {
  return (
    <div className="aff-valeurs" data-essai="valeurs">
      {genre === "jalon" ? <ChampDate libelle="Date" valeur={valeurs.fin} onChange={(d) => onChange({ ...valeurs, debut: d, fin: d })} /> : <><ChampDate libelle="Début" valeur={valeurs.debut} onChange={(d) => onChange({ ...valeurs, debut: d })} /><ChampDate libelle="Fin" valeur={valeurs.fin} onChange={(d) => onChange({ ...valeurs, fin: d })} /></>}
      {genre === "jalon" ? <Bascule libelle="Atteint" active={valeurs.avancement >= 100} onChange={(a) => onChange({ ...valeurs, avancement: a ? 100 : 0 })} /> : <ChampNombre libelle="Avancement" valeur={valeurs.avancement} min={0} max={100} unite="%" onChange={(n) => n !== null && onChange({ ...valeurs, avancement: n })} />}
    </div>
  );
}

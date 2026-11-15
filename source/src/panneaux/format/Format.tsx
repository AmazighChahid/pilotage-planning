// Format du ou des éléments choisis (F16, F41) : en tête nom, nature, dates, avancement, tâches liées, glissement ; puis chaque propriété avec sa provenance (R-provenance) et « rendre aux réglages » quand elle est retouchée.
import type { ReactNode } from "react";
import { useActions, useSession } from "../../etat";
import { changerNature, COULEURS, ecartJours, formater, indexer, planningDe, POLICE, rendreAuxReglages, renommerElement, retoucher, type ProprieteRetouche } from "../../modele";
import type { DocumentMP, ItemVue, PositionLibelle, Retouches, Style } from "../../types";
import { Bouton, BoutonIcone, Champ, ChampNombre, formaterNombre, Liste, Segmente, Tendance, Vide } from "../../ui";
import { ChoixNature } from "../affectation/communs";
import { numeroTache } from "../affectation/logique";
import { BasculePicto, Pictos, Propriete, Section, Teintes } from "./controles";
import { FORMES, GRAS, ITALIQUE, MOTIFS, SYMBOLES } from "./dessins";
import { commun, libelleOrigine, origineCommune, origineDe, valeurDe, type Commun, type ProprieteFormat, type Representation } from "./logique";

/** Polices proposées : celle de la page, puis des polices courantes de Windows. */
export const POLICES: { valeur: string; libelle: string }[] = [{ valeur: POLICE, libelle: "Aptos (police de la page)" }, ...["Arial", "Calibri", "Segoe UI", "Georgia", "Cambria", "Consolas"].map((p) => ({ valeur: p, libelle: p }))];
const POSITIONS: { valeur: PositionLibelle; libelle: string }[] = [
  { valeur: "auto", libelle: "Automatique" },
  { valeur: "dedans", libelle: "Dans la barre" },
  { valeur: "droite", libelle: "À droite" },
  { valeur: "gauche", libelle: "À gauche" },
  { valeur: "dessus", libelle: "Au-dessus" },
  { valeur: "dessous", libelle: "En dessous" },
  { valeur: "aucune", libelle: "Sans libellé" },
];

/** Couleurs proposées : la palette du graphique, les natures, puis l'encre et le blanc ; sans doublon. */
export function couleursDu(doc: DocumentMP): string[] {
  const toutes = [...doc.graphique.palette, ...doc.graphique.natures.map((n) => n.couleur), COULEURS.violetFonce, COULEURS.encre, "#FFFFFF"];
  return [...new Map(toutes.map((c) => [c.toUpperCase(), c])).values()];
}

export function Format() {
  const { doc, vue, selection } = useSession();
  const actions = useActions();
  const items = doc && vue && selection.genre === "element" ? vue.items.filter((i) => selection.ids.includes(i.id)) : [];
  if (!doc || items.length === 0) return (
    <aside className="fmt" aria-label="Format de la phase ou du jalon">
      <Tete titre="Format de la phase ou du jalon" fermer={() => actions.ouvrirPanneau(null)} />
      <Vide compact titre="Aucune phase ni aucun jalon choisi" texte="Choisissez une phase ou un jalon sur la page, ou dans le panneau de rattachement." />
    </aside>
  );
  return <FormatElements doc={doc} items={items} />;
}

/** En-tête d'un panneau de format : titre, sous-titre, fermeture. */
export function Tete({ titre, sousTitre, fermer }: { titre: string; sousTitre?: string; fermer: () => void }) {
  return (
    <header className="fmt-tete">
      <div className="fmt-titres">
        <h2>{titre}</h2>
        {sousTitre && <p>{sousTitre}</p>}
      </div>
      <BoutonIcone icone="fermer" libelle="Fermer le panneau" taille="petit" onClick={fermer} />
    </header>
  );
}

function FormatElements({ doc, items }: { doc: DocumentMP; items: ItemVue[] }) {
  const actions = useActions();
  const g = doc.graphique;
  const ids = items.map((i) => i.id);
  const seul = items.length === 1 ? items[0] : null;
  const elements = g.elements.filter((e) => ids.includes(e.id));
  const source = doc.sources.find((s) => s.id === items[0].source);
  const retouches = (id: string): Retouches | undefined => g.retouches[id];
  const jalons = items.some((i) => i.genre === "jalon" || (retouches(i.id)?.representation ?? "barre") !== "barre");
  const barres = items.some((i) => i.genre === "tache" && (retouches(i.id)?.representation ?? "barre") === "barre");

  // Toute écriture touche chaque élément choisi, en un seul pas d'annulation.
  const pourTous = (f: (d: DocumentMP, id: string) => DocumentMP, geste?: string) => actions.modifier((d) => ids.reduce(f, d), geste);
  const poser = (partiel: Partial<Style>, geste?: string) => pourTous((d, id) => retoucher(d, id, { style: partiel }), geste);
  const rendre = (p: ProprieteRetouche) => pourTous((d, id) => rendreAuxReglages(d, id, p));
  const info = <P extends ProprieteFormat>(p: P) => {
    const origines = items.map((i) => origineDe(i, p, retouches(i.id)));
    return { valeur: commun(items.map((i) => valeurDe(i, p, retouches(i.id)))), origine: libelleOrigine(origineCommune(origines), doc), retouche: origines.includes("retouche"), onRendre: () => rendre(p) };
  };
  // Rangée d'une propriété : provenance et retour aux réglages branchés.
  const rangee = (p: ProprieteFormat, libelle: string, controle: (valeur: Commun<never>) => ReactNode, essai?: string, large?: boolean) => {
    const i = info(p);
    return <Propriete key={p} libelle={libelle} origine={i.origine} retouche={i.retouche} onRendre={i.onRendre} essai={essai} large={large}>{controle(i.valeur as Commun<never>)}</Propriete>;
  };
  const couleurs = couleursDu(doc);
  const nombre = (v: Commun<never>): number | null => (v.mixte ? null : (v.valeur as number));
  const toutesRetouches = items.some((i) => g.retouches[i.id]);

  // En-tête : faits de l'élément, ou étendue de la sélection.
  const debut = Math.min(...items.map((i) => i.debut)), fin = Math.max(...items.map((i) => i.fin));
  const dates = seul?.genre === "jalon" ? formater(fin, "JJ/MM/AAAA") : `${formater(debut, "JJ/MM/AAAA")} → ${formater(fin, "JJ/MM/AAAA")}`;
  const index = seul ? indexer(planningDe(doc, seul.source)?.taches ?? []) : null;
  const nature = commun(elements.map((e) => e.nature));
  const glissement = seul?.precedent?.glissement ?? null;

  return (
    <aside className="fmt" aria-label="Format de la phase ou du jalon" data-essai="format">
      <Tete titre={seul ? seul.nom : `${items.length} phases et jalons`} sousTitre={seul ? `${source?.nom ?? ""} · ${seul.genre === "jalon" ? "jalon" : "phase"}` : "Les valeurs différentes s'affichent « mixte »"} fermer={() => actions.ouvrirPanneau(null)} />
      <div className="fmt-corps">
        <div className="fmt-faits">
          <span>{seul?.genre === "jalon" ? "Date" : "Dates"}</span><b className="chiffres">{dates}</b>
          <span>Avancement</span><b className="chiffres">{seul ? `${formaterNombre(seul.avancement)} %` : `${formaterNombre(items.reduce((s, i) => s + i.avancement, 0) / items.length)} % en moyenne`}</b>
          {seul && index && <><span>Tâches rattachées</span><b className="chiffres">{elements[0]?.cles.map((c) => (index.has(c) ? numeroTache(index.get(c)!) : c)).join(", ") || (elements[0]?.saisi ? "aucune : valeurs saisies au crayon du rattachement" : "aucune")}</b></>}
          {seul && <><span>Glissement</span><b>{glissement === null ? "—" : glissement === 0 ? "aucun" : <Tendance sens={glissement > 0 ? "plusTard" : "plusTot"} lecture={glissement > 0 ? "defavorable" : "favorable"} valeur={`${formaterNombre(glissement, { signe: true })} j`} forme="pastille" />}</b></>}
          {seul?.precedent && <><span>Fin précédente</span><b className="chiffres">{formater(seul.precedent.fin, "JJ/MM/AAAA")} ({formaterNombre(ecartJours(seul.precedent.fin, seul.fin), { signe: true })} j)</b></>}
        </div>
        {seul && elements[0] && <Champ libelle="Nom" valeur={elements[0].nom ?? ""} placeholder={seul.nom} onChange={(v) => actions.modifier((d) => renommerElement(d, seul.id, v.trim() ? v : null), `nom:${seul.id}`)} />}
        <div className="fmt-nature">
          <span className="fmt-etiquette">Nature{g.couleurPar === "nature" ? " · donne la couleur" : ""}{nature.mixte ? " · mixte" : ""}</span>
          <ChoixNature natures={g.natures} valeur={nature.mixte ? undefined : nature.valeur} onChange={(n) => pourTous((d, id) => changerNature(d, id, n))} />
        </div>

        {barres && (
          <Section titre="Barre">
            {rangee("couleur", "Couleur", (v) => <Teintes libelle="Couleur" couleurs={couleurs} valeur={v} onChange={(c) => c && poser({ couleur: c })} />, "couleur")}
            {rangee("couleurReste", "Reste à faire", (v) => <Teintes libelle="Teinte du reste à faire" couleurs={couleurs} valeur={v} sansCouleur="Automatique : couleur éclaircie" onChange={(c) => poser({ couleurReste: c })} />)}
            {rangee("bordure", "Bordure", (v) => <Teintes libelle="Bordure" couleurs={couleurs} valeur={v} sansCouleur="Sans bordure" onChange={(c) => poser({ bordure: c })} />)}
            {rangee("forme", "Forme", (v) => <Pictos libelle="Forme de la barre" options={FORMES} valeur={v} onChange={(f) => poser({ forme: f })} />)}
            {rangee("motif", "Motif", (v) => <Pictos libelle="Motif" options={MOTIFS} valeur={v} onChange={(m) => poser({ motif: m })} />)}
            {rangee("hauteur", "Hauteur", (v) => <ChampNombre libelle="Hauteur" libelleMasque valeur={nombre(v)} placeholder="mixte" min={4} max={48} unite="px" onChange={(n) => n !== null && poser({ hauteur: n }, "hauteur")} />)}
          </Section>
        )}
        {jalons && (
          <Section titre="Jalon">
            {rangee("couleur", "Couleur", (v) => <Teintes libelle="Couleur du jalon" couleurs={couleurs} valeur={v} onChange={(c) => c && poser({ couleur: c })} />, barres ? undefined : "couleur")}
            {rangee("symbole", "Symbole", (v) => <Pictos libelle="Symbole du jalon" options={SYMBOLES} valeur={v} onChange={(s) => poser({ symbole: s })} />)}
            {rangee("tailleSymbole", "Taille", (v) => <ChampNombre libelle="Taille du symbole" libelleMasque valeur={nombre(v)} placeholder="mixte" min={4} max={40} unite="px" onChange={(n) => n !== null && poser({ tailleSymbole: n }, "tailleSymbole")} />)}
          </Section>
        )}
        <Section titre="Libellé">
          {rangee("police", "Police", (v) => <Liste libelle="Police" libelleMasque valeur={v.mixte ? null : (v.valeur as string)} placeholder="mixte" options={avecCourante(POLICES, v)} onChange={(p) => poser({ police: p })} />)}
          {rangee("taille", "Taille", (v) => <ChampNombre libelle="Taille du texte" libelleMasque valeur={nombre(v)} placeholder="mixte" min={6} max={32} pas={0.5} decimales={1} unite="pt" onChange={(n) => n !== null && poser({ taille: n }, "taille")} />)}
          <StyleTexte info={info} poser={poser} />
          {rangee("couleurTexte", "Couleur", (v) => <Teintes libelle="Couleur du texte" couleurs={couleurs} valeur={v} onChange={(c) => c && poser({ couleurTexte: c })} />)}
          {rangee("libelle", "Position", (v) => <Liste libelle="Position du libellé" libelleMasque valeur={v.mixte ? null : (v.valeur as PositionLibelle)} placeholder="mixte" options={POSITIONS} onChange={(p) => poser({ libelle: p })} />)}
        </Section>
        <Section titre="Affichage">
          {rangee("opacite", "Opacité", (v) => <ChampNombre libelle="Opacité" libelleMasque valeur={v.mixte ? null : Math.round((v.valeur as number) * 100)} placeholder="mixte" min={0} max={100} pas={5} unite="%" onChange={(n) => n !== null && poser({ opacite: n / 100 }, "opacite")} />)}
          {rangee("representation", "Dessiner en", (v) => <Segmente taille="petit" libelle="Représentation" valeur={v.mixte ? ("" as Representation) : (v.valeur as Representation)} options={[{ valeur: "barre", libelle: "Barre" }, { valeur: "jalonDebut", libelle: "Jalon début" }, { valeur: "jalonFin", libelle: "Jalon fin" }]} onChange={(r) => pourTous((d, id) => retoucher(d, id, { representation: r }))} />, undefined, true)}
          {rangee("masque", "Masqué", (v) => <Interrupteur valeur={v as Commun<boolean>} onChange={(m) => pourTous((d, id) => retoucher(d, id, { masque: m }))} libelle="Masquer sur la page" />, "masque")}
          {rangee("majeur", "Jalon majeur", (v) => <Interrupteur valeur={v as Commun<boolean>} onChange={(m) => pourTous((d, id) => retoucher(d, id, { majeur: m }))} libelle="Sur la ligne des jalons majeurs" />)}
        </Section>
        <div className="fmt-pied">
          <Bouton taille="petit" variante="secondaire" icone="annuler" disabled={!toutesRetouches} onClick={() => pourTous((d, id) => rendreAuxReglages(d, id))} data-essai="tout-rendre">Tout rendre aux réglages</Bouton>
        </div>
      </div>
    </aside>
  );
}

/** Gras et italique sur une rangée. */
function StyleTexte({ info, poser }: { info: (p: "gras" | "italique") => { valeur: Commun<unknown>; origine: string; retouche: boolean; onRendre: () => void }; poser: (s: Partial<Style>) => void }) {
  const gras = info("gras"), italique = info("italique");
  const retouche = gras.retouche || italique.retouche;
  return (
    <Propriete libelle="Style" origine={gras.origine === italique.origine ? gras.origine : "Mixte"} retouche={retouche} onRendre={() => { if (gras.retouche) gras.onRendre(); if (italique.retouche) italique.onRendre(); }}>
      <div className="fmt-pictos">
        <BasculePicto libelle="Gras" dessin={GRAS} valeur={gras.valeur as Commun<boolean>} onChange={(v) => poser({ gras: v })} />
        <BasculePicto libelle="Italique" dessin={ITALIQUE} valeur={italique.valeur as Commun<boolean>} onChange={(v) => poser({ italique: v })} />
      </div>
    </Propriete>
  );
}

/** Interrupteur oui / non, mixte affiché. */
function Interrupteur({ valeur, onChange, libelle }: { valeur: Commun<boolean>; onChange: (v: boolean) => void; libelle: string }) {
  return <Segmente taille="petit" libelle={libelle} valeur={valeur.mixte ? "" : valeur.valeur ? "oui" : "non"} options={[{ valeur: "non", libelle: "Non" }, { valeur: "oui", libelle: "Oui" }]} onChange={(v) => onChange(v === "oui")} />;
}

/** Options d'une liste, plus la valeur courante si elle n'y figure pas (police saisie ailleurs). */
function avecCourante(options: { valeur: string; libelle: string }[], v: Commun<never>) {
  const courante = v.mixte ? null : (v.valeur as string);
  return courante && !options.some((o) => o.valeur === courante) ? [...options, { valeur: courante, libelle: courante }] : options;
}

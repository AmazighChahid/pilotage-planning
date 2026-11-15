// Format de l'objet choisi (F33) : texte, police, couleurs, contour, opacité ; rattachement à la page, à une période ou à un élément sans déplacer l'objet (R-ancre) ; instantané ; dupliquer, supprimer.
import { useActions, useSession } from "../../etat";
import { ajouterObjet, modifierObjet, supprimerObjet } from "../../modele";
import type { Ancre, DocumentMP, Objet, Scene, Vue } from "../../types";
import { Bouton, Champ, ChampNombre, Liste, ListeRecherche, Segmente, useDire, Vide, type OptionListe } from "../../ui";
import { BasculePicto, ChampDate, Pictos, Propriete, Section, Teintes } from "./controles";
import { ALIGNEMENTS, GRAS, ITALIQUE, TIRETS } from "./dessins";
import { couleursDu, POLICES, Tete } from "./Format";
import { phraseRattachement, rattacher, type CibleRattachement } from "./logique";

const NOMS: Record<Objet["type"], string> = { texte: "Texte", rect: "Rectangle", ellipse: "Ellipse", ligne: "Trait", fleche: "Flèche", bande: "Période", image: "Image", encadre: "Encadré" };
const fixe = <T,>(valeur: T) => ({ mixte: false as const, valeur });

export function FormatObjet() {
  const { doc, vue, scene, selection } = useSession();
  const actions = useActions();
  const o = doc && selection.genre === "objet" ? doc.graphique.objets.find((x) => x.id === selection.ids[0]) : undefined;
  if (!doc || !vue || !scene || !o) return (
    <aside className="fmt" aria-label="Format de l'objet">
      <Tete titre="Format de l'objet" fermer={() => actions.ouvrirPanneau(null)} />
      <Vide compact titre="Aucun objet choisi" texte="Choisissez un texte, une forme ou une période sur la page." />
    </aside>
  );
  return <FormatUnObjet doc={doc} vue={vue} scene={scene} o={o} autres={selection.ids.length - 1} />;
}

function FormatUnObjet({ doc, vue, scene, o, autres }: { doc: DocumentMP; vue: Vue; scene: Scene; o: Objet; autres: number }) {
  const actions = useActions();
  const dire = useDire();
  // Toute écriture part de l'objet tel qu'il est dans le document au moment du geste.
  const changer = (f: (x: Objet) => Partial<Omit<Objet, "id">>, geste?: string) => actions.modifier((d) => modifierObjet(d, o.id, f(d.graphique.objets.find((x) => x.id === o.id)!)), geste);
  const texte = (s: Partial<Objet["styleTexte"]>, geste?: string) => changer((x) => ({ styleTexte: { ...x.styleTexte, ...s } }), geste);
  const couleurs = couleursDu(doc);
  const s = o.styleTexte;
  const ecrit = o.type !== "ligne" && o.type !== "fleche" && o.type !== "image";
  const bande = o.type === "bande";
  const trait = o.type === "ligne" || o.type === "fleche";

  // Éléments dessinés, par source : ceux qui peuvent porter l'objet.
  const sources = new Map(doc.sources.map((x) => [x.id, x.nom]));
  const porteurs: OptionListe<string>[] = vue.items.filter((i) => scene.geo.items[i.id]).map((i) => ({ valeur: i.id, libelle: i.nom, detail: sources.get(i.source) ?? i.source }));
  const choixRattachement: OptionListe<string>[] = [{ valeur: "page", libelle: "La page (position fixe)", icone: "epingle" }, { valeur: "periode", libelle: "Une période (deux dates)", icone: "calendrier" }, ...porteurs];
  const nomPorteur = (id: string) => vue.items.find((i) => i.id === id && scene.geo.items[id])?.nom ?? null;
  const rattacherA = (v: string) => {
    const cible: CibleRattachement = v === "page" || v === "periode" ? { type: v } : { type: "element", element: v };
    const ancre = rattacher(o, cible, scene);
    if (!ancre) return dire(`Rattachement impossible : l'objet « ${o.texte || NOMS[o.type]} » ou la phase ou le jalon choisi n'est pas dessiné sur la page.`, { ton: "erreur" });
    changer(() => ({ ancre }));
  };
  const dupliquer = () => {
    // La copie se pose 12 px plus bas, à droite pour une position fixe ; elle devient l'objet choisi.
    const a = o.ancre;
    const decale: Ancre = a.type === "page" ? { ...a, x: a.x + 12, y: a.y + 12 } : a.type === "element" ? { ...a, dy: a.dy + 12 } : { ...a, y: a.y + 12 };
    let id = "";
    actions.modifier((d) => {
      const { id: _, ...copie } = o;
      const suite = ajouterObjet(d, { ...copie, ancre: decale });
      id = suite.graphique.objets[suite.graphique.objets.length - 1].id;
      return suite;
    });
    actions.choisir({ genre: "objet", ids: [id] });
  };

  return (
    <aside className="fmt" aria-label="Format de l'objet" data-essai="format-objet">
      <Tete titre={NOMS[o.type]} sousTitre={autres > 0 ? `et ${autres} autre${autres > 1 ? "s" : ""} objet${autres > 1 ? "s" : ""} choisi${autres > 1 ? "s" : ""} : seul le premier se règle ici` : o.texte || undefined} fermer={() => actions.ouvrirPanneau(null)} />
      <div className="fmt-corps">
        {ecrit && (
          <Section titre="Texte">
            <Champ libelle="Texte" libelleMasque multiligne={o.type === "texte" || o.type === "encadre"} valeur={o.texte} placeholder="Texte de l'objet" onChange={(v) => changer(() => ({ texte: v }), `texte:${o.id}`)} />
            <Propriete libelle="Police" essai="police">
              <Liste libelle="Police" libelleMasque valeur={s.police} options={POLICES.some((p) => p.valeur === s.police) ? POLICES : [...POLICES, { valeur: s.police, libelle: s.police }]} onChange={(p) => texte({ police: p })} />
            </Propriete>
            <Propriete libelle="Taille">
              <ChampNombre libelle="Taille du texte" libelleMasque valeur={s.taille} min={6} max={48} pas={0.5} decimales={1} unite="pt" onChange={(n) => n !== null && texte({ taille: n }, `taille:${o.id}`)} />
            </Propriete>
            <Propriete libelle="Style">
              <div className="fmt-pictos">
                <BasculePicto libelle="Gras" dessin={GRAS} valeur={fixe(s.gras)} onChange={(v) => texte({ gras: v })} />
                <BasculePicto libelle="Italique" dessin={ITALIQUE} valeur={fixe(s.italique)} onChange={(v) => texte({ italique: v })} />
              </div>
            </Propriete>
            <Propriete libelle="Alignement">
              <Pictos libelle="Alignement" options={ALIGNEMENTS} valeur={fixe(s.alignement)} onChange={(a) => texte({ alignement: a })} />
            </Propriete>
            <Propriete libelle="Couleur">
              <Teintes libelle="Couleur du texte" couleurs={couleurs} valeur={fixe(s.couleur)} onChange={(c) => c && texte({ couleur: c })} />
            </Propriete>
          </Section>
        )}
        <Section titre={bande ? "Période" : "Forme"}>
          {!trait && (
            <Propriete libelle={bande ? "Couleur" : "Remplissage"}>
              <Teintes libelle="Remplissage" couleurs={couleurs} valeur={fixe(o.fond)} sansCouleur={bande ? undefined : "Sans remplissage"} onChange={(c) => changer(() => ({ fond: c }))} />
            </Propriete>
          )}
          {!bande && (
            <>
              <Propriete libelle={trait ? "Couleur" : "Contour"}>
                <Teintes libelle="Contour" couleurs={couleurs} valeur={fixe(o.contour)} sansCouleur={trait ? undefined : "Sans contour"} onChange={(c) => changer(() => ({ contour: c }))} />
              </Propriete>
              <Propriete libelle="Épaisseur">
                <div className="fmt-ligne">
                  <ChampNombre libelle="Épaisseur du trait" libelleMasque valeur={o.epaisseur} min={0.5} max={8} pas={0.5} decimales={1} unite="px" onChange={(n) => n !== null && changer(() => ({ epaisseur: n }), `epaisseur:${o.id}`)} />
                  <BasculePicto libelle="Tirets" dessin={TIRETS} valeur={fixe(o.tirets)} onChange={(v) => changer(() => ({ tirets: v }))} />
                </div>
              </Propriete>
            </>
          )}
          <Propriete libelle="Opacité">
            <ChampNombre libelle="Opacité" libelleMasque valeur={Math.round(o.opacite * 100)} min={0} max={100} pas={5} unite="%" onChange={(n) => n !== null && changer(() => ({ opacite: n / 100 }), `opacite:${o.id}`)} />
          </Propriete>
        </Section>
        <Section titre="Rattachement">
          {!bande && (
            <ListeRecherche libelle="Rattacher à" libelleMasque valeur={o.ancre.type === "element" ? o.ancre.element : o.ancre.type} options={choixRattachement} placeholder="Page, période, phase ou jalon" vide="Aucune phase ni aucun jalon" onChange={rattacherA} />
          )}
          {o.ancre.type === "periode" && (
            <div className="fmt-dates">
              <ChampDate libelle="Du" valeur={o.ancre.debut} onChange={(t) => changer((x) => (x.ancre.type === "periode" ? { ancre: { ...x.ancre, debut: t } } : {}))} />
              <ChampDate libelle="Au" valeur={o.ancre.fin} onChange={(t) => changer((x) => (x.ancre.type === "periode" ? { ancre: { ...x.ancre, fin: t } } : {}))} />
            </div>
          )}
          <Segmente taille="petit" libelle="Mises à jour où figure l'objet" valeur={o.instantane === null ? "tous" : "celui"} options={[{ valeur: "tous", libelle: "Toutes les mises à jour" }, { valeur: "celui", libelle: "Cette mise à jour" }]} onChange={(v) => changer(() => ({ instantane: v === "tous" ? null : doc.courant }))} />
          <p className="fmt-phrase" data-essai="phrase-rattachement">{phraseRattachement(o, doc, nomPorteur)}</p>
        </Section>
        <div className="fmt-pied">
          <Bouton taille="petit" variante="secondaire" icone="copier" onClick={dupliquer} data-essai="dupliquer">Dupliquer</Bouton>
          <Bouton taille="petit" variante="danger" icone="supprimer" onClick={() => { actions.choisir({ genre: null, ids: [] }); actions.modifier((d) => supprimerObjet(d, o.id)); }} data-essai="supprimer-objet">Supprimer</Bouton>
        </div>
      </div>
    </aside>
  );
}

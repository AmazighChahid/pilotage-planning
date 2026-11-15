// Onglet Couleurs (F28, R-nature) : couleur par nature, par champ ou aucune ; natures (nom, couleur, ordre, ajout, retrait, nombre d'éléments) ; palette ordonnée ; palettes proposées.
import { Reorder, useDragControls } from "motion/react";
import { useRef } from "react";
import { ajouterNature, modifierGraphique, modifierNature, supprimerNature } from "../../modele";
import type { Nature } from "../../types";
import { Bouton, BoutonIcone, Champ, Icone, ListeRecherche, Segmente, transitionFerme } from "../../ui";
import { Bande, ChoixCouleur, Note, optionsChamps, Rang, Section, useChamps, useGraphique } from "./controles";
import { PALETTES } from "./palettes";

type Mode = "nature" | "champ" | "aucune";

export function OngletCouleurs() {
  const { doc, regler, modifier } = useGraphique();
  const champs = useChamps();
  // Chaque glisser est un geste distinct : un pas d'annulation par glisser.
  const glisser = useRef(0);
  const g = doc!.graphique;
  const mode: Mode = g.couleurPar === "nature" ? "nature" : g.couleurPar === null ? "aucune" : "champ";
  const changerMode = (m: Mode) => regler((x) => ({ couleurPar: m === "nature" ? "nature" : m === "aucune" ? null : x.couleurPar !== null && x.couleurPar !== "nature" ? x.couleurPar : "ancetre1" }));
  // En couleur par nature, une palette proposée recolore aussi les natures, dans l'ordre.
  const appliquerPalette = (couleurs: string[]) => regler((x) => ({ palette: [...couleurs], ...(x.couleurPar === "nature" ? { natures: x.natures.map((n, i) => ({ ...n, couleur: couleurs[i % couleurs.length] })) } : {}) }));
  const paletteCourante = g.palette.join("|").toUpperCase();
  // Clé stable de chaque couleur de la palette pendant un glisser : la couleur et son rang parmi ses doubles.
  const cles = g.palette.map((c, i) => `${c}~${g.palette.slice(0, i).filter((x) => x === c).length}`);
  const ajouterCouleur = () => regler((x) => ({ palette: [...x.palette, PALETTES.flatMap((p) => p.couleurs).find((c) => !x.palette.includes(c)) ?? "#8A8794"] }));
  return (
    <>
      <Section titre="Couleur des barres">
        <Rang libelle="Couleur par" essai="couleurs-par">
          <Segmente libelle="Couleur des barres par" taille="petit" valeur={mode} onChange={changerMode} options={[{ valeur: "nature", libelle: "Nature" }, { valeur: "champ", libelle: "Champ" }, { valeur: "aucune", libelle: "Aucune" }]} />
        </Rang>
        {mode === "champ" && (
          <Rang libelle="Champ" essai="couleurs-champ">
            <ListeRecherche libelle="Champ qui colore les barres" libelleMasque valeur={g.couleurPar} options={optionsChamps(champs)} onChange={(couleurPar) => regler(() => ({ couleurPar }))} />
          </Rang>
        )}
        <Note>{mode === "nature" ? "Chaque barre prend la couleur de sa nature ; la légende liste les natures utilisées." : mode === "champ" ? "Chaque valeur du champ reçoit la couleur suivante de la palette." : "Toutes les barres prennent la couleur du style par défaut (onglet Barres)."}</Note>
      </Section>
      <Section titre="Natures" action={<Bouton taille="petit" variante="discret" icone="plus" data-essai="ajouter-nature" onClick={() => modifier((d) => ajouterNature(d, { nom: "Nouvelle nature", couleur: d.graphique.palette[d.graphique.natures.length % Math.max(1, d.graphique.palette.length)] ?? "#8A8794" }))}>Nature</Bouton>}>
        <Reorder.Group axis="y" as="div" values={g.natures.map((n) => n.id)} onReorder={(ids) => modifier((d) => modifierGraphique(d, { natures: ids.map((id) => d.graphique.natures.find((n) => n.id === id)!) }), `natures:ordre:${glisser.current}`)} className="pp-natures">
          {g.natures.map((n) => (
            <LigneNature key={n.id} nature={n} nombre={g.elements.filter((e) => e.nature === n.id).length} palette={g.palette} onGlisser={() => { glisser.current += 1; }} />
          ))}
        </Reorder.Group>
        {g.natures.length === 0 && <Note>Aucune nature : les phases restent sans nature.</Note>}
      </Section>
      <Section titre="Palette">
        <div className="pp-palette" data-essai="palette">
          <Reorder.Group axis="x" as="div" values={cles} onReorder={(ordre) => regler(() => ({ palette: ordre.map((c) => c.split("~")[0]) }),`palette:ordre:${glisser.current}`)} className="pp-palette-liste">
            {g.palette.map((c, i) => (
              <Reorder.Item key={cles[i]} value={cles[i]} as="div" className="pp-palette-case" onDragStart={() => { glisser.current += 1; }} transition={transitionFerme}>
                <ChoixCouleur libelle={`Couleur ${i + 1} de la palette`} compact valeur={c} onChange={(nouvelle) => nouvelle && regler((x) => ({ palette: x.palette.map((p, k) => (k === i ? nouvelle : p)) }))} onRetirer={g.palette.length > 1 ? () => regler((x) => ({ palette: x.palette.filter((_, k) => k !== i) })) : undefined} />
              </Reorder.Item>
            ))}
          </Reorder.Group>
          <BoutonIcone icone="plus" libelle="Ajouter une couleur" taille="petit" variante="secondaire" disabled={g.palette.length >= 12} onClick={ajouterCouleur} />
        </div>
        <Note>Glisser une couleur pour changer l'ordre ; un clic la change ou la retire.</Note>
      </Section>
      <Section titre="Palettes proposées">
        <div className="pp-palettes" data-essai="palettes">
          {PALETTES.map((p) => (
            <button key={p.nom} type="button" className="pp-proposee" aria-pressed={p.couleurs.join("|").toUpperCase() === paletteCourante} onClick={() => appliquerPalette(p.couleurs)}>
              <span>{p.nom}</span>
              <Bande couleurs={p.couleurs} />
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}

/** Une nature : poignée, couleur, nom, nombre d'éléments qui la portent, retrait. */
function LigneNature({ nature: n, nombre, palette, onGlisser }: { nature: Nature; nombre: number; palette: string[]; onGlisser: () => void }) {
  const { modifier } = useGraphique();
  const poignee = useDragControls();
  return (
    <Reorder.Item value={n.id} as="div" dragListener={false} dragControls={poignee} onDragStart={onGlisser} className="pp-nature" data-essai={`nature-${n.id}`} transition={transitionFerme}>
      <span className="rg-poignee" aria-hidden="true" onPointerDown={(e) => poignee.start(e)}><Icone nom="poignee" taille={14} /></span>
      <ChoixCouleur libelle={`Couleur de « ${n.nom} »`} compact valeur={n.couleur} nuancier={palette} onChange={(couleur) => couleur && modifier((d) => modifierNature(d, n.id, { couleur }))} />
      <Champ libelle={`Nom de la nature ${n.nom}`} libelleMasque valeur={n.nom} onChange={(nom) => modifier((d) => modifierNature(d, n.id, { nom }), `nature:${n.id}:nom`)} />
      <span className="pp-compte chiffres" title={`${nombre} phase${nombre > 1 ? "s" : ""} ou jalon${nombre > 1 ? "s" : ""}`}>{nombre}</span>
      <BoutonIcone icone="fermer" libelle={`Retirer la nature ${n.nom}${nombre ? ` (${nombre} phase${nombre > 1 ? "s" : ""} ou jalon${nombre > 1 ? "s" : ""} sans nature ensuite)` : ""}`} taille="petit" onClick={() => modifier((d) => supprimerNature(d, n.id))} />
    </Reorder.Item>
  );
}

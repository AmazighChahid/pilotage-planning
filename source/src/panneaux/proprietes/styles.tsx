// Onglets Barres et Jalons (F24, F25, F26) : style par défaut des barres et des jalons, chaque propriété avec son aperçu ; jalons majeurs, jalons sur les lignes, dates des jalons.
import type { Graphique, Style } from "../../types";
import { Bascule } from "../../ui";
import { ApercuBarre, ApercuSymbole, Rang, Section, useGraphique } from "./controles";
import { ControleStyle, NOMS_STYLE, PLEINES } from "./style";

/** Rangées des propriétés données, chacune avec son contrôle. */
function Rangees({ cles, style, quoi }: { cles: (keyof Style)[]; style: Style; quoi: "barre" | "jalon" }) {
  const { doc, regler } = useGraphique();
  const changer = (correctif: Partial<Style>, geste?: string) => regler((x) => (quoi === "barre" ? { barre: { ...x.barre, ...correctif } } : { jalon: { ...x.jalon, ...correctif } }), geste && `${quoi}:${geste}`);
  return cles.map((cle) => (
    <Rang key={cle} libelle={NOMS_STYLE[cle]} pleine={PLEINES.includes(cle)} essai={`${quoi}-${cle}`}>
      <ControleStyle cle={cle} style={style} nuancier={doc!.graphique.palette} onChange={changer} />
    </Rang>
  ));
}

/** Aperçu du style réglé, en tête de l'onglet. */
function Temoin({ g, quoi }: { g: Graphique; quoi: "barre" | "jalon" }) {
  const s = quoi === "barre" ? g.barre : g.jalon;
  return (
    <div className="pp-temoin" aria-hidden="true" style={{ background: g.page.fond }}>
      {quoi === "barre" ? <ApercuBarre forme={s.forme} motif={s.motif} couleur={s.couleur} bordure={s.bordure} largeur={120} hauteur={Math.max(8, Math.min(28, s.hauteur))} /> : <ApercuSymbole symbole={s.symbole} couleur={s.couleur} taille={Math.max(12, Math.min(30, s.tailleSymbole * 1.6))} />}
      <span style={{ fontFamily: s.police, fontWeight: s.gras ? 700 : 400, fontStyle: s.italique ? "italic" : "normal", color: s.couleurTexte, opacity: s.opacite }}>{quoi === "barre" ? "Phase d'études" : "Bon pour exécution"}</span>
    </div>
  );
}

export function OngletBarres() {
  const { doc } = useGraphique();
  const g = doc!.graphique;
  return (
    <>
      <Temoin g={g} quoi="barre" />
      <Section titre="Barre">
        <Rangees quoi="barre" style={g.barre} cles={["couleur", "couleurReste", "bordure", "forme", "motif", "hauteur", "opacite"]} />
      </Section>
      <Section titre="Libellé">
        <Rangees quoi="barre" style={g.barre} cles={["libelle", "police", "taille", "gras", "italique", "couleurTexte"]} />
      </Section>
    </>
  );
}

export function OngletJalons() {
  const { doc, regler } = useGraphique();
  const g = doc!.graphique;
  const afficher = (correctif: Partial<Graphique["afficher"]>) => regler((x) => ({ afficher: { ...x.afficher, ...correctif } }));
  return (
    <>
      <Temoin g={g} quoi="jalon" />
      <Section titre="Symbole">
        <Rangees quoi="jalon" style={g.jalon} cles={["symbole", "tailleSymbole", "couleur", "bordure"]} />
      </Section>
      <Section titre="Libellé">
        <Rangees quoi="jalon" style={g.jalon} cles={["libelle", "police", "taille", "gras", "couleurTexte"]} />
      </Section>
      <Section titre="Placement">
        <div className="pp-bascules" data-essai="jalons-placement">
          <Bascule libelle="Jalons majeurs" aide="Sur une ligne dédiée, sous l'axe" active={g.afficher.jalonsMajeurs} onChange={(jalonsMajeurs) => afficher({ jalonsMajeurs })} />
          <Bascule libelle="Sur les lignes des phases" aide="En frise, le jalon rejoint la phase qui couvre sa tâche" active={g.afficher.jalonsSurLignes} onChange={(jalonsSurLignes) => afficher({ jalonsSurLignes })} />
          <Bascule libelle="Dates des jalons" active={g.afficher.datesJalons} onChange={(datesJalons) => afficher({ datesJalons })} />
        </div>
      </Section>
    </>
  );
}

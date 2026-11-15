// Onglets Affichage (F15, F23, F27, F32), Légende (F35) et Filtre (F31) : ce qui se dessine, instantané de comparaison ; légende et ses entrées ; filtre d'affichage et nombre d'éléments masqués.
import { useMemo } from "react";
import { useSession } from "../../etat";
import { formater, masquerEntreeLegende, modifierLegende, nommerEntreeLegende, repond } from "../../modele";
import { calculerVue } from "../../moteur";
import type { DocumentMP, Graphique } from "../../types";
import { Bascule, BoutonIcone, Champ, Liste, Segmente } from "../../ui";
import { ConstructeurFiltre } from "../regles/ConstructeurFiltre";
import { ApercuBarre, ApercuSymbole, Note, Rang, Section, useChamps, useGraphique } from "./controles";

// Valeur de la liste qui veut dire « l'instantané précédent ».
const PRECEDENT = "∅";
type Afficher = Graphique["afficher"];
const SUR_BARRES: [keyof Afficher, string, string?][] = [["avancement", "Avancement", "Part réalisée foncée, reste éclairci"], ["pourcentage", "Pourcentage"], ["reference", "Référence", "Barre fine de la planification initiale"], ["echeance", "Échéance"], ["critique", "Chemin critique", "Lu dans le planning"]];
const SUR_PAGE: [keyof Afficher, string, string?][] = [["liens", "Liens", "Prédécesseurs et liens tracés"], ["dateEtat", "Date d'état", "Trait vertical à la date de la mise à jour"], ["glissements", "Glissements", "Ancienne position et écart en jours"]];

export function OngletAffichage() {
  const { doc, regler } = useGraphique();
  const g = doc!.graphique;
  const afficher = (correctif: Partial<Afficher>) => regler((x) => ({ afficher: { ...x.afficher, ...correctif } }));
  const bascules = (liste: [keyof Afficher, string, string?][]) => liste.map(([cle, libelle, aide]) => (
    <div key={cle} data-essai={`affichage-${cle}`}>
      <Bascule libelle={libelle} aide={aide} active={g.afficher[cle] === true} onChange={(v) => afficher(Object.fromEntries([[cle, v]]) as Partial<Afficher>)} />
    </div>
  ));
  return (
    <>
      <Section titre="Sur les barres">
        <div className="pp-bascules">{bascules(SUR_BARRES)}</div>
        <Rang libelle="Dates" essai="affichage-dates">
          <Segmente libelle="Dates des barres" taille="petit" valeur={g.afficher.dates} options={[{ valeur: "aucune", libelle: "Aucune" }, { valeur: "fin", libelle: "Fin" }, { valeur: "debutFin", libelle: "Début et fin" }]} onChange={(dates) => afficher({ dates })} />
        </Rang>
      </Section>
      <Section titre="Sur la page">
        <div className="pp-bascules">{bascules(SUR_PAGE)}</div>
        <Rang libelle="Comparer à" essai="affichage-comparer">
          <Liste libelle="Mise à jour de comparaison" libelleMasque valeur={g.comparerA ?? PRECEDENT} options={[{ valeur: PRECEDENT, libelle: "La mise à jour précédente" }, ...doc!.instantanes.filter((i) => i.id !== doc!.courant).map((i) => ({ valeur: i.id, libelle: i.libelle, detail: formater(i.date, "JJ/MM/AAAA") }))]} onChange={(v) => regler(() => ({ comparerA: v === PRECEDENT ? null : v }))} />
        </Rang>
        {doc!.instantanes.length < 2 && <Note>Une seule mise à jour : les glissements paraîtront à la suivante.</Note>}
      </Section>
    </>
  );
}

/** Entrées de légende de la page avant masquage et textes saisis : les masquées s'y retrouvent, chacune avec son texte calculé. */
function entreesCompletes(doc: DocumentMP) {
  return calculerVue({ ...doc, graphique: { ...doc.graphique, legende: { ...doc.graphique.legende, textes: {}, masquees: [] } } }).legende;
}

export function OngletLegende() {
  const { doc, regler, modifier } = useGraphique();
  const g = doc!.graphique;
  const entrees = useMemo(() => entreesCompletes(doc!), [doc]);
  return (
    <>
      <Section titre="Légende" action={<div data-essai="legende-afficher"><Bascule libelle="Affichée" active={g.afficher.legende} onChange={(legende) => regler((x) => ({ afficher: { ...x.afficher, legende } }))} /></div>}>
        <Rang libelle="Position" essai="legende-position">
          <Segmente libelle="Position de la légende" taille="petit" valeur={g.legende.position} options={[{ valeur: "bas", libelle: "Bas" }, { valeur: "haut", libelle: "Haut" }, { valeur: "droite", libelle: "Droite" }]} onChange={(position) => modifier((d) => modifierLegende(d, { position }))} />
        </Rang>
        <Rang libelle="Titre" essai="legende-titre">
          <Champ libelle="Titre de la légende" libelleMasque valeur={g.legende.titre} placeholder="Sans titre" onChange={(titre) => modifier((d) => modifierLegende(d, { titre }), "legende:titre")} />
        </Rang>
      </Section>
      <Section titre={`Entrées (${entrees.length})`}>
        {entrees.length === 0 && <Note>Aucune entrée : natures, couleurs de palette, règles et symboles utilisés y paraîtront.</Note>}
        <div className="pp-entrees">
          {entrees.map((e) => {
            const masquee = g.legende.masquees.includes(e.cle);
            return (
              <div key={e.cle} className={`pp-entree${masquee ? " masquee" : ""}`} data-essai={`entree-${e.cle}`}>
                <span className="pp-entree-apercu" style={{ background: g.page.fond }}>{e.genre === "jalon" && e.symbole ? <ApercuSymbole symbole={e.symbole} couleur={e.couleur} /> : <ApercuBarre forme={g.barre.forme} couleur={e.couleur} largeur={26} hauteur={11} />}</span>
                <Champ libelle={`Texte de l'entrée ${e.texte}`} libelleMasque valeur={g.legende.textes[e.cle] ?? ""} placeholder={e.texte} onChange={(texte) => modifier((d) => nommerEntreeLegende(d, e.cle, texte === "" ? null : texte), `legende:${e.cle}`)} />
                <BoutonIcone icone={masquee ? "oeilBarre" : "oeil"} libelle={masquee ? "Montrer l'entrée" : "Masquer l'entrée"} taille="petit" actif={!masquee} onClick={() => modifier((d) => masquerEntreeLegende(d, e.cle, !masquee))} />
              </div>
            );
          })}
        </div>
        {entrees.length > 0 && <Note>Un texte vide reprend le texte calculé, en grisé.</Note>}
      </Section>
    </>
  );
}

export function OngletFiltre() {
  const { doc, regler } = useGraphique();
  const { vue } = useSession();
  const champs = useChamps();
  const g = doc!.graphique;
  const items = vue?.items ?? [];
  const masques = g.filtre ? items.filter((i) => !repond(g.filtre!, i.champs, vue!.dateEtat)).length : 0;
  return (
    <Section titre="Filtre d'affichage" action={<div data-essai="filtre-actif"><Bascule libelle="Actif" active={g.filtre !== null} onChange={(actif) => regler(() => ({ filtre: actif ? { tous: true, conditions: [] } : null }))} /></div>}>
      <Note>Le filtre masque sur la page les phases et jalons qui ne répondent pas à ses conditions, sans les retirer du document.</Note>
      {g.filtre && (
        <>
          <ConstructeurFiltre filtre={g.filtre} champs={champs} fiches={items.map((i) => i.champs)} vide="Aucune condition : toutes les phases et tous les jalons restent affichés." onChange={(filtre, geste) => regler(() => ({ filtre }), geste && `filtre:${geste}`)} />
          <p className="pp-bilan" data-essai="filtre-masques"><strong className="chiffres">{masques}</strong> phase{masques > 1 ? "s" : ""} ou jalon{masques > 1 ? "s" : ""} masqué{masques > 1 ? "s" : ""} sur {items.length}</p>
        </>
      )}
    </Section>
  );
}

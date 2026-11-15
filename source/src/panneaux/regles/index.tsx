// Panneau des règles de mise en forme conditionnelle (F30) : liste ordonnée qu'on glisse (la dernière qui s'applique gagne), activer, dupliquer, supprimer, ajouter ; éditeur d'une règle avec le nombre d'éléments touchés en direct.
import { AnimatePresence, motion, Reorder, useDragControls } from "motion/react";
import { useRef, useState } from "react";
import { useActions, useSession } from "../../etat";
import { ajouterRegle, deplacerRegle, modifierGraphique, modifierRegle, nouvelId, regleVide, repond, supprimerRegle } from "../../modele";
import type { Regle, Style, Vue } from "../../types";
import { apparition, Bascule, Bouton, BoutonIcone, Champ, Compteur, Icone, Menu, Segmente, transitionFerme, useDire, Vide, type ElementMenu } from "../../ui";
import { ApercuBarre, ApercuSymbole, fondDePage, Note, Rang, Section, useChamps } from "../proprietes/controles";
import { ControleStyle, NOMS_STYLE, PLEINES } from "../proprietes/style";
import { ConstructeurFiltre } from "./ConstructeurFiltre";
import { decrireFiltre } from "./operateurs";
import "./regles.css";

export { ConstructeurFiltre, type ProprietesConstructeurFiltre } from "./ConstructeurFiltre";
export { decrireFiltre, operateursPour } from "./operateurs";

/** Nombre d'éléments de la vue que la règle touche (cible et conditions), qu'elle soit active ou non. */
export function compterTouches(regle: Regle, vue: Vue): number {
  return vue.items.filter((i) => (regle.cible === "tous" || (regle.cible === "taches") === (i.genre === "tache")) && repond(regle.filtre, i.champs, vue.dateEtat)).length;
}

// Effets proposés, par groupe.
const GROUPES_EFFETS: [string, (keyof Style)[]][] = [
  ["Barres", ["couleur", "couleurReste", "bordure", "forme", "motif", "hauteur", "opacite"]],
  ["Jalons", ["symbole", "tailleSymbole"]],
  ["Texte", ["couleurTexte", "police", "taille", "gras", "italique", "libelle"]],
];
const CIBLES: { valeur: Regle["cible"]; libelle: string }[] = [{ valeur: "taches", libelle: "Phases" }, { valeur: "jalons", libelle: "Jalons" }, { valeur: "tous", libelle: "Les deux" }];

export function Regles() {
  const { doc, vue } = useSession();
  const actions = useActions();
  const dire = useDire();
  const [ouverte, setOuverte] = useState<string | null>(null);
  // Chaque glisser est un geste distinct : un pas d'annulation par glisser.
  const glisser = useRef(0);
  if (!doc || !vue) return <Vide compact titre="Règles de mise en forme" texte="Ouvrez un document pour régler ses règles." />;
  const regles = doc.graphique.regles;

  const ajouter = () => {
    const id = nouvelId("r", regles.map((r) => r.id));
    actions.modifier((d) => ajouterRegle(d, regleVide(`Règle ${d.graphique.regles.length + 1}`)));
    setOuverte(id);
  };
  const reordonner = (ids: string[]) => actions.modifier((d) => modifierGraphique(d, { regles: ids.map((id) => d.graphique.regles.find((r) => r.id === id)!) }), `regles:ordre:${glisser.current}`);
  const dupliquer = (r: Regle, rang: number) => {
    const id = nouvelId("r", regles.map((x) => x.id));
    actions.modifier((d) => deplacerRegle(ajouterRegle(d, { nom: `${r.nom} (copie)`, active: r.active, cible: r.cible, filtre: structuredClone(r.filtre), style: { ...r.style }, masquer: r.masquer, majeur: r.majeur, legende: r.legende }), id, rang + 1));
    setOuverte(id);
  };
  const supprimer = (r: Regle) => {
    actions.modifier((d) => supprimerRegle(d, r.id));
    dire(`Règle « ${r.nom} » supprimée`, { action: { libelle: "Annuler", executer: actions.annuler } });
  };

  return (
    <div className="pp-panneau rg" data-essai="regles" style={fondDePage(doc.graphique.page.fond)}>
      <div className="rg-tete">
        <div>
          <h2>Règles</h2>
          <p>Appliquées dans l'ordre : la dernière qui touche une phase ou un jalon l'emporte.</p>
        </div>
        <Bouton taille="petit" variante="principal" icone="plus" data-essai="ajouter-regle" onClick={ajouter}>Ajouter</Bouton>
      </div>
      {regles.length === 0 ? (
        <Vide compact illustration="widgets" titre="Aucune règle" texte="Une règle colore, met en forme ou masque les phases et jalons qui répondent à ses conditions : tâches finies en gris, retards en rouge…" action={<Bouton taille="petit" icone="plus" onClick={ajouter}>Ajouter une règle</Bouton>} />
      ) : (
        <Reorder.Group axis="y" values={regles.map((r) => r.id)} onReorder={reordonner} className="rg-liste">
          {regles.map((r, rang) => (
            <LigneRegle key={r.id} regle={r} rang={rang} total={regles.length} vue={vue} ouverte={ouverte === r.id} onOuvrir={() => setOuverte(ouverte === r.id ? null : r.id)} onGlisser={() => { glisser.current += 1; }} onDupliquer={() => dupliquer(r, rang)} onSupprimer={() => supprimer(r)} />
          ))}
        </Reorder.Group>
      )}
    </div>
  );
}

interface ProprietesLigne { regle: Regle; rang: number; total: number; vue: Vue; ouverte: boolean; onOuvrir: () => void; onGlisser: () => void; onDupliquer: () => void; onSupprimer: () => void }

/** Une règle de la liste : poignée, aperçu de l'effet, nom et conditions, compte, activation, menu ; son éditeur se déplie dessous. */
function LigneRegle({ regle: r, rang, total, vue, ouverte, onOuvrir, onGlisser, onDupliquer, onSupprimer }: ProprietesLigne) {
  const { doc } = useSession();
  const actions = useActions();
  const champs = useChamps();
  const poignee = useDragControls();
  const g = doc!.graphique;
  const touches = compterTouches(r, vue);
  const base = r.cible === "jalons" ? g.jalon : g.barre;
  const style: Style = { ...base, ...r.style };
  const deplacer = (vers: number) => actions.modifier((d) => deplacerRegle(d, r.id, vers));
  const menu: ElementMenu[] = [
    { libelle: "Dupliquer", icone: "copier", action: onDupliquer },
    { libelle: "Monter", icone: "chevronHaut", action: () => deplacer(rang - 1), desactive: rang === 0 },
    { libelle: "Descendre", icone: "chevronBas", action: () => deplacer(rang + 1), desactive: rang === total - 1 },
    { type: "separateur" },
    { libelle: "Supprimer", icone: "supprimer", danger: true, action: onSupprimer },
  ];
  return (
    <Reorder.Item value={r.id} dragListener={false} dragControls={poignee} onDragStart={onGlisser} className={`rg-regle${ouverte ? " ouverte" : ""}${r.active ? "" : " inactive"}`} data-essai={`regle-${rang}`} layout="position" transition={transitionFerme}>
      <div className="rg-ligne">
        <span className="rg-poignee" aria-hidden="true" onPointerDown={(e) => poignee.start(e)}><Icone nom="poignee" taille={14} /></span>
        <button type="button" className="rg-resume" aria-expanded={ouverte} onClick={onOuvrir}>
          <span className="rg-apercu">{r.masquer ? <Icone nom="oeilBarre" taille={16} /> : r.cible === "jalons" ? <ApercuSymbole symbole={style.symbole} couleur={style.couleur} /> : <ApercuBarre forme={style.forme} motif={style.motif} couleur={style.couleur} bordure={style.bordure} largeur={30} hauteur={12} />}</span>
          <span className="rg-textes">
            <strong>{r.nom || "Sans nom"}</strong>
            <small>{decrireFiltre(r.filtre, champs)}</small>
          </span>
          <span className="rg-compte chiffres" data-essai="compte" title={`${touches} phase${touches > 1 ? "s" : ""} ou jalon${touches > 1 ? "s" : ""} touché${touches > 1 ? "s" : ""}`}>{touches}</span>
        </button>
        <BoutonIcone icone={r.active ? "oeil" : "oeilBarre"} libelle={r.active ? "Désactiver la règle" : "Activer la règle"} taille="petit" actif={r.active} data-essai="activer" onClick={() => actions.modifier((d) => modifierRegle(d, r.id, { active: !r.active }))} />
        <Menu elements={menu} placement="bottom-end">
          <BoutonIcone icone="points" libelle="Actions de la règle" taille="petit" />
        </Menu>
      </div>
      <AnimatePresence initial={false}>
        {ouverte && (
          <motion.div key="editeur" className="rg-editeur" variants={apparition} initial="cache" animate="visible" exit="sortie">
            <EditeurRegle regle={r} touches={touches} vue={vue} />
          </motion.div>
        )}
      </AnimatePresence>
    </Reorder.Item>
  );
}

/** Éditeur d'une règle : nom, cible, conditions, effets, légende ; chaque réglage vaut aussitôt. */
function EditeurRegle({ regle: r, touches, vue }: { regle: Regle; touches: number; vue: Vue }) {
  const { doc } = useSession();
  const actions = useActions();
  const champs = useChamps();
  const g = doc!.graphique;
  const changer = (correctif: Partial<Omit<Regle, "id">>, geste?: string) => actions.modifier((d) => modifierRegle(d, r.id, correctif), geste && `regle:${r.id}:${geste}`);
  const base = r.cible === "jalons" ? g.jalon : g.barre;
  const style: Style = { ...base, ...r.style };
  const effets = (Object.keys(r.style) as (keyof Style)[]).filter((k) => r.style[k] !== undefined);
  const retirerEffet = (cle: keyof Style) => {
    const reste = { ...r.style };
    delete reste[cle];
    changer({ style: reste });
  };
  // Un effet ajouté part de la valeur du style par défaut ; on la change ensuite.
  const ajouterEffet = (cle: keyof Style) => changer({ style: { ...r.style, ...(Object.fromEntries([[cle, base[cle]]]) as Partial<Style>) } });
  const ajoutables: ElementMenu[] = GROUPES_EFFETS.flatMap(([titre, cles]) => [{ type: "titre" as const, libelle: titre }, ...cles.map((cle) => ({ libelle: NOMS_STYLE[cle], desactive: effets.includes(cle), action: () => ajouterEffet(cle) }))]);
  return (
    <div className="rg-corps">
      <Rang libelle="Nom" essai="regle-nom">
        <Champ libelle="Nom de la règle" libelleMasque valeur={r.nom} onChange={(nom) => changer({ nom }, "nom")} />
      </Rang>
      <Rang libelle="S'applique aux" essai="regle-cible">
        <Segmente libelle="Phases ou jalons visés" taille="petit" valeur={r.cible} options={CIBLES} onChange={(cible) => changer({ cible })} />
      </Rang>
      <Section titre="Conditions">
        <ConstructeurFiltre filtre={r.filtre} champs={champs} fiches={vue.items.map((i) => i.champs)} vide="Aucune condition : la règle touche toutes les phases ou tous les jalons visés." champNeuf="avancement" onChange={(filtre, geste) => changer({ filtre }, geste)} />
      </Section>
      <Section titre="Effets" action={<Menu elements={ajoutables} placement="bottom-end"><Bouton taille="petit" variante="discret" icone="plus" data-essai="ajouter-effet">Ajouter un effet</Bouton></Menu>}>
        {effets.length === 0 && <Note>Aucun effet de style : ajoutez une couleur, une forme, un symbole…</Note>}
        {effets.map((cle) => (
          <div key={cle} className={`rg-effet${PLEINES.includes(cle) ? " pleine" : ""}`} data-essai={`effet-${cle}`}>
            <Rang libelle={NOMS_STYLE[cle]} pleine={PLEINES.includes(cle)}>
              <ControleStyle cle={cle} style={style} nuancier={g.palette} onChange={(correctif, geste) => changer({ style: { ...r.style, ...correctif } }, geste)} />
            </Rang>
            <BoutonIcone icone="fermer" libelle={`Retirer l'effet « ${NOMS_STYLE[cle]} »`} taille="petit" onClick={() => retirerEffet(cle)} />
          </div>
        ))}
        <div className="pp-bascules">
          <Bascule libelle="Masquer" aide="Les phases et jalons touchés ne se dessinent pas" active={r.masquer} onChange={(masquer) => changer({ masquer })} />
          <Bascule libelle="Jalon majeur" aide="Sur la ligne des jalons majeurs" active={r.majeur} onChange={(majeur) => changer({ majeur })} />
        </div>
      </Section>
      <Rang libelle="Légende" essai="regle-legende">
        <Champ libelle="Texte de la légende" libelleMasque valeur={r.legende ?? ""} placeholder={r.nom} onChange={(texte) => changer({ legende: texte === "" ? null : texte }, "legende")} />
      </Rang>
      <motion.p className="rg-touches" layout="position" data-essai="touches">
        <Compteur valeur={touches} /> phase{touches > 1 ? "s" : ""} ou jalon{touches > 1 ? "s" : ""} touché{touches > 1 ? "s" : ""}
        {!r.active && <span> · règle désactivée</span>}
      </motion.p>
    </div>
  );
}

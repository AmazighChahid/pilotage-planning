// Volet des Gantt gardés (A47 à A50) : liste, ouvrir, renommer, supprimer ; cocher pour fusionner ou exporter ensemble (une diapositive ou une page chacun) ; série : un Gantt par cible d'une liste saisie ou collée, niveau et vision M-1 au choix.
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { depuisDate, formater } from "../../../modele";
import { apparition, Bascule, Bouton, BoutonIcone, Champ, Pastille, Progression, Segmente, useDire, Vide } from "../../../ui";
import { NIVEAUX, type Niveau } from "../../calcul/phases";
import type { GanttGarde } from "../../types";
import { datesDe, type Gantt } from "./session";

const date = (instant: number | null): string => (instant === null ? "—" : formater(instant, "JJ/MM/AA"));

export function VoletGardes({ g }: { g: Gantt }) {
  const { p, coches, cochesGardes: choisis, exclues, avance, niveauSerie: niveau, visionSerie: vision } = g;
  const dire = useDire();
  /** Gantt gardé dont le nom est en saisie, et le nom saisi. */
  const [renomme, setRenomme] = useState<{ id: string; nom: string } | null>(null);
  /** Clés saisies ou collées pour compléter la liste des cibles. */
  const [saisie, setSaisie] = useState("");
  const cibles = g.ciblesSerie;
  const groupe = g.exportEnCours === "groupe";

  /** Complète la liste des cibles par les clés saisies ou collées (séparées par des espaces, virgules, points-virgules ou retours à la ligne) ; une clé absente de M est écartée et dite. */
  const ajouterCibles = () => {
    const cles = [...new Set(saisie.split(/[\s,;]+/).filter(Boolean))];
    if (!cles.length) return;
    const connues = new Set(p.m.planning.taches.map((t) => t.cle)), deja = new Set(p.cibles.map((c) => c.cle));
    const retenues = cles.filter((c) => connues.has(c) && !deja.has(c)), absentes = cles.filter((c) => !connues.has(c));
    if (retenues.length) p.onAjouterCibles(retenues);
    setSaisie(absentes.join(" "));
    const ajout = retenues.length ? `${retenues.length} cible${retenues.length > 1 ? "s" : ""} ajoutée${retenues.length > 1 ? "s" : ""} à la série` : "Aucune cible ajoutée";
    dire(`${ajout}${absentes.length ? ` ; absente${absentes.length > 1 ? "s" : ""} du planning M, laissée${absentes.length > 1 ? "s" : ""} dans le champ : ${absentes.join(", ")}` : ""}.`, { ton: absentes.length ? "avertissement" : "succes" });
  };
  // Échap abandonne la saisie : la perte du focus qui suit ne doit pas la valider.
  const abandon = useRef(false);
  const renommer = (x: GanttGarde) => { abandon.current = false; setRenomme({ id: x.id, nom: x.nom }); };
  const validerNom = () => {
    if (!renomme || abandon.current) return;
    const x = p.gardes.find((y) => y.id === renomme.id);
    setRenomme(null);
    if (x) g.renommerGarde(x, renomme.nom);
  };

  return (
    <div className="gt-volet" data-essai="volet-gardes">
      <section className="gt-carte">
        <header>
          <div>
            <h3>Gantt gardés</h3>
            <p>{p.gardes.length ? "Cocher pour fusionner ou exporter ensemble." : "Le bouton « Garder » de la barre fige le Gantt affiché."}</p>
          </div>
        </header>
        {!p.gardes.length && <Vide compact illustration="dossier" titre="Aucun Gantt gardé" texte="Garder le Gantt de la cible, ou générer une série ci-dessous : chaque Gantt gardé se rouvre, se retouche et s'exporte." />}
        <ul className="gt-liste">
          <AnimatePresence initial={false}>
            {p.gardes.map((x) => (
              <motion.li key={x.id} layout="position" variants={apparition} initial="cache" animate="visible" exit="sortie" className={x.id === g.garde?.id ? "courant" : undefined} data-essai={`garde-${x.id}`}>
                <BoutonIcone icone="coche" taille="petit" libelle={coches.includes(x.id) ? `Décocher « ${x.nom} »` : `Cocher « ${x.nom} »`} actif={coches.includes(x.id)} onClick={() => g.cocher(x.id)} data-essai="cocher" />
                {renomme?.id === x.id ? (
                  <div className="gt-ligne" data-essai="nom">
                    <Champ libelle={`Nom du Gantt « ${x.nom} »`} libelleMasque valeur={renomme.nom} onChange={(nom) => setRenomme({ id: x.id, nom })} autoFocus onBlur={validerNom} onKeyDown={(e) => { if (e.key === "Enter") validerNom(); if (e.key === "Escape") { abandon.current = true; setRenomme(null); } }} />
                  </div>
                ) : (
                  <button type="button" className="gt-ligne" onClick={() => g.ouvrirGarde(x)} onDoubleClick={() => renommer(x)} data-essai="ouvrir">
                    <b>{x.nom}</b>
                    <small>{`${x.cibles.length > 1 ? `${x.cibles.length} chemins fusionnés` : `cible ${x.cibles[0]}`} · gardé le ${formater(depuisDate(new Date(x.cree)), "JJ/MM/AAAA")}`}</small>
                  </button>
                )}
                {x.id === g.garde?.id && <Pastille ton="accent">affiché</Pastille>}
                <BoutonIcone icone="modifier" taille="petit" libelle={`Renommer « ${x.nom} »`} onClick={() => renommer(x)} data-essai="renommer" />
                <BoutonIcone icone="supprimer" taille="petit" libelle={`Supprimer « ${x.nom} »`} onClick={() => { g.setCoches(coches.filter((c) => c !== x.id)); g.supprimerGardes([x.id]); }} data-essai="supprimer" />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {p.gardes.length > 0 && (
          <div className="gt-actions">
            <Bouton taille="petit" icone="comparer" disabled={choisis.length < 2} onClick={() => g.fusionner(coches)} data-essai="fusionner">{`Fusionner${choisis.length > 1 ? ` (${choisis.length})` : ""}`}</Bouton>
            <Bouton taille="petit" icone="presenter" disabled={!choisis.length || g.exportEnCours !== null} etat={groupe ? "chargement" : "repos"} onClick={() => void g.exporterGroupe("pptx")} data-essai="groupe-pptx">PowerPoint</Bouton>
            <Bouton taille="petit" icone="fichier" disabled={!choisis.length || g.exportEnCours !== null} onClick={() => void g.exporterGroupe("pdf")} data-essai="groupe-pdf">PDF</Bouton>
            <Bouton taille="petit" variante="discret" icone="supprimer" disabled={!choisis.length} onClick={() => { g.supprimerGardes(coches); g.setCoches([]); }} data-essai="supprimer-coches">{`Supprimer${choisis.length ? ` (${choisis.length})` : ""}`}</Bouton>
          </div>
        )}
      </section>

      <section className="gt-carte" data-essai="serie">
        <header>
          <div>
            <h3>Série</h3>
            <p>Un Gantt gardé par cible cochée, sur le planning M.</p>
          </div>
        </header>
        <div className="gt-saisie" data-essai="saisie-cibles">
          <Champ libelle="Cibles à ajouter" aide="N° uniques saisis ou collés, séparés par des espaces, des virgules ou des retours à la ligne" multiligne valeur={saisie} onChange={setSaisie} placeholder="58 43 26" />
          <Bouton taille="petit" icone="plus" disabled={!saisie.trim()} onClick={ajouterCibles} data-essai="ajouter-cibles">Ajouter</Bouton>
        </div>
        {!p.cibles.length && <p className="gt-note">Aucune cible dans la liste de l'étude : en saisir ci-dessus, ou les choisir dans l'écran Chemins.</p>}
        <ul className="gt-liste">
          <AnimatePresence initial={false}>
            {p.cibles.map((c) => {
              const d = datesDe(p.m.planning, c.cle), dedans = !exclues.includes(c.cle);
              return (
                <motion.li key={c.cle} layout="position" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai={`cible-${c.cle}`}>
                  <BoutonIcone icone="coche" taille="petit" libelle={dedans ? `Laisser « ${c.nom} » hors de la série` : `Mettre « ${c.nom} » dans la série`} actif={dedans} onClick={() => g.exclure(c.cle)} data-essai="dans-serie" />
                  <span className="gt-ligne">
                    <b>{c.nom}</b>
                    <small className="chiffres">{`n° ${c.cle} · ${date(d.debut)} → ${date(d.fin)}`}</small>
                  </span>
                  <BoutonIcone icone="fermer" taille="petit" libelle={`Retirer « ${c.nom} » de la liste des cibles`} onClick={() => p.onRetirerCible(c.cle)} data-essai="retirer-cible" />
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
        {p.cibles.length > 0 && (
          <>
            <div className="gt-rang">
              <span>Niveau</span>
              <Segmente taille="petit" libelle="Niveau de regroupement de la série" valeur={String(niveau)} onChange={(v) => g.setNiveauSerie(Number(v) as Niveau)} options={NIVEAUX.map((n) => ({ valeur: String(n.niveau), libelle: n.nom }))} />
            </div>
            <Bascule libelle="Vision M-1" aide={p.m1 ? "Position précédente et écarts sur chaque Gantt" : "Sans planning M-1, rien à comparer"} active={vision && p.m1 !== null} desactive={!p.m1} onChange={g.setVisionSerie} />
            {avance === null ? (
              <div className="gt-actions">
                <Bouton variante="principal" taille="petit" icone="versions" disabled={!cibles.length} onClick={() => void g.generer()} data-essai="generer">{`Générer ${cibles.length} Gantt`}</Bouton>
              </div>
            ) : <Progression valeur={avance} libelle={`Gantt ${Math.min(cibles.length, Math.floor(avance * cibles.length) + 1)} sur ${cibles.length}`} />}
          </>
        )}
      </section>
    </div>
  );
}

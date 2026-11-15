// Barre de réglages du Gantt, propre à l'analyse (A39 à A47, A50) : niveau, vue pilotage, échelle, vision M-1, provisions, couleurs de ligne, chemin critique, légende, commentaires, graphiques, garder, exporter.
import { Bouton, BoutonIcone, Icone, Infobulle, Menu, Pastille, Segmente, type ElementMenu } from "../../../ui";
import { aM1, COULEURS_LIGNE, echelleDe, ECHELLES, GRIS_PILOTAGE } from "../../calcul/gantt";
import { NIVEAUX, type Niveau } from "../../calcul/phases";
import { FORMATS } from "./exports";
import type { Gantt, Volet } from "./session";

const ICONES_EXPORT = { png: "image", svg: "image", pdf: "fichier", pptx: "presenter", xlsx: "classeur", masterplan: "exporter" } as const;

export function BarreReglages({ g }: { g: Gantt }) {
  const { p, doc, options, reglages, fige, session, actions } = g;
  const enCours = g.exportEnCours;
  const m1 = doc !== null && aM1(doc);
  const provisions = p.taches.filter((t) => p.provisions.includes(t.cle)).length;
  const lignes = g.lignesChoisies.length;

  const echelle = doc ? echelleDe(doc) : null;
  const echelles: ElementMenu[] = [
    { type: "titre", libelle: "Unités de l'axe" },
    ...ECHELLES.map((e): ElementMenu => ({ libelle: e.nom, coche: echelle === e.id, action: () => g.reglerUnites(e.unites) })),
    { type: "separateur" },
    { libelle: "Bornes, formats, quadrillage…", icone: "reglages", action: () => { g.ouvrirVolet(null); actions.ouvrirPanneau("proprietes", "axe"); } },
  ];
  const vision: ElementMenu[] = options ? [
    { libelle: options.visionM1 ? "Effacer la vision M-1" : "Afficher la vision M-1", icone: options.visionM1 ? "oeilBarre" : "oeil", action: () => g.reglerVision({ visionM1: !options.visionM1 }) },
    { type: "separateur" },
    { libelle: "Écarts de fin, par phase", coche: options.visionM1 && options.ecartsFin, desactive: !options.visionM1, action: () => g.reglerVision({ ecartsFin: !options.ecartsFin }) },
    { libelle: "Écarts de durée, par phase", coche: options.visionM1 && options.ecartsDuree, desactive: !options.visionM1, action: () => g.reglerVision({ ecartsDuree: !options.ecartsDuree }) },
  ] : [];
  const position = doc?.graphique.legende.position;
  const legende: ElementMenu[] = options ? [
    { libelle: options.legende ? "Retirer la légende" : "Afficher la légende", icone: options.legende ? "oeilBarre" : "oeil", action: () => g.reglerLegende({ afficher: !options.legende }) },
    { type: "titre", libelle: "Place" },
    { libelle: "En bas", coche: options.legende && position === "bas", action: () => g.reglerLegende({ position: "bas" }) },
    { libelle: "En haut", coche: options.legende && position === "haut", action: () => g.reglerLegende({ position: "haut" }) },
    { libelle: "À droite", coche: options.legende && position === "droite", action: () => g.reglerLegende({ position: "droite" }) },
  ] : [];
  const exports: ElementMenu[] = FORMATS.flatMap((f): ElementMenu[] => [...(f.format === "masterplan" ? [{ type: "separateur" } as const] : []), { libelle: f.libelle, icone: ICONES_EXPORT[f.format], desactive: enCours !== null, action: () => void g.exporterGantt(f.format) }]);
  const volet = (v: Volet) => g.ouvrirVolet(g.volet === v ? null : v);
  const critique = options !== null && doc !== null && doc.graphique.afficher.critique && options.critiques.length > 0;

  return (
    <div className="gt-barre" role="toolbar" aria-label="Réglages du Gantt" data-essai="reglages">
      <div className="gt-titre">
        <Icone nom={fige ? "epingle" : "graphiqueBarres"} taille={16} />
        <b title={g.garde?.nom ?? p.cible?.nom}>{g.garde?.nom ?? p.cible?.nom ?? "Aucune cible"}</b>
        {fige && <Pastille ton="accent">Gantt gardé</Pastille>}
        {fige && <Bouton taille="petit" variante="discret" icone="retour" onClick={g.revenir} data-essai="revenir">Gantt de la cible</Bouton>}
      </div>
      <span className="gt-filet" aria-hidden="true" />
      <div className={`gt-groupe${fige || !doc ? " eteint" : ""}`} data-essai="niveau" title={fige ? "Gantt gardé : son niveau est figé" : NIVEAUX[reglages.niveau].sens}>
        <span className="gt-etiquette">Niveau</span>
        <Segmente taille="petit" libelle="Niveau de regroupement : du détail (une ligne par activité) à la récapitulative la plus haute" valeur={String(reglages.niveau)} onChange={(v) => g.regler({ niveau: Number(v) as Niveau })} options={NIVEAUX.map((n) => ({ valeur: String(n.niveau), libelle: n.nom }))} />
      </div>
      <Infobulle contenu={fige ? "Gantt gardé : sa vue est figée" : "Vue pilotage : les barres sans leurs provisions, chaque phase avancée du cumul des provisions qui la précèdent"} placement="bottom">
        <Bouton taille="petit" variante="discret" icone="pont" aria-pressed={reglages.pilotage} className={reglages.pilotage ? "gt-actif" : undefined} disabled={fige || !doc} onClick={() => g.regler({ pilotage: !reglages.pilotage })} data-essai="pilotage">Pilotage</Bouton>
      </Infobulle>
      <Menu elements={echelles}>
        <Bouton taille="petit" variante="discret" icone="calendrier" iconeFin="chevronBas" disabled={!doc} data-essai="echelle">Échelle</Bouton>
      </Menu>
      <Menu elements={vision}>
        <Bouton taille="petit" variante="discret" icone="versions" iconeFin="chevronBas" disabled={!m1} title={doc && !m1 ? "Sans planning M-1, rien à comparer" : undefined} aria-pressed={options?.visionM1 ?? false} className={options?.visionM1 ? "gt-actif" : undefined} data-essai="vision">Vision M-1</Bouton>
      </Menu>
      <Bouton taille="petit" variante="discret" icone="indicateur" aria-pressed={g.volet === "provisions"} className={g.volet === "provisions" ? "gt-actif" : undefined} disabled={!p.taches.length} onClick={() => volet("provisions")} data-essai="provisions">{`Provisions${provisions ? ` · ${provisions}` : ""}`}</Bouton>
      <span className="gt-filet" aria-hidden="true" />
      <div className="gt-groupe" role="group" aria-label="Couleur des lignes choisies" data-essai="couleurs">
        {COULEURS_LIGNE.map((couleur, i) => (
          <Infobulle key={couleur} contenu={lignes ? `Couleur ${i + 1} sur ${lignes > 1 ? `les ${lignes} lignes choisies` : "la ligne choisie"}` : `Couleur ${i + 1} : choisir d'abord une barre de la ligne`} placement="bottom">
            <button type="button" className="gt-pastille" style={{ background: couleur }} aria-label={`Couleur ${i + 1}`} disabled={!doc} onClick={() => g.colorer(i + 1)} data-essai={`couleur-${i + 1}`} />
          </Infobulle>
        ))}
        <Infobulle contenu="Rendre le gris du pilotage" placement="bottom">
          <button type="button" className="gt-pastille sans" style={{ background: GRIS_PILOTAGE }} aria-label="Sans couleur : gris du pilotage" disabled={!doc} onClick={() => g.colorer(null)} data-essai="couleur-0" />
        </Infobulle>
      </div>
      <BoutonIcone icone="drapeau" taille="petit" placementInfobulle="bottom" libelle={lignes ? "Trait du chemin critique sur les lignes choisies" : "Trait du chemin critique sur toutes les lignes ; choisir une barre pour n'en marquer qu'une"} actif={critique} disabled={!doc} onClick={g.tracerCritique} data-essai="critique" />
      <Menu elements={legende}>
        <Bouton taille="petit" variante="discret" icone="classement" iconeFin="chevronBas" disabled={!doc} aria-pressed={options?.legende ?? false} className={options?.legende ? "gt-actif" : undefined} data-essai="legende">Légende</Bouton>
      </Menu>
      <BoutonIcone icone="commentaire" taille="petit" placementInfobulle="bottom" libelle={fige && !options?.commentaires ? "Gantt gardé : ses commentaires se posent depuis le Gantt de la cible" : options?.commentaires ? "Retirer les commentaires des phases" : "Commentaires : les activités de chaque phase et leur durée"} actif={options?.commentaires ?? false} disabled={!doc || (fige && !options?.commentaires)} onClick={g.commenterPhases} data-essai="commentaires" />
      <BoutonIcone icone="courbe" taille="petit" placementInfobulle="bottom" libelle="Graphiques : provision par phase, évolution des provisions de M-1 à M" actif={g.volet === "graphiques"} disabled={!p.taches.length} onClick={() => volet("graphiques")} data-essai="graphiques" />
      <div className="gt-fin">
      <BoutonIcone icone="annuler" taille="petit" libelle="Annuler" raccourci="Ctrl+Z" placementInfobulle="bottom" disabled={!session.peutAnnuler} onClick={actions.annuler} data-essai="annuler" />
      <BoutonIcone icone="retablir" taille="petit" libelle="Rétablir" raccourci="Ctrl+Y" placementInfobulle="bottom" disabled={!session.peutRetablir} onClick={actions.retablir} data-essai="retablir" />
      <span className="gt-filet" aria-hidden="true" />
      {g.retouchesNonGardees && <Infobulle contenu={fige ? "Ce Gantt gardé a été retouché depuis : « Garder les retouches » les enregistre dans l'étude" : "Les retouches de ce Gantt se perdent en changeant de cible ou en quittant l'écran : « Garder » les enregistre dans l'étude"} placement="bottom"><span data-essai="non-garde"><Pastille ton="avertissement" icone="avertissement">retouches non gardées</Pastille></span></Infobulle>}
      <Bouton taille="petit" variante="secondaire" icone="epingle" disabled={!doc} onClick={g.garder} data-essai="garder">{fige ? "Garder les retouches" : "Garder"}</Bouton>
      <Bouton taille="petit" variante="discret" icone="dossier" aria-pressed={g.volet === "gardes"} className={g.volet === "gardes" ? "gt-actif" : undefined} onClick={() => volet("gardes")} data-essai="gardes">{`Gardés · ${p.gardes.length}`}</Bouton>
      <Menu elements={exports} placement="bottom-end">
        <Bouton taille="petit" variante="secondaire" icone="exporter" iconeFin="chevronBas" disabled={!doc} etat={enCours ? "chargement" : "repos"} data-essai="exporter">Exporter</Bouton>
      </Menu>
      <BoutonIcone icone="reglages" taille="petit" libelle="Propriétés du graphique (Master plan)" placementInfobulle="bottom" actif={session.panneau === "proprietes"} disabled={!doc} onClick={() => { g.ouvrirVolet(null); actions.ouvrirPanneau(session.panneau === "proprietes" ? null : "proprietes"); }} data-essai="proprietes" />
      </div>
    </div>
  );
}

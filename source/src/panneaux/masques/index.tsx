// Éléments masqués (F20) : éléments importés qui ne se voient pas et leur raison (retouche, règle, filtre d'affichage) avec le geste qui les rétablit ; éléments sans tâche dans l'instantané ; éléments automatiques supprimés à la main (R-selection) ; tâches non rattachées par source.
import { useState } from "react";
import { useActions, useSession } from "../../etat";
import { indexer, planningDe, rendreAuxReglages, retablirElement } from "../../modele";
import type { DocumentMP, ItemVue, Vue } from "../../types";
import { Bouton, formaterNombre, Icone, Pastille, Vide } from "../../ui";
import { Teinte } from "../affectation/communs";
import "./masques.css";

// Tâches non rattachées montrées par source avant « Voir les N ».
const APERCU = 5;

export function Masques() {
  const { doc, vue } = useSession();
  if (!doc || !vue) return <Vide compact titre="Phases et jalons masqués" texte="Ouvrez un document pour voir ses phases et jalons masqués." />;
  return <Panneau doc={doc} vue={vue} />;
}

function Panneau({ doc, vue }: { doc: DocumentMP; vue: Vue }) {
  const actions = useActions();
  const [ouvertes, setOuvertes] = useState<Set<string>>(new Set());
  const g = doc.graphique;
  const nomSource = (id: string) => doc.sources.find((s) => s.id === id)?.nom ?? id;
  const masques = vue.items.filter((i) => i.masque);
  const vus = new Set(vue.items.map((i) => i.id));
  const sansTache = g.elements.filter((e) => !vus.has(e.id) && planningDe(doc, e.source));
  const retirees = doc.sources.filter((s) => s.retirees.length > 0).map((s) => ({ source: s, index: indexer(planningDe(doc, s.id)?.taches ?? []) }));
  const nonRattachees = doc.sources.map((s) => ({ source: s, taches: vue.nonRattachees.filter((t) => t.source === s.id) })).filter((x) => x.taches.length > 0);
  const totalRetirees = retirees.reduce((n, r) => n + r.source.retirees.length, 0);
  const vide = masques.length + sansTache.length + totalRetirees + vue.nonRattachees.length === 0;

  const choisir = (id: string) => actions.choisir({ genre: "element", ids: [id] });
  const affectation = (source: string, element?: string) => {
    actions.reglerAffectation("tiers", source);
    if (element) choisir(element);
  };
  // Masqués regroupés par raison : à la main, puis chaque règle, puis le filtre d'affichage.
  const groupes = new Map<string, ItemVue[]>();
  for (const i of masques) {
    const origine = i.provenance.masque;
    const cle = i.raisonMasque === "regle" && typeof origine === "object" ? `regle:${origine.regle}` : i.raisonMasque ?? "filtre";
    groupes.set(cle, [...(groupes.get(cle) ?? []), i]);
  }
  const ordre = (cle: string) => (cle === "retouche" ? 0 : cle === "filtre" ? 2 : 1);
  // Titre et geste d'un groupe : « Tout afficher » retire les retouches (à partir de deux), les autres mènent au panneau qui masque.
  const tete = (cle: string, items: ItemVue[]) => {
    if (cle === "retouche") return { titre: "Masqués à la main", geste: items.length > 1 && <Bouton taille="petit" variante="discret" icone="oeil" onClick={() => actions.modifier((d) => items.reduce((x, i) => rendreAuxReglages(x, i.id, "masque"), d))} data-essai="tout-afficher">Tout afficher</Bouton> };
    if (cle === "filtre") return { titre: "Filtre d'affichage", geste: <Bouton taille="petit" variante="discret" iconeFin="suivant" onClick={() => actions.ouvrirPanneau("proprietes", "filtre")} data-essai="vers-filtre">Filtre</Bouton> };
    return { titre: `Règle « ${g.regles.find((r) => `regle:${r.id}` === cle)?.nom ?? "?"} »`, geste: <Bouton taille="petit" variante="discret" iconeFin="suivant" onClick={() => actions.ouvrirPanneau("regles")} data-essai="vers-regles">Règles</Bouton> };
  };

  if (vide) return <Vide compact illustration="recherche" titre="Tout se voit" texte="Aucune phase ni aucun jalon masqué ou supprimé à la main, aucune tâche non rattachée." />;

  return (
    <div className="mq" data-essai="masques">
      <div className="mq-resume">
        <span><b className="chiffres">{masques.length}</b> masqué{masques.length > 1 ? "s" : ""}</span>
        <span><b className="chiffres">{totalRetirees}</b> supprimé{totalRetirees > 1 ? "s" : ""}</span>
        <span className={vue.nonRattachees.length ? "alerte" : undefined}><b className="chiffres">{formaterNombre(vue.nonRattachees.length)}</b> non rattachée{vue.nonRattachees.length > 1 ? "s" : ""}</span>
      </div>

      {masques.length > 0 && (
        <section className="mq-section" aria-label="Phases et jalons masqués sur la page">
          <header><h3>Masqués sur la page <em className="chiffres">{masques.length}</em></h3></header>
          {[...groupes].sort(([a], [b]) => ordre(a) - ordre(b)).map(([cle, items]) => {
            const { titre, geste } = tete(cle, items);
            return (
              <div key={cle} className="mq-groupe" data-essai="groupe-masques" data-raison={cle.split(":")[0]}>
                <h4><span className={`mq-raison ${cle.split(":")[0]}`}>{titre}</span> <em className="chiffres">{items.length}</em>{geste}</h4>
                <ul>
                  {items.map((i) => (
                    <li key={i.id} className="mq-ligne compacte" data-essai="masque" data-id={i.id}>
                      <Teinte couleur={i.style.couleur} jalon={i.genre === "jalon"} />
                      <button type="button" className="mq-texte" onClick={() => choisir(i.id)} title={`${i.nom} · ${nomSource(i.source)}`}>
                        <span className="mq-nom">{i.nom}</span>
                      </button>
                      <span className="mq-source">{nomSource(i.source)}</span>
                      {cle === "retouche" && <Bouton taille="petit" variante="secondaire" icone="oeil" onClick={() => actions.modifier((d) => rendreAuxReglages(d, i.id, "masque"))} data-essai="afficher">Afficher</Bouton>}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      )}

      {sansTache.length > 0 && (
        <section className="mq-section" aria-label="Phases et jalons sans tâche dans cette mise à jour">
          <header><h3>Sans tâche dans cette mise à jour <em className="chiffres">{sansTache.length}</em></h3></header>
          <p className="mq-aide">Leurs tâches n'existent pas dans le planning affiché : ils ne se dessinent pas. Rattachez-les à d'autres tâches, ou affichez une autre mise à jour.</p>
          <ul>
            {sansTache.map((e) => (
              <li key={e.id} className="mq-ligne" data-essai="sans-tache">
                <Teinte couleur={g.natures.find((n) => n.id === e.nature)?.couleur ?? null} jalon={e.genre === "jalon"} />
                <span className="mq-texte">
                  <span className="mq-nom">{e.nom ?? (e.cles.length ? `Tâche ${e.cles.join(", ")}` : "Sans nom")}</span>
                  <span className="mq-detail">{nomSource(e.source)} · {e.cles.length ? `n° ${e.cles.join(", ")}` : "aucune tâche rattachée"}</span>
                </span>
                <Bouton taille="petit" variante="discret" iconeFin="suivant" onClick={() => affectation(e.source, e.id)}>Rattachement</Bouton>
              </li>
            ))}
          </ul>
        </section>
      )}

      {retirees.length > 0 && (
        <section className="mq-section" aria-label="Phases et jalons supprimés à la main">
          <header><h3>Supprimés à la main <em className="chiffres">{totalRetirees}</em></h3></header>
          <p className="mq-aide">La sélection ne les recrée pas, même après une mise à jour.</p>
          {retirees.map(({ source, index }) => (
            <div key={source.id} className="mq-groupe">
              <h4>{source.nom}</h4>
              <ul>
                {source.retirees.map((cle) => {
                  const t = index.get(cle);
                  return (
                    <li key={cle} className="mq-ligne" data-essai="retiree" data-cle={`${source.id}:${cle}`}>
                      <span className="mq-numero chiffres">{t?.numero ?? cle}</span>
                      <span className="mq-texte">
                        <span className="mq-nom">{t?.jalon && <span className="mq-losange" aria-label="Jalon" />}{t?.nom ?? `Tâche ${cle}`}</span>
                        {!t && <span className="mq-detail">absente de cette mise à jour</span>}
                      </span>
                      <Bouton taille="petit" variante="secondaire" icone="annuler" onClick={() => actions.modifier((d) => retablirElement(d, source.id, cle))} data-essai="retablir">Rétablir</Bouton>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      )}

      {nonRattachees.length > 0 && (
        <section className="mq-section" aria-label="Tâches non rattachées">
          <header><h3>Tâches non rattachées <em className="chiffres">{formaterNombre(vue.nonRattachees.length)}</em></h3></header>
          <p className="mq-aide">Couvertes par aucune phase : elles n'apparaissent pas sur la page.</p>
          {nonRattachees.map(({ source, taches }) => {
            const ouverte = ouvertes.has(source.id);
            return (
              <div key={source.id} className="mq-groupe" data-essai="non-rattachees">
                <h4>
                  {source.nom} <Pastille ton="avertissement">{formaterNombre(taches.length)}</Pastille>
                  <Bouton taille="petit" variante="discret" iconeFin="suivant" onClick={() => affectation(source.id)} data-essai="ouvrir-affectation">Ouvrir le rattachement</Bouton>
                </h4>
                <ul className="mq-taches">
                  {(ouverte ? taches : taches.slice(0, APERCU)).map((t) => (
                    <li key={t.cle}><span className="mq-numero chiffres">{t.cle}</span><span className="mq-nom">{t.nom}</span></li>
                  ))}
                </ul>
                {taches.length > APERCU && (
                  <button type="button" className="mq-plus" onClick={() => setOuvertes((o) => { const s = new Set(o); if (ouverte) s.delete(source.id); else s.add(source.id); return s; })}>
                    <Icone nom={ouverte ? "chevronHaut" : "chevronBas"} taille={14} />{ouverte ? "Replier" : `Voir les ${formaterNombre(taches.length)} tâches`}
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

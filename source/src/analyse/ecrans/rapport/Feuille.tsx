// Page A4 portrait du rapport (A64), zone par zone comme l'onglet Rapport d'origine : en-tête (logos à gauche et à droite) et filet, identification, 1. synthèse exécutive (six tuiles), 2. tableau des dix-huit indicateurs et 3. risques à sa droite, 5. décisions demandées et suivi, pied (méthode), 4. actions correctives sous le pied. Les zones de saisie s'éditent sur place et vont dans `etude.rapport` ; la page est blanche dans les deux habillages.
import { useRef, type ReactNode } from "react";
import { useDire } from "../../../ui";
import type { ContenuRapport, StatutIndicateur } from "../../calcul";
import { useActions } from "../../etat";
import { saisirRapport, texteZone, ZONES_RAPPORT, type ZoneRapport } from "../../modele";
import type { SaisiesRapport } from "../../types";
import { Logo } from "./Logo";

const classeStatut = (statut: StatutIndicateur | null): string => (statut === null || statut === "nonMesure" ? "neutre" : statut);

/** Zone de saisie libre : une zone de texte sans cadre, gardée dans l'étude à chaque frappe ; une session de saisie fait un seul pas d'annulation. */
function Zone({ zone, saisies, lignes, placeholder }: { zone: ZoneRapport; saisies: SaisiesRapport; lignes: number; placeholder: string }) {
  const actions = useActions();
  const dire = useDire();
  const session = useRef({ geste: "", avant: "" });
  const titre = ZONES_RAPPORT.find((z) => z.zone === zone)!.titre;
  const commencer = () => {
    session.current = { geste: `rapport:${zone}:${Date.now()}`, avant: texteZone(saisies, zone) };
  };
  const finir = () => {
    if (texteZone(saisies, zone) === session.current.avant) return;
    dire(`« ${titre} » gardé dans l'étude.`, { ton: "succes", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  return (
    <textarea className="rp-zone" aria-label={titre} rows={lignes} placeholder={placeholder} value={texteZone(saisies, zone)} onFocus={commencer} onBlur={finir} onChange={(evenement) => actions.modifier((e) => saisirRapport(e, zone, evenement.target.value), session.current.geste)} data-essai={`zone-${zone}`} />
  );
}

const Bandeau = ({ children }: { children: ReactNode }) => <h2 className="rp-bandeau">{children}</h2>;

export function Feuille({ contenu, saisies }: { contenu: ContenuRapport; saisies: SaisiesRapport }) {
  return (
    <article className="rp-feuille" aria-label="Rapport A4" data-essai="feuille">
      <header className="rp-tete">
        <Logo cote="gauche" saisies={saisies} />
        <div className="rp-titres">
          <h1>{contenu.titre.toUpperCase()}</h1>
          <p>{contenu.sousTitre}</p>
        </div>
        <Logo cote="droite" saisies={saisies} />
      </header>
      <div className="rp-filet" />

      <dl className="rp-identification">
        {contenu.identification.map((c) => (
          <div key={c.libelle}>
            <dt>{c.libelle.toUpperCase()}</dt>
            <dd>{c.valeur || "—"}</dd>
          </div>
        ))}
      </dl>

      <Bandeau>1. SYNTHÈSE EXÉCUTIVE</Bandeau>
      <div className="rp-tuiles">
        {contenu.tuiles.map((t) => (
          <div key={t.cle} className={`rp-tuile ${classeStatut(t.statut)}`} data-essai="tuile-rapport" data-cle={t.cle} data-statut={t.statut ?? ""}>
            <span>{t.libelle.toUpperCase()}</span>
            <b>{t.valeur}</b>
            <small>{t.detail}</small>
          </div>
        ))}
      </div>

      <div className="rp-milieu">
        <section>
          <Bandeau>2. QUALITÉ ET EXÉCUTION DU PLANNING (M-1 / M)</Bandeau>
          <table className="rp-indicateurs">
            <thead><tr><th>Indicateur</th><th>Réf.</th><th>M-1</th><th>M</th><th>Seuil</th><th>Statut</th></tr></thead>
            <tbody>
              {contenu.indicateurs.map((l, rang) => (
                <tr key={l.cle} className={rang === contenu.separation ? "rp-separation" : ""} data-essai="ligne-rapport" data-cle={l.cle} data-statut={l.statut}>
                  <td>{l.libelle}</td>
                  <td>{l.reference}</td>
                  <td>{l.m1}</td>
                  <td>{l.m}</td>
                  <td>{l.seuil}</td>
                  <td className={`rp-statut ${classeStatut(l.statut)}`}>{l.texteStatut}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="rp-note">{contenu.note}</p>
        </section>
        <section className="rp-risques">
          <Bandeau>3. RISQUES ET POINTS DURS</Bandeau>
          <Zone zone="risques" saisies={saisies} lignes={18} placeholder="Risques, points durs, activités à surveiller…" />
        </section>
      </div>

      <Bandeau>5. DÉCISIONS DEMANDÉES ET SUIVI</Bandeau>
      <div className="rp-suivi">
        <div className="rp-decisions">
          <h3>DÉCISIONS DEMANDÉES</h3>
          {(["decision1", "decision2", "decision3"] as const).map((zone, i) => (
            <div key={zone} className="rp-decision"><span>{i + 1}</span><Zone zone={zone} saisies={saisies} lignes={1} placeholder="Décision demandée…" /></div>
          ))}
        </div>
        <div className="rp-engagees">
          <h3>ACTIONS ENGAGÉES</h3>
          <Zone zone="actionsEngagees" saisies={saisies} lignes={2} placeholder="Actions engagées depuis la dernière revue…" />
          <h3>PROCHAINE REVUE</h3>
          <Zone zone="prochaineRevue" saisies={saisies} lignes={1} placeholder="Date, lieu…" />
        </div>
      </div>

      <footer className="rp-pied">{contenu.pied.map((p) => <p key={p}>{p}</p>)}</footer>

      <Bandeau>4. ACTIONS CORRECTIVES PROPOSÉES</Bandeau>
      <Zone zone="actionsCorrectives" saisies={saisies} lignes={4} placeholder="Actions correctives proposées…" />
    </article>
  );
}

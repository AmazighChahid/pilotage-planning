// Score de qualité (A11) : anneau et nombre qui défilent vers la valeur, classe et sa borne tirée des paramètres, tendance contre le couple précédent ; détail des pénalités à la demande, chaque indicateur pénalisé ouvrant son détail dans Qualité.
import { Anneau, Bouton, Carte, Compteur, Pastille, Tendance, type Ton } from "../../../ui";
import { LIBELLES_CLASSE, nombre, type ClasseScore, type Indicateurs, type Score, type Tendance as TendanceValeur } from "../../calcul";
import { useActions } from "../../etat";

const TONS: Record<ClasseScore, Extract<Ton, "favorable" | "avertissement" | "defavorable">> = { bon: "favorable", acceptable: "avertissement", insuffisant: "defavorable" };

/** Tendance d'une valeur en flèche lue : hausse, baisse ou égalité, favorable ou non. */
export function FlecheTendance({ tendance }: { tendance: TendanceValeur | undefined }) {
  if (!tendance || tendance.sens === null) return <span className="sy-sans-tendance">—</span>;
  return <Tendance sens={tendance.sens === "stable" ? "egal" : tendance.sens} lecture={tendance.favorable === null ? "neutre" : tendance.favorable ? "favorable" : "defavorable"} valeur={tendance.sens === "stable" ? "stable" : tendance.texte} />;
}

export function CarteScore({ score, indicateurs, tendance }: { score: Score; indicateurs: Indicateurs; tendance: TendanceValeur | undefined }) {
  const actions = useActions();
  const nonMesures = indicateurs.filter((i) => score.nonMesures.includes(i.cle));
  return (
    <section className={`sy-score ${TONS[score.classe]}`} aria-label="Score de qualité" data-essai="score" data-valeur={score.valeur} data-classe={score.classe} data-precedent={tendance?.precedent ?? ""}>
      <Anneau valeur={score.valeur / 100} libelle={`Score de qualité : ${score.texte}`} taille={128} epaisseur={10} ton={TONS[score.classe]}>
        <span className="sy-score-valeur"><Compteur valeur={score.valeur} decimales={1} /><small>/ 100</small></span>
      </Anneau>
      <div className="sy-score-texte">
        <h2>Score de qualité</h2>
        <Pastille ton={TONS[score.classe]}>{LIBELLES_CLASSE[score.classe]}</Pastille>
        <p>{score.detail}</p>
        <p className="sy-score-tendance"><span>Depuis le couple précédent</span><FlecheTendance tendance={tendance} /></p>
        <Carte libelle="Détail des pénalités" placement="bottom-start" classe="sy-penalites" essai="penalites" declencheur={<Bouton variante="discret" taille="petit" icone="info" data-essai="ouvrir-penalites">{score.penalites.length ? `Détail des ${score.penalites.length} pénalités` : "Détail du score"}</Bouton>}>
          {(fermer) => (
            <div className="sy-penalites-corps">
              <h3>Calcul du score</h3>
              <p>{`100 moins les points des indicateurs de M hors seuil, plancher à 0. Les indicateurs mesurés peuvent retirer ${nombre(score.maximum)} points.`}</p>
              {score.penalites.length ? (
                <ul>
                  {score.penalites.map((p) => (
                    <li key={p.cle}>
                      <button type="button" className="an-lien" onClick={() => { fermer(); actions.aller("qualite", p.cle); }} data-essai="penalite" data-cle={p.cle}>{p.libelle}</button>
                      <b className="chiffres">{`−${nombre(p.points)}`}</b>
                    </li>
                  ))}
                  <li className="sy-penalites-total"><span>Score</span><b className="chiffres">{score.texte}</b></li>
                </ul>
              ) : <p>Aucun indicateur mesuré n'est hors seuil.</p>}
              {nonMesures.length > 0 && <p className="sy-penalites-non">{`Sans pénalité, non mesurés : ${nonMesures.map((i) => i.libelle).join(", ")}.`}</p>}
            </div>
          )}
        </Carte>
      </div>
    </section>
  );
}

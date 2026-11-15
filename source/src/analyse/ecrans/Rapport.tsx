// Écran Rapport (A64, A65) : la page A4 du rapport mensuel, calculée sur le couple M / M-1 choisi, ses cinq zones de saisie éditées sur place et gardées dans l'étude ; impression et fichier PDF horodaté ; zones vidées avec de quoi annuler.
import { useMemo, useRef, useState } from "react";
import { pluriel, texteErreur } from "../../ecrans/communs";
import { telecharger } from "../../fichiers";
import { debutJour, depuisDate } from "../../modele";
import { Bouton, useDire } from "../../ui";
import { contenuRapport } from "../calcul";
import { useActions, useCommandesEcran, useSession } from "../etat";
import { rapportEnPdf } from "../exports/rapport";
import { nomRapport, viderRapport, zonesRemplies } from "../modele";
import { EcranVide, Page } from "./communs";
import { Feuille } from "./rapport/Feuille";
import { imprimerRapport } from "./rapport/impression";
import "./rapport/rapport.css";
import { useComparaison, useQualite } from "./resultats";

export function Rapport() {
  const { etude, m, m1 } = useSession();
  const actions = useActions();
  const dire = useDire();
  const qualite = useQualite();
  const comparaison = useComparaison();
  const feuille = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<"repos" | "chargement" | "succes">("repos");
  // Date du rapport : le jour de son édition, en date flottante comme les dates des plannings.
  const jour = debutJour(depuisDate(new Date()));
  const contenu = useMemo(() => (etude && m && qualite ? contenuRapport({ projet: etude.projet, m: m.planning, dates: { m: m.dateEtat, m1: m1?.dateEtat ?? null }, comparaison, indicateurs: qualite.indicateurs, score: qualite.score, parametres: etude.parametres, dateRapport: jour }) : null), [etude?.projet, etude?.parametres, m, m1, qualite, comparaison, jour]);

  const imprimer = () => {
    const page = feuille.current?.querySelector<HTMLElement>(".rp-feuille");
    if (!page || !etude) return;
    imprimerRapport(page, `Rapport - ${etude.titre}`);
  };
  const exporter = async () => {
    if (!contenu || !etude) return;
    const nom = nomRapport(etude.titre, depuisDate(new Date()));
    setPdf("chargement");
    try {
      telecharger(nom, await rapportEnPdf(contenu, etude.rapport), "application/pdf");
    } catch (e) {
      setPdf("repos");
      dire(`Export PDF impossible (« ${nom} ») : ${texteErreur(e)}`, { ton: "erreur" });
      return;
    }
    setPdf("succes");
    dire(`Rapport exporté : « ${nom} ».`, { ton: "succes" });
    setTimeout(() => setPdf("repos"), 1400);
  };
  const vider = () => {
    actions.modifier(viderRapport);
    dire("Zones de saisie du rapport vidées.", { ton: "info", action: { libelle: "Annuler", executer: actions.annuler } });
  };
  const remplies = etude ? zonesRemplies(etude.rapport) : 0;
  useCommandesEcran(contenu ? [
    { id: "pdf", libelle: "Exporter le rapport en PDF", cles: "fichier horodaté", icone: "telecharger", executer: () => void exporter() },
    { id: "imprimer", libelle: "Imprimer le rapport", cles: "impression papier", icone: "fichier", executer: imprimer },
    ...(remplies ? [{ id: "vider", libelle: "Vider les zones de saisie du rapport", cles: "effacer", icone: "supprimer" as const, executer: vider }] : []),
  ] : []);

  if (!etude || !m || !contenu) return <Page titre="Rapport" essai="rapport"><EcranVide besoin="m" illustration="dossier" titre="Aucun rapport" texte="Le rapport A4 se compose dès qu'une version M est choisie." /></Page>;
  return (
    <Page titre="Rapport" essai="rapport" sousTitre={`Page A4 · ${m1 ? `${m.libelle} comparé à ${m1.libelle}` : `${m.libelle}, sans version de comparaison`} · ${remplies ? `${pluriel(remplies, "zone remplie", "zones remplies")} sur 7, gardées dans l'étude` : "zones de saisie vides"}`}
      actions={(
        <>
          <Bouton variante="discret" icone="supprimer" disabled={!remplies} onClick={vider} data-essai="vider-rapport">Vider les zones</Bouton>
          <Bouton variante="secondaire" icone="fichier" onClick={imprimer} data-essai="imprimer-rapport">Imprimer</Bouton>
          <Bouton variante="principal" icone="telecharger" etat={pdf} onClick={() => void exporter()} data-essai="exporter-pdf">Exporter en PDF</Bouton>
        </>
      )}>
      <div className="rp-bureau" ref={feuille}>
        <Feuille contenu={contenu} saisies={etude.rapport} />
      </div>
    </Page>
  );
}

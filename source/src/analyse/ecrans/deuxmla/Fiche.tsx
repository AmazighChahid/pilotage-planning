// Fiche synthèse d'une séance 2MLA (A60) : saisie (périmètre, participants, priorités, difficultés, succès, jalons clés, dates de transmission), cinq voyants (couleur déduite par l'outil, modifiable à la main, règle en infobulle), aperçu d'une page au format de la fiche de la trame, sortie en PDF et en image.
import { useMemo, useState } from "react";
import { ChampDate } from "../../../ecrans/communs";
import { telecharger } from "../../../fichiers";
import { formater } from "../../../modele";
import { Bouton, Champ, Infobulle, MarqueTon, Segmente, useDire, type EtatBouton } from "../../../ui";
import { bilanSeance, REGLES_VOYANTS, voyantsSeance } from "../../calcul";
import { useActions, useSession } from "../../etat";
import { ficheEnPdf, ficheEnPng, ficheSvg } from "../../exports/ficheSynthese";
import { modifierFiche, poserVoyant } from "../../modele";
import type { CouleurVoyant, FicheSynthese, Seance2MLA, Voyant } from "../../types";
import { COULEURS_VOYANT } from "./textes";

const VOYANTS = Object.keys(REGLES_VOYANTS) as Voyant[];
type ChampTexte = "perimetre" | "participants" | "priorites" | "difficultes" | "succes" | "jalonsCles";
const CHAMPS: { cle: ChampTexte; libelle: string; multiligne: boolean }[] = [
  { cle: "perimetre", libelle: "Périmètre", multiligne: false },
  { cle: "participants", libelle: "Participants", multiligne: false },
  { cle: "succes", libelle: "Succès", multiligne: true },
  { cle: "jalonsCles", libelle: "Jalons clés", multiligne: true },
  { cle: "priorites", libelle: "Priorités", multiligne: true },
  { cle: "difficultes", libelle: "Difficultés", multiligne: true },
];
const texteErreur = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function Fiche({ seance }: { seance: Seance2MLA }) {
  const { etude } = useSession();
  const actions = useActions();
  const dire = useDire();
  const [sortie, setSortie] = useState<{ format: "pdf" | "png"; etat: EtatBouton } | null>(null);
  const version = etude?.versions.find((v) => v.id === seance.version) ?? null;
  const couleurs = voyantsSeance(seance, version?.dateEtat ?? null);
  const svg = useMemo(() => {
    const b = bilanSeance(seance);
    return ficheSvg({ ...seance.fiche, date: seance.date, version: version?.libelle ?? seance.version, voyants: VOYANTS.map((v) => ({ libelle: REGLES_VOYANTS[v].libelle, couleur: couleurs[v] })), adherence: b.adherence, robustesse: b.robustesse, criticites: b.criticites });
  }, [seance, version, ...VOYANTS.map((v) => couleurs[v])]);
  if (!etude) return null;
  const changer = (maj: Partial<Omit<FicheSynthese, "voyants">>, geste?: string) => actions.modifier((e) => modifierFiche(e, seance.id, maj), geste);
  const poser = (voyant: Voyant, couleur: CouleurVoyant | null) => actions.modifier((e) => poserVoyant(e, seance.id, voyant, couleur));
  const nom = `Synthèse 2MLA ${formater(seance.date, "AAAA-MM-JJ")}`;
  const sortir = async (format: "pdf" | "png") => {
    setSortie({ format, etat: "chargement" });
    try {
      const blob = format === "pdf" ? await ficheEnPdf(svg) : await ficheEnPng(svg);
      telecharger(`${nom}.${format}`, blob);
      setSortie({ format, etat: "succes" });
      dire(`Fiche synthèse dans « ${nom}.${format} ».`, { ton: "succes" });
    } catch (e) {
      setSortie({ format, etat: "refus" });
      dire(`Fiche synthèse en ${format.toUpperCase()} impossible : ${texteErreur(e)}`, { ton: "erreur", duree: null });
    }
  };
  const etatDe = (format: "pdf" | "png"): EtatBouton => (sortie?.format === format ? sortie.etat : "repos");
  return (
    <div className="dm-fiche" data-essai="fiche">
      <div className="dm-fiche-saisie">
        <section className="an-bloc">
          <header className="an-bloc-tete"><h2>Qualité de la routine</h2><span>couleur déduite par l'outil ; « Auto » la lui rend</span></header>
          <ul className="dm-voyants">
            {VOYANTS.map((v) => {
              const regle = REGLES_VOYANTS[v];
              const couleur = couleurs[v];
              const posee = seance.fiche.voyants[v];
              return (
                <li key={v} data-essai="voyant" data-voyant={v} data-couleur={couleur ?? ""} data-posee={posee !== null}>
                  <Infobulle contenu={<span className="dm-regle"><b>{regle.libelle}</b><span>Vert : {regle.vert}</span><span>Jaune : {regle.jaune}</span><span>Rouge : {regle.rouge}</span></span>}>
                    <span className="dm-voyant-nom" tabIndex={0}>{couleur ? <MarqueTon ton={COULEURS_VOYANT[couleur].ton} taille={14} /> : <MarqueTon ton="discret" taille={14} />}{regle.libelle}</span>
                  </Infobulle>
                  <Segmente libelle={regle.libelle} taille="petit" valeur={posee ?? "auto"} onChange={(c) => poser(v, c === "auto" ? null : c)} options={[{ valeur: "auto", libelle: posee === null && couleur ? `Auto · ${COULEURS_VOYANT[couleur].libelle}` : "Auto" }, { valeur: "vert", libelle: "Vert" }, { valeur: "jaune", libelle: "Jaune" }, { valeur: "rouge", libelle: "Rouge" }]} />
                </li>
              );
            })}
          </ul>
          <div className="dm-transmissions">
            <ChampDate libelle="Support transmis le" aide="Voyant Préparation" valeur={seance.fiche.supportTransmis} onChange={(supportTransmis) => changer({ supportTransmis })} />
            <ChampDate libelle="Compte rendu transmis le" aide="Voyant Compte rendu" valeur={seance.fiche.compteRenduTransmis} onChange={(compteRenduTransmis) => changer({ compteRenduTransmis })} />
          </div>
        </section>
        <section className="an-bloc">
          <header className="an-bloc-tete"><h2>Contenu de la fiche</h2></header>
          <div className="dm-fiche-champs">
            {CHAMPS.map((c) => <Champ key={c.cle} libelle={c.libelle} multiligne={c.multiligne} valeur={seance.fiche[c.cle]} onChange={(t) => changer({ [c.cle]: t }, `fiche:${seance.id}:${c.cle}`)} />)}
          </div>
        </section>
      </div>
      <div className="dm-fiche-apercu">
        <div className="dm-fiche-actions">
          <span>Aperçu · A4 paysage</span>
          <Bouton variante="secondaire" taille="petit" icone="image" etat={etatDe("png")} onClick={() => void sortir("png")} data-essai="fiche-png">Image</Bouton>
          <Bouton variante="principal" taille="petit" icone="exporter" etat={etatDe("pdf")} onClick={() => void sortir("pdf")} data-essai="fiche-pdf">PDF</Bouton>
        </div>
        <img className="dm-fiche-page" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt={`Fiche synthèse 2MLA du ${formater(seance.date, "JJ/MM/AAAA")}`} data-essai="fiche-apercu" />
      </div>
    </div>
  );
}

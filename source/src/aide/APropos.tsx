// Fenêtre « À propos de Master plan » : version et date de construction, mentions légales, licence Apache 2.0 et son texte, composants tiers, journal des versions (CHANGELOG.md de app\, embarqué tel quel). Les mentions sont partagées avec « À propos d'Analyse planning ».
import { useState } from "react";
import journalMaster from "../../CHANGELOG.md?raw";
import licence from "../../LICENSE?raw";
import { Bouton, Fenetre } from "../ui";
import "./apropos.css";

const COMPOSANTS: [string, string][] = [
  ["Lecteur des fichiers .mpp, repris de mpp-viewer, dérivé de MPXJ", "LGPL 2.1 ou ultérieure ; ses sources sont jointes au paquet de diffusion"],
  ["cfb", "Apache 2.0"],
  ["React, Motion, Immer, fflate, ExcelJS, jsPDF, svg2pdf.js, PptxGenJS, Floating UI, TanStack Virtual", "MIT"],
];

/** Versions d'un journal : titre de chaque « ## » et ses lignes, puces « - » comprises. */
const versions = (texte: string) => texte.split(/^## /m).slice(1).map((bloc) => {
  const [titre, ...lignes] = bloc.trim().split(/\r?\n/);
  return { titre, lignes: lignes.filter((l) => l.trim()).map((l) => ({ puce: l.startsWith("- "), texte: l.replace(/^- /, "") })) };
});

/** Mentions d'un outil : propriété, licence et son texte, composants tiers, son journal des versions. */
export function Mentions({ outil, journal, essai }: { outil: string; journal: string; essai: string }) {
  const [licenceOuverte, setLicenceOuverte] = useState(false);
  return (
    <div className="ai-apropos" data-essai={essai}>
      <section>
        <h3>Propriété</h3>
        <p>© 2025-2026 ABII (Artificial and Business Intelligence Industry), SAS, SIREN 849 614 557.</p>
        <p>Auteur : Jonathan Benabdallah.</p>
      </section>
      <section>
        <h3>Licence</h3>
        <p>{outil} est sous licence Apache 2.0 : vous pouvez l'utiliser, le modifier et le redistribuer librement, à condition de conserver la mention de propriété, le fichier NOTICE et la licence.</p>
        <Bouton taille="petit" variante="secondaire" icone={licenceOuverte ? "chevronHaut" : "chevronBas"} onClick={() => setLicenceOuverte(!licenceOuverte)} data-essai="licence-complete">{licenceOuverte ? "Masquer la licence" : "Lire la licence complète"}</Bouton>
        {licenceOuverte && <pre className="ai-licence" data-essai="texte-licence">{licence}</pre>}
      </section>
      <section>
        <h3>Composants tiers</h3>
        <dl className="ai-composants">
          {COMPOSANTS.map(([nom, sa]) => <div key={nom}><dt>{nom}</dt><dd>{sa}</dd></div>)}
        </dl>
      </section>
      <section>
        <h3>Journal des versions</h3>
        <div className="ai-journal" data-essai="journal">
          {versions(journal).map((v) => (
            <article key={v.titre}>
              <h4>{v.titre}</h4>
              {v.lignes.filter((l) => !l.puce).map((l) => <p key={l.texte}>{l.texte}</p>)}
              <ul>{v.lignes.filter((l) => l.puce).map((l) => <li key={l.texte}>{l.texte}</li>)}</ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

export function APropos({ ouverte, fermer }: { ouverte: boolean; fermer: () => void }) {
  return (
    <Fenetre ouverte={ouverte} onFermer={fermer} titre="À propos de Master plan" description={`Version ${__VERSION__} · construite le ${__CONSTRUCTION__}`} largeur={640} pied={<Bouton variante="principal" onClick={fermer}>Fermer</Bouton>}>
      <Mentions outil="Master plan" journal={journalMaster} essai="apropos" />
    </Fenetre>
  );
}

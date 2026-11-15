// Onglet Page (F29, F36, F37) : format, dimensions, marge, fond, zébrage ; titre, sous-titre, chiffres clés ; en-têtes et pieds ; logo.
import { useRef } from "react";
import { useSession } from "../../etat";
import type { Graphique } from "../../types";
import { Bascule, Bouton, Champ, ChampNombre, Liste } from "../../ui";
import { ChoixCouleur, Note, Rang, Section, useGraphique } from "./controles";

type Format = Graphique["page"]["format"];
// Formats proposés et largeur de page qu'ils posent (paysage, 96 px au pouce pour A4 et A3).
const FORMATS: { valeur: Format; libelle: string; detail: string; largeur: number | null }[] = [
  { valeur: "auto", libelle: "Automatique", detail: "Hauteur selon le contenu", largeur: null },
  { valeur: "16:9", libelle: "16:9", detail: "Diapositive large · 1280 × 720", largeur: 1280 },
  { valeur: "4:3", libelle: "4:3", detail: "Diapositive · 1024 × 768", largeur: 1024 },
  { valeur: "A4", libelle: "A4 paysage", detail: "1123 × 794", largeur: 1123 },
  { valeur: "A3", libelle: "A3 paysage", detail: "1587 × 1123", largeur: 1587 },
  { valeur: "perso", libelle: "Personnalisé", detail: "Largeur et hauteur saisies", largeur: null },
];
const COTES: { cle: "gauche" | "centre" | "droite"; libelle: string }[] = [{ cle: "gauche", libelle: "À gauche" }, { cle: "centre", libelle: "Au centre" }, { cle: "droite", libelle: "À droite" }];

export function OngletPage() {
  const { doc, regler } = useGraphique();
  const { scene } = useSession();
  const choix = useRef<HTMLInputElement>(null);
  const g = doc!.graphique;
  const p = g.page;
  const page = (correctif: Partial<Graphique["page"]>, geste?: string) => regler((x) => ({ page: { ...x.page, ...correctif } }), geste);
  const changerFormat = (format: Format) => page({ format, largeur: FORMATS.find((f) => f.valeur === format)?.largeur ?? p.largeur, hauteur: format === "perso" ? (p.hauteur ?? scene?.pages[0]?.h ?? 720) : p.hauteur });
  const lireLogo = (fichier: File | undefined) => {
    if (!fichier) return;
    const lecteur = new FileReader();
    lecteur.onload = () => regler(() => ({ logo: String(lecteur.result) }));
    lecteur.readAsDataURL(fichier);
  };
  return (
    <>
      <Section titre="Format">
        <Rang libelle="Format" essai="page-format">
          <Liste libelle="Format de la page" libelleMasque valeur={p.format} options={FORMATS.map(({ valeur, libelle, detail }) => ({ valeur, libelle, detail }))} onChange={changerFormat} />
        </Rang>
        <Rang libelle="Dimensions" essai="page-dimensions">
          <div className="pp-duo">
            <ChampNombre libelle="Largeur" libelleMasque valeur={p.largeur} min={400} max={4000} pas={10} unite="px" onChange={(n) => n !== null && page({ largeur: n }, "page:largeur")} />
            <ChampNombre libelle="Hauteur" libelleMasque valeur={p.format === "perso" ? p.hauteur : (scene?.pages[0]?.h ?? null)} desactive={p.format !== "perso"} min={200} max={4000} pas={10} unite="px" onChange={(n) => n !== null && page({ hauteur: n }, "page:hauteur")} />
          </div>
        </Rang>
        <Rang libelle="Marge" essai="page-marge">
          <ChampNombre libelle="Marge" libelleMasque valeur={p.marge} min={0} max={200} unite="px" onChange={(n) => n !== null && page({ marge: n }, "page:marge")} />
        </Rang>
        <Rang libelle="Fond" essai="page-fond">
          <ChoixCouleur libelle="Fond de page" valeur={p.fond} nuancier={g.palette} onChange={(fond) => page({ fond: fond ?? "#FFFFFF" })} />
        </Rang>
        <div data-essai="page-zebre">
          <Bascule libelle="Zébrage" aide="Une ligne sur deux légèrement teintée" active={p.zebre} onChange={(zebre) => page({ zebre })} />
        </div>
      </Section>
      <Section titre="Titre" action={<Bascule libelle="Affiché" active={g.titre.afficher} onChange={(afficher) => regler((x) => ({ titre: { ...x.titre, afficher } }))} />}>
        <Rang libelle="Titre" essai="page-titre">
          <Champ libelle="Titre" libelleMasque valeur={g.titre.texte} placeholder={doc!.titre} onChange={(texte) => regler((x) => ({ titre: { ...x.titre, texte } }), "page:titre")} />
        </Rang>
        <Rang libelle="Sous-titre" essai="page-soustitre">
          <Champ libelle="Sous-titre" libelleMasque valeur={g.titre.sousTitre} placeholder="Calculé : sous-projets, phases, date d'état" onChange={(sousTitre) => regler((x) => ({ titre: { ...x.titre, sousTitre } }), "page:sousTitre")} />
        </Rang>
        <Bascule libelle="Chiffres clés" aide="Sous-projets, phases, jalons atteints, avancement" active={g.titre.chiffres} onChange={(chiffres) => regler((x) => ({ titre: { ...x.titre, chiffres } }))} />
      </Section>
      {(["entete", "pied"] as const).map((zone) => (
        <Section key={zone} titre={zone === "entete" ? "En-tête" : "Pied de page"}>
          <div className="pp-trio" data-essai={`page-${zone}`}>
            {COTES.map(({ cle, libelle }) => (
              <Champ key={cle} libelle={`${zone === "entete" ? "En-tête" : "Pied"} ${libelle.toLowerCase()}`} libelleMasque placeholder={libelle} valeur={g[zone][cle]} onChange={(texte) => regler((x) => { const textes = { ...x[zone], [cle]: texte }; return zone === "entete" ? { entete: textes } : { pied: textes }; }, `page:${zone}:${cle}`)} />
            ))}
          </div>
        </Section>
      ))}
      <Section titre="Logo">
        <div className="pp-logo" data-essai="page-logo">
          <div className="pp-logo-cadre" style={{ background: p.fond }}>{g.logo ? <img src={g.logo} alt="Logo de la page" /> : <span>Aucun logo</span>}</div>
          <div className="pp-logo-actions">
            <Bouton taille="petit" icone="image" onClick={() => choix.current?.click()}>{g.logo ? "Changer" : "Choisir une image"}</Bouton>
            {g.logo && <Bouton taille="petit" variante="discret" icone="supprimer" onClick={() => regler(() => ({ logo: null }))}>Retirer</Bouton>}
          </div>
          <input ref={choix} type="file" accept="image/png,image/jpeg,image/svg+xml,image/gif,image/webp" hidden onChange={(e) => { lireLogo(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        <Note>Posé en haut à droite de la page, 120 × 40 px au plus.</Note>
      </Section>
    </>
  );
}

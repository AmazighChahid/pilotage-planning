// Cellules éditables de la revue 2MLA (A55, A72) : réponse (Oui, Non, N/A), cause, criticité, date de re-prévision, texte, case « revue », « Fait » ; date du planning en lecture seule avec ses dates précédentes au survol (A69). À la souris : un clic ouvre le menu ou le champ ; au clavier : Tab pour aller de cellule en cellule, une lettre pour répondre (O, N, A ; C, S, P), Suppr pour vider ou reprendre la proposition, Entrée pour ouvrir le menu. La réponse proposée par l'outil (bord en tirets, « auto ») se distingue de la réponse saisie (pleine), et son infobulle la justifie date par date ; une valeur reprise de la séance précédente est surlignée.
import { useState, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { enIso, lireIso } from "../../../modele";
import type { Instant } from "../../../types";
import { Icone, Infobulle, Menu, type ElementMenu } from "../../../ui";
import type { Cause, Criticite, Reponse } from "../../types";
import { CRITICITES, REPONSES, type InfobulleReponse } from "./textes";

// Lettre tapée sur une cellule : la valeur qu'elle choisit.
function parTouche<T extends string>(table: Record<T, { touche: string }>, touche: string): T | undefined {
  return (Object.keys(table) as T[]).find((v) => table[v].touche === touche.toUpperCase());
}

// Bouton d'une cellule sous son infobulle (aucune si `infobulle` est null) : il passe au bouton la référence et les gestionnaires que lui donne le menu (comme BoutonIcone).
function BoutonInfobulle({ infobulle, ...bouton }: { infobulle: ReactNode } & ComponentProps<"button">) {
  const element = <button type="button" {...bouton} />;
  return infobulle === null ? element : <Infobulle contenu={infobulle}>{element}</Infobulle>;
}

/** Infobulle d'une réponse : tableau sans bordure des dates jugées, D et F en tête de ligne, version précédente → version revue, écart coloré ; puis ses notes. */
function Jugement({ infobulle: b }: { infobulle: InfobulleReponse }) {
  return (
    <span className="dm-jugement">
      {b.lignes.length > 0 && (
        <table className="dm-jugement-table">
          <thead><tr><th /><th scope="col">{b.precedente}<small>prévu</small></th><th aria-hidden="true">→</th><th scope="col">{b.revue}<small>{b.mesure}</small></th><th scope="col"><span className="lecteur">Écart</span></th></tr></thead>
          <tbody>
            {b.lignes.map((l) => (
              <tr key={l.date}>
                <th scope="row" aria-label={l.date === "debut" ? "Début" : "Fin"}>{l.date === "debut" ? "D" : "F"}</th>
                <td className="chiffres">{l.avant}</td>
                <td aria-hidden="true">→</td>
                <td className="chiffres">{l.apres}{l.reel && <small>réel {l.reel}</small>}</td>
                <td className={`chiffres dm-ecart ${l.ton}`}>{l.ecart}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {b.notes.map((note) => <span key={note}>{note}</span>)}
    </span>
  );
}

/** Réponse d'adhérence ou de robustesse : proposée par l'outil, ou saisie ; au survol, ce qui la justifie, en tableau des dates jugées, et ce que l'outil proposait quand la saisie s'en écarte (`infobulle`) ; celle d'une tâche nouvelle (`horsTaux`) est barrée : elle ne compte pas (R-nouvelle-2mla). */
export function CelluleReponse({ valeur, propose, onChange, libelle, essai, infobulle, horsTaux = false }: { valeur: Reponse | null; propose: Reponse | null; onChange: (r: Reponse | null) => void; libelle: string; essai: string; infobulle: InfobulleReponse; horsTaux?: boolean }) {
  const proposee = valeur !== null && valeur === propose;
  const elements: ElementMenu[] = [
    { type: "titre", libelle },
    ...(Object.keys(REPONSES) as Reponse[]).map((r) => ({ libelle: REPONSES[r].libelle, raccourci: REPONSES[r].touche, coche: valeur === r, action: () => onChange(r) })),
    { type: "separateur" },
    propose !== null ? { libelle: `Reprendre la proposition (${REPONSES[propose].libelle})`, icone: "actualiser" as const, desactive: proposee, action: () => onChange(propose) } : { libelle: "À renseigner", icone: "supprimer" as const, desactive: valeur === null, action: () => onChange(null) },
  ];
  const toucher = (e: KeyboardEvent<HTMLElement>) => {
    const r = parTouche(REPONSES, e.key);
    if (r) onChange(r);
    else if (e.key === "Delete" || e.key === "Backspace") onChange(propose);
    else return;
    e.preventDefault();
  };
  return (
    <Menu elements={elements}>
      <BoutonInfobulle infobulle={infobulle.lignes.length || infobulle.notes.length ? <Jugement infobulle={infobulle} /> : null} className={`dm-cel dm-rep ${valeur ?? "sans"}${proposee ? " proposee" : ""}${horsTaux ? " hors-taux" : ""}`} onKeyDown={toucher} aria-label={`${libelle} : ${valeur ? REPONSES[valeur].libelle : "à renseigner"}${proposee ? ", proposée par l'outil" : ""}${horsTaux ? ", hors des taux (activité nouvelle)" : ""}`} data-essai={essai} data-valeur={valeur ?? ""} data-proposee={proposee} data-hors-taux={horsTaux || undefined}>
        {valeur ? REPONSES[valeur].libelle : "—"}
        {proposee && <small>auto</small>}
      </BoutonInfobulle>
    </Menu>
  );
}

/** Cause du retard, prise dans la liste de l'étude ; une cause hors liste (retirée depuis) reste lisible. */
export function CelluleCause({ valeur, causes, aDonner, onChange }: { valeur: string | null; causes: Cause[]; aDonner: boolean; onChange: (c: string | null) => void }) {
  const horsListe = valeur !== null && !causes.some((c) => c.code === valeur);
  const elements: ElementMenu[] = [
    { type: "titre", libelle: "Cause du retard / décalage" },
    ...causes.map((c) => ({ libelle: c.code, coche: valeur === c.code, action: () => onChange(c.code) })),
    { type: "separateur" },
    { libelle: "Aucune cause", desactive: valeur === null, action: () => onChange(null) },
  ];
  const toucher = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Delete" && e.key !== "Backspace") return;
    e.preventDefault();
    onChange(null);
  };
  const description = causes.find((c) => c.code === valeur)?.description;
  return (
    <Menu elements={elements}>
      <button type="button" className={`dm-cel dm-cause${valeur ? "" : " sans"}${aDonner ? " a-donner" : ""}${horsListe ? " hors" : ""}`} onKeyDown={toucher} title={horsListe ? "Cause retirée de la liste de l'étude : elle reste sur la ligne et compte dans le bilan" : aDonner ? "« Non » sans cause : la cause reste à donner" : description || undefined} data-essai="cel-cause">
        {aDonner && <Icone nom="avertissement" taille={12} />}
        <span>{valeur ?? (aDonner ? "Cause à donner" : "—")}</span>
        {horsListe && <small className="dm-retiree">retirée</small>}
        <Icone nom="chevronBas" taille={12} />
      </button>
    </Menu>
  );
}

/** Criticité de l'impact. */
export function CelluleCriticite({ valeur, onChange }: { valeur: Criticite | null; onChange: (c: Criticite | null) => void }) {
  const elements: ElementMenu[] = [
    { type: "titre", libelle: "Impact / criticité" },
    ...(Object.keys(CRITICITES) as Criticite[]).map((c) => ({ libelle: CRITICITES[c].libelle, raccourci: CRITICITES[c].touche, coche: valeur === c, action: () => onChange(c) })),
    { type: "separateur" },
    { libelle: "Aucune", desactive: valeur === null, action: () => onChange(null) },
  ];
  const toucher = (e: KeyboardEvent<HTMLElement>) => {
    const c = parTouche(CRITICITES, e.key);
    if (c) onChange(c);
    else if (e.key === "Delete" || e.key === "Backspace") onChange(null);
    else return;
    e.preventDefault();
  };
  return (
    <Menu elements={elements}>
      <button type="button" className={`dm-cel dm-crit ${valeur ?? "sans"}`} onKeyDown={toucher} data-essai="cel-criticite">{valeur ? CRITICITES[valeur].libelle : "—"}</button>
    </Menu>
  );
}

/** Date de re-prévision, au sélecteur du navigateur ; reprise de la séance précédente : surlignée. */
export function CelluleDate({ valeur, reprise, onChange, libelle }: { valeur: Instant | null; reprise: boolean; onChange: (d: Instant | null) => void; libelle: string }) {
  const champ = <input type="date" className={`dm-cel dm-date${reprise ? " reprise" : ""}`} aria-label={libelle} value={valeur === null ? "" : enIso(valeur)} onChange={(e) => onChange(lireIso(e.target.value))} data-essai="cel-date" />;
  return reprise ? <Infobulle contenu="Reprise de la séance précédente">{champ}</Infobulle> : champ;
}

/** Texte saisi sur place : validé par Entrée ou en quittant le champ, Échap rend la valeur d'avant. */
export function CelluleTexte({ valeur, onChange, libelle, essai }: { valeur: string; onChange: (t: string) => void; libelle: string; essai?: string }) {
  const [saisie, setSaisie] = useState<string | null>(null);
  const valider = () => {
    if (saisie !== null && saisie.trim() !== valeur) onChange(saisie.trim());
    setSaisie(null);
  };
  const toucher = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.currentTarget.blur();
    else if (e.key === "Escape") {
      e.stopPropagation();
      setSaisie(null);
    }
  };
  return <input type="text" className="dm-cel dm-texte" aria-label={libelle} placeholder="—" value={saisie ?? valeur} onChange={(e) => setSaisie(e.target.value)} onBlur={valider} onKeyDown={toucher} title={valeur || undefined} data-essai={essai} />;
}

/** A69 : date du planning, en lecture seule ; au survol ou au focus, sa date dans la version précédente (`infobulle`), sans infobulle s'il n'y en a pas. */
export function CelluleDatePlanning({ texte, infobulle, essai }: { texte: string; infobulle: string | null; essai: string }) {
  const date = <span className="dm-date-planning chiffres" tabIndex={0} data-essai={essai}>{texte}</span>;
  return infobulle === null ? date : <Infobulle contenu={infobulle}>{date}</Infobulle>;
}

/** A72 : « Fait », déclaré par le titulaire : un clic passe de non déclaré à fait, puis à non fait, puis à non déclaré ; O pour fait, N pour non fait, Suppr pour ne rien déclarer. */
export function CelluleFait({ valeur, onChange }: { valeur: boolean | undefined; onChange: (v: boolean | undefined) => void }) {
  const toucher = (e: KeyboardEvent<HTMLElement>) => {
    const touche = e.key.toUpperCase();
    if (touche === "O") onChange(true);
    else if (touche === "N") onChange(false);
    else if (e.key === "Delete" || e.key === "Backspace") onChange(undefined);
    else return;
    e.preventDefault();
  };
  const suivante = valeur === undefined ? true : valeur ? false : undefined;
  return (
    <button type="button" role="checkbox" aria-checked={valeur === undefined ? "mixed" : valeur} aria-label={`Fait : ${valeur === undefined ? "non déclaré" : valeur ? "oui" : "non"}`} className={`dm-cel dm-fait${valeur === undefined ? " sans" : valeur ? " oui" : " non"}`} onClick={() => onChange(suivante)} onKeyDown={toucher} data-essai="cel-fait" data-valeur={valeur === undefined ? "" : valeur ? "oui" : "non"}>
      {valeur === undefined ? "—" : valeur ? <><Icone nom="coche" taille={14} />Oui</> : "Non"}
    </button>
  );
}

/** Tâche passée en revue pendant la réunion. */
export function CelluleRevue({ valeur, onChange }: { valeur: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={valeur} aria-label="Revue en réunion" className={`dm-cel dm-coche${valeur ? " cochee" : ""}`} onClick={() => onChange(!valeur)} data-essai="cel-revue">
      {valeur && <Icone nom="coche" taille={14} />}
    </button>
  );
}

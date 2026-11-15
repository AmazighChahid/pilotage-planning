// Moteur : d'un document et d'un instantané, la vue à mettre en page — items résolus, style en cascade et provenance, masques, couloirs, glissements, liens, légende, bilan.
import type { BilanSource, ChampSource, DocumentMP, Element, EntreeLegende, Instant, ItemVue, Origine, PlanningFige, SegmentVue, Style, Symbole, TacheLue, TypeLien, Valeur, Vue } from "../types";
import { afficherValeur, dureeJours, ecartJours, estVrai, fiche, indexer, libelleCourt, liaisons, proprietaire, repond, tachesElement, typeDe } from "../modele";

// Nom des symboles de jalon, pour la légende.
const SYMBOLES: Record<Symbole, string> = { losange: "losange", triangle: "triangle", triangleBas: "triangle pointe en bas", rond: "rond", carre: "carré", etoile: "étoile", drapeau: "drapeau", hexagone: "hexagone", croix: "croix", coche: "coche", fleche: "flèche", goutte: "goutte" };

// Une source à l'instantané : son rang, son planning, ses tâches par clé, celles de l'instantané de comparaison.
interface SourceVue { nom: string; rang: number; planning: PlanningFige; index: Map<string, TacheLue>; avant: Map<string, TacheLue> }
// Un item en cours de calcul : son élément, sa première tâche liée, son rang dans l'ordre du planning, les règles qui l'ont touché.
interface Travail { element: Element; item: ItemVue; premiere: TacheLue; base: [number, number]; regles: string[] }

// Segments d'un élément et son étendue (R-element-segments) : début le plus tôt, fin la plus tardive, avancement pondéré par les durées.
function etendue(taches: TacheLue[]): { segments: SegmentVue[]; debut: Instant; fin: Instant; avancement: number } | null {
  const segments = taches
    .filter((t) => t.debut !== null || t.fin !== null)
    .map((t) => ({ cle: t.cle, nom: t.nom, debut: (t.debut ?? t.fin)!, fin: (t.fin ?? t.debut)!, avancement: t.avancement ?? 0 }))
    .sort((a, b) => a.debut - b.debut);
  if (segments.length === 0) return null;
  const duree = segments.reduce((s, x) => s + x.fin - x.debut, 0);
  const avancement = duree > 0 ? segments.reduce((s, x) => s + x.avancement * (x.fin - x.debut), 0) / duree : segments.reduce((s, x) => s + x.avancement, 0) / segments.length;
  return { segments, debut: Math.min(...segments.map((x) => x.debut)), fin: Math.max(...segments.map((x) => x.fin)), avancement };
}

// Ordre de deux valeurs : vides en dernier, nombres par valeur, textes à la française.
function comparer(a: Valeur, b: Valeur): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  return typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "fr", { numeric: true });
}

/** Vue d'un instantané (le courant par défaut) ; un document sans instantané donne une vue vide. */
export function calculerVue(doc: DocumentMP, instantane: string = doc.courant): Vue {
  const g = doc.graphique;
  const rang = doc.instantanes.findIndex((i) => i.id === instantane);
  const inst = doc.instantanes[rang];
  if (!inst) return { instantane, dateEtat: null, items: [], nonRattachees: [], bilan: {}, legende: [], nomsCouloirs: {} };
  // Comparaison : l'instantané choisi, sinon le précédent (R-glissement).
  const compare = g.comparerA === null ? doc.instantanes[rang - 1] : doc.instantanes.find((i) => i.id === g.comparerA && i.id !== inst.id);
  const dateEtat = inst.date;
  const sources = new Map<string, SourceVue>();
  doc.sources.forEach((s, n) => {
    const planning = inst.plannings[s.id];
    if (planning) sources.set(s.id, { nom: s.nom, rang: n, planning, index: indexer(planning.taches), avant: indexer(compare?.plannings[s.id]?.taches ?? []) });
  });
  const champsConnus: ChampSource[] = [...sources.values()].flatMap((s) => s.planning.champs);

  // 1. Items : un par élément dont au moins une tâche est présente (R-element-segments, R-tache-disparue) ; un élément saisi a pour tâche ses valeurs (R-element-saisi).
  const travaux: Travail[] = [];
  for (const e of g.elements) {
    const s = sources.get(e.source);
    if (!s) continue;
    const taches = tachesElement(e, inst, s.index);
    const c = etendue(taches);
    if (!c) continue;
    const premiere = taches[0];
    const nom = e.nom ?? premiere.nom;
    const avant = compare ? etendue(tachesElement(e, compare, s.avant)) : null;
    const refs = taches.flatMap((t) => (typeof t.champs.debutRef === "number" && typeof t.champs.finRef === "number" ? [{ debut: t.champs.debutRef, fin: t.champs.finRef }] : []));
    const echeances = taches.flatMap((t) => (typeof t.champs.echeance === "number" ? [t.champs.echeance] : []));
    const item: ItemVue = {
      id: e.id,
      source: e.source,
      genre: e.genre,
      nom,
      court: e.court ?? libelleCourt(nom),
      segments: c.segments,
      debut: c.debut,
      fin: c.fin,
      avancement: c.avancement,
      atteint: e.genre === "jalon" && (c.avancement >= 100 || taches.some((t) => typeof t.champs.finReel === "number")),
      reference: refs.length ? { debut: Math.min(...refs.map((r) => r.debut)), fin: Math.max(...refs.map((r) => r.fin)) } : null,
      echeance: echeances.length ? Math.min(...echeances) : null,
      critique: taches.some((t) => estVrai(t.champs.critique ?? null)),
      precedent: avant ? { debut: avant.debut, fin: avant.fin, glissement: ecartJours(avant.fin, c.fin) } : null,
      // 2. Champs : ceux de la première tâche liée, avec le nom, l'étendue et le nom de la nature de l'élément.
      champs: { ...fiche(premiere, { source: s.nom, index: s.index }), nom, debut: c.debut, fin: c.fin, avancement: c.avancement, duree: dureeJours(c.debut, c.fin), nature: g.natures.find((n) => n.id === e.nature)?.nom ?? null },
      style: g.barre,
      provenance: {},
      masque: false,
      raisonMasque: null,
      majeur: false,
      porteur: null,
      couloirs: [],
      ligne: null,
      liens: [],
      legende: null,
    };
    travaux.push({ element: e, item, premiere, base: [s.rang, Math.min(...taches.map((t) => t.rang))], regles: [] });
  }
  // Ordre du planning : sources dans leur ordre, puis rang de la première tâche.
  travaux.sort((a, b) => a.base[0] - b.base[0] || a.base[1] - b.base[1]);

  // 3. Couloirs : clé hiérarchique « champ=valeur/… », libellé saisi ou calculé ; puis ordre des items selon le tri des couloirs et du graphique.
  const nomsCouloirs: Record<string, string> = {};
  const parNiveau = g.couloirs.map(() => new Map<string, { valeur: Valeur; premier: number }>());
  travaux.forEach((t, n) => {
    const s = sources.get(t.item.source)!;
    let cle = "";
    t.item.couloirs = g.couloirs.map((r, niveau) => {
      const valeur = r.champ === "source" ? t.item.source : (t.item.champs[r.champ] ?? null);
      cle = `${cle}${cle ? "/" : ""}${r.champ}=${valeur ?? ""}`;
      const libelle = r.champ === "source" ? s.nom : afficherValeur(valeur, typeDe(r.champ, s.planning.champs));
      nomsCouloirs[cle] = g.nomsCouloirs[cle] ?? libelle;
      if (!parNiveau[niveau].has(cle)) parNiveau[niveau].set(cle, { valeur: r.champ === "source" ? s.nom : valeur, premier: n });
      return cle;
    });
  });
  const positions = g.couloirs.map((r, niveau) => {
    const sens = r.tri === "decroissant" ? -1 : 1;
    // Les couloirs rangés à la main passent d'abord, dans leur ordre ; les autres suivent selon le tri.
    const rang = new Map((r.ordre ?? []).map((cle, i) => [cle, i]));
    const place = (cle: string) => rang.get(cle) ?? rang.size;
    const liste = [...parNiveau[niveau]].sort(([ca, a], [cb, b]) => place(ca) - place(cb) || (r.tri === "source" ? 0 : sens * comparer(a.valeur, b.valeur)) || a.premier - b.premier);
    return new Map(liste.map(([cle], i) => [cle, i]));
  });
  const tri = g.tri;
  travaux.sort((a, b) => {
    for (let i = 0; i < positions.length; i++) {
      const d = positions[i].get(a.item.couloirs[i])! - positions[i].get(b.item.couloirs[i])!;
      if (d) return d;
    }
    return tri ? (tri.sens === "croissant" ? 1 : -1) * comparer(a.item.champs[tri.champ] ?? null, b.item.champs[tri.champ] ?? null) : 0;
  });

  // 4. Couleur par champ, barres seulement (les jalons gardent leur style) : `nature`, la couleur de la nature (R-nature) ; tout autre champ, la palette attribuée tour à tour dans l'ordre des barres.
  // Par clé de légende (`nature:<id>` ou `couleur:<valeur>`) : couleur et texte.
  const teintes = new Map<string, { couleur: string; texte: string }>();
  const parNature = g.couleurPar === "nature";
  const valeurCouleur = (t: Travail): Valeur => (g.couleurPar && t.item.genre === "tache" ? (parNature ? t.element.nature : (t.item.champs[g.couleurPar] ?? null)) : null);
  const cleCouleur = (t: Travail): string | null => {
    const v = valeurCouleur(t);
    return v === null ? null : `${parNature ? "nature" : "couleur"}:${String(v)}`;
  };
  if (parNature) for (const n of g.natures) teintes.set(`nature:${n.id}`, { couleur: n.couleur, texte: n.nom });
  else if (g.couleurPar && g.palette.length) {
    const type = typeDe(g.couleurPar, champsConnus);
    for (const t of travaux) {
      const cle = cleCouleur(t);
      if (cle !== null && !teintes.has(cle)) teintes.set(cle, { couleur: g.palette[teintes.size % g.palette.length], texte: afficherValeur(valeurCouleur(t), type) });
    }
  }

  // 5. Style en cascade et provenance (R-cascade-style, R-provenance) : gabarit, palette, règles dans l'ordre, retouche ; masque, majeur, ligne.
  for (const t of travaux) {
    const it = t.item;
    const retouche = g.retouches[it.id] ?? {};
    const base = it.genre === "jalon" ? g.jalon : g.barre;
    const style: Style = { ...base };
    const provenance: ItemVue["provenance"] = { masque: "gabarit", majeur: "gabarit" };
    for (const k of Object.keys(base) as (keyof Style)[]) provenance[k] = "gabarit";
    // Fixe les propriétés données et note leur origine.
    const poser = (partiel: Partial<Style>, origine: Origine) => {
      for (const k of Object.keys(partiel) as (keyof Style)[]) {
        if (partiel[k] === undefined) continue;
        Object.assign(style, { [k]: partiel[k] });
        provenance[k] = origine;
      }
    };
    const cle = cleCouleur(t);
    const teinte = cle === null ? undefined : teintes.get(cle);
    if (cle !== null && teinte) {
      poser({ couleur: teinte.couleur }, "palette");
      it.legende = cle;
    }
    let parRegle = false;
    for (const r of g.regles) {
      if (!r.active || (r.cible === "taches" && it.genre !== "tache") || (r.cible === "jalons" && it.genre !== "jalon") || !repond(r.filtre, it.champs, dateEtat)) continue;
      poser(r.style, { regle: r.id });
      if (r.masquer) {
        parRegle = true;
        provenance.masque = { regle: r.id };
      }
      if (r.majeur) {
        it.majeur = true;
        provenance.majeur = { regle: r.id };
      }
      if (Object.keys(r.style).length) {
        it.legende = `regle:${r.id}`;
        t.regles.push(r.id);
      }
    }
    if (retouche.style) poser(retouche.style, "retouche");
    // Masque : la retouche décide (masquer ou rétablir), sinon une règle, sinon le filtre d'affichage.
    const parFiltre = g.filtre !== null && !repond(g.filtre, it.champs, dateEtat);
    it.raisonMasque = retouche.masque === true ? "retouche" : retouche.masque === false ? null : parRegle ? "regle" : parFiltre ? "filtre" : null;
    it.masque = it.raisonMasque !== null;
    if (retouche.masque !== undefined) provenance.masque = "retouche";
    if (retouche.majeur !== undefined) {
      it.majeur = retouche.majeur;
      provenance.majeur = "retouche";
    }
    if (it.legende === null && it.genre === "jalon") it.legende = `symbole:${style.symbole}`;
    it.style = style;
    it.provenance = provenance;
    it.ligne = retouche.ligne ?? (g.lignePar ? `${g.lignePar}=${it.champs[g.lignePar] ?? ""}` : null);
  }

  // 6. Porteur d'un jalon en frise (R-jalon-porteur) : la barre visible de sa source qui couvre sa tâche.
  if (g.disposition === "frise" && g.afficher.jalonsSurLignes) {
    for (const [id, s] of sources) {
      const barres = liaisons(travaux.filter((t) => t.item.source === id && t.item.genre === "tache" && !t.item.masque).map((t) => t.element));
      for (const t of travaux) if (t.item.source === id && t.item.genre === "jalon") t.item.porteur = proprietaire(t.premiere.cle, barres, s.index)?.id ?? null;
    }
  }

  // 7. Liens : prédécesseurs lus dont les deux bouts sont des items, plus les liens tracés à la main.
  const parCle = new Map<string, string[]>();
  for (const t of travaux) for (const seg of t.item.segments) parCle.set(`${t.item.source}|${seg.cle}`, [...(parCle.get(`${t.item.source}|${seg.cle}`) ?? []), t.item.id]);
  const ids = new Set(travaux.map((t) => t.item.id));
  for (const t of travaux) {
    const index = sources.get(t.item.source)!.index;
    const liens = new Map<string, { de: string; type: TypeLien }>();
    for (const seg of t.item.segments) {
      // La tâche d'un élément saisi n'est pas dans le planning : elle n'a aucun prédécesseur.
      for (const l of index.get(seg.cle)?.liens ?? []) for (const de of parCle.get(`${t.item.source}|${l.de}`) ?? []) if (de !== t.item.id) liens.set(`${de}|${l.type}`, { de, type: l.type });
    }
    for (const l of g.liens) if (l.vers === t.item.id && ids.has(l.de)) liens.set(`${l.de}|${l.type}`, { de: l.de, type: l.type });
    t.item.liens = [...liens.values()];
  }

  // 8. Légende : natures ou couleurs de palette utilisées, règles qui touchent au moins un item visible, symboles de jalon ; textes saisis et entrées masquées respectés.
  const visibles = travaux.filter((t) => !t.item.masque);
  // Teinte du reste à faire d'une entrée : celle du style résolu de son premier item visible, sinon celle donnée.
  const resteDe = (cle: string, defaut: string | null): string | null => {
    const t = visibles.find((x) => x.item.legende === cle);
    return t ? t.item.style.couleurReste : defaut;
  };
  const entrees: EntreeLegende[] = [];
  for (const [cle, { couleur, texte }] of teintes) {
    if (visibles.some((t) => cleCouleur(t) === cle)) entrees.push({ cle, texte, couleur, couleurReste: resteDe(cle, g.barre.couleurReste), genre: "tache", symbole: null });
  }
  for (const r of g.regles) {
    if (!visibles.some((t) => t.regles.includes(r.id))) continue;
    const jalons = r.cible === "jalons";
    const base = jalons ? g.jalon : g.barre;
    entrees.push({ cle: `regle:${r.id}`, texte: r.legende ?? r.nom, couleur: r.style.couleur ?? base.couleur, couleurReste: resteDe(`regle:${r.id}`, r.style.couleurReste ?? base.couleurReste), genre: jalons ? "jalon" : "tache", symbole: jalons ? (r.style.symbole ?? g.jalon.symbole) : null });
  }
  for (const symbole of new Set(visibles.filter((t) => t.item.legende?.startsWith("symbole:")).map((t) => t.item.style.symbole))) {
    entrees.push({ cle: `symbole:${symbole}`, texte: symbole === g.jalon.symbole ? "Jalon" : `Jalon (${SYMBOLES[symbole]})`, couleur: g.jalon.couleur, couleurReste: resteDe(`symbole:${symbole}`, g.jalon.couleurReste), genre: "jalon", symbole });
  }
  const legende = entrees.filter((e) => !g.legende.masquees.includes(e.cle)).map((e) => ({ ...e, texte: g.legende.textes[e.cle] ?? e.texte }));

  // 9. Bilan par source et tâches non rattachées (R-couverture) : non récapitulatives couvertes par aucun élément.
  const nonRattachees: Vue["nonRattachees"] = [];
  const bilan: Record<string, BilanSource> = {};
  for (const [id, s] of sources) {
    const liees = liaisons(g.elements.filter((e) => e.source === id));
    const orphelines = s.planning.taches.filter((t) => !t.recap && !proprietaire(t.cle, liees, s.index));
    nonRattachees.push(...orphelines.map((t) => ({ source: id, cle: t.cle, nom: t.nom })));
    const siens = travaux.filter((t) => t.item.source === id);
    bilan[id] = { lues: s.planning.taches.length, elements: siens.filter((t) => t.item.genre === "tache").length, jalons: siens.filter((t) => t.item.genre === "jalon").length, nonRattachees: orphelines.length };
  }

  return { instantane: inst.id, dateEtat, items: travaux.map((t) => t.item), nonRattachees, bilan, legende, nomsCouloirs };
}

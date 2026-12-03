/**
 * Règles métier pures (sans base de données) — testées par test/regles.test.ts.
 * Référence : claude/regles-metier.md et claude/modele-donnees-reseau.md.
 */

export const INFO = 'Information à compléter';

// ---------- Localisation (règle 8) ----------
const IDF = ['75', '77', '78', '91', '92', '93', '94', '95'];
const R: Record<string, string> = {
  'Île-de-France': IDF.join(' '),
  'Hauts-de-France': '02 59 60 62 80',
  'Provence-Alpes-Côte d’Azur': '04 05 06 13 83 84',
  'Grand Est': '08 10 51 52 54 55 57 67 68 88',
  'Normandie': '14 27 50 61 76',
  'Centre-Val de Loire': '18 28 36 37 41 45',
  'Bretagne': '22 29 35 56',
  'Occitanie': '09 11 12 30 31 32 34 46 48 65 66 81 82',
  'Nouvelle-Aquitaine': '16 17 19 23 24 33 40 47 64 79 86 87',
  'Pays de la Loire': '44 49 53 72 85',
  'Auvergne-Rhône-Alpes': '01 03 07 15 26 38 42 43 63 69 73 74',
  'Bourgogne-Franche-Comté': '21 25 39 58 70 71 89 90',
};
const REGIONS: Record<string, string> = {};
for (const [nom, deps] of Object.entries(R)) for (const d of deps.split(' ')) REGIONS[d] = nom;

export type Zone = 'Paris' | 'Île-de-France' | 'Province';
export type Localisation = { departement: string | null; zone: Zone | null; region: string };

export function deduireLocalisation(cp: unknown): Localisation {
  const s = String(cp ?? '').trim();
  if (!/^[0-9]{5}$/.test(s)) return { departement: null, zone: null, region: INFO };
  const dep = s.slice(0, 2);
  if (dep === '20') return { departement: Number(s) < 20200 ? '2A' : '2B', zone: 'Province', region: 'Corse' };
  if (dep === '97' || dep === '98') return { departement: s.slice(0, 3), zone: 'Province', region: INFO };
  return { departement: dep, zone: dep === '75' ? 'Paris' : IDF.includes(dep) ? 'Île-de-France' : 'Province', region: REGIONS[dep] ?? INFO };
}

// ---------- Formats ----------
const chiffres = (s: unknown) => String(s ?? '').replace(/[^0-9]/g, '');
export const formaterTelephone = (s: string) => { const d = chiffres(s); return /^0[0-9]{9}$/.test(d) ? d.match(/[0-9]{2}/g)!.join(' ') : s; };
export const telephoneValide = (s: string | null | undefined) => !s || /^0[0-9]{9}$/.test(chiffres(s));
export const sirenNormalise = (s: string | null | undefined) => (s ? chiffres(s) : null) || null;
export const sirenValide = (s: string | null | undefined) => !s || /^[0-9]{9}$/.test(chiffres(s));
export const formaterSiren = (s: string) => { const d = chiffres(s); return d.length === 9 ? d.match(/[0-9]{3}/g)!.join(' ') : s; };
export const emailValide = (s: string | null | undefined) => !s || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
export const codePostalValide = (s: string | null | undefined) => !s || /^[0-9]{5}$/.test(s);
/** « PARIS » → « Paris », « saint-quentin » → « Saint-Quentin ». */
export const formaterNom = (s: string) => s.trim().toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

/** Recherche : accents, majuscules et espaces multiples ignorés. */
export const normaliser = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** Code technique à partir d'un libellé : « Gérant principal » → « gerant_principal ». */
export const enCode = (libelle: string, max = 60) => normaliser(libelle).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, max);

// ---------- Dates ----------
const PARIS = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Date AAAA-MM-JJ à l'heure de Paris (minuit UTC n'est pas minuit en France : `toISOString` se trompe de jour en soirée). */
export const dateIso = (d: Date) => PARIS.format(d);
export const aujourdhui = () => dateIso(new Date());
export const veille = (iso: string) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
export const enCours = (x: { dateDebut?: string | null; dateFin?: string | null }, jour = aujourdhui()) =>
  (!x.dateDebut || x.dateDebut <= jour) && (!x.dateFin || x.dateFin >= jour);
export const seChevauchent = (a: { dateDebut: string; dateFin?: string | null }, b: { dateDebut: string; dateFin?: string | null }) =>
  a.dateDebut <= (b.dateFin ?? '9999-12-31') && b.dateDebut <= (a.dateFin ?? '9999-12-31');
export const dateFr = (iso?: string | null) => {
  if (!iso) return '';
  const [a, m, j] = iso.split('-').map(Number);
  const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][m - 1];
  return (j === 1 ? '1er' : String(j)) + ' ' + mois + ' ' + a;
};

/** Regroupe une liste par clé : un index, pour ne pas reparcourir la liste à chaque élément. */
export function grouper<T, K>(liste: T[], cle: (x: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const x of liste) { const k = cle(x); const g = m.get(k); if (g) g.push(x); else m.set(k, [x]); }
  return m;
}

// ---------- Complétude (règle 10, décision du 2 décembre 2026) ----------
export const REQUIS = {
  boutique: ['nomBoutique', 'modeExploitation', 'idSociete', 'statut', 'codePostal', 'ville'],
  societe: ['raisonSociale', 'typeSociete', 'statut'],
  personne: ['nom', 'prenom', 'fonction', 'statut'],
} as const;
export const LIBELLES: Record<string, string> = {
  nomBoutique: 'Nom du centre', modeExploitation: 'Mode d’exploitation', idSociete: 'Société exploitante', statut: 'Statut',
  codePostal: 'Code postal', ville: 'Ville', raisonSociale: 'Raison sociale', typeSociete: 'Type de société', nom: 'Nom', prenom: 'Prénom', fonction: 'Fonction',
};
export type EtatFiche = { complete: boolean; manquants: string[] };
/** Une fiche est complète si ses champs obligatoires sont remplis et qu'elle n'a aucun point bloquant. */
export function etatFiche(type: keyof typeof REQUIS, fiche: Record<string, unknown>, bloquants = 0): EtatFiche {
  const manquants = REQUIS[type].filter((c) => fiche[c] == null || fiche[c] === '').map((c) => LIBELLES[c] ?? c);
  return { complete: manquants.length === 0 && bloquants === 0, manquants };
}

// ---------- Rattachement (règles 1 et 4) ----------
export type TypeSociete = 'siege' | 'franchisee';
export type Mode = 'succursale' | 'franchise';
/** Message d'erreur si le mode et le type de la société exploitante ne vont pas ensemble, sinon null. */
export function controleRattachement(mode: Mode | null, typeSociete: TypeSociete | null): string | null {
  if (!mode || !typeSociete) return null;
  if (mode === 'succursale' && typeSociete !== 'siege') return 'Une succursale est exploitée par le Siège.';
  if (mode === 'franchise' && typeSociete !== 'franchisee') return 'Une franchise est exploitée par une société franchisée.';
  return null;
}

// ---------- Points « À faire » ----------
export type Niveau = 'ko' | 'al' | 'ne';
/** Libellé et ton d'affichage de chaque niveau, du plus important au moins important. */
export const NIVEAUX: Record<Niveau, { libelle: string; ton: 'ko' | 'alerte' | 'neutre' }> = {
  ko: { libelle: 'À corriger', ton: 'ko' }, al: { libelle: 'Important', ton: 'alerte' }, ne: { libelle: 'À compléter', ton: 'neutre' },
};
const ORDRE = Object.keys(NIVEAUX) as Niveau[];
export type PointAFaire = { niveau: Niveau; type: string; titre: string; detail: string; lien: string; action: string; pourquoi: string };
export type DonneesReseau = {
  boutiques: { id: number; codeBoutique: number; nomBoutique: string; modeExploitation: Mode | null; idSociete: number | null; statut: string; codePostal: string | null; ville: string | null; dateFin: string | null }[];
  societes: { id: number; code: number; raisonSociale: string; typeSociete: TypeSociete; siren: string | null; statut: string }[];
  personnes: { id: number; matricule: number; nom: string; prenom: string; fonction: string; qualification: string | null; statut: string }[];
  affectations: { id: number; idPersonne: number; idBoutique: number | null; idSocieteEmployeur: number; role: string; estPrincipal: boolean; dateDebut: string; dateFin: string | null }[];
  contrats: { id: number; idBoutique: number; idSociete: number; dateDebut: string; dateFin: string | null }[];
};

/** Liste « À faire », triée par importance. Les contrôles bloquants (chevauchements, gérants multiples) sont garantis par la base. */
export function pointsAFaire(d: DonneesReseau, jour = aujourdhui()): PointAFaire[] {
  const out: PointAFaire[] = [];
  const soc = new Map(d.societes.map((s) => [s.id, s]));
  const contratsDe = grouper(d.contrats.filter((c) => enCours(c, jour)), (c) => c.idBoutique);
  const equipeDe = grouper(d.affectations.filter((a) => enCours(a, jour)), (a) => a.idBoutique);
  const actifs = d.boutiques.filter((b) => b.statut !== 'ferme' && (!b.dateFin || b.dateFin >= jour));
  for (const b of actifs) {
    const lien = '/centres/' + b.codeBoutique;
    const equipe = equipeDe.get(b.id) ?? [];
    const s = b.idSociete ? soc.get(b.idSociete) : undefined;
    const err = controleRattachement(b.modeExploitation, s?.typeSociete ?? null);
    if (err) out.push({ niveau: 'ko', type: 'rattachement', titre: 'Exploitant incohérent', detail: b.nomBoutique, lien, action: 'Je corrige', pourquoi: err });
    if (!b.modeExploitation) out.push({ niveau: 'ne', type: 'mode', titre: 'Mode d’exploitation à compléter', detail: b.nomBoutique + ' · succursale ou franchise ?', lien, action: 'Je complète', pourquoi: 'Le fichier des centres ne dit pas si le centre est une succursale ou une franchise. C’est ce qui détermine sa société exploitante.' });
    if (b.modeExploitation === 'franchise' && !contratsDe.has(b.id))
      out.push({ niveau: 'al', type: 'sans_contrat', titre: 'Franchise sans contrat', detail: b.nomBoutique, lien, action: 'J’ajoute le contrat', pourquoi: 'Le contrat indique quelle société exploite le centre, et depuis quand.' });
    if (b.statut === 'actif' && !equipe.some((a) => a.estPrincipal))
      out.push({ niveau: 'al', type: 'sans_gerant', titre: 'Centre sans gérant principal', detail: b.nomBoutique, lien, action: 'Je désigne le gérant', pourquoi: 'Chaque centre ouvert a un gérant principal. C’est la personne à contacter, notamment pour l’audit.' });
    const employesIncoherents = b.idSociete ? equipe.filter((a) => a.idSocieteEmployeur !== b.idSociete).length : 0;
    if (employesIncoherents) out.push({ niveau: 'al', type: 'employeur', titre: 'Employeur à mettre à jour', detail: b.nomBoutique + ' · ' + employesIncoherents + ' personne' + (employesIncoherents > 1 ? 's' : ''), lien, action: 'Je mets à jour', pourquoi: 'L’employeur d’une personne est la société qui exploite le centre (le Siège pour une succursale).' });
  }
  for (const s of d.societes) {
    if (s.statut === 'actif' && s.typeSociete === 'franchisee' && !s.siren) out.push({ niveau: 'ne', type: 'siren', titre: 'SIREN à compléter', detail: s.raisonSociale, lien: '/societes?q=' + encodeURIComponent(s.raisonSociale), action: 'Je complète', pourquoi: 'Le SIREN identifie la société sans risque d’erreur.' });
  }
  return out.sort((a, b) => ORDRE.indexOf(a.niveau) - ORDRE.indexOf(b.niveau));
}

// ---------- Tri multi-critère et recherche (norme UI v3) ----------
export type Critere = { cle: string; sens: 1 | -1 };
const vide = (v: unknown) => v == null || v === '';
export function comparer(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'fr', { numeric: true, sensitivity: 'base' });
}
/** Trie selon plusieurs critères ; les valeurs vides restent toujours en fin de liste. */
export function trier<T>(lignes: T[], criteres: Critere[], valeur: (l: T, cle: string) => unknown): T[] {
  return lignes.slice().sort((x, y) => {
    for (const c of criteres) {
      const a = valeur(x, c.cle), b = valeur(y, c.cle);
      if (vide(a) !== vide(b)) return vide(a) ? 1 : -1;
      const r = comparer(a, b);
      if (r) return r * c.sens;
    }
    return 0;
  });
}
/** Clic sur un critère : ajout croissant → décroissant → retrait. */
export function basculerCritere(criteres: Critere[], cle: string): Critere[] {
  const i = criteres.findIndex((c) => c.cle === cle);
  if (i < 0) return [...criteres, { cle, sens: 1 }];
  if (criteres[i].sens === 1) return criteres.map((c, j) => (j === i ? { cle, sens: -1 } : c));
  return criteres.filter((_, j) => j !== i);
}
/** Tous les mots doivent être présents (accents et majuscules ignorés). */
export function correspond(texte: string, recherche: string): boolean {
  const t = normaliser(texte);
  return normaliser(recherche).split(' ').filter(Boolean).every((m) => t.includes(m));
}

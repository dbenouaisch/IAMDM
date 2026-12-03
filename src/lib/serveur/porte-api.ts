/**
 * Porte API (/api/v1/…) : lecture seule, en JSON, pour les logiciels classiques (Excel, Wizville, Pennylane…).
 * Chaque appel présente sa clé (« Authorization: Bearer <clé> ») et est noté dans l'historique, réussi ou refusé.
 * Pas d'import 'server-only' : vitest charge ce module.
 */
import { chargerReseau } from './lecture';
import * as L from './lecture-externe';
import { verifierCle, noterAppel, ipDe } from './acces-externe';

/** Ce que l'API sait rendre : sert aussi à la carte « Comment se brancher » de l'Administration. */
export const ROUTES_API: { chemin: string; renvoie: string }[] = [
  { chemin: '/centres', renvoie: 'Tous les centres, avec leur société exploitante. Filtres : ?statut=actif, ?ville=Lyon, ?societe=12 (code de la société).' },
  { chemin: '/centres/{numéro}', renvoie: 'Un centre : sa fiche, sa société exploitante, son contrat en cours, son équipe du jour, l’état de sa fiche.' },
  { chemin: '/societes', renvoie: 'Le Siège et les sociétés franchisées.' },
  { chemin: '/societes/{code}', renvoie: 'Une société et les centres qu’elle exploite aujourd’hui.' },
  { chemin: '/personnes', renvoie: 'Toutes les personnes. Filtres : ?statut=actif, ?fonction=audioprothesiste.' },
  { chemin: '/personnes/{matricule}', renvoie: 'Une personne et toutes ses affectations, en cours et passées.' },
  { chemin: '/recherche?q=…', renvoie: 'Recherche rapide : 5 centres, 5 sociétés et 5 personnes au plus.' },
  { chemin: '/listes', renvoie: 'Les listes de choix (fonctions, rôles, statuts…) : pour traduire un code en libellé.' },
];

const json = (corps: unknown, status: number) => Response.json(corps, { status, headers: { 'Cache-Control': 'no-store' } });
/** Un code métier dans l'adresse : un entier positif raisonnable, sinon rien. */
const entier = (s: string | undefined) => (s && /^\d{1,9}$/.test(s) ? Number(s) : null);
const INTROUVABLE = Symbol('introuvable');

async function lire(chemin: string[], p: URLSearchParams): Promise<unknown> {
  const [quoi, id, ...trop] = chemin;
  if (trop.length || !['centres', 'societes', 'personnes', 'recherche', 'listes'].includes(quoi)) return INTROUVABLE;
  const n = entier(id);
  if (id !== undefined && (n === null || quoi === 'recherche' || quoi === 'listes')) return INTROUVABLE;
  const r = await chargerReseau();
  const v = (k: string) => p.get(k)?.trim() || undefined;
  switch (quoi) {
    case 'centres': return n === null ? L.centres(r, { statut: v('statut'), ville: v('ville'), societe: entier(v('societe')) ?? undefined }) : L.centre(r, n) ?? INTROUVABLE;
    case 'societes': return n === null ? L.societes(r) : L.societe(r, n) ?? INTROUVABLE;
    case 'personnes': return n === null ? L.personnes(r, { statut: v('statut'), fonction: v('fonction') }) : L.personne(r, n) ?? INTROUVABLE;
    case 'recherche': return L.recherche(r, p.get('q') ?? '');
    default: return L.listes(r);
  }
}

export async function repondreApi(req: Request, chemin: string[]): Promise<Response> {
  const acces = await verifierCle(req);
  const note = (statut: number) => noterAppel({ idAcces: acces?.id ?? null, porte: 'api', cible: '/' + chemin.join('/'), statut, ip: ipDe(req.headers) });
  if (!acces) { await note(401); return json({ erreur: 'Clé absente ou refusée.' }, 401); }
  try {
    const donnees = await lire(chemin, new URL(req.url).searchParams);
    if (donnees === INTROUVABLE) { await note(404); return json({ erreur: 'Introuvable.' }, 404); }
    await note(200);
    return json({ donnees }, 200);
  } catch (e) {
    console.error('API externe :', e);
    await note(500);
    return json({ erreur: 'Le référentiel n’a pas pu répondre. Réessayez dans un instant.' }, 500);
  }
}

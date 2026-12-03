/**
 * Porte MCP (/api/mcp) : les mêmes lectures que l'API, offertes comme outils aux assistants IA (Claude, Echo…).
 * Transport HTTP sans session : une requête, une réponse JSON ; un serveur neuf par requête (rien à garder entre deux appels).
 * Même clé que l'API (« Authorization: Bearer <clé> ») et même historique des appels. Pas d'import 'server-only' : vitest charge ce module.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { chargerReseau } from './lecture';
import * as L from './lecture-externe';
import { verifierCle, noterAppel, ipDe } from './acces-externe';
import { baseDe } from './oauth';

const code = z.number().int().min(1).max(999_999_999);
const texte = z.string().trim().min(1).max(100).optional();
type Outil = { nom: string; description: string; args: z.ZodRawShape; lire: (r: L.Source, a: Record<string, unknown>) => unknown };
const OUTILS: Outil[] = [
  { nom: 'chercher', description: 'Recherche rapide dans le référentiel Idéal Audition : 5 centres, 5 sociétés et 5 personnes au plus. Donne les codes à passer aux outils « lire_… ».',
    args: { q: z.string().min(2).max(100).describe('Mots à chercher (nom, ville, code postal, SIREN, matricule…)') }, lire: (r, a) => L.recherche(r, a.q as string) },
  { nom: 'lister_centres', description: 'Tous les centres auditifs, avec leur société exploitante. Filtres facultatifs.',
    args: { statut: texte.describe('Code de statut, ex. actif, en_ouverture, ferme'), ville: texte, societe: code.optional().describe('Code de la société exploitante') }, lire: (r, a) => L.centres(r, a) },
  { nom: 'lire_centre', description: 'Un centre : fiche complète, société exploitante, contrat en cours, équipe du jour (avec le gérant principal), état de la fiche.',
    args: { code: code.describe('Numéro du centre') }, lire: (r, a) => L.centre(r, a.code as number) },
  { nom: 'lister_societes', description: 'Le Siège et les sociétés franchisées.', args: {}, lire: (r) => L.societes(r) },
  { nom: 'lire_societe', description: 'Une société et les centres qu’elle exploite aujourd’hui.', args: { code: code.describe('Code de la société') }, lire: (r, a) => L.societe(r, a.code as number) },
  { nom: 'lister_personnes', description: 'Toutes les personnes du réseau. Filtres facultatifs.',
    args: { statut: texte.describe('Code de statut, ex. actif'), fonction: texte.describe('Code de fonction, voir listes_de_choix') }, lire: (r, a) => L.personnes(r, a) },
  { nom: 'lire_personne', description: 'Une personne et toutes ses affectations (centre, employeur, rôle, dates), en cours et passées.',
    args: { matricule: code.describe('Matricule de la personne') }, lire: (r, a) => L.personne(r, a.matricule as number) },
  { nom: 'listes_de_choix', description: 'Les listes de choix (fonctions, rôles, statuts, types de contrat) : pour traduire un code en libellé.', args: {}, lire: (r) => L.listes(r) },
];
/** Sert aussi à la carte « Comment se brancher » de l'Administration. */
export const OUTILS_MCP = OUTILS.map(({ nom, description }) => ({ nom, description }));

function serveur() {
  const s = new McpServer({ name: 'referentiel-ideal-audition', version: '1.0.0' });
  for (const o of OUTILS) {
    s.registerTool(o.nom, { description: o.description, inputSchema: o.args, annotations: { readOnlyHint: true } }, async (a: Record<string, unknown>) => {
      const v = o.lire(await chargerReseau(), a ?? {});
      return v === null ? { isError: true, content: [{ type: 'text' as const, text: 'Introuvable.' }] } : { content: [{ type: 'text' as const, text: JSON.stringify(v) }] };
    });
  }
  return s;
}

/** Ce que la requête demande (nom de l'outil, sinon la méthode MCP), pour l'historique. */
function cibleDe(corps: unknown): string {
  const m = (Array.isArray(corps) ? corps[0] : corps) as { method?: unknown; params?: { name?: unknown } } | null;
  if (!m || typeof m.method !== 'string') return 'requête illisible';
  return m.method === 'tools/call' && typeof m.params?.name === 'string' ? m.params.name : m.method;
}
/** Vrai si la réponse MCP porte une erreur (outil inconnu, argument manquant, fiche introuvable). */
function enErreur(rep: unknown): boolean {
  return (Array.isArray(rep) ? rep : [rep]).some((x) => !!x && typeof x === 'object' && ('error' in x || (x as { result?: { isError?: boolean } }).result?.isError === true));
}

export async function repondreMcp(req: Request): Promise<Response> {
  const acces = await verifierCle(req);
  const brut = await req.text();
  let corps: unknown = null;
  try { corps = JSON.parse(brut); } catch { /* laissé au transport : il répond l'erreur de format du protocole */ }
  const note = (statut: number) => noterAppel({ idAcces: acces?.id ?? null, porte: 'mcp', cible: cibleDe(corps), statut, ip: ipDe(req.headers) });
  if (!acces) {
    await note(401);
    // Indique aux assistants (ChatGPT, Claude › Connecteurs) où trouver la connexion OAuth.
    const meta = baseDe(req.headers) + '/.well-known/oauth-protected-resource';
    return Response.json({ erreur: 'Clé absente ou refusée.' }, { status: 401, headers: { 'WWW-Authenticate': 'Bearer resource_metadata="' + meta + '"', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'WWW-Authenticate' } });
  }
  try {
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    const s = serveur();
    await s.connect(transport);
    const rep = await transport.handleRequest(new Request(req.url, { method: 'POST', headers: req.headers, body: brut }));
    const lu = await rep.clone().json().catch(() => null);
    await note(rep.status >= 400 ? rep.status : enErreur(lu) ? 400 : 200);
    await s.close().catch(() => {});
    return rep;
  } catch (e) {
    console.error('MCP externe :', e);
    await note(500);
    return Response.json({ erreur: 'Le référentiel n’a pas pu répondre. Réessayez dans un instant.' }, { status: 500 });
  }
}

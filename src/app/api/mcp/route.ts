import { repondreMcp } from '@/lib/serveur/porte-mcp';
export const dynamic = 'force-dynamic';
/** Porte MCP pour les assistants IA : contrôlée par clé (voir Administration › Accès externes), pas par session. */
export const POST = (req: Request) => repondreMcp(req);
const refus = () => Response.json({ erreur: 'Cette adresse ne répond qu’aux requêtes MCP (POST).' }, { status: 405, headers: { Allow: 'POST' } });
export const GET = refus;
export const DELETE = refus;

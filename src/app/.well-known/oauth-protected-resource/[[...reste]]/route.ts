import { baseDe, metadonneesRessource } from '@/lib/serveur/oauth';
import { json, options } from '@/lib/serveur/oauth-http';
export const dynamic = 'force-dynamic';
/** Découverte (RFC 9728) : le MCP /api/mcp est protégé par le serveur OAuth du référentiel. */
export const GET = (req: Request) => json(metadonneesRessource(baseDe(req.headers)));
export const OPTIONS = options;

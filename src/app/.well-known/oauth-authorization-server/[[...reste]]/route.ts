import { baseDe, metadonneesServeur } from '@/lib/serveur/oauth';
import { json, options } from '@/lib/serveur/oauth-http';
export const dynamic = 'force-dynamic';
/** Découverte OAuth (RFC 8414) : où s'autoriser, où échanger les jetons, où s'enregistrer. */
export const GET = (req: Request) => json(metadonneesServeur(baseDe(req.headers)));
export const OPTIONS = options;

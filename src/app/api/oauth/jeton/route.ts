import { echangerJeton } from '@/lib/serveur/oauth';
import { json, options } from '@/lib/serveur/oauth-http';
export const dynamic = 'force-dynamic';
/** Échange OAuth : code + vérificateur PKCE → jetons ; jeton de renouvellement → nouveaux jetons. */
export async function POST(req: Request) {
  try {
    const type = req.headers.get('content-type') ?? '';
    const p = type.includes('application/json') ? new URLSearchParams(Object.entries(await req.json()).map(([k, v]) => [k, String(v)])) : new URLSearchParams(await req.text());
    const r = await echangerJeton(p, req.headers.get('authorization'));
    return json(r.corps, r.statut);
  } catch (e) {
    console.error('OAuth, jeton :', e);
    return json({ error: 'invalid_request', error_description: 'Demande illisible.' }, 400);
  }
}
export const OPTIONS = options;

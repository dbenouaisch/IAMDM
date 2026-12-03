import { enregistrerClient, ErreurOauth } from '@/lib/serveur/oauth';
import { json, options } from '@/lib/serveur/oauth-http';
export const dynamic = 'force-dynamic';
/** Enregistrement automatique d'un outil (RFC 7591) : ChatGPT ou Claude s'y présentent eux-mêmes, rien à copier. */
export async function POST(req: Request) {
  let corps: unknown;
  try { corps = await req.json(); } catch { return json({ error: 'invalid_client_metadata', error_description: 'Corps JSON attendu.' }, 400); }
  try { return json(await enregistrerClient((corps ?? {}) as object), 201); }
  catch (e) {
    if (e instanceof ErreurOauth) return json({ error: e.code, error_description: e.message }, e.statut);
    console.error('OAuth, enregistrement :', e);
    return json({ error: 'server_error' }, 500);
  }
}
export const OPTIONS = options;

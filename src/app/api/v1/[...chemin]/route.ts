import { repondreApi } from '@/lib/serveur/porte-api';
export const dynamic = 'force-dynamic';
/** API de lecture pour les outils externes : contrôlée par clé (voir Administration › Accès externes), pas par session. */
export async function GET(req: Request, { params }: { params: Promise<{ chemin: string[] }> }) {
  return repondreApi(req, (await params).chemin);
}

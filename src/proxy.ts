/**
 * Garde d'accès (Next 16 : « proxy », ex-middleware) : toute page demande une session, sauf la connexion et la santé.
 * Les portes externes (/api/v1, /api/mcp) passent sans cookie : elles contrôlent elles-mêmes la clé de l'outil (acces-externe.ts).
 * La découverte et l'échange OAuth (/.well-known, /api/oauth) sont publics par nature ; la page d'autorisation, elle, demande une session.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const LIBRES = ['/connexion', '/api/sante', '/api/v1/', '/api/mcp', '/api/oauth/', '/.well-known/', '/_next', '/favicon', '/logo-blanc.png'];
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (LIBRES.some((p) => pathname.startsWith(p))) return NextResponse.next();
  const jeton = req.cookies.get('mdm_session')?.value;
  try {
    if (!jeton) throw new Error();
    await jwtVerify(jeton, new TextEncoder().encode(process.env.SESSION_SECRET ?? ''));
    return NextResponse.next();
  } catch {
    if (pathname.startsWith('/api/')) return NextResponse.json({ erreur: 'Session expirée.' }, { status: 401 });
    const url = req.nextUrl.clone(); url.pathname = '/connexion'; url.search = '';
    // Page d'autorisation d'un outil (OAuth) : après la connexion, on y revient avec la même demande.
    if (pathname === '/oauth/autoriser') url.searchParams.set('suite', pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
}
export const config = { matcher: ['/((?!_next/static|_next/image).*)'] };

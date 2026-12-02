/** Garde d'accès (Next 16 : « proxy », ex-middleware) : toute page demande une session, sauf la connexion et la santé. */
import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const LIBRES = ['/connexion', '/api/sante', '/_next', '/favicon', '/logo-blanc.png'];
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
    return NextResponse.redirect(url);
  }
}
export const config = { matcher: ['/((?!_next/static|_next/image).*)'] };

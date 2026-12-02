import { NextResponse } from 'next/server';
import { fermerSession } from '@/lib/serveur/session';
export async function POST(req: Request) {
  await fermerSession();
  return NextResponse.redirect(new URL('/connexion', req.url), 303);
}

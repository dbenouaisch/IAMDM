import { chargerReseau } from '@/lib/serveur/lecture';
import { sessionValide } from '@/lib/serveur/session';
import { correspond } from '@/lib/regles';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  if (!(await sessionValide())) return Response.json({ resultats: [] }, { status: 401 });
  const q = new URL(req.url).searchParams.get('q') ?? '';
  if (q.trim().length < 2) return Response.json({ resultats: [] });
  const r = await chargerReseau();
  const c = r.boutiques.filter((b) => correspond([b.nomBoutique, b.ville, b.codePostal, b.email, b.adresse, 'n° ' + b.codeBoutique].join(' '), q)).slice(0, 5)
    .map((b) => ({ groupe: 'Centres', libelle: b.nomBoutique, detail: 'N° ' + b.codeBoutique + ' · ' + (b.ville ?? ''), lien: '/centres/' + b.codeBoutique }));
  const s = r.societes.filter((x) => correspond([x.raisonSociale, x.siren, x.ville].join(' '), q)).slice(0, 5)
    .map((x) => ({ groupe: 'Sociétés', libelle: x.raisonSociale, detail: x.typeSociete === 'siege' ? 'Siège' : 'Société franchisée', lien: '/societes/' + x.code }));
  const p = r.personnes.filter((x) => correspond([x.prenom, x.nom, x.email, x.matricule].join(' '), q)).slice(0, 5)
    .map((x) => ({ groupe: 'Personnes', libelle: x.prenom + ' ' + x.nom, detail: r.libelle('fonction', x.fonction) + ' · matricule ' + x.matricule, lien: '/personnes/' + x.matricule }));
  return Response.json({ resultats: [...c, ...s, ...p] });
}

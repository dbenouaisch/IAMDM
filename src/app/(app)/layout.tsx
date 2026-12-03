import { StickyHeader } from '@/components/ui/StickyHeader';
import { exigerSession } from '@/lib/serveur/session';
import { chargerReseau } from '@/lib/serveur/lecture';
import { peut } from '@/lib/roles';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await exigerSession();
  const r = await chargerReseau();
  return (
    <>
      <StickyHeader nom={s.nom} admin={peut(s.role, 'referent')} nbAFaire={r.points.length} />
      <main id="contenu" className="page">{children}</main>
    </>
  );
}

import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { OuvrirCentre } from '@/components/formulaires/OuvrirCentre';
import { chargerReseau } from '@/lib/serveur/lecture';
import { exigerSession } from '@/lib/serveur/session';

export const metadata = { title: 'J’ouvre un centre' };
export default async function Nouveau() {
  await exigerSession('utilisateur');
  const r = await chargerReseau();
  return (
    <>
      <PageHeader titre="J’ouvre un centre" phrase="Quelques informations suffisent. Le numéro du centre, le département et la zone se calculent tout seuls." recherche={false} />
      <Link href="/centres" className="btn-lien self-start">← Tous les centres</Link>
      <div className="carte max-w-[720px]">
        <OuvrirCentre aujourdhui={r.jour} franchisees={r.societes.filter((s) => s.typeSociete === 'franchisee' && s.statut === 'actif').map((s) => ({ v: s.id, l: s.raisonSociale }))} />
      </div>
    </>
  );
}

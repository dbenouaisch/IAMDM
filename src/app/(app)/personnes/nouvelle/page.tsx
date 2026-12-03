import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { AjoutEquipe } from '@/components/formulaires/Gestes';
import { chargerReseau } from '@/lib/serveur/lecture';
import { exigerSession } from '@/lib/serveur/session';

export const metadata = { title: 'J’ajoute une personne' };
export default async function NouvellePersonne() {
  await exigerSession('utilisateur');
  const r = await chargerReseau();
  const centres = [...r.ouverts].sort((a, b) => a.nomBoutique.localeCompare(b.nomBoutique, 'fr'))
    .map((b) => ({ v: b.codeBoutique, l: b.nomBoutique + ' · n° ' + b.codeBoutique }));
  return (
    <>
      <PageHeader titre="J’ajoute une personne" phrase="Une personne entre dans le référentiel en rejoignant un centre ou le Siège. Son employeur se déduit tout seul." recherche={false} />
      <Link href="/personnes" className="btn-lien self-start">← Toutes les personnes</Link>
      <div className="carte max-w-[720px]">
        <AjoutEquipe centres={centres} d={{
          aujourdhui: r.jour, fonctions: r.options('fonction'), roles: r.options('role'),
          personnes: r.personnes.filter((p) => p.statut === 'actif').map((p) => ({ v: p.id, l: p.prenom + ' ' + p.nom + ' · ' + r.libelle('fonction', p.fonction) })),
        }} />
      </div>
    </>
  );
}

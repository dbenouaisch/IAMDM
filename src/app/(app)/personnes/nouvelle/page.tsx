import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { AjoutEquipe } from '@/components/formulaires/Gestes';
import { chargerReseau } from '@/lib/serveur/lecture';

export const metadata = { title: 'J’ajoute une personne' };
export default async function NouvellePersonne() {
  const r = await chargerReseau();
  const opts = (dom: string) => r.codes.filter((c) => c.domaine === dom && c.actif).map((c) => ({ v: c.code, l: c.libelle }));
  const centres = r.boutiques.filter((b) => b.statut !== 'ferme').sort((a, b) => a.nomBoutique.localeCompare(b.nomBoutique, 'fr'))
    .map((b) => ({ v: b.codeBoutique, l: b.nomBoutique + ' · n° ' + b.codeBoutique }));
  return (
    <>
      <PageHeader titre="J’ajoute une personne" phrase="Une personne entre dans le référentiel en rejoignant un centre ou le Siège. Son employeur se déduit tout seul." recherche={false} />
      <Link href="/personnes" className="btn-lien self-start">← Toutes les personnes</Link>
      <div className="carte max-w-[720px]">
        <AjoutEquipe centres={centres} d={{
          aujourdhui: r.jour, fonctions: opts('fonction'), roles: opts('role'),
          personnes: r.personnes.filter((p) => p.statut === 'actif').map((p) => ({ v: p.id, l: p.prenom + ' ' + p.nom + ' · ' + r.libelle('fonction', p.fonction) })),
        }} />
      </div>
    </>
  );
}

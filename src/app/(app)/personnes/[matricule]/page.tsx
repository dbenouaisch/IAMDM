import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Champs } from '@/components/ui/Champs';
import { FormPersonne } from '@/components/formulaires/Fiches';
import { chargerReseau } from '@/lib/serveur/lecture';
import { dateFr } from '@/lib/regles';

export default async function FichePersonne({ params }: { params: Promise<{ matricule: string }> }) {
  const m = Number((await params).matricule);
  const r = await chargerReseau();
  const p = r.personnes.find((x) => x.matricule === m);
  if (!p) notFound();
  const cen = new Map(r.boutiques.map((b) => [b.id, b]));
  const soc = new Map(r.societes.map((s) => [s.id, s]));
  const postes = r.affectations.filter((a) => a.idPersonne === p.id).sort((a, b) => b.dateDebut.localeCompare(a.dateDebut));
  const opts = (d: string) => r.codes.filter((c) => c.domaine === d && (c.actif || c.code === (d === 'fonction' ? p.fonction : p.statut))).map((c) => ({ v: c.code, l: c.libelle }));
  return (
    <>
      <PageHeader surTitre={'Personne · matricule ' + p.matricule} titre={p.prenom + ' ' + p.nom} phrase="Identité et métier. Pour une arrivée ou un départ, passez par la fiche du centre." recherche={false} />
      <Link href="/personnes" className="btn-lien self-start">← Toutes les personnes</Link>
      <div className="flex flex-wrap items-start gap-6">
        <div className="carte min-w-0 flex-[999_1_480px]"><FormPersonne personne={p} fonctions={opts('fonction')} statuts={opts('statut_personne')} /></div>
        <section className="carte flex-[1_1_320px]"><h2 className="m-0 text-[19px] font-bold">Postes · {postes.length}</h2>
          <Champs champs={postes.length ? postes.map((a) => ({ l: (cen.get(a.idBoutique)?.nomBoutique ?? '') + (r.enCours(a) ? '' : ' (terminé)'),
            v: r.libelle('role', a.role) + (a.estPrincipal ? ' principal' : '') + ' · ' + (soc.get(a.idSocieteEmployeur)?.raisonSociale ?? '') + ' · depuis le ' + dateFr(a.dateDebut) + (a.dateFin ? ' jusqu’au ' + dateFr(a.dateFin) : '') })) : [{ l: 'Postes', v: null }]} />
        </section>
      </div>
    </>
  );
}

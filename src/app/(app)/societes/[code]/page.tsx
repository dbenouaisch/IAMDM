import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Champs } from '@/components/ui/Champs';
import { FormSociete } from '@/components/formulaires/Fiches';
import { chargerReseau } from '@/lib/serveur/lecture';
import { exigerSession } from '@/lib/serveur/session';
import { peut } from '@/lib/roles';

export default async function FicheSociete({ params }: { params: Promise<{ code: string }> }) {
  const p = (await params).code;
  const nouvelle = p === 'nouvelle';
  const [r, session] = await Promise.all([chargerReseau(), exigerSession(nouvelle ? 'utilisateur' : 'lecteur')]);
  const s = nouvelle ? null : r.societes.find((x) => x.code === Number(p));
  if (!nouvelle && !s) notFound();
  const centres = s ? r.ouverts.filter((b) => b.idSociete === s.id) : [];
  const statuts = r.options('statut_societe', s?.statut);
  return (
    <>
      <PageHeader surTitre={s ? (s.typeSociete === 'siege' ? 'Siège' : 'Société franchisée') + ' · code ' + s.code : 'Sociétés'} titre={s?.raisonSociale ?? 'J’ajoute une société'}
        phrase={s ? 'Identité et coordonnées de la société. Les centres qu’elle exploite viennent de leurs contrats.' : 'Raison sociale, type et SIREN suffisent pour commencer.'} recherche={false} />
      <Link href="/societes" className="btn-lien self-start">← Toutes les sociétés</Link>
      <div className="flex flex-wrap items-start gap-6">
        <div className="carte min-w-0 flex-[999_1_480px]"><FormSociete societe={s ?? null} statuts={statuts} siegeExiste={r.societes.some((x) => x.typeSociete === 'siege' && x.id !== s?.id)} lectureSeule={!peut(session.role, 'utilisateur')} /></div>
        {s && <section className="carte flex-[1_1_320px]"><h2 className="m-0 text-[19px] font-bold">Centres exploités · {centres.length}</h2>
          {centres.length ? <ul className="m-0 flex list-none flex-col p-0">{centres.map((b) => <li key={b.id}><Link className="btn-lien" href={'/centres/' + b.codeBoutique}>{b.nomBoutique}</Link></li>)}</ul> : <Champs champs={[{ l: 'Centres', v: null }]} />}
        </section>}
      </div>
    </>
  );
}

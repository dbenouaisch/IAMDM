import Image from 'next/image';
import { redirect } from 'next/navigation';
import { sessionValide } from '@/lib/serveur/session';
import { lireDemande } from '@/lib/serveur/oauth';
import { peut } from '@/lib/roles';
import { Consentement } from './Consentement';

export const metadata = { title: 'Autoriser un outil' };
export const dynamic = 'force-dynamic';

/** Page où un administrateur autorise (ou refuse) un assistant comme ChatGPT ou Claude à lire le référentiel. */
export default async function Autoriser({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : [])));
  const s = await sessionValide();
  if (!s) redirect('/connexion?suite=' + encodeURIComponent('/oauth/autoriser?' + p.toString()));
  const d = await lireDemande(p);
  if (!d.ok && d.retour) redirect(d.retour);

  return (
    <main id="contenu" className="mx-auto flex min-h-screen w-full max-w-[560px] flex-col justify-center gap-6 px-4 py-10">
      <div className="flex flex-col items-start gap-4 rounded-hero border-b-4 border-ia-orange bg-gradient-to-br from-ia-nuit via-ia-marine-fonce to-ia-marine p-8 text-white shadow-ia">
        <Image src="/logo-blanc.png" alt="Idéal Audition" width={120} height={82} priority />
        <span className="text-sm font-semibold text-ia-orange-clair">Référentiel du réseau · Brancher un outil</span>
        <h1 className="m-0 text-[28px] font-bold leading-tight text-white">{d.ok ? '« ' + d.demande.nomOutil + ' » demande à lire le référentiel' : 'Ce branchement ne peut pas aboutir'}</h1>
      </div>
      {!d.ok ? (
        <div className="carte gap-3"><p className="m-0">{d.message}</p><a href="/" className="btn-secondaire self-start">Je reviens au référentiel</a></div>
      ) : !peut(s.role, 'administrateur') ? (
        <div className="carte gap-3">
          <p className="m-0">Seul un administrateur peut brancher un outil sur le référentiel. Vous êtes connecté en tant que <b>{s.nom}</b>.</p>
          <p className="m-0 text-ia-doux">Demandez à l’administrateur de faire ce branchement depuis son compte.</p>
        </div>
      ) : (
        <Consentement parametres={p.toString()} nomOutil={d.demande.nomOutil} hoteRetour={new URL(d.demande.adresseRetour).host} nomAdmin={s.nom} />
      )}
    </main>
  );
}

import Image from 'next/image';
import { redirect } from 'next/navigation';
import { sessionValide } from '@/lib/serveur/session';
import { Formulaire, Champ } from '@/components/formulaires/Formulaire';
import { seConnecter } from '../actions';

export const metadata = { title: 'Connexion' };
export default async function Connexion({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
  const brut = (await searchParams).suite ?? '';
  const suite = brut.startsWith('/oauth/autoriser?') && !brut.includes('//') ? brut : '';
  if (await sessionValide()) redirect(suite || '/');
  return (
    <main id="contenu" className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col justify-center gap-6 px-4 py-10">
      <div className="flex flex-col items-start gap-4 rounded-hero border-b-4 border-ia-orange bg-gradient-to-br from-ia-nuit via-ia-marine-fonce to-ia-marine p-8 text-white shadow-ia">
        <Image src="/logo-blanc.png" alt="Idéal Audition" width={120} height={82} priority />
        <span className="text-sm font-semibold text-ia-orange-clair">Espace direction · Référentiel du réseau</span>
        <h1 className="m-0 text-3xl font-bold text-white">Bonjour</h1>
        <p className="m-0 text-ia-hero-texte">{suite ? 'Un outil demande à lire le référentiel. Connectez-vous avec votre compte administrateur pour répondre.' : 'Connectez-vous avec l’identifiant que l’administrateur vous a donné.'}</p>
      </div>
      <Formulaire action={seConnecter} bouton="Je me connecte">
        <Champ libelle="Identifiant" nom="identifiant" requis autoComplete="username" />
        <Champ libelle="Mot de passe" nom="motDePasse" type="password" requis autoComplete="current-password" />
        {suite && <input type="hidden" name="suite" value={suite} />}
      </Formulaire>
      <p className="m-0 text-[15px] text-ia-doux">Mot de passe oublié ? Demandez à l’administrateur : il peut vous en donner un nouveau.</p>
    </main>
  );
}

import { PageHeader } from '@/components/ui/PageHeader';
import { INFO_ROLES } from '@/lib/roles';
import { Champs } from '@/components/ui/Champs';
import { MonMotDePasse } from '@/components/formulaires/Admin';
import { exigerSession } from '@/lib/serveur/session';

export const metadata = { title: 'Mon compte' };
export default async function MonCompte() {
  const s = await exigerSession();
  return (
    <>
      <PageHeader surTitre="Mon compte" titre={s.nom} phrase="Votre identifiant et votre mot de passe. Un mot de passe oublié ? L’administrateur peut vous en donner un nouveau." recherche={false} />
      <div className="flex flex-wrap items-start gap-6">
        <section aria-labelledby="t-id" className="carte flex-[1_1_300px]">
          <h2 id="t-id" className="m-0 text-[19px] font-bold">Identité</h2>
          <Champs champs={[{ l: 'Identifiant', v: s.identifiant }, { l: 'Rôle', v: INFO_ROLES[s.role].libelle + ' · ' + INFO_ROLES[s.role].pourQui }]} />
        </section>
        <section aria-labelledby="t-mdp" className="carte min-w-0 flex-[999_1_480px]">
          <h2 id="t-mdp" className="m-0 text-[19px] font-bold">Changer mon mot de passe</h2>
          <MonMotDePasse />
        </section>
      </div>
    </>
  );
}

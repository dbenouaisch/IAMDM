import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { CollapsibleCard } from '@/components/ui/CollapsibleCard';
import { Champs } from '@/components/ui/Champs';
import { ImportExcel, ListeCodes, NouvelUtilisateur } from '@/components/formulaires/Admin';
import { exigerSession } from '@/lib/serveur/session';
import { chargerReseau, derniersChangements } from '@/lib/serveur/lecture';
import { getDb, schema as S } from '@/lib/serveur/db';
import { dateFr } from '@/lib/regles';

export const metadata = { title: 'Administration' };
const DOMAINES: [string, string][] = [['fonction', 'Fonctions (métier)'], ['role', 'Rôles dans un centre'], ['statut_centre', 'Statuts d’un centre'], ['statut_societe', 'Statuts d’une société'], ['statut_personne', 'Statuts d’une personne'], ['type_contrat', 'Types de contrat']];

export default async function Admin() {
  await exigerSession('referent');
  const r = await chargerReseau();
  const [journal, comptes] = await Promise.all([derniersChangements(15), getDb().select().from(S.utilisateur).orderBy(S.utilisateur.nom)]);
  return (
    <>
      <PageHeader surTitre="Administration · réservé au référent" titre="Les réglages du référentiel" phrase="Ces réglages changent rarement. Les autres utilisateurs ne voient pas cette page." recherche={false} />
      <div className="grille">
        <KpiCard label="Sauvegarde automatique" value="Chaque nuit" hint="Copie de la base, gardée 14 jours" />
        <KpiCard label="Historique" value={journal.length ? 'Complet' : 'Vide'} hint="Chaque changement est gardé" />
        <KpiCard label="Comptes actifs" value={comptes.filter((c) => c.actif).length} hint={comptes.filter((c) => c.role === 'referent').length + ' référent(s)'} />
      </div>
      <ul className="grille m-0 list-none p-0">
        <CollapsibleCard ouverte entete={<><h2 className="m-0 text-[19px] font-bold">Mise à jour par fichier Excel</h2><p className="m-0">Pour modifier beaucoup de centres d’un coup. Rien n’est enregistré avant votre confirmation.</p></>} detail={<ImportExcel />} />
        <CollapsibleCard entete={<><h2 className="m-0 text-[19px] font-bold">Listes de choix</h2><p className="m-0">Les valeurs proposées dans les fiches. On ajoute, on renomme, on désactive ; on ne supprime jamais.</p></>}
          detail={<div className="flex flex-col gap-5 pt-2">{DOMAINES.map(([d, l]) => <ListeCodes key={d} domaine={d} libelle={l} codes={r.codes.filter((c) => c.domaine === d)} />)}</div>} />
        <CollapsibleCard entete={<><h2 className="m-0 text-[19px] font-bold">Historique des changements</h2><p className="m-0">Qui a changé quoi, et quand. L’ancienne valeur est toujours gardée.</p></>}
          detail={<Champs champs={journal.map((j) => ({ l: dateFr(j.le.toISOString().slice(0, 10)), v: (j.geste ?? j.action) + ' · ' + j.tableNom + ' ' + j.enregistrementId + ' · ' + j.auteur }))} />} />
        <CollapsibleCard entete={<><h2 className="m-0 text-[19px] font-bold">Sauvegarde</h2><p className="m-0">Une copie complète de la base est faite chaque nuit sur le serveur. Vous pouvez aussi en télécharger une.</p></>}
          detail={<Champs champs={[{ l: 'Fréquence', v: 'Chaque nuit, gardée 14 jours' }, { l: 'Contenu', v: 'Centres, sociétés, personnes, équipes, contrats, listes, historique' }]} />}
          actions={<a href="/api/export" className="btn-secondaire">Je télécharge une sauvegarde</a>} />
        <CollapsibleCard entete={<><h2 className="m-0 text-[19px] font-bold">Personnes habilitées</h2><p className="m-0">Le référent gère ces réglages. Les autres utilisent les gestes du quotidien.</p></>}
          detail={<div className="flex flex-col gap-4 pt-2"><Champs champs={comptes.map((c) => ({ l: c.nom + ' (' + c.identifiant + ')', v: (c.role === 'referent' ? 'Référent' : 'Utilisateur') + (c.actif ? '' : ' · désactivé') }))} /><NouvelUtilisateur /></div>} />
      </ul>
    </>
  );
}

import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ListeInteractive } from '@/components/ui/ListeInteractive';
import { chargerReseau } from '@/lib/serveur/lecture';
import { exigerSession } from '@/lib/serveur/session';
import { peut } from '@/lib/roles';
import { lignesSocietes } from '@/lib/serveur/vues';

export const metadata = { title: 'Sociétés' };
export default async function Societes({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const [r, s] = await Promise.all([chargerReseau(), exigerSession()]);
  const actives = r.societes.filter((s) => s.statut === 'actif');
  return (
    <>
      <PageHeader titre="Le Siège et les sociétés franchisées" phrase="Qui exploite les centres, et qui emploie les équipes." action={peut(s.role, 'utilisateur') ? <PrimaryButton href="/societes/nouvelle" fixeMobile>J’ajoute une société</PrimaryButton> : undefined}
        chiffres={<>
        <KpiCard label="Sociétés actives" value={actives.length} />
        <KpiCard label="Sociétés franchisées" value={actives.filter((s) => s.typeSociete === 'franchisee').length} hint="Exploitent les franchises" />
        <KpiCard label="SIREN à compléter" value={actives.filter((s) => s.typeSociete === 'franchisee' && !s.siren).length} />
        </>} />
      <ListeInteractive cleStockage="societes" titre="Sociétés" lignes={lignesSocietes(r)} rechercheInitiale={q ?? ''} placeholder="Rechercher une société, un SIREN, une ville…"
        filtres={[{ id: 'tous', libelle: 'Toutes' }, { id: 'siege', libelle: 'Siège', tag: 'siege' }, { id: 'fr', libelle: 'Franchisées', tag: 'franchisee' }, { id: 'acompleter', libelle: 'À compléter', tag: 'acompleter' }, { id: 'inactive', libelle: 'Inactives', tag: 'inactive' }]}
        criteres={[{ cle: 'nom', libelle: 'Nom' }, { cle: 'type', libelle: 'Type' }, { cle: 'centres', libelle: 'Centres' }, { cle: 'statut', libelle: 'Statut' }]} />
    </>
  );
}

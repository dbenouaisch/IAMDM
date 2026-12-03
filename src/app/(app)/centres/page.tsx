import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ListeInteractive, type Filtre } from '@/components/ui/ListeInteractive';
import { chargerReseau } from '@/lib/serveur/lecture';
import { exigerSession } from '@/lib/serveur/session';
import { peut } from '@/lib/roles';
import { lignesCentres } from '@/lib/serveur/vues';

export const metadata = { title: 'Centres' };
export default async function Centres({ searchParams }: { searchParams: Promise<{ region?: string; dep?: string; q?: string; filtre?: string }> }) {
  const sp = await searchParams;
  const [r, s] = await Promise.all([chargerReseau(), exigerSession()]);
  const lignes = lignesCentres(r);
  const ouverts = r.ouverts;
  const filtres: Filtre[] = [
    ...(sp.region ? [{ id: 'region', libelle: sp.region, tag: 'r:' + sp.region }] : []),
    ...(sp.dep ? [{ id: 'dep', libelle: 'Département ' + sp.dep, tag: 'd:' + sp.dep }] : []),
    { id: 'tous', libelle: 'Tous' }, { id: 'paris', libelle: 'Paris', tag: 'Paris' }, { id: 'idf', libelle: 'Île-de-France', tag: 'Île-de-France' },
    { id: 'province', libelle: 'Province', tag: 'Province' }, { id: 'acompleter', libelle: 'À compléter', tag: 'acompleter' }, { id: 'sans_contrat', libelle: 'Franchise sans contrat', tag: 'sans_contrat' },
  ];
  return (
    <>
      <PageHeader titre="Les centres du réseau" phrase="Chaque centre, son adresse, son exploitant et son équipe. Ouvrez une fiche pour tout faire depuis un seul endroit." action={peut(s.role, 'utilisateur') ? <PrimaryButton href="/centres/nouveau" fixeMobile>J’ouvre un centre</PrimaryButton> : undefined}
        chiffres={<>
        <KpiCard label="Centres ouverts" value={ouverts.length} hint="Paris, Île-de-France et Province" />
        <KpiCard label="Fiches complètes" value={ouverts.filter((b) => r.etatCentre(b).complete).length} hint={'sur ' + ouverts.length} />
        <KpiCard label="Mode et société à compléter" value={ouverts.filter((b) => !b.modeExploitation || !b.idSociete).length} hint="Le fichier des centres ne les contient pas" />
        </>} />
      <ListeInteractive cleStockage="centres" titre="Les centres du réseau" lignes={lignes} filtres={filtres} filtreInitial={sp.region ? 'region' : sp.dep ? 'dep' : sp.filtre ?? 'tous'} rechercheInitiale={sp.q ?? ''}
        placeholder="Rechercher un centre, une ville, un e-mail…"
        criteres={[{ cle: 'nom', libelle: 'Nom' }, { cle: 'ville', libelle: 'Ville' }, { cle: 'zone', libelle: 'Zone' }, { cle: 'mode', libelle: 'Mode' }, { cle: 'statut', libelle: 'Statut' }]} />
    </>
  );
}

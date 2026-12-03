import { PageHeader } from '@/components/ui/PageHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { KpiCard } from '@/components/ui/KpiCard';
import { ListeInteractive } from '@/components/ui/ListeInteractive';
import { chargerReseau } from '@/lib/serveur/lecture';
import { exigerSession } from '@/lib/serveur/session';
import { peut } from '@/lib/roles';
import { lignesPersonnes } from '@/lib/serveur/vues';

export const metadata = { title: 'Personnes' };
export default async function Personnes({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const [r, s] = await Promise.all([chargerReseau(), exigerSession()]);
  const enCours = r.affectations.filter(r.enCours);
  const enPoste = new Set(enCours.map((a) => a.idPersonne));
  return (
    <>
      <PageHeader titre="Les gérants et les équipes" phrase="Qui travaille où, avec quel rôle. Chaque personne rejoint un centre ou le Siège : son employeur se déduit tout seul."
        action={peut(s.role, 'utilisateur') ? <PrimaryButton href="/personnes/nouvelle" fixeMobile>J’ajoute une personne</PrimaryButton> : undefined}
        chiffres={<>
        <KpiCard label="Personnes en poste" value={enPoste.size} />
        <KpiCard label="Gérants principaux" value={enCours.filter((a) => a.estPrincipal).length} hint={'pour ' + r.ouverts.length + ' centres ouverts'} />
        <KpiCard label="Qualification à compléter" value={r.personnes.filter((p) => enPoste.has(p.id) && !p.qualification).length} />
        </>} />
      <ListeInteractive cleStockage="personnes" titre="Personnes" lignes={lignesPersonnes(r)} rechercheInitiale={q ?? ''} placeholder="Rechercher une personne, un centre, un e-mail…"
        filtres={[{ id: 'tous', libelle: 'Toutes' }, { id: 'gerant', libelle: 'Gérants principaux', tag: 'gerant' }, { id: 'siege', libelle: 'Siège', tag: 'siege' }, { id: 'sans_poste', libelle: 'Sans poste', tag: 'sans_poste' }, { id: 'sans_qualif', libelle: 'Qualification à compléter', tag: 'sans_qualif' }]}
        criteres={[{ cle: 'nom', libelle: 'Nom' }, { cle: 'fonction', libelle: 'Fonction' }, { cle: 'centre', libelle: 'Centre' }, { cle: 'statut', libelle: 'Statut' }]} />
    </>
  );
}

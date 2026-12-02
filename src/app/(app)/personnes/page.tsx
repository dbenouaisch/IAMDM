import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { ListeInteractive } from '@/components/ui/ListeInteractive';
import { chargerReseau } from '@/lib/serveur/lecture';
import { lignesPersonnes } from '@/lib/serveur/vues';

export const metadata = { title: 'Personnes' };
export default async function Personnes({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const r = await chargerReseau();
  const enPoste = new Set(r.affectations.filter((a) => r.enCours(a)).map((a) => a.idPersonne));
  return (
    <>
      <PageHeader titre="Les gérants et les équipes" phrase="Qui travaille où, avec quel rôle. On ajoute une personne depuis la fiche de son centre : son employeur se déduit tout seul." />
      <div className="grille">
        <KpiCard label="Personnes en poste" value={enPoste.size} />
        <KpiCard label="Gérants principaux" value={r.affectations.filter((a) => a.estPrincipal && r.enCours(a)).length} hint={'pour ' + r.boutiques.filter((b) => b.statut !== 'ferme').length + ' centres ouverts'} />
        <KpiCard label="Qualification à compléter" value={r.personnes.filter((p) => enPoste.has(p.id) && !p.qualification).length} />
      </div>
      <ListeInteractive cleStockage="personnes" titre="Personnes" lignes={lignesPersonnes(r)} rechercheInitiale={q ?? ''} placeholder="Rechercher une personne, un centre, un e-mail…"
        filtres={[{ id: 'tous', libelle: 'Toutes' }, { id: 'gerant', libelle: 'Gérants principaux', tag: 'gerant' }, { id: 'sans_poste', libelle: 'Sans poste', tag: 'sans_poste' }, { id: 'sans_qualif', libelle: 'Qualification à compléter', tag: 'sans_qualif' }]}
        criteres={[{ cle: 'nom', libelle: 'Nom' }, { cle: 'fonction', libelle: 'Fonction' }, { cle: 'centre', libelle: 'Centre' }, { cle: 'statut', libelle: 'Statut' }]} />
    </>
  );
}

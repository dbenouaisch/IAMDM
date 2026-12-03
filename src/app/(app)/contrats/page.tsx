import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { ListeInteractive } from '@/components/ui/ListeInteractive';
import { chargerReseau } from '@/lib/serveur/lecture';
import { lignesContrats } from '@/lib/serveur/vues';
import { dateIso } from '@/lib/regles';

export const metadata = { title: 'Contrats' };
export default async function Contrats() {
  const r = await chargerReseau();
  const lignes = lignesContrats(r);
  const dans6mois = new Date(); dans6mois.setMonth(dans6mois.getMonth() + 6);
  const limite = dateIso(dans6mois);
  return (
    <>
      <PageHeader titre="Les contrats de franchise" phrase="Quelle société exploite quel centre, et depuis quand. Un centre en franchise a un seul contrat en cours."
        chiffres={<>
        <KpiCard label="Contrats en cours" value={lignes.filter((l) => l.tags.includes('en_cours')).length} />
        <KpiCard label="Franchises sans contrat" value={lignes.filter((l) => l.tags.includes('sans_contrat')).length} hint="À compléter depuis la fiche du centre" />
        <KpiCard label="Fins prévues sous 6 mois" value={r.contrats.filter((c) => r.enCours(c) && c.dateFin && c.dateFin <= limite).length} />
        </>} />
      <ListeInteractive cleStockage="contrats" titre="Contrats" lignes={lignes} placeholder="Rechercher un centre, une société, une référence…"
        filtres={[{ id: 'tous', libelle: 'Tous' }, { id: 'en_cours', libelle: 'En cours', tag: 'en_cours' }, { id: 'sans', libelle: 'Sans contrat', tag: 'sans_contrat' }, { id: 'a_venir', libelle: 'À venir', tag: 'a_venir' }, { id: 'termine', libelle: 'Terminés', tag: 'termine' }]}
        criteres={[{ cle: 'nom', libelle: 'Centre' }, { cle: 'societe', libelle: 'Société' }, { cle: 'debut', libelle: 'Début' }, { cle: 'statut', libelle: 'État' }]} />
    </>
  );
}

import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { ListeInteractive, type Ligne } from '@/components/ui/ListeInteractive';
import { chargerReseau } from '@/lib/serveur/lecture';

export const metadata = { title: 'À faire' };
const N = { ko: ['À corriger', 'ko'], al: ['Important', 'alerte'], ne: ['À compléter', 'neutre'] } as const;

export default async function AFaire({ searchParams }: { searchParams: Promise<{ niveau?: string }> }) {
  const { niveau } = await searchParams;
  const r = await chargerReseau();
  const lignes: Ligne[] = r.points.map((p, i) => ({
    id: 'a' + i, nom: p.titre, sous: p.detail, cle: '', statut: { texte: N[p.niveau][0], ton: N[p.niveau][1] }, champs: [{ l: 'Pourquoi', v: p.pourquoi }],
    lien: p.lien, action: p.action, tags: [p.niveau, p.type], tri: { nom: p.titre, detail: p.detail, statut: ['ko', 'al', 'ne'].indexOf(p.niveau) }, affiche: { statut: N[p.niveau][0] },
  }));
  const nb = (n: string) => r.points.filter((p) => p.niveau === n).length;
  return (
    <>
      <PageHeader titre="Ce qu’il reste à faire" phrase="Les points les plus importants sont en haut. Une dizaine de minutes par mois suffit à garder le référentiel juste." />
      <div className="grille">
        <KpiCard label="Points à faire" value={r.points.length} />
        <KpiCard label="À corriger en priorité" value={nb('ko')} hint="Une information est incohérente" />
        <KpiCard label="Importants" value={nb('al')} hint="Contrat, gérant ou employeur manquant" />
      </div>
      <ListeInteractive cleStockage="afaire" titre="Points à faire" lignes={lignes} filtreInitial={niveau ?? 'tous'} placeholder="Rechercher un centre, une société…"
        filtres={[{ id: 'tous', libelle: 'Tout' }, { id: 'ko', libelle: 'À corriger', tag: 'ko' }, { id: 'al', libelle: 'Important', tag: 'al' }, { id: 'ne', libelle: 'À compléter', tag: 'ne' }]}
        criteres={[{ cle: 'statut', libelle: 'Importance' }, { cle: 'nom', libelle: 'Sujet' }, { cle: 'detail', libelle: 'Centre ou société' }]} />
      <p className="m-0 text-[15px] text-ia-doux">Une fiche est « Complète » dès que ses informations obligatoires sont remplies : il n’y a plus de validation à faire à la main. Chaque changement est gardé dans l’historique.</p>
    </>
  );
}

import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CollapsibleCard } from '@/components/ui/CollapsibleCard';
import { Carte, Barres } from '@/components/Carte';
import { chargerReseau } from '@/lib/serveur/lecture';
import carte from '@/lib/carte.json';

const NIVEAUX = [['ko', 'À corriger', 'ko'], ['al', 'Important', 'alerte'], ['ne', 'À compléter', 'neutre']] as const;

export default async function Accueil() {
  const r = await chargerReseau();
  const ouverts = r.boutiques.filter((b) => b.statut !== 'ferme');
  const compte = (cle: (b: (typeof ouverts)[number]) => string | null) => ouverts.reduce<Record<string, number>>((m, b) => { const k = cle(b); if (k) m[k] = (m[k] ?? 0) + 1; return m; }, {});
  const regions = compte((b) => b.region);
  const deps = compte((b) => (b.zone === 'Paris' || b.zone === 'Île-de-France' ? b.departement : null));
  const nomsDep = Object.fromEntries(carte.idf.departements.map((d) => [d.code, d.nom.replace("'", '’')]));
  const idf = (regions['Île-de-France'] ?? 0), paris = deps['75'] ?? 0;
  const tri = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <PageHeader titre="Pilotage du réseau" phrase="La source unique et fiable des centres, sociétés et personnes du réseau. Consultez, corrigez, vérifiez."
        chiffres={<>
          <KpiCard label="Centres ouverts" value={ouverts.length} hint={r.boutiques.length - ouverts.length ? (r.boutiques.length - ouverts.length) + ' fermé(s)' : 'Dans tout le réseau'} />
          <KpiCard label="Île-de-France" value={idf} hint={'dont ' + paris + ' à Paris'} />
          <KpiCard label="Régions couvertes" value={Object.keys(regions).filter((k) => carte.regions.some((x) => x.nom === k)).length} hint="sur les 13 régions de métropole" />
        </>} />

      <section aria-labelledby="t-att" className="carte gap-4 xl:flex-row xl:items-center xl:gap-6">
        <div className="flex flex-col gap-1 xl:w-[220px] xl:flex-none">
          <h2 id="t-att" className="m-0 text-[22px] font-bold leading-tight">Ce qui demande votre attention</h2>
          {!!r.points.length && <span className="text-[15px] text-ia-doux">{r.points.length} point(s) au total</span>}
        </div>
        {r.points.length ? (
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
            {NIVEAUX.map(([n, lib, ton]) => { const p = r.points.filter((x) => x.niveau === n); return (
              <Link key={n} href={'/a-faire?niveau=' + n} className="group flex items-center gap-3.5 rounded-ia border border-ia-bord p-4 transition hover:-translate-y-0.5 hover:border-ia-marine/40 hover:shadow-ia">
                <span className="min-w-[1.4em] font-titre text-[28px] font-bold text-ia-titre tabular-nums">{p.length}</span>
                <span className="flex flex-col items-start gap-1"><StatusBadge ton={ton}>{lib}</StatusBadge><span className="text-[15px]">{[...new Set(p.map((x) => x.titre))].slice(0, 2).join(', ') || 'Rien pour l’instant'}</span></span>
              </Link>); })}
          </div>
        ) : <p className="m-0 flex-1 font-semibold text-statut-ok-texte">Tout est à jour. Merci !</p>}
        {!!r.points.length && <div className="xl:flex-none"><Link href="/a-faire" className="btn-principal">Je vois ce qu’il reste à faire</Link></div>}
      </section>

      <section aria-labelledby="t-fr" className="carte">
        <h2 id="t-fr" className="m-0 text-[22px] font-bold">Le réseau en France</h2>
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[1.1fr_1fr]">
          <Carte niveau="regions" valeurs={regions} label="Carte des centres par région" />
          <Barres valeurs={tri(regions)} lien={(n) => '/centres?region=' + encodeURIComponent(n)} label="Centres par région" />
        </div>
      </section>

      <CollapsibleCard as="section"
        entete={<><h2 className="m-0 text-[22px] font-bold">Zoom sur l’Île-de-France</h2><p className="m-0">{idf} centres, dont {paris} à Paris.</p></>}
        detail={<div className="grid grid-cols-1 items-center gap-6 pt-3 lg:grid-cols-[1fr_1fr]">
          <div className="mx-auto w-full max-w-[360px]"><Carte niveau="idf" valeurs={deps} label="Carte des centres d’Île-de-France par département" /></div>
          <Barres valeurs={tri(deps).map(([c, n]) => [(nomsDep[c] ?? c) + ' (' + c + ')', n] as [string, number])} lien={(n) => '/centres?dep=' + encodeURIComponent(n.slice(-3, -1))} label="Centres par département" />
        </div>} />
    </>
  );
}

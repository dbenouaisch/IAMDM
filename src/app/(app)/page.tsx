import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CollapsibleCard } from '@/components/ui/CollapsibleCard';
import { Carte, Barres } from '@/components/Carte';
import { chargerReseau } from '@/lib/serveur/lecture';
import { NIVEAUX, type Niveau } from '@/lib/regles';
import carte from '@/lib/carte.json';

export default async function Accueil() {
  const r = await chargerReseau();
  const ouverts = r.ouverts;
  const compte = (cle: (b: (typeof ouverts)[number]) => string | null) => ouverts.reduce<Record<string, number>>((m, b) => { const k = cle(b); if (k) m[k] = (m[k] ?? 0) + 1; return m; }, {});
  const regions = compte((b) => b.region);
  const deps = compte((b) => (b.zone === 'Paris' || b.zone === 'Île-de-France' ? b.departement : null));
  const nomsDep = Object.fromEntries(carte.idf.departements.map((d) => [d.code, d.nom.replace(/'/g, '’')]));
  const idf = regions['Île-de-France'] ?? 0, paris = deps['75'] ?? 0;
  const tri = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]);
  const fermes = r.boutiques.length - ouverts.length;
  return (
    <>
      <PageHeader titre="Pilotage du réseau" phrase="La source unique et fiable des centres, sociétés et personnes du réseau. Consultez, corrigez, vérifiez."
        chiffres={<>
          <KpiCard label="Centres ouverts" value={ouverts.length} hint={fermes ? fermes + ' fermé(s)' : 'Dans tout le réseau'} />
          <KpiCard label="Île-de-France" value={idf} hint={'dont ' + paris + ' à Paris'} />
          <KpiCard label="Régions couvertes" value={Object.keys(regions).filter((k) => carte.regions.some((x) => x.nom === k)).length} hint={'sur les ' + carte.regions.length + ' régions de métropole'} />
        </>} />

      <section aria-labelledby="t-att" className="carte gap-3 py-4 xl:flex-row xl:items-center xl:gap-5">
        <div className="flex flex-col xl:w-[200px] xl:flex-none">
          <h2 id="t-att" className="m-0 text-[19px] font-bold leading-tight">Ce qui demande votre attention</h2>
          {!!r.points.length && <span className="text-[15px] text-ia-doux">{r.points.length} point(s) au total</span>}
        </div>
        {r.points.length ? (
          <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-3">
            {(Object.keys(NIVEAUX) as Niveau[]).map((n) => { const p = r.points.filter((x) => x.niveau === n); return (
              <Link key={n} href={'/a-faire?niveau=' + n} className="group flex items-center gap-3 rounded-ia border border-ia-bord px-4 py-2.5 transition hover:-translate-y-0.5 hover:border-ia-marine/40 hover:shadow-ia">
                <span className="min-w-[1.4em] font-titre text-[24px] font-extrabold text-ia-titre tabular-nums">{p.length}</span>
                <span className="flex min-w-0 flex-col items-start gap-0.5"><StatusBadge ton={NIVEAUX[n].ton}>{NIVEAUX[n].libelle}</StatusBadge><span className="text-[14px] leading-snug">{[...new Set(p.map((x) => x.titre))].slice(0, 2).join(', ') || 'Rien pour l’instant'}</span></span>
              </Link>); })}
          </div>
        ) : <p className="m-0 flex-1 font-semibold text-statut-ok-texte">Tout est à jour. Merci !</p>}
        {!!r.points.length && <div className="xl:flex-none"><Link href="/a-faire" className="btn-principal">Je vois ce qu’il reste à faire</Link></div>}
      </section>

      <section aria-labelledby="t-fr" className="carte">
        <h2 id="t-fr" className="m-0 text-[22px] font-bold">Le réseau en France</h2>
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[1.1fr_1fr]">
          <Carte niveau="regions" valeurs={regions} label="Carte des centres par région" />
          <Barres label="Centres par région" valeurs={tri(regions).map(([nom, n]) => ({ libelle: nom, n, lien: '/centres?region=' + encodeURIComponent(nom) }))} />
        </div>
      </section>

      <CollapsibleCard as="section"
        entete={<><h2 className="m-0 text-[22px] font-bold">Zoom sur l’Île-de-France</h2><p className="m-0">{idf} centres, dont {paris} à Paris.</p></>}
        detail={<div className="grid grid-cols-1 items-center gap-6 pt-3 lg:grid-cols-[1fr_1fr]">
          <div className="mx-auto w-full max-w-[360px]"><Carte niveau="idf" valeurs={deps} label="Carte des centres d’Île-de-France par département" /></div>
          <Barres label="Centres par département" valeurs={tri(deps).map(([code, n]) => ({ libelle: (nomsDep[code] ?? code) + ' (' + code + ')', n, lien: '/centres?dep=' + code }))} />
        </div>} />
    </>
  );
}

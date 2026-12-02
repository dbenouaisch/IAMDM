import carte from '@/lib/carte.json';

type Zone = { nom?: string; code?: string; d: string; cx: number; cy: number };
const teinte = (n: number, max: number) => {
  if (!n) return 'var(--color-ia-gris)';
  const a = 0.25 + 0.75 * Math.sqrt(n / max);
  return `color-mix(in srgb, var(--color-ia-marine) ${Math.round(a * 100)}%, white)`;
};

/** Carte (régions de métropole ou départements d'Île-de-France), colorée selon le nombre de centres. */
export function Carte({ niveau, valeurs, label }: { niveau: 'regions' | 'idf'; valeurs: Record<string, number>; label: string }) {
  const src = niveau === 'regions' ? { viewBox: carte.viewBox, zones: carte.regions as Zone[], cle: 'nom' as const, r: 17, fs: 15 } : { viewBox: carte.idf.viewBox, zones: carte.idf.departements as Zone[], cle: 'code' as const, r: 13, fs: 12 };
  const max = Math.max(1, ...Object.values(valeurs));
  return (
    <svg viewBox={src.viewBox} role="img" aria-label={label} className="mx-auto block h-auto w-full max-w-[520px]">
      {src.zones.map((z) => { const n = valeurs[z[src.cle] ?? ''] ?? 0; return <path key={z[src.cle]} d={z.d} fill={teinte(n, max)} stroke="white" strokeWidth={1.5}><title>{(z.nom ?? z.code) + ' : ' + n + ' centre' + (n > 1 ? 's' : '')}</title></path>; })}
      {src.zones.map((z) => { const n = valeurs[z[src.cle] ?? ''] ?? 0; if (!n) return null; return (
        <g key={'p' + z[src.cle]}><circle cx={z.cx} cy={z.cy} r={src.r} fill="white" stroke="var(--color-ia-marine)" strokeWidth={1.5} />
          <text x={z.cx} y={z.cy} textAnchor="middle" dominantBaseline="central" fontSize={src.fs} fontWeight={700} fill="var(--color-ia-titre)">{n}</text></g>); })}
    </svg>
  );
}

/** Barres horizontales (une par zone) ; chaque barre ouvre la liste filtrée. */
export function Barres({ valeurs, lien, label }: { valeurs: [string, number][]; lien: (nom: string) => string; label: string }) {
  const max = Math.max(1, ...valeurs.map((v) => v[1]));
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label={label}>
      {valeurs.map(([nom, n]) => (
        <li key={nom}>
          <a href={lien(nom)} className="grid min-h-11 grid-cols-[minmax(0,11em)_minmax(0,1fr)_2.5em] items-center gap-2.5 rounded-ia px-2 text-ia-titre hover:bg-ia-gris">
            <span>{nom}</span><i className="block h-2.5 rounded-full bg-ia-marine" style={{ width: Math.max(4, Math.round((100 * n) / max)) + '%' }} /><b className="text-right tabular-nums">{n}</b>
          </a>
        </li>
      ))}
    </ul>
  );
}

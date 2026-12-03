import Link from 'next/link';

export type Onglet = { id: string; libelle: string; quand: string };

/**
 * Onglets fonctionnels d'une page (norme UI) : de vrais liens (?onglet=…), donc partageables, utilisables sans JavaScript
 * et compris des lecteurs d'écran (aria-current). Barre collante, jamais de défilement horizontal.
 */
export function Onglets({ onglets, actif, base, compact, intro }: { onglets: Onglet[]; actif: string; base: string; compact?: boolean; intro?: React.ReactNode }) {
  return (
    <nav aria-label="Rubriques de la page" className={'outils-collants sticky z-20 -mx-4 bg-ia-fond/95 px-4 py-2 backdrop-blur sm:-mx-8 sm:px-8' + (compact ? ' flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-6' : '')}>
      <ul className={'m-0 grid list-none gap-1 border border-ia-bord bg-white shadow-ia ' + (compact ? 'rounded-ia p-1 lg:w-[540px] lg:flex-none' : 'gap-1.5 rounded-hero p-1.5')} style={{ gridTemplateColumns: `repeat(${onglets.length}, minmax(0, 1fr))` }}>
        {onglets.map((o) => {
          const sel = o.id === actif;
          return (
            <li key={o.id} className="min-w-0">
              <Link href={base + '?onglet=' + o.id} scroll={false} aria-current={sel ? 'page' : undefined}
                className={'flex min-h-11 flex-col justify-center rounded-ia px-3 ' + (compact ? 'py-1.5 ' : 'py-2 ') + ' text-center no-underline transition-colors sm:px-4 sm:text-left '
                  + (sel ? 'bg-ia-marine text-white shadow-ia' : 'text-ia-titre hover:bg-ia-gris')}>
                <span className={'hidden text-xs font-bold uppercase tracking-[0.12em] sm:block ' + (sel ? 'text-ia-orange-clair' : 'text-ia-orange-texte')}>{o.quand}</span>
                <span className="truncate font-titre text-[15px] font-bold sm:text-[17px]">{o.libelle}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {intro && <div className="hidden min-w-0 flex-1 border-l-[3px] border-ia-orange pl-4 lg:block">{intro}</div>}
    </nav>
  );
}

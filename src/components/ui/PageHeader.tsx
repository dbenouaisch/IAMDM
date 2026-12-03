import Image from 'next/image';
import { RechercheGlobale } from './RechercheGlobale';

/**
 * En-tête de page (bandeau marine, liseré orange) : logo, sur-titre, titre, phrase d'usage, recherche générale.
 * Les chiffres clés (`chiffres`, des KpiCard) s'intègrent au bandeau : une seule scène, compacte sur ordinateur.
 * `compact` : bandeau resserré, chiffres à droite du titre (pages de travail comme l'Administration).
 */
export function PageHeader({ surTitre = 'Espace direction · Référentiel du réseau', titre, phrase, action, recherche = true, chiffres, compact }: {
  surTitre?: string; titre: string; phrase: string; action?: React.ReactNode; recherche?: boolean; chiffres?: React.ReactNode; compact?: boolean;
}) {
  if (compact) return (
    <header className="hero relative isolate overflow-hidden rounded-hero bg-gradient-to-br from-ia-nuit via-ia-marine-fonce to-ia-marine text-white shadow-ia">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full bg-ia-orange/20 blur-3xl" />
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-ia-orange to-ia-orange-clair" />
      </div>
      <div className="flex flex-col gap-4 px-5 py-5 sm:px-7 lg:flex-row lg:items-center lg:gap-8">
        <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-5">
          <span className="grid h-14 w-14 flex-none place-items-center rounded-ia border border-white/15 bg-white/[0.07]">
            <Image src="/logo-blanc.png" alt="Idéal Audition" width={140} height={96} priority className="h-auto w-[40px]" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-ia-orange-clair">{surTitre}</span>
            <h1 className="m-0 text-[24px] font-extrabold leading-[1.15] tracking-tight text-white sm:text-[28px]">{titre}</h1>
            <p className="m-0 text-[15px] text-ia-hero-texte">{phrase}</p>
          </div>
        </div>
        {chiffres && <dl className="m-0 grid grid-cols-2 gap-y-3 border-white/15 sm:flex lg:border-l">{chiffres}</dl>}
      </div>
    </header>
  );
  return (
    <header className="hero relative isolate rounded-hero border-b-4 border-ia-orange bg-gradient-to-br from-ia-nuit via-ia-marine-fonce to-ia-marine text-white shadow-ia">
      {/* Halo discret : profondeur sans bruit visuel */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-hero">
        <div className="absolute -right-24 -top-32 h-80 w-80 rounded-full bg-ia-orange/15 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.05)_1px,transparent_0)] [background-size:22px_22px]" />
      </div>

      <div className="flex flex-col gap-5 p-6 sm:p-8 lg:flex-row lg:items-center lg:gap-10 lg:px-10 lg:py-7">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-5 lg:gap-7">
          <Image src="/logo-blanc.png" alt="Idéal Audition" width={140} height={96} priority className="h-auto w-[64px] flex-none sm:w-[92px]" />
          <div className="flex min-w-0 flex-col gap-1.5 sm:border-l sm:border-white/15 sm:pl-5 lg:pl-7">
            <span className="text-sm font-semibold uppercase tracking-[0.12em] text-ia-orange-clair">{surTitre}</span>
            <h1 className="m-0 text-[28px] font-bold leading-[1.1] tracking-tight text-white sm:text-[36px]">{titre}</h1>
            <p className="m-0 max-w-[62ch] text-ia-hero-texte">{phrase}</p>
          </div>
        </div>
        {(recherche || action) && (
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center lg:w-[480px] lg:flex-none lg:flex-col lg:items-stretch">
            {recherche && <RechercheGlobale />}
            {action}
          </div>
        )}
      </div>

      {chiffres && (
        <div className="grid grid-cols-1 border-t border-white/10 rounded-b-hero bg-black/15 sm:grid-cols-3 sm:divide-x sm:divide-white/10">
          {chiffres}
        </div>
      )}
    </header>
  );
}

/** Chiffre du bandeau compact : valeur, libellé, précision. */
export function Chiffre({ valeur, libelle, precision }: { valeur: React.ReactNode; libelle: string; precision?: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse px-0 sm:border-r sm:border-white/15 sm:px-6 sm:last:border-r-0 lg:min-w-[150px]">
      <dt className="text-[13px] text-ia-hero-texte">{libelle}{precision && <span className="block text-xs text-ia-hero-texte/70">{precision}</span>}</dt>
      <dd className="m-0 font-titre text-[24px] font-extrabold leading-tight tabular-nums text-white">{valeur}</dd>
    </div>
  );
}
